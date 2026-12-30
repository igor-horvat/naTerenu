import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { AGE_CODES, ageRule, reportNumbers } from './volunteerRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * VOLUNTEERS ON THE REAL DATABASE (task 83; PLAN §4.28; Zakon o volonterstvu NN 58/07, 22/13, 84/21; Pravilnik NN 109/2021):
 * on a throw-away club -- the board's actions (who may, the educational action's rules), the sign-ups (a member, a parent for a
 * child, a helper never, an adult with no record), THE AGE RULE (no consent, the parent's consent in the app, under 15 only the
 * educational kind inside 06-23) and VolunteerAgeCheck against its twin ageRule on random cases, WORK WITH CHILDREN needing a
 * clear check (and a ban taking the person off), the contract's scan, the hours (the leader enters, the volunteer or the parent
 * confirms, a dispute, paper), a cost paid back through Blagajna, the confirmation asked and issued, the yearly report's numbers
 * against reportNumbers, the reminders from 1 March, the member's own page, the export of a person and of the club.
 *
 *   npx jest volunteers.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo; VOLUNTEERS_DB_SEED=n repeats
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

const SEED = Number(process.env.VOLUNTEERS_DB_SEED ?? Date.now() % 100000);
const rand = (() => { let s = SEED || 1; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; })();
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
const addDays = (day: string, n: number): string => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

