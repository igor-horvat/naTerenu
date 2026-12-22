import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

import {
    AED_DUE, OBLIGATION_KINDS, addDays, annualReportDue, easterSunday, kindOf, kindVisible, registryChangeDue, rnoChangeDue,
    volunteersReportDue, workdayShift, yearlyRaised,
} from './obligationRules';

/**
 * THE OBLIGATIONS LIST ON THE REAL DATABASE (task 25's checks: "each obligation's condition, idempotency over two runs"; the
 * president's list after a change of the club's address; a secretary sees no criminal-record line). On a MySQL of its own:
 *
 *   npx jest obligations.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts); OBLIGATIONS_DB_SEED=n repeats
 *
 * Everything runs on THROW-AWAY clubs made INSIDE ONE TRANSACTION that is rolled back (nothing stays): ObligationsFill,
 * ClubObligationsList, ClubTodayGet, ClubUpdate and ClubRoleAdd open no transaction of their own; ClubObligationDecide is called
 * only on its refusals (they answer before its START TRANSACTION). The transactional callers (ObligationsRun,
 * ClubObligationsRefresh, a decision that goes through) are bin/e2eTask25.sh's.
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

describeWithMysql('the obligations list on the real database', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    const seed = Number(process.env.OBLIGATIONS_DB_SEED ?? Date.now() % 100000);
    const rand = rng(seed);
    const int = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
    let today = '';
    let club = 0;
    let group = 0;
    const u: Record<string, number> = {};
    const person: Record<string, number> = {};
    const m: Record<string, number> = {};
    let banID = 0;
    let account = 0;
    let fitUntilB = '';
    let joinedA = '';

    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const call = async (sql: string, params: unknown[]): Promise<Sets> => {
        const [res] = await conn.query<RowDataPacket[][]>(sql, params);
        const out = { exit: -1 } as Sets;
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Row;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const name = String(first['_set'] ?? '');
            if (name) out[name] = rs as Row[];
        }
        return out;
    };
    const fill = async (clubID: number, day: string | null = null): Promise<{ opened: number; resolved: number }> => {
        await conn.query('CALL `ObligationsFill`(?, ?, @obo, @obr)', [clubID, day]);
        const r = (await rows('SELECT @obo AS o, @obr AS r'))[0];
        return { opened: Number(r['o']), resolved: Number(r['r']) };
    };
    const open = async (clubID: number): Promise<string[]> =>
        (await rows("SELECT `Kind`, `ObKey` FROM `Obligations` WHERE `ClubID` = ? AND `Status` = 'open' ORDER BY `Kind`, `ObKey`", [clubID]))
            .map((r) => `${String(r['Kind'])} ${String(r['ObKey'])}`);
    const snapshot = async (clubID: number): Promise<Row[]> => rows(
        "SELECT `ObligationID`, `Kind`, `ObKey`, `Source`, `MemberID`, `UserID`, `PersonID`, `SubjectName`, `Detail`, DATE_FORMAT(`DueDate`, '%Y-%m-%d') AS `DueDate`, " +
        "`Status`, DATE_FORMAT(`FirstSeenOn`, '%Y-%m-%d') AS `FirstSeenOn`, DATE_FORMAT(`LastSeenOn`, '%Y-%m-%d') AS `LastSeenOn`, DATE_FORMAT(`ResolvedOn`, '%Y-%m-%d') AS `ResolvedOn` " +
        'FROM `Obligations` WHERE `ClubID` = ? ORDER BY `ObligationID`', [clubID]);
    const row = async (clubID: number, kind: string, key: string): Promise<Row | undefined> =>
        (await rows("SELECT `ObligationID`, `Status`, `Detail`, DATE_FORMAT(`DueDate`, '%Y-%m-%d') AS `DueDate`, `MemberID`, `UserID`, `PersonID`, `SubjectName` FROM `Obligations` WHERE `ClubID` = ? AND `Kind` = ? AND `ObKey` = ?", [clubID, kind, key]))[0];
    const stamp = String(Date.now());
    let clubNo = 0;
    const mkClub = async (o: { status?: string; form?: string; created?: string } = {}): Promise<number> => {
        clubNo += 1;
        const id = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`, `LegalForm`, `Address`, `PostalCode`, `City`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [(stamp.slice(-9) + String(clubNo).padStart(2, '0')).padStart(11, '6'), `Obveze spec ${stamp} ${String(clubNo)}`, `Obveze ${String(clubNo)}`,
                `obveze-spec-${stamp}-${String(clubNo)}`, o.status ?? 'active', o.form ?? 'udruga', 'Stara 1', '10000', 'Zagreb']);
        if (o.created) await conn.query('UPDATE `Clubs` SET `CreatedAt` = ? WHERE `ClubID` = ?', [`${o.created} 10:00:00`, id]);
        return id;
    };
    const role = (clubID: number, userID: number, r: string): Promise<number> =>
        ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, ?)', [clubID, userID, r, addDays(today, -100)]);

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4',
        });
        await conn.query('START TRANSACTION');
        process.stdout.write(`obligations.db.spec seed ${String(seed)} (OBLIGATIONS_DB_SEED=${String(seed)} repeats it)\n`);
        today = String((await rows("SELECT DATE_FORMAT(DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')), '%Y-%m-%d') AS d"))[0]['d']);

        // ---- THE DATA CLUB: active, an udruga, created today; a season, a section (12 months), U11 with minors -------------------
        club = await mkClub();
        const season = await ins('INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, ?, ?, ?, 1)', [club, 'Spec', addDays(today, -200), addDays(today, 165)]);
        const section = await ins("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `MedicalMonths`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'nogomet'), 'Nogomet', 12)", [club]);
        group = await ins('INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, ?)', [club, season, section, 'U11']);
        // the people: existing accounts (nothing else of theirs is touched), each with their own person
        const users = (await rows('SELECT u.`UserID`, p.`PersonID` FROM `Users` u INNER JOIN `Persons` p ON p.`UserID` = u.`UserID` WHERE u.`DeletedAt` IS NULL ORDER BY u.`UserID` LIMIT 8'));
        if (users.length < 8) throw new Error('the demo database needs at least 8 accounts');
        ['pres', 'sec', 'treas', 'coach', 'banned', 'outsider', 'newPres', 'mgr'].forEach((k, i) => { u[k] = Number(users[i]['UserID']); person[k] = Number(users[i]['PersonID']); });
        await role(club, u['pres'], 'president');
        await role(club, u['sec'], 'secretary');
        await role(club, u['treas'], 'treasurer');
        const coachRole = await role(club, u['coach'], 'coach');
        await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [coachRole, group]);
        // the coach: not entered in the register (unknown), a licence running out in 20 days, no criminal-record check
        await ins('INSERT INTO `CoachProfiles` (`ClubID`, `UserID`, `Level`, `InRegister`, `LicenceValidUntil`) VALUES (?, ?, 2, NULL, ?)', [club, u['coach'], addDays(today, 20)]);
        // the members: A no exam (joined on the 1st two months ago), B expired, C valid, D no group, E no OIB / no birth, F left
        const hash = (): string => Array.from({ length: 64 }, () => '0123456789abcdef'[int(0, 15)]).join('');
        const child = addDays(today, -365 * 10);
        joinedA = `${addDays(`${today.slice(0, 7)}-01`, -40).slice(0, 7)}-01`;
        let no = 0;
        const member = async (k: string, o: { birth?: string | null; joined?: string | null; oib?: boolean; left?: string | null; inGroup?: boolean } = {}): Promise<void> => {
            m[k] = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `JoinedDate`, `OibHash`, `LeftDate`) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [club, ++no, k, `Obvezić${String(no)}`, o.birth === undefined ? child : o.birth, o.joined === undefined ? addDays(today, -300) : o.joined,
                    o.oib === false ? null : hash(), o.left ?? null]);
            if (o.inGroup !== false) await ins('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, ?)', [m[k], group, addDays(today, -100)]);
        };
        await member('A', { joined: joinedA });
        await member('B');
        await member('C');
        await member('D', { inGroup: false, birth: '1980-05-05' });
        await member('E', { birth: null, oib: false });
        await member('F', { left: addDays(today, -3), oib: false });
        const exam = (memberID: number, examDate: string, fitUntil: string): Promise<number> =>
            ins("INSERT INTO `MedicalChecks` (`ClubID`, `MemberID`, `ExamDate`, `FitUntil`, `IntervalMonths`, `GuardianConsent`, `EnteredBy`, `EnteredRole`) VALUES (?, ?, ?, ?, 12, 1, 'staff', 'secretary')",
                [club, memberID, examDate, fitUntil]);
        fitUntilB = addDays(today, -35);
        await exam(m['B'], addDays(today, -400), fitUntilB);
        await exam(m['C'], addDays(today, -10), addDays(today, 354));
        await exam(m['E'], addDays(today, -10), addDays(today, 354));
        // a conviction: the removal not yet recorded, the contract step open, the office step not needed
        banID = await ins("INSERT INTO `ChildWorkBans` (`ClubID`, `UserID`, `PersonName`, `Kind`, `FromDate`, `ConvictionOn`, `RemovedBy`, `ContractBy`, `ContractStep`, `OfficeBy`, `OfficeStep`) VALUES (?, ?, 'Zabranjeni Spec', 'conviction', ?, ?, ?, ?, 'open', ?, 'na')",
            [club, u['banned'], addDays(today, -2), addDays(today, -2), addDays(today, 1), addDays(today, 6), addDays(today, 28)]);
        // a bank account, no statement yet
        account = await ins("INSERT INTO `ClubBankAccounts` (`ClubID`, `Iban`, `HolderName`, `IsDefault`) VALUES (?, 'HR1210010051863000160', 'Obveze spec', 1)", [club]);
    }, 240000);
    afterAll(async () => {
        if (conn) { await conn.query('ROLLBACK'); await conn.end(); }
        await mysqlServer?.stop();
    }, 60000);

    /** What the calendar raises for an udruga created `created`, as of `day` (the twins). */
    const calendarWanted = (day: string, created: string, form = 'udruga'): string[] => {
        const out: string[] = [];
        const y = Number(day.slice(0, 4));
        for (const yy of [y - 1, y]) {
            if (yearlyRaised(day, annualReportDue(yy), kindOf('annual_report')!.leadDays!, created)) out.push(`annual_report y:${String(yy)}`);
            if (yearlyRaised(day, volunteersReportDue(yy), kindOf('volunteers_report')!.leadDays!, created)) out.push(`volunteers_report y:${String(yy)}`);
        }
        if (day >= addDays(AED_DUE, -kindOf('aed_first_aid')!.leadDays!)) out.push('aed_first_aid aed');
        return out.filter((s) => { const k = kindOf(s.split(' ')[0])!; return k.legalForms.length === 0 || k.legalForms.includes(form); }).sort();
    };

    it('HrWorkdayShift = workdayShift: every Easter Monday / Corpus Christi / fixed holiday 2025-2032 and 300 random days', async () => {
        const cases: Array<[string, number]> = [];
        for (let y = 2025; y <= 2032; y++) {
            const e = easterSunday(y);
            for (const d of [addDays(e, -3), addDays(e, 1), addDays(e, 59), addDays(e, 60), `${String(y)}-12-24`, `${String(y)}-12-31`, `${String(y)}-03-01`, `${String(y)}-03-31`]) {
                cases.push([d, 0], [d, 7], [d, 1]);
            }
        }
        for (let i = 0; i < 300; i++) cases.push([addDays('2025-01-01', int(0, 365 * 8)), [0, 0, 1, 2, 7, 7, 10][int(0, 6)]]);
        const bad: string[] = [];
        for (const [d, n] of cases) {
            await conn.query('CALL `HrWorkdayShift`(?, ?, @obw)', [d, n]);
            const got = String((await rows("SELECT DATE_FORMAT(@obw, '%Y-%m-%d') AS d"))[0]['d']);
            if (got !== workdayShift(d, n)) bad.push(`${d} +${String(n)}: SQL ${got}, TS ${workdayShift(d, n)}`);
        }
        expect(bad).toEqual([]);
    });

    it('the codebook in the database is OBLIGATION_KINDS (source, roles, sensitive, legal forms, lead)', async () => {
        const db = (await rows('SELECT `Code`, `Source`, `Roles`, `Sensitive`, `LegalForms`, `LeadDays` FROM `ObligationKinds` ORDER BY `SortOrder`'))
            .map((r) => `${String(r['Code'])}|${String(r['Source'])}|${String(r['Roles'])}|${String(r['Sensitive'])}|${String(r['LegalForms'])}|${String(r['LeadDays'] ?? '')}`);
        expect(db).toEqual(OBLIGATION_KINDS.map((k) => `${k.code}|${k.source}|${k.roles.join(',')}|${k.sensitive}|${k.legalForms.join(',')}|${String(k.leadDays ?? '')}`));
    });

    it('EACH DATA CONDITION: the first fill raises exactly what the data shows', async () => {
        const r = await fill(club);
        const want = [
            `medical_missing m:${String(m['A'])}`,
            `medical_expired m:${String(m['B'])}|${fitUntilB}`,
            `coach_register u:${String(u['coach'])}`,
            `coach_licence u:${String(u['coach'])}|${addDays(today, 20)}`,
            `background_check p:${String(u['coach'])}|-`,
            `ban_step b:${String(banID)}:removed`,
            `ban_step b:${String(banID)}:contract`,
            `member_data m:${String(m['E'])}`,
            'statement_old none',
            ...calendarWanted(today, today),
        ].sort();
        expect(await open(club)).toEqual(want);
        expect(r).toEqual({ opened: want.length, resolved: 0 });
        // the details and the due days
        const a = await row(club, 'medical_missing', `m:${String(m['A'])}`);
        expect(a?.['DueDate']).toBe(`${addDays(`${joinedA.slice(0, 7)}-28`, 10).slice(0, 7)}-01`);   // the joining day + 1 month
        expect(a?.['SubjectName']).toBe('A Obvezić1');
        expect((await row(club, 'medical_expired', `m:${String(m['B'])}|${fitUntilB}`))?.['DueDate']).toBe(fitUntilB);
        expect((await row(club, 'coach_register', `u:${String(u['coach'])}`))?.['Detail']).toBe('unknown');
        expect((await row(club, 'coach_licence', `u:${String(u['coach'])}|${addDays(today, 20)}`))?.['DueDate']).toBe(addDays(today, 20));
        const bg = await row(club, 'background_check', `p:${String(u['coach'])}|-`);
        expect([bg?.['Detail'], bg?.['PersonID']]).toEqual(['missing', person['coach']]);
        expect((await row(club, 'ban_step', `b:${String(banID)}:removed`))?.['DueDate']).toBe(addDays(today, 1));
        expect((await row(club, 'ban_step', `b:${String(banID)}:contract`))?.['DueDate']).toBe(addDays(today, 6));
        expect((await row(club, 'member_data', `m:${String(m['E'])}`))?.['Detail']).toBe('oib,birth');
        // D (no group) owes no certificate; F (left) is in nothing
        expect((await open(club)).filter((s) => s.includes(`m:${String(m['D'])}`) || s.includes(`m:${String(m['F'])}`))).toEqual([]);
    });

    it('IDEMPOTENT: a second run of the same day changes nothing (0 opened, 0 resolved, every row the same)', async () => {
        const before = await snapshot(club);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 0 });
        expect(await snapshot(club)).toEqual(before);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 0 });
        expect(await snapshot(club)).toEqual(before);
    });

    it('resolved when the data no longer shows it, open again when it does; a done row stays done', async () => {
        const exam = await ins("INSERT INTO `MedicalChecks` (`ClubID`, `MemberID`, `ExamDate`, `FitUntil`, `IntervalMonths`, `GuardianConsent`, `EnteredBy`, `EnteredRole`) VALUES (?, ?, ?, ?, 12, 1, 'staff', 'secretary')",
            [club, m['A'], addDays(today, -1), addDays(today, 363)]);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 1 });
        expect((await row(club, 'medical_missing', `m:${String(m['A'])}`))?.['Status']).toBe('resolved');
        await conn.query('DELETE FROM `MedicalChecks` WHERE `MedicalCheckID` = ?', [exam]);
        expect(await fill(club)).toEqual({ opened: 1, resolved: 0 });
        expect((await row(club, 'medical_missing', `m:${String(m['A'])}`))?.['Status']).toBe('open');
        // the board marked the register line done (as ClubObligationDecide does); the fill keeps it, also once the data is fixed
        const reg = await row(club, 'coach_register', `u:${String(u['coach'])}`);
        await conn.query("UPDATE `Obligations` SET `Status` = 'done' WHERE `ObligationID` = ?", [reg?.['ObligationID']]);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 0 });
        await conn.query('UPDATE `CoachProfiles` SET `InRegister` = 0 WHERE `ClubID` = ? AND `UserID` = ?', [club, u['coach']]);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 0 });
        const again = await row(club, 'coach_register', `u:${String(u['coach'])}`);
        expect([again?.['Status'], again?.['Detail']]).toEqual(['done', 'no']);
        await conn.query('UPDATE `CoachProfiles` SET `InRegister` = 1 WHERE `ClubID` = ? AND `UserID` = ?', [club, u['coach']]);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 0 });
        expect((await row(club, 'coach_register', `u:${String(u['coach'])}`))?.['Status']).toBe('done');
        // a renewed licence: the old line resolves, nothing new (more than 60 days left)
        await conn.query('UPDATE `CoachProfiles` SET `LicenceValidUntil` = ? WHERE `ClubID` = ? AND `UserID` = ?', [addDays(today, 400), club, u['coach']]);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 1 });
        // the ban's removal recorded: that step resolves, the contract step stays
        await conn.query('UPDATE `ChildWorkBans` SET `RemovedOn` = ? WHERE `BanID` = ?', [today, banID]);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 1 });
        expect((await open(club)).filter((s) => s.startsWith('ban_step'))).toEqual([`ban_step b:${String(banID)}:contract`]);
    });

    it('the statement: none ever -> "none"; 10 days old -> nothing; 11 days -> "last:<day>" due + 10; calendar rows never resolve by themselves', async () => {
        const sha = (): string => Array.from({ length: 64 }, () => '0123456789abcdef'[int(0, 15)]).join('');
        const st = await ins("INSERT INTO `BankStatements` (`ClubID`, `BankAccountID`, `Format`, `FileSha256`, `ImportedAt`) VALUES (?, ?, 'csv', ?, ?)",
            [club, account, sha(), `${addDays(today, -10)} 09:00:00`]);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 1 });
        expect((await open(club)).filter((s) => s.startsWith('statement_old'))).toEqual([]);
        await conn.query('UPDATE `BankStatements` SET `ImportedAt` = ? WHERE `StatementID` = ?', [`${addDays(today, -11)} 09:00:00`, st]);
        expect(await fill(club)).toEqual({ opened: 1, resolved: 0 });
        const key = `last:${addDays(today, -11)}`;
        const r = await row(club, 'statement_old', key);
        expect([r?.['Detail'], r?.['DueDate']]).toEqual(['old', addDays(today, -1)]);
        // no active account: no statement rule at all
        await conn.query('UPDATE `ClubBankAccounts` SET `Active` = 0 WHERE `BankAccountID` = ?', [account]);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 1 });
        await conn.query('UPDATE `ClubBankAccounts` SET `Active` = 1 WHERE `BankAccountID` = ?', [account]);
        expect(await fill(club)).toEqual({ opened: 1, resolved: 0 });
    });

    it('THE REGISTERS: a changed address of an active club raises registry_change (+60, a working day) and rno_change (7 working days); the president too; an unchanged value nothing', async () => {
        const before = await open(club);
        expect(before.filter((s) => s.startsWith('registry_change') || s.startsWith('rno_change'))).toEqual([]);
        expect((await call('CALL `ClubUpdate`(?, ?, ?)', [u['pres'], club, JSON.stringify({ Address: 'Stara 1', City: 'Zagreb' })])).exit).toBe(0);
        expect(await rows('SELECT 1 FROM `ClubRegisterChanges` WHERE `ClubID` = ?', [club])).toHaveLength(0);
        expect((await call('CALL `ClubUpdate`(?, ?, ?)', [u['pres'], club, JSON.stringify({ Address: 'Nova ulica 2' })])).exit).toBe(0);
        const ch = await rows("SELECT `Field`, `OldValue`, `NewValue`, DATE_FORMAT(`ChangedOn`, '%Y-%m-%d') AS `On`, `ByUserID` FROM `ClubRegisterChanges` WHERE `ClubID` = ?", [club]);
        expect(ch).toEqual([{ Field: 'address', OldValue: 'Stara 1, 10000 Zagreb', NewValue: 'Nova ulica 2, 10000 Zagreb', On: today, ByUserID: u['pres'] }]);
        expect(await fill(club)).toEqual({ opened: 2, resolved: 0 });
        const reg = await row(club, 'registry_change', `d:${today}`);
        const rno = await row(club, 'rno_change', `d:${today}`);
        expect([reg?.['Detail'], reg?.['DueDate']]).toEqual(['address', registryChangeDue(today)]);
        expect([rno?.['Detail'], rno?.['DueDate']]).toEqual(['address', rnoChangeDue(today)]);
        // a new president the same day: the same two lines, now naming both fields
        await conn.query("CALL `ClubRoleAdd`(?, ?, 'president', '', ?, @obrid, @obnew)", [club, u['newPres'], u['pres']]);
        expect(await fill(club)).toEqual({ opened: 0, resolved: 0 });
        expect((await row(club, 'registry_change', `d:${today}`))?.['Detail']).toBe('address,president');
        expect((await row(club, 'rno_change', `d:${today}`))?.['Detail']).toBe('address,president');
        // a club in setup: its changes are not the registers' business yet
        const setup = await mkClub({ status: 'setup' });
        await role(setup, u['pres'], 'president');
        expect((await call('CALL `ClubUpdate`(?, ?, ?)', [u['pres'], setup, JSON.stringify({ LegalName: 'Drugo ime' })])).exit).toBe(0);
        expect(await rows('SELECT 1 FROM `ClubRegisterChanges` WHERE `ClubID` = ?', [setup])).toHaveLength(0);
        expect(await fill(setup)).toEqual({ opened: 0, resolved: 0 });
        expect(await rows('SELECT 1 FROM `Obligations` WHERE `ClubID` = ?', [setup])).toHaveLength(0);
    });

    it('THE CALENDAR on chosen days (the twins), the assembly within 90 days, and the legal form', async () => {
        const days = ['2025-11-05', '2026-02-15', '2026-03-03', '2026-10-03', '2026-11-13', '2027-03-02', '2028-01-01', '2028-04-01'];
        for (const day of days) {
            const c = await mkClub({ created: '2024-01-15' });
            await fill(c, day);
            expect([day, await open(c)]).toEqual([day, calendarWanted(day, '2024-01-15')]);
            expect(await fill(c, day)).toEqual({ opened: 0, resolved: 0 });
        }
        // a club created after a due day is not asked for it
        const late = await mkClub({ created: '2026-03-10' });
        await fill(late, '2026-03-20');
        expect(await open(late)).toEqual(calendarWanted('2026-03-20', '2026-03-10'));
        expect((await open(late)).some((s) => s === 'annual_report y:2025')).toBe(false);
        // the assembly: a session 20 days ago is raised (no due day), one 91 days ago not
        const year = Number(today.slice(0, 4));
        for (const [n, d] of [[1, addDays(today, -20)], [2, addDays(today, -91)]] as const) {
            await ins("INSERT INTO `Decisions` (`ClubID`, `Year`, `Number`, `Body`, `SessionDate`, `Title`, `Text`, `EnteredByRole`, `EnteredAt`) VALUES (?, ?, ?, 'assembly', ?, 'Skupština', 'Tekst.', 'president', UTC_TIMESTAMP())",
                [club, Number(d.slice(0, 4)), n, d]);
        }
        expect(await fill(club)).toEqual({ opened: 1, resolved: 0 });
        const as = await row(club, 'assembly_minutes', `d:${addDays(today, -20)}`);
        expect([as?.['Status'], as?.['DueDate']]).toEqual(['open', null]);
        expect(await row(club, 'assembly_minutes', `d:${addDays(today, -91)}`)).toBeUndefined();
        // an sdd: no annual report (udruga / ustanova), no assembly, no registry, no RNO; the volunteers and the AED stay
        const sdd = await mkClub({ form: 'sdd', created: '2024-01-15' });
        await ins("INSERT INTO `Decisions` (`ClubID`, `Year`, `Number`, `Body`, `SessionDate`, `Title`, `Text`, `EnteredByRole`, `EnteredAt`) VALUES (?, ?, 1, 'assembly', ?, 'Skupština', 'Tekst.', 'president', UTC_TIMESTAMP())",
            [sdd, year, addDays(today, -5)]);
        await ins("INSERT INTO `ClubRegisterChanges` (`ClubID`, `Field`, `OldValue`, `NewValue`, `ChangedOn`) VALUES (?, 'address', 'a', 'b', ?)", [sdd, today]);
        await fill(sdd, today);
        expect(await open(sdd)).toEqual(calendarWanted(today, '2024-01-15', 'sdd'));
        // a calendar row is never resolved by the fill: the board marks it
        expect((await rows("SELECT COUNT(*) AS n FROM `Obligations` WHERE `Source` = 'calendar' AND `Status` = 'resolved' AND `ClubID` IN (?, ?)", [club, sdd]))[0]['n']).toBe(0);
    });

    it('WHO SEES WHAT: each board role its kinds (the president every one, criminal-record lines the president only -- also with the switch); a coach 117991, an outsider 117001', async () => {
        await conn.query('UPDATE `Clubs` SET `SecretarySeesBackground` = 1 WHERE `ClubID` = ?', [club]);
        await role(club, u['mgr'], 'team_manager');
        const asRole: Array<[string, { president?: boolean; treasurer?: boolean; secretary?: boolean }]> = [['pres', { president: true }], ['sec', { secretary: true }], ['treas', { treasurer: true }]];
        const all = await rows("SELECT DISTINCT `Kind` FROM `Obligations` WHERE `ClubID` = ? AND `Status` = 'open'", [club]);
        for (const [who, flags] of asRole) {
            const d = await call('CALL `ClubObligationsList`(?, ?, ?, ?)', [u[who], club, 'open', null]);
            expect(d.exit).toBe(0);
            const kinds = (d['kinds'] ?? []).map((k) => String(k['Code'])).sort();
            expect([who, kinds]).toEqual([who, OBLIGATION_KINDS.filter((k) => kindVisible(k.code, flags)).map((k) => k.code).sort()]);
            const got = [...new Set((d['obligations'] ?? []).map((o) => String(o['Kind'])))].sort();
            expect([who, got]).toEqual([who, all.map((r) => String(r['Kind'])).filter((k) => kindVisible(k, flags)).sort()]);
            if (who !== 'pres') expect((d['obligations'] ?? []).filter((o) => String(o['Sensitive']) === 'background')).toEqual([]);
            // Danas: the same kinds, counts only (no name, no member, no person)
            const t = await call('CALL `ClubTodayGet`(?, ?)', [u[who], club]);
            expect((t['obligations'] ?? []).map((o) => String(o['Kind'])).sort()).toEqual(got);
            for (const o of t['obligations'] ?? []) expect(Object.keys(o).filter((k) => ['SubjectName', 'MemberID', 'PersonID', 'UserID'].includes(k))).toEqual([]);
            expect(t['debtors']?.[0]?.['OverdueCents'] === null).toBe(who === 'sec');
        }
        expect((await call('CALL `ClubObligationsList`(?, ?, ?, ?)', [u['coach'], club, 'open', null])).exit).toBe(117991);
        expect((await call('CALL `ClubObligationsList`(?, ?, ?, ?)', [u['mgr'], club, 'open', null])).exit).toBe(117991);
        expect((await call('CALL `ClubObligationsList`(?, ?, ?, ?)', [u['outsider'], club, 'open', null])).exit).toBe(117001);
        const coachToday = await call('CALL `ClubTodayGet`(?, ?)', [u['coach'], club]);
        expect([coachToday.exit, coachToday['obligations'], coachToday['debtors'], coachToday['groups']?.map((g) => g['GroupID'])]).toEqual([0, undefined, undefined, [group]]);
        await conn.query('UPDATE `Clubs` SET `SecretarySeesBackground` = 0 WHERE `ClubID` = ?', [club]);
    });

    it('THE LOG: the president\'s look = one medical row (the members) + one background row (the persons); the secretary\'s one medical row; the treasurer\'s none', async () => {
        const logs = async (): Promise<Row[]> => rows("SELECT `LogID`, `ByUserID`, `ByRole`, `Kind`, `Action`, `Subjects` FROM `SensitiveAccessLog` WHERE `ClubID` = ? AND `Context` = 'obligations' ORDER BY `LogID`", [club]);
        const subjects = async (logID: unknown): Promise<string[]> => (await rows('SELECT `MemberID`, `PersonID` FROM `SensitiveAccessSubjects` WHERE `LogID` = ? ORDER BY `MemberID`, `PersonID`', [logID]))
            .map((r) => `${String(r['MemberID'] ?? '-')}/${String(r['PersonID'] ?? '-')}`);
        const already = (await logs()).length;
        const p = await call('CALL `ClubObligationsList`(?, ?, ?, ?)', [u['pres'], club, 'open', null]);
        const medMembers = [...new Set((p['obligations'] ?? []).filter((o) => o['Sensitive'] === 'medical').map((o) => Number(o['MemberID'])))].sort((a, b) => a - b);
        const bgPersons = [...new Set((p['obligations'] ?? []).filter((o) => o['Sensitive'] === 'background').map((o) => Number(o['PersonID'])))].sort((a, b) => a - b);
        expect(medMembers.length).toBeGreaterThan(0);
        expect(bgPersons.length).toBeGreaterThan(0);
        const afterP = (await logs()).slice(already);
        expect(afterP.map((l) => `${String(l['ByRole'])} ${String(l['Kind'])} ${String(l['Action'])} ${String(l['Subjects'])}`))
            .toEqual([`president medical list ${String(medMembers.length)}`, `president background list ${String(bgPersons.length)}`]);
        expect(await subjects(afterP[0]['LogID'])).toEqual(medMembers.map((x) => `${String(x)}/-`));
        expect(await subjects(afterP[1]['LogID'])).toEqual(bgPersons.map((x) => `-/${String(x)}`));
        await call('CALL `ClubObligationsList`(?, ?, ?, ?)', [u['sec'], club, 'open', null]);
        expect((await logs()).slice(already + 2).map((l) => `${String(l['ByRole'])} ${String(l['Kind'])}`)).toEqual(['secretary medical']);
        await call('CALL `ClubObligationsList`(?, ?, ?, ?)', [u['treas'], club, 'open', null]);
        await call('CALL `ClubTodayGet`(?, ?)', [u['pres'], club]);
        expect((await logs()).length).toBe(already + 3);
    });

    it('DECIDING: the refusals in the proc\'s order (117992 not visible, 117994 the state, 117993 a sensitive line takes no note, 117995 a dismissal needs a why)', async () => {
        const id = async (kind: string): Promise<number> => Number((await rows("SELECT `ObligationID` FROM `Obligations` WHERE `ClubID` = ? AND `Kind` = ? AND `Status` = 'open' LIMIT 1", [club, kind]))[0]['ObligationID']);
        const decide = async (who: string, oid: number, status: string, reason = '', note = ''): Promise<number> =>
            (await call('CALL `ClubObligationDecide`(?, ?, ?, ?, ?, ?)', [u[who], oid, status, reason, note, null])).exit;
        const ban = await id('ban_step');
        const med = await id('medical_expired');
        const data = await id('member_data');
        expect(await decide('sec', ban, 'done', 'on_paper')).toBe(117992);
        expect(await decide('treas', med, 'done', 'on_paper')).toBe(117992);
        expect(await decide('coach', data, 'done')).toBe(117992);
        expect(await decide('outsider', data, 'done')).toBe(117992);
        expect(await decide('pres', 999999999, 'done')).toBe(117992);
        expect(await decide('pres', data, 'open')).toBe(117994);
        expect(await decide('pres', data, 'done', 'because')).toBe(117994);
        expect(await decide('pres', ban, 'done', 'on_paper', 'u ladici')).toBe(117993);
        expect(await decide('sec', med, 'dismissed', '')).toBe(117993);
        expect(await decide('pres', data, 'dismissed', '', '   ')).toBe(117995);
        // nothing changed by a refusal
        expect((await rows("SELECT COUNT(*) AS n FROM `Obligations` WHERE `ObligationID` IN (?, ?, ?) AND `Status` = 'open'", [ban, med, data]))[0]['n']).toBe(3);
    });
});