describeWithMysql(`volunteers: actions, the age rule, hours, costs, confirmations, the report (the real database; seed ${String(SEED)})`, () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0; let group = 0; let today = '';
    const u: Record<string, number> = {};
    const m: Record<string, number> = {};
    const a: Record<string, number> = {};
    const s: Record<string, number> = {};
    const v: Record<string, number> = {};
    const h: Record<string, number> = {};

    const call = async (sql: string, params: unknown[]): Promise<Sets> => {
        const [res] = await conn.query<RowDataPacket[][]>(sql, params);
        const out = { exit: -1 } as Sets;
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Row;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const name = typeof first['_set'] === 'string' ? first['_set'] : '';
            if (name) out[name] = rs as Row[];
        }
        if (out.exit === 117010) {
            const [log] = await conn.query<RowDataPacket[]>('SELECT `Log` FROM `Log4Procedures` ORDER BY 1 DESC LIMIT 3');
            throw new Error(`117010 from ${sql}: ${JSON.stringify(log)}`);
        }
        return out;
    };
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const one = async (sql: string, p: unknown[] = []): Promise<Row> => (await rows(sql, p))[0] ?? {};

    interface ActionIn { title: string; from: string; to: string; start?: string | null; end?: string | null; leader?: number; longTerm?: number; children?: number;
        abroad?: number; region?: string; accompanied?: number; risk?: number; edu?: number; basis?: string; service?: string }
    const actionSave = (user: number, actionID: number, x: ActionIn) => call('CALL `ClubVolunteerActionSave`(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
        user, clubID, actionID, x.title, 'Opis akcije', 'Dobra volja', 'Igralište', x.from, x.start ?? null, x.to, x.end ?? null, 4, x.leader ?? 0,
        x.longTerm ?? 0, x.children ?? 0, x.abroad ?? 0, x.region ?? '', x.accompanied ?? 0, x.risk ?? 0, x.edu ?? 0, x.basis ?? '', x.service ?? 'physical']);
    const signUp = (user: number, action: number, member: number, birth: string | null = null, sex: string | null = null, wants = 0) =>
        call('CALL `VolunteerSignUp`(?, ?, ?, ?, ?, ?, ?)', [user, action, member, birth, sex, 0, wants]);
    const decide = (user: number, signup: number, decision: string, note = '') => call('CALL `ClubVolunteerDecide`(?, ?, 0, 0, ?, ?)', [user, signup, decision, note]);
    const hours = (user: number, hoursID: number, signup: number, day: string, from: string, to: string) =>
        call('CALL `VolunteerHoursSave`(?, ?, ?, ?, ?, ?)', [user, hoursID, signup, day, from, to]);
    const answer = (user: number, hoursID: number, ans: string, reason = '') => call('CALL `VolunteerHoursConfirm`(?, ?, ?, ?)', [user, hoursID, ans, reason]);
    const consent = (user: number, member: number, given: number) => call('CALL `MemberConsentSet`(?, ?, ?, ?, ?, ?)',
        [user, member, JSON.stringify([{ Purpose: 'volunteering', Given: given, Version: '2026-12-27' }]), 'spec', 'app', 'hr']);

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, dateStrings: true, multipleStatements: false, charset: 'utf8mb4' });
        today = String((await one("SELECT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')) AS d"))['d']);
        const stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`, `PlanID`) VALUES (?, ?, ?, ?, ?, 2)',
            [stamp.slice(-11).padStart(11, '7'), `Volonteri spec ${stamp}`, `Vol spec ${stamp}`, `vol-spec-${stamp}`, 'active']);
        const season = await ins("INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, '2026/27', '2026-08-01', '2027-07-31', 1)", [clubID]);
        const section = await ins("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'ostalo'), 'Spec')", [clubID]);
        group = await ins("INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, 'U11')", [clubID, season, section]);
        for (const [k, n] of [['pres', 'Petra'], ['sec', 'Sanja'], ['treas', 'Tomo'], ['coach', 'Toni'], ['mama', 'Marta'], ['baka', 'Baka'], ['ana', 'Ana'], ['stranger', 'Stranac']] as const) {
            u[k] = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`, `LangID`, `Activity`) VALUES (?, ?, 'Volonter', 5, 1)", [`vol-${k}-${stamp}@example.com`, n]);
        }
        for (const [k, role] of [['pres', 'president'], ['sec', 'secretary'], ['treas', 'treasurer'], ['coach', 'coach']] as const) {
            await ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, ?)', [clubID, u[k], role, '2026-01-01']);
        }
        let no = 0;
        const member = async (key: string, name: string, birth: string, person: number, sex: string): Promise<void> => {
            no++;
            m[key] = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `PersonID`, `BirthDate`, `Sex`, `JoinedDate`) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [clubID, no, name, 'Horvat', person, birth, sex, '2026-09-01']);
            await ins('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, ?)', [m[key], group, '2026-09-01']);
        };
        const child = async (name: string, birth: string): Promise<number> => {
            const p = await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (NULL, ?, ?, ?)', [name, 'Horvat', birth]);
            await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full'), (?, ?, 'grandmother', 'helper')",
                [p, u.mama, p, u.baka]);
            return p;
        };
        // Luka is 11 (under 15: only the educational kind), Mia 16 (15-17: the parent's written consent), Ana 31 (her own record)
        const y = Number(today.slice(0, 4));
        await member('luka', 'Luka', `${String(y - 11)}-05-05`, await child('Luka', `${String(y - 11)}-05-05`), 'm');
        await member('mia', 'Mia', `${String(y - 16)}-02-02`, await child('Mia', `${String(y - 16)}-02-02`), 'f');
        const anaPerson = await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (?, ?, ?, ?)', [u.ana, 'Ana', 'Volonter', `${String(y - 31)}-03-03`]);
        await member('ana', 'Ana', `${String(y - 31)}-03-03`, anaPerson, 'f');
    });
    afterAll(async () => { await conn?.end(); await mysqlServer?.stop(); });

    it('the board makes actions: the president and the secretary write, the treasurer and a stranger do not; the educational kind needs its basis and 06-23', async () => {
        expect((await actionSave(u.treas, 0, { title: 'Uređenje igrališta', from: addDays(today, -10), to: addDays(today, 5) })).exit).toBe(118301);
        expect((await actionSave(u.stranger, 0, { title: 'Uređenje igrališta', from: addDays(today, -10), to: addDays(today, 5) })).exit).toBe(117001);
        expect((await actionSave(u.pres, 0, { title: 'Ur', from: addDays(today, -10), to: addDays(today, 5) })).exit).toBe(118306);
        expect((await actionSave(u.pres, 0, { title: 'Uređenje', from: addDays(today, 5), to: addDays(today, -10) })).exit).toBe(118306);
        expect((await actionSave(u.pres, 0, { title: 'Uređenje', from: addDays(today, -10), to: addDays(today, 5), leader: u.stranger })).exit).toBe(118317);
        let r = await actionSave(u.pres, 0, { title: 'Uređenje igrališta', from: addDays(today, -10), to: addDays(today, 5), start: '09:00', end: '17:00', leader: u.coach });
        expect(r.exit).toBe(0); a.field = Number(r['action'][0]['ActionID']);
        // under 15: the educational kind with its programme and its daily times inside 06:00-23:00 (čl. 13)
        expect((await actionSave(u.sec, 0, { title: 'Odgoj: pomoć na turniru', from: addDays(today, -5), to: today, edu: 1, start: '10:00', end: '12:00' })).exit).toBe(118316);
        expect((await actionSave(u.sec, 0, { title: 'Odgoj: pomoć na turniru', from: addDays(today, -5), to: today, edu: 1, basis: 'Školski program volontiranja', start: '22:00', end: '23:30' })).exit).toBe(118315);
        r = await actionSave(u.sec, 0, { title: 'Odgoj: pomoć na turniru', from: addDays(today, -5), to: today, edu: 1, basis: 'Školski program volontiranja', start: '06:00', end: '23:00', leader: u.coach, service: 'social' });
        expect(r.exit).toBe(0); a.edu = Number(r['action'][0]['ActionID']);
        r = await actionSave(u.pres, 0, { title: 'Pomoć trenerima U9', from: today, to: addDays(today, 90), children: 1, longTerm: 1 });
        expect(r.exit).toBe(0); a.kids = Number(r['action'][0]['ActionID']);
        r = await actionSave(u.pres, 0, { title: 'Turnir u Grazu', from: addDays(today, 20), to: addDays(today, 22), abroad: 1, region: 'eu', risk: 1 });
        expect(r.exit).toBe(0); a.abroad = Number(r['action'][0]['ActionID']);
        // a change of another club's action is "not found"
        expect((await call('CALL `ClubVolunteerActionSave`(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [u.pres, clubID, 999999, 'Tuđa akcija', '', '', '',
            today, null, today, null, 0, 0, 0, 0, 0, '', 0, 0, 0, '', 'other'])).exit).toBe(118302);
        const list = await call('CALL `ClubVolunteersGet`(?, ?, ?)', [u.treas, clubID, Number(today.slice(0, 4))]);
        expect(list.exit).toBe(0);
        expect(list['my'][0]).toMatchObject({ Board: 0, Money: 1 });
        expect(list['actions'].map((x) => x['Title'])).toEqual(expect.arrayContaining(['Uređenje igrališta', 'Pomoć trenerima U9']));
        expect((await call('CALL `ClubVolunteersGet`(?, ?, ?)', [u.coach, clubID, 2026])).exit).toBe(118301);
    });

    it('THE AGE RULE at sign-up: a helper never, a minor only with the parent\'s written consent, under 15 only the educational kind', async () => {
        expect((await signUp(u.baka, a.edu, m.luka)).exit).toBe(118305);
        expect((await signUp(u.stranger, a.edu, m.luka)).exit).toBe(118302);
        expect((await signUp(u.mama, a.edu, m.luka)).exit).toBe(AGE_CODES.noConsent);
        // the consent is for a minor with a birth date only (118309), and only a full guardian signs it
        expect((await consent(u.ana, m.ana, 1)).exit).toBe(118309);
        expect((await consent(u.mama, m.luka, 1)).exit).toBe(0);
        expect((await consent(u.mama, m.mia, 1)).exit).toBe(0);
        expect((await signUp(u.mama, a.field, m.luka)).exit).toBe(AGE_CODES.notEducational);
        expect((await signUp(u.mama, a.abroad, m.mia)).exit).toBe(AGE_CODES.risk);
        let r = await signUp(u.mama, a.edu, m.luka);
        expect(r.exit).toBe(0); s.luka = Number(r['signup'][0]['SignupID']); v.luka = Number(r['signup'][0]['VolunteerID']);
        expect(r['alerts'].map((x) => Number(x['UserID']))).toEqual(expect.arrayContaining([u.coach, u.sec]));
        expect((await signUp(u.mama, a.edu, m.luka)).exit).toBe(118319);
        r = await signUp(u.mama, a.field, m.mia);
        expect(r.exit).toBe(0); s.mia = Number(r['signup'][0]['SignupID']); v.mia = Number(r['signup'][0]['VolunteerID']);
        r = await signUp(u.ana, a.field, 0, null, null, 1);
        expect(r.exit).toBe(0); s.ana = Number(r['signup'][0]['SignupID']); v.ana = Number(r['signup'][0]['VolunteerID']);
        // an adult with no member record of the club (a parent) signs up as herself: the birth date is asked
        expect((await signUp(u.mama, a.kids, 0, '2999-01-01', 'f')).exit).toBe(118339);
        r = await signUp(u.mama, a.kids, 0, '1985-04-04', 'f');
        expect(r.exit).toBe(0); s.mama = Number(r['signup'][0]['SignupID']); v.mama = Number(r['signup'][0]['VolunteerID']);
        expect(await one('SELECT `Kind`, `UserID`, `MemberID` FROM `Volunteers` WHERE `VolunteerID` = ?', [v.mama])).toEqual({ Kind: 'adult', UserID: u.mama, MemberID: null });
        // the consent withdrawn: the child can no longer be accepted
        expect((await consent(u.mama, m.mia, 0)).exit).toBe(0);
        expect((await decide(u.pres, s.mia, 'accept')).exit).toBe(AGE_CODES.noConsent);
        expect((await consent(u.mama, m.mia, 1)).exit).toBe(0);
    });

    it('VolunteerAgeCheck = ageRule on random people and actions (the one rule in SQL and its twin)', async () => {
        const y = Number(today.slice(0, 4));
        for (let i = 0; i < 60; i++) {
            const age = pick([null, 9, 13, 14, 15, 16, 17, 18, 30]);
            const x = { risk: pick([0, 1]), edu: pick([0, 1]), abroad: pick([0, 1]), accompanied: pick([0, 1]), times: pick([[null, null], ['06:00', '23:00'], ['05:30', '08:00'], ['20:00', '23:30'], ['10:00', '12:00']] as const) };
            const paper = pick([0, 1]);
            const actionID = await ins('INSERT INTO `VolunteerActions` (`ClubID`, `Title`, `StartsOn`, `StartTime`, `EndsOn`, `EndTime`, `Abroad`, `AbroadRegion`, `MinorsAccompanied`, `HigherRisk`, `Educational`, `EduBasis`, `Service`, `Status`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [clubID, `Slučaj ${String(i)}`, addDays(today, 30), x.times[0], addDays(today, 30), x.times[1], x.abroad, x.abroad ? 'eu' : '', x.accompanied, x.risk, x.edu, x.edu ? 'Program' : '', 'other', 'open']);
            // the birth date so that the age on the action's first day is `age`: a day before the action's day, `age` years back
            const first = addDays(today, 30);
            const md = first.slice(5) === '02-29' ? '02-28' : first.slice(5);
            const birth = age === null ? null : addDays(`${String(Number(first.slice(0, 4)) - age)}-${md}`, -1);
            const vol = await ins("INSERT INTO `Volunteers` (`ClubID`, `Kind`, `Name`, `Surname`, `BirthDate`, `Sex`, `PaperConsentOn`) VALUES (?, 'outside', 'Netko', ?, ?, '', ?)",
                [clubID, `Slučaj ${String(i)}`, birth, paper ? today : null]);
            await conn.query('CALL `VolunteerAgeCheck`(?, ?, @code, @age)', [vol, actionID]);
            const got = await one('SELECT @code AS c, @age AS a');
            const want = ageRule({ age, consent: paper === 1, higherRisk: x.risk === 1, educational: x.edu === 1, abroad: x.abroad === 1, accompanied: x.accompanied === 1,
                startTime: x.times[0], endTime: x.times[1] });
            expect({ i, age, x, paper, code: Number(got['c']), sqlAge: got['a'] === null ? null : Number(got['a']) }).toEqual({ i, age, x, paper, code: want, sqlAge: age });
            await conn.query('DELETE FROM `Volunteers` WHERE `VolunteerID` = ?', [vol]);
            await conn.query('DELETE FROM `VolunteerActions` WHERE `ActionID` = ?', [actionID]);
        }
        expect(y).toBeGreaterThan(2020);
    });

    it('the board decides; WORK WITH CHILDREN needs a clear, current check, and a ban takes the person off', async () => {
        // the board or the action's leader decides (PLAN §4.28 step 2); the treasurer reads only
        expect((await decide(u.treas, s.ana, 'accept')).exit).toBe(118301);
        expect((await decide(u.coach, s.ana, 'accept')).exit).toBe(0);
        for (const id of [s.mia, s.luka]) expect((await decide(u.sec, id, 'accept')).exit).toBe(0);
        expect((await decide(u.pres, s.mama, 'accept')).exit).toBe(118307);
        await ins("INSERT INTO `BackgroundChecks` (`ClubID`, `UserID`, `PersonName`, `IssuedOn`, `Clear`, `NextCheckOn`, `EnteredRole`, `EnteredByName`) VALUES (?, ?, 'Marta Volonter', ?, 1, ?, 'president', 'Petra')",
            [clubID, u.mama, addDays(today, -30), addDays(today, 300)]);
        const r = await decide(u.pres, s.mama, 'accept');
        expect(r.exit).toBe(0);
        expect(r['alerts'].map((x) => Number(x['UserID']))).toContain(u.mama);
        // the criminal-record list now names her as a volunteer with children (BackgroundStatusFill's step 2b)
        await conn.query('CALL `BackgroundStatusFill`(?, ?)', [clubID, today]);
        expect((await rows('SELECT `Why` FROM `tmpBgStatus` WHERE `UserID` = ?', [u.mama])).map((x) => x['Why'])).toContain('volunteer');
        // a ban takes her off every action with children (ChildWorkBanCreate calls it in the same call)
        await conn.query('CALL `VolunteerBanEnforce`(?, ?, @n)', [clubID, u.mama]);
        expect(Number((await one('SELECT @n AS n'))['n'])).toBe(1);
        expect((await one('SELECT `Status` FROM `VolunteerSignups` WHERE `SignupID` = ?', [s.mama]))['Status']).toBe('removed');
        // a person from outside on an action with children: no account to keep a check on
        const out = await call('CALL `ClubVolunteerAdd`(?, ?, 0, 0, ?, ?, ?, ?, 0)', [u.sec, clubID, 'Vanjski', 'Pomagač', '1980-01-01', 'm']);
        expect(out.exit).toBe(0); v.outside = Number(out['volunteer'][0]['VolunteerID']);
        expect((await call('CALL `ClubVolunteerDecide`(?, 0, ?, ?, ?, ?)', [u.pres, a.kids, v.outside, 'accept', ''])).exit).toBe(118308);
        expect((await call('CALL `ClubVolunteerAdd`(?, ?, 0, 0, ?, ?, NULL, ?, 0)', [u.sec, clubID, 'Bez', 'Datuma', 'm'])).exit).toBe(118334);
    });

    it('the contract: the reasons it is required, the PDF\'s data, the signed scan kept with the sign-up', async () => {
        const c = await call('CALL `VolunteerContractGet`(?, ?)', [u.ana, s.ana]);
        expect(c.exit).toBe(0);
        expect(String(c['signup'][0]['Reasons'])).toContain('asked');
        expect(c['volunteer'][0]).toMatchObject({ Name: 'Ana' });
        expect((await call('CALL `VolunteerContractGet`(?, ?)', [u.stranger, s.ana])).exit).toBe(118321);
        // Mia's contract: a parent reads it (the representative's consent block)
        expect((await call('CALL `VolunteerContractGet`(?, ?)', [u.mama, s.mia])).exit).toBe(0);
        expect((await call('CALL `VolunteerContractGet`(?, ?)', [u.baka, s.mia])).exit).toBe(118321);
        const save = (key: string, day: string) => call('CALL `ClubVolunteerContractSave`(?, ?, ?, ?, ?, ?, ?, ?)', [u.pres, s.ana, key, 'ugovor.pdf', 'application/pdf', 2048, 'a'.repeat(64), day]);
        expect((await save('contracts/x.pdf', today)).exit).toBe(118336);
        expect((await save(`volunteer-contracts/${String(clubID)}/a.pdf`, addDays(today, 3))).exit).toBe(118336);
        expect((await save(`volunteer-contracts/${String(clubID)}/a.pdf`, today)).exit).toBe(0);
        const again = await save(`volunteer-contracts/${String(clubID)}/b.pdf`, today);
        expect(again.exit).toBe(0);
        expect(again['contract'][0]['OldKey']).toBe(`volunteer-contracts/${String(clubID)}/a.pdf`);
        expect((await one('SELECT `ContractS3Key`, `ContractSignedOn` FROM `VolunteerSignups` WHERE `SignupID` = ?', [s.ana]))).toEqual({ ContractS3Key: `volunteer-contracts/${String(clubID)}/b.pdf`, ContractSignedOn: today });
        expect((await rows("SELECT 1 FROM (SELECT 1) z WHERE EXISTS (SELECT 1 FROM `VolunteerSignups` WHERE `ContractS3Key` LIKE 'volunteer-contracts/%')")).length).toBe(1);
    });

    it('HOURS: the leader enters (the rules, an overlap, under 15 inside 06-23), the volunteer or the parent confirms, a dispute, paper', async () => {
        const day = addDays(today, -3);
        expect((await hours(u.stranger, 0, s.ana, day, '09:00', '12:00')).exit).toBe(118321);
        expect((await hours(u.coach, 0, s.ana, addDays(today, 1), '09:00', '12:00')).exit).toBe(118322);
        expect((await hours(u.coach, 0, s.ana, day, '09:00', '09:10')).exit).toBe(118322);
        let r = await hours(u.coach, 0, s.ana, day, '09:00', '12:00');
        expect(r.exit).toBe(0); h.ana = Number(r['hours'][0]['HoursID']);
        expect(Number(r['week'][0]['Minutes'])).toBe(180);
        expect(r['alerts'].map((x) => Number(x['UserID']))).toContain(u.ana);
        expect((await hours(u.coach, 0, s.ana, day, '11:00', '13:00')).exit).toBe(118323);
        expect((await hours(u.coach, 0, s.luka, addDays(today, -1), '05:00', '07:00')).exit).toBe(118315);
        r = await hours(u.coach, 0, s.luka, addDays(today, -1), '10:00', '12:30');
        expect(r.exit).toBe(0); h.luka = Number(r['hours'][0]['HoursID']);
        r = await hours(u.pres, 0, s.mia, day, '14:00', '16:00');
        expect(r.exit).toBe(0); h.mia = Number(r['hours'][0]['HoursID']);
        // only an accepted sign-up gets hours (Mama's was taken off)
        expect((await hours(u.pres, 0, s.mama, today, '10:00', '11:00')).exit).toBe(118324);
        // the volunteer confirms; the parent for a child; a helper never; a stranger never
        expect((await answer(u.coach, h.ana, 'confirm')).exit).toBe(118326);
        expect((await answer(u.ana, h.ana, 'confirm')).exit).toBe(0);
        expect((await answer(u.ana, h.ana, 'confirm')).exit).toBe(118327);
        expect((await hours(u.coach, h.ana, 0, day, '09:00', '13:00')).exit).toBe(118325);
        expect((await call('CALL `VolunteerHoursDelete`(?, ?)', [u.coach, h.ana])).exit).toBe(118325);
        expect((await answer(u.baka, h.luka, 'confirm')).exit).toBe(118326);
        expect((await answer(u.mama, h.luka, 'confirm')).exit).toBe(0);
        expect((await answer(u.mama, h.mia, 'dispute', 'ne')).exit).toBe(118328);
        r = await answer(u.mama, h.mia, 'dispute', 'Bila je samo sat vremena');
        expect(r.exit).toBe(0);
        expect(r['alerts'].map((x) => Number(x['UserID']))).toContain(u.pres);
        // the leader corrects the disputed entry (asked again), then the board takes the paper list's signature
        r = await hours(u.pres, h.mia, 0, day, '14:00', '15:00');
        expect(r.exit).toBe(0);
        expect((await one('SELECT `Status`, `Minutes` FROM `VolunteerHours` WHERE `HoursID` = ?', [h.mia]))).toEqual({ Status: 'entered', Minutes: 60 });
        expect((await call('CALL `ClubVolunteerHoursPaper`(?, ?)', [u.coach, h.mia])).exit).toBe(118301);
        expect((await call('CALL `ClubVolunteerHoursPaper`(?, ?)', [u.sec, h.mia])).exit).toBe(0);
        expect((await one('SELECT `Status`, `ConfirmedHow` FROM `VolunteerHours` WHERE `HoursID` = ?', [h.mia]))).toEqual({ Status: 'confirmed', ConfirmedHow: 'paper' });
        // an entry not confirmed yet may go
        r = await hours(u.coach, 0, s.ana, addDays(today, -2), '09:00', '10:00');
        expect(r.exit).toBe(0);
        expect((await call('CALL `VolunteerHoursDelete`(?, ?)', [u.coach, Number(r['hours'][0]['HoursID'])])).exit).toBe(0);
    });

    it('A COST PAID BACK through Blagajna (never a reward): an isplatnica of the type `volunteer`, the volunteer as the partner', async () => {
        const add = (user: number, kind: string, cents: number, doc = 'R-17') => call('CALL `ClubVolunteerCostAdd`(?, ?, ?, ?, ?, ?, ?, ?)', [user, v.ana, a.field, kind, cents, addDays(today, -3), doc, '']);
        expect((await add(u.sec, 'travel', 1500)).exit).toBe(117002);
        expect((await add(u.treas, 'reward', 1500)).exit).toBe(118329);
        expect((await add(u.treas, 'travel', 0)).exit).toBe(118329);
        expect((await add(u.treas, 'travel', 1500, '')).exit).toBe(118329);
        const r = await add(u.treas, 'travel', 1500);
        expect(r.exit).toBe(0);
        const entry = await one('SELECT `Kind`, `Type`, `AmountCents`, `PartnerName`, `DocumentNo`, `CashDocKind` FROM `TreasuryEntries` WHERE `EntryID` = ?', [r['cost'][0]['EntryID']]);
        expect(entry).toMatchObject({ Kind: 'out', Type: 'volunteer', AmountCents: 1500, DocumentNo: 'R-17', CashDocKind: 'isplatnica' });
        expect(String(entry['PartnerName'])).toContain('Ana');
        // the same entry cannot be linked again
        expect((await call('CALL `ClubVolunteerCostLink`(?, ?, ?, ?, ?, ?)', [u.treas, r['cost'][0]['EntryID'], v.ana, 0, 'food', ''])).exit).toBe(118330);
        await add(u.pres, 'food', 800, 'R-18');
    });

    it('THE CONFIRMATION (čl. 34): asked by the volunteer, issued by the board with the hours as they were, read by the volunteer only', async () => {
        expect((await call('CALL `VolunteerConfirmationAsk`(?, ?, NULL, NULL)', [u.stranger, v.ana])).exit).toBe(118326);
        expect((await call('CALL `VolunteerConfirmationAsk`(?, ?, ?, ?)', [u.ana, v.ana, today, addDays(today, -5)])).exit).toBe(118331);
        let r = await call('CALL `VolunteerConfirmationAsk`(?, ?, NULL, NULL)', [u.ana, v.ana]);
        expect(r.exit).toBe(0);
        const conf = Number(r['confirmation'][0]['ConfirmationID']);
        expect(r['alerts'].map((x) => Number(x['UserID']))).toContain(u.sec);
        expect((await call('CALL `VolunteerConfirmationAsk`(?, ?, NULL, NULL)', [u.ana, v.ana])).exit).toBe(118332);
        expect((await call('CALL `VolunteerConfirmationGet`(?, ?)', [u.ana, conf])).exit).toBe(118335);
        expect((await call('CALL `ClubVolunteerConfirmationIssue`(?, ?, 0, NULL, NULL, ?)', [u.treas, conf, ''])).exit).toBe(118301);
        r = await call('CALL `ClubVolunteerConfirmationIssue`(?, ?, 0, NULL, NULL, ?)', [u.sec, conf, 'Zaštita na radu']);
        expect(r.exit).toBe(0);
        expect(Number(r['confirmation'][0]['Minutes'])).toBe(180);
        expect((await call('CALL `ClubVolunteerConfirmationIssue`(?, ?, 0, NULL, NULL, ?)', [u.sec, conf, ''])).exit).toBe(118341);
        const g = await call('CALL `VolunteerConfirmationGet`(?, ?)', [u.ana, conf]);
        expect(g.exit).toBe(0);
        expect(String(g['confirmation'][0]['Actions'])).toContain('Uređenje igrališta');
        expect(g['confirmation'][0]).toMatchObject({ SignerName: expect.stringContaining('Petra'), Training: 'Zaštita na radu' });
        expect((await call('CALL `VolunteerConfirmationGet`(?, ?)', [u.stranger, conf])).exit).toBe(118335);
        // the outside person has no confirmed hours: nothing to confirm
        expect((await call('CALL `ClubVolunteerConfirmationIssue`(?, 0, ?, NULL, NULL, ?)', [u.sec, v.outside, ''])).exit).toBe(118333);
    });

    it('THE YEARLY REPORT (Pravilnik NN 109/2021): the numbers = reportNumbers over the people the proc counted; the board reads it, a coach not', async () => {
        const year = Number(addDays(today, -3).slice(0, 4));
        expect((await call('CALL `ClubVolunteerReportGet`(?, ?, ?)', [u.coach, clubID, year])).exit).toBe(118301);
        expect((await call('CALL `ClubVolunteerReportGet`(?, ?, ?)', [u.sec, clubID, 2020])).exit).toBe(118337);
        const r = await call('CALL `ClubVolunteerReportGet`(?, ?, ?)', [u.treas, clubID, year]);
        expect(r.exit).toBe(0);
        const people = r['people'];
        const luka = people.find((x) => Number(x['VolunteerID']) === v.luka);
        const sameYear = Number(addDays(today, -1).slice(0, 4)) === year;
        // Ana 3 h and Mia 1 h on the field; Luka 2 h 30 on the educational action (a day later: the same year unless the year turned)
        expect(people.find((x) => Number(x['VolunteerID']) === v.ana)).toMatchObject({ Sex: 'f', Minutes: 180 });
        expect(people.find((x) => Number(x['VolunteerID']) === v.mia)).toMatchObject({ Sex: 'f', Minutes: 60 });
        if (sameYear) expect(luka).toMatchObject({ Sex: 'm', Minutes: 150 });
        const n = reportNumbers(people.map((p) => ({ VolunteerID: Number(p['VolunteerID']), Sex: typeof p['Sex'] === 'string' ? p['Sex'] : '', Age: p['Age'] === null ? null : Number(p['Age']),
            ForeignCitizen: Number(p['ForeignCitizen']), LongTerm: Number(p['LongTerm']), Regions: typeof p['Regions'] === 'string' ? p['Regions'] : '', Services: typeof p['Services'] === 'string' ? p['Services'] : '', Minutes: Number(p['Minutes']) })),
        r['costs'].map((c) => ({ Kind: String(c['Kind']), Cents: Number(c['Cents']) })),
        { Programs: Number(r['numbers'][0]['Programs']), Coordinators: Number(r['numbers'][0]['Coordinators']), Confirmations: Number(r['numbers'][0]['Confirmations']) });
        expect(n.people).toBe(sameYear ? 3 : 2);
        expect(n.women).toBe(2);
        expect(n.ages['15-17']).toBe(1);
        expect(n.ages['31-45']).toBe(1);
        expect(n.minutes).toBe(sameYear ? 390 : 240);
        expect(n.costs.travel).toBe(1500);
        expect(n.costs.food).toBe(800);
        expect(n.costs.total).toBe(2300);
        expect(n.confirmations).toBe(1);
        expect(n.services.physical).toBeGreaterThanOrEqual(2);
        // 31 March of the next year, moved to the next working day when it is not one (HrWorkdayShift)
        expect(String(r['club'][0]['DueOn'])).toMatch(new RegExp(`^${String(year + 1)}-(03-31|04-0[1-4])$`));
    });

    it('THE REMINDERS: from 1 March to the secretary once, the last week again unless the obligation is done; nothing before 1 March', async () => {
        const year = Number(addDays(today, -3).slice(0, 4));
        const run = async (day: string) => {
            const r = await call('CALL `VolunteerRemindersRun`(?, ?)', [day, clubID]);
            expect(r.exit).toBe(0);
            return { first: Number(r['summary'][0]['First']), last: Number(r['summary'][0]['Last']), to: (r['alerts'] ?? []).map((x) => Number(x['UserID'])) };
        };
        expect(await run(`${String(year + 1)}-02-27`)).toEqual({ first: 0, last: 0, to: [] });
        expect(await run(`${String(year + 1)}-03-01`)).toEqual({ first: 1, last: 0, to: [u.sec] });
        expect(await run(`${String(year + 1)}-03-02`)).toEqual({ first: 0, last: 0, to: [] });
        expect(await run(`${String(year + 1)}-03-27`)).toEqual({ first: 0, last: 1, to: [u.sec] });
        expect(await run(`${String(year + 1)}-03-28`)).toEqual({ first: 0, last: 0, to: [] });
        expect(Number((await one("SELECT COUNT(*) AS n FROM `Notifications` WHERE `Type` = 'volunteer_report' AND `RefID` = ?", [clubID]))['n'])).toBe(2);
    });

    it('the member\'s side: my people (a child with the consent, myself), my sign-ups and hours; the leader\'s action; a withdrawal', async () => {
        const mine = await call('CALL `VolunteeringMine`(?)', [u.mama]);
        expect(mine.exit).toBe(0);
        const people = mine['people'].filter((p) => Number(p['ClubID']) === clubID);
        expect(people.map((p) => Number(p['MemberID'])).sort((x, y) => x - y)).toEqual([0, m.luka, m.mia].sort((x, y) => x - y));
        expect(people.find((p) => Number(p['MemberID']) === m.mia)).toMatchObject({ Level: 'full', Consent: 1 });
        expect(mine['signups'].map((x) => Number(x['SignupID']))).toEqual(expect.arrayContaining([s.luka, s.mia, s.mama]));
        expect(mine['hours'].map((x) => Number(x['HoursID']))).toEqual(expect.arrayContaining([h.luka, h.mia]));
        // a helper sees no child to sign up
        const baka = await call('CALL `VolunteeringMine`(?)', [u.baka]);
        expect((baka['people'] ?? []).filter((p) => Number(p['ClubID']) === clubID && Number(p['MemberID']) > 0)).toEqual([]);
        // the leader sees the volunteers and the hours of the action; a stranger nothing
        const lead = await call('CALL `VolunteerActionMine`(?, ?)', [u.coach, a.field]);
        expect(lead.exit).toBe(0);
        expect(lead['volunteers'].map((x) => Number(x['SignupID']))).toEqual(expect.arrayContaining([s.ana, s.mia]));
        expect((await call('CALL `VolunteerActionMine`(?, ?)', [u.stranger, a.field])).exit).toBe(118302);
        // Ana signs up for the action with children and withdraws (twice = 118320)
        const r = await signUp(u.ana, a.kids, 0);
        expect(r.exit).toBe(0);
        const sid = Number(r['signup'][0]['SignupID']);
        expect((await call('CALL `VolunteerWithdraw`(?, ?)', [u.mama, sid])).exit).toBe(118321);
        expect((await call('CALL `VolunteerWithdraw`(?, ?)', [u.ana, sid])).exit).toBe(0);
        expect((await call('CALL `VolunteerWithdraw`(?, ?)', [u.ana, sid])).exit).toBe(118320);
    });

    it('an action cancelled tells who was on it, and the sign-ups follow; a cancelled one stays so', async () => {
        expect((await call('CALL `ClubVolunteerActionStatus`(?, ?, ?, ?)', [u.pres, a.abroad, 'cancelled', 'x'])).exit).toBe(118338);
        const r2 = await signUp(u.ana, a.abroad, 0);
        expect(r2.exit).toBe(0);
        const r = await call('CALL `ClubVolunteerActionStatus`(?, ?, ?, ?)', [u.pres, a.abroad, 'cancelled', 'Nema prijevoza']);
        expect(r.exit).toBe(0);
        expect(r['alerts'].map((x) => Number(x['UserID']))).toContain(u.ana);
        expect((await one('SELECT `Status` FROM `VolunteerSignups` WHERE `SignupID` = ?', [r2['signup'][0]['SignupID']]))['Status']).toBe('cancelled');
        expect((await call('CALL `ClubVolunteerActionStatus`(?, ?, ?, ?)', [u.pres, a.abroad, 'open', ''])).exit).toBe(118304);
        expect((await signUp(u.ana, a.abroad, 0)).exit).toBe(118304);
    });

    it('THE EXPORTS: the person\'s own sets (and a child\'s for the parent), the club\'s ZIP sets, the S3 key referenced', async () => {
        const [res] = await conn.query<RowDataPacket[][]>('CALL `UserDataExportGet`(?, 0)', [u.mama]);
        const sets = new Map<string, Row[]>();
        for (const rs of res as unknown[]) if (Array.isArray(rs) && rs.length && typeof (rs[0] as Row)['_set'] === 'string') sets.set(String((rs[0] as Row)['_set']), rs as Row[]);
        expect((sets.get('volunteerRowsOfYou') ?? []).map((x) => x['Whose']).sort()).toEqual(['your_child', 'your_child', 'yours']);
        expect((sets.get('volunteerHoursOfYou') ?? []).length).toBeGreaterThanOrEqual(2);
        expect((sets.get('volunteersKeptByYou') ?? []).map((x) => x['What'])).toEqual(expect.arrayContaining(['signup_made', 'hours_confirmed']));
        const [ana] = await conn.query<RowDataPacket[][]>('CALL `UserDataExportGet`(?, 0)', [u.ana]);
        const anaSets = new Map<string, Row[]>();
        for (const rs of ana as unknown[]) if (Array.isArray(rs) && rs.length && typeof (rs[0] as Row)['_set'] === 'string') anaSets.set(String((rs[0] as Row)['_set']), rs as Row[]);
        expect((anaSets.get('volunteerCostsOfYou') ?? []).map((x) => Number(x['Cents'])).sort((x, y) => x - y)).toEqual([800, 1500]);
        expect((anaSets.get('volunteerConfirmationsOfYou') ?? [])[0]).toMatchObject({ Status: 'issued', Minutes: 180 });
        // the S3 sweep knows the contract
        const [keys] = await conn.query<RowDataPacket[][]>('CALL `S3ReferencedKeysGet`()');
        const flat = (keys as unknown[]).filter(Array.isArray).flat() as Row[];
        expect(flat.some((x) => String(Object.values(x)[0]) === `volunteer-contracts/${String(clubID)}/b.pdf`)).toBe(true);
    });
});
