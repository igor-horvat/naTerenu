import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { mailLangOf } from '../user/templates/mailChrome';
import { DUNNING_DEFAULTS, DUNNING_STEP_KEYS, DUNNING_TEXTS, type DunningStep, dunningMessage, effectiveSteps, stepFor } from './dunningRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * REMINDERS, ON THE REAL DATABASE (task 15's checks: "each stop, once per step under two runs of the job, the language,
 * who receives"). It runs the real procedures, on a MySQL of its own:
 *
 *   npx jest dunning.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 *
 * A throw-away ACTIVE club with a bank account and a statement imported now, a treasurer and a secretary, and members
 * whose charges sit at each step on day T (today): a minor with an own account and two guardians (one reads Croatian,
 * one English), an adult with an own account (English), a member nobody claimed, a paused member, a member who paid
 * part of a charge today, a cancelled and a written-off charge, and a member whose charges sit at every distance from
 * the due date (the SQL's step against stepFor()). DunningRun runs for THIS club only; the club is deleted at the end.
 */
describeWithMysql('reminders: the steps, the stops, once per step, who receives, the language (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0; let accountID = 0;
    const u: Record<string, number> = {};
    const m: Record<string, number> = {};
    const c: Record<string, number> = {};
    let T = '';
    const users: number[] = [];
    let planNo = 0;
    const others: number[] = [];

    type Sets = Record<string, Array<Record<string, unknown>>>;
    const call = async (sql: string, params: unknown[]): Promise<Sets & { exit: number }> => {
        const [res] = await conn.query<RowDataPacket[][]>(sql, params);
        const out: Sets & { exit: number } = { exit: -1 } as Sets & { exit: number };
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Record<string, unknown>;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const name = typeof first['_set'] === 'string' ? first['_set'] : '';
            if (name) out[name] = rs as Array<Record<string, unknown>>;
        }
        return out;
    };
    const rows = async (sql: string, p: unknown[] = []): Promise<Array<Record<string, unknown>>> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const day = (n: number): string => new Date(Date.parse(`${T}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    /** A charge of `member` due `dueIn` days from T (negative = overdue), issued `entryBefore` days before its due date. */
    const charge = async (member: number, dueIn: number, amount = 3500, entryBefore = 10, status = 'open'): Promise<number> => {
        planNo++;
        return ins("INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `AmountCents`, `DueDate`, `EntryDate`, `Status`) "
            + "VALUES (?, ?, 'fee', ?, 'Trenarina', 'training', '202611', ?, ?, ?, ?)", [clubID, member, planNo, amount, day(dueIn), day(dueIn - entryBefore), status]);
    };
    const run = async (d: string) => {
        const r = await call('CALL `DunningRun`(?, ?)', [d, clubID]);
        return r['clubs']?.[0] ?? {};
    };
    const sentRows = async () => rows('SELECT * FROM `DunningSent` WHERE `ClubID` = ? ORDER BY `SentID`', [clubID]);
    const preview = async (d: string) => call('CALL `ClubDunningGet`(?, ?, ?)', [u.treasurer, clubID, d]);

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, dateStrings: true, multipleStatements: false,
        });
        T = String((await rows('SELECT CURDATE() AS d'))[0]['d']);
        const stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '8'), `Dunning spec ${stamp}`, `Du spec ${stamp}`, `du-spec-${stamp}`, 'active']);
        const user = async (key: string, lang: number, name: string): Promise<number> => {
            u[key] = await ins('INSERT INTO `Users` (`Email`, `Name`, `Surname`, `LangID`) VALUES (?, ?, ?, ?)', [`du-${key}-${stamp}@example.com`, name, 'Spec', lang]);
            users.push(u[key]);
            return u[key];
        };
        await user('treasurer', 5, 'Blaga'); await user('secretary', 5, 'Tajna');
        await user('mama', 5, 'Mama'); await user('tata', 1, 'Dad'); await user('child', 5, 'Dijete'); await user('adult', 1, 'Adult');
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'treasurer', CURDATE()), (?, ?, 'secretary', CURDATE())",
            [clubID, u.treasurer, clubID, u.secretary]);
        accountID = await ins("INSERT INTO `ClubBankAccounts` (`ClubID`, `Iban`, `BankName`, `IsDefault`) VALUES (?, 'HR1210010051863000160', 'Spec', 1)", [clubID]);
        await conn.query("INSERT INTO `BankStatements` (`ClubID`, `BankAccountID`, `Format`, `FileSha256`) VALUES (?, ?, 'camt053', ?)", [clubID, accountID, `du${stamp}`.padEnd(64, '0')]);
        // a 16-year-old with an own account and two guardians (Croatian and English)
        const child = await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (?, ?, ?, ?)', [u.child, 'Luka', 'Spec', `${String(Number(T.slice(0, 4)) - 16)}-01-01`]);
        await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full'), (?, ?, 'father', 'full')", [child, u.mama, child, u.tata]);
        const adult = await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (?, ?, ?, ?)', [u.adult, 'Ana', 'Odrasla', '1990-05-05']);
        let no = 0;
        const member = async (key: string, name: string, person: number | null): Promise<void> => {
            no++;
            m[key] = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `PersonID`, `BirthDate`) VALUES (?, ?, ?, ?, ?, ?)',
                [clubID, no, name, 'Spec', person, person === adult ? '1990-05-05' : `${String(Number(T.slice(0, 4)) - 16)}-01-01`]);
        };
        await member('minor', 'Luka', child); await member('adult', 'Ana', adult); await member('nobody', '=Nitko', null);
        await member('paused', 'Pavao', adult); await member('paid', 'Petar', adult); await member('closed', 'Zatvoren', adult); await member('grid', 'Mreža', null);
        c.minorBefore = await charge(m.minor, 3);          // T is 3 days before: "before"
        c.minorAfter = await charge(m.minor, -7, 2000);   // 7 after: "after"
        c.adultWarning = await charge(m.adult, -21);       // "warning"
        c.adultMonthly = await charge(m.adult, -51);       // 21 + 30: "monthly", round 1
        c.nobody = await charge(m.nobody, -7);
        c.paused = await charge(m.paused, -7);
        c.paid = await charge(m.paid, -7);
        c.cancelled = await charge(m.closed, -7, 3500, 10, 'cancelled');
        c.writtenOff = await charge(m.closed, -21, 3500, 10, 'written_off');
        // the other demo / test rows the worker's claim may take: put back afterwards
        others.push(...(await rows("SELECT `SentID` FROM `DunningSent` WHERE `State` = 'queued'")).map((r) => Number(r['SentID'])));
    }, 240000);

    afterAll(async () => {
        if (others.length) await conn.query(`UPDATE \`DunningSent\` SET \`State\` = 'queued', \`ClaimedAt\` = NULL WHERE \`SentID\` IN (${others.join(',')}) AND \`State\` = 'sending'`);
        if (clubID) {
            await conn.query('DELETE FROM `Notifications` WHERE `Type` = \'fee_reminder\' AND `UserID` IN (?)', [users]);
            await conn.query('DELETE FROM `Clubs` WHERE `ClubID` = ?', [clubID]);
        }
        if (users.length) {
            await conn.query('DELETE FROM `Guardians` WHERE `AdultUserID` IN (?)', [users]);
            await conn.query('DELETE FROM `Persons` WHERE `UserID` IN (?)', [users]);
            await conn.query('DELETE FROM `Users` WHERE `UserID` IN (?)', [users]);
        }
        await conn.end();
        await mysqlServer?.stop();
    }, 60000);

    it('THE DEFAULTS in SQL are the plan\'s and DUNNING_DEFAULTS (3 before, 7 and 21 after, then every 30 days)', async () => {
        const r = await preview(T);
        expect(r.exit).toBe(0);
        for (const k of DUNNING_STEP_KEYS) {
            const s: Record<string, unknown> = r['steps'].find((x) => x['StepKey'] === k) ?? {};
            expect({ k, Enabled: Number(s['Enabled']), Days: Number(s['Days']), Push: Number(s['Push']), Email: Number(s['Email']), WithSlip: Number(s['WithSlip']), WithCard: Number(s['WithCard']) })
                .toEqual({ k, ...DUNNING_DEFAULTS[k] });
        }
    });

    it('THE STEP OF A CHARGE is stepFor()\'s at every distance from the due date (and "before" only for a charge issued before its window)', async () => {
        const grid = [-5, -3, -2, -1, 0, 6, 7, 20, 21, 50, 51, 80, 81, 111, 200];
        const ids: Record<number, number> = {};
        for (const days of grid) ids[days] = await charge(m.grid, -days);
        const late = await charge(m.grid, 2, 3500, 2);   // issued 2 days before its due date: inside the window, no "before"
        const r = await preview(T);
        const steps = effectiveSteps();
        for (const days of grid) {
            const row = r['preview'].find((p) => Number(p['ChargeID']) === ids[days]);
            const want = stepFor(steps, days, -10);
            expect({ days, step: row ? { StepKey: row['StepKey'], Round: Number(row['Round']) } : null }).toEqual({ days, step: want });
        }
        expect(r['preview'].some((p) => Number(p['ChargeID']) === late)).toBe(false);
        expect(stepFor(steps, -2, -2)).toBeNull();
        await conn.query('DELETE FROM `Charges` WHERE `MemberID` = ?', [m.grid]);
    });

    it('THE STOPS on day T: nobody to send to, paused, paid that day; cancelled and written off are not candidates', async () => {
        await conn.query("INSERT INTO `DunningPauses` (`ClubID`, `MemberID`, `FromDate`, `Until`, `Reason`, `ByUserID`, `ByName`) VALUES (?, ?, ?, ?, 'Socijalni slučaj', ?, 'Blaga')",
            [clubID, m.paused, T, day(30), u.treasurer]);
        const cash = await call('CALL `ClubCashPaymentAdd`(?, ?, ?, ?, ?, ?, ?)', [u.treasurer, m.paid, 500, JSON.stringify([{ ChargeID: c.paid, AmountCents: 500 }]), 'Petar', T, '']);
        expect(cash.exit).toBe(0);
        const r = await preview(T);
        const st = (id: number) => r['preview'].find((p) => Number(p['ChargeID']) === id)?.['Status'];
        expect({ nobody: st(c.nobody), paused: st(c.paused), paid: st(c.paid), cancelled: st(c.cancelled), writtenOff: st(c.writtenOff) })
            .toEqual({ nobody: 'noPayer', paused: 'paused', paid: 'paidToday', cancelled: undefined, writtenOff: undefined });
        expect(r['state'][0]['Stop']).toBe('');
    });

    it('THE RUN on T: one row per due charge and PAYER -- the guardians of the minor (never the child\'s own account), the adult themself', async () => {
        const club = await run(T);
        expect(Number(club['Made'])).toBe(6);
        const s = await sentRows();
        const of = (id: number) => s.filter((x) => Number(x['ChargeID']) === id).map((x) => `${String(x['StepKey'])}/${String(x['Round'])}:${String(x['PayerUserID'])}:${String(x['Via'])}`).sort();
        expect(of(c.minorBefore)).toEqual([`before/0:${String(u.mama)}:guardian`, `before/0:${String(u.tata)}:guardian`].sort());
        expect(of(c.minorAfter)).toEqual([`after/0:${String(u.mama)}:guardian`, `after/0:${String(u.tata)}:guardian`].sort());
        expect(of(c.adultWarning)).toEqual([`warning/0:${String(u.adult)}:own`]);
        expect(of(c.adultMonthly)).toEqual([`monthly/1:${String(u.adult)}:own`]);
        expect(s.some((x) => Number(x['PayerUserID']) === u.child)).toBe(false);
        for (const id of [c.nobody, c.paused, c.paid, c.cancelled, c.writtenOff]) expect(of(id)).toEqual([]);
        expect(s.every((x) => x['State'] === 'queued' && String(x['RunDay']) === T)).toBe(true);
        // the channels are the step's: before = push only; after = push + mail + slip; warning / monthly = mail + slip + card
        const ch = (id: number) => { const x = s.find((y) => Number(y['ChargeID']) === id)!; return [x['Push'], x['Email'], x['WithSlip'], x['WithCard']].map(Number).join(''); };
        expect([ch(c.minorBefore), ch(c.minorAfter), ch(c.adultWarning), ch(c.adultMonthly)]).toEqual(['1000', '1110', '0111', '0111']);
    });

    it('ONCE PER STEP: the same day again adds nothing; the next day only what reached a NEW step (the payment was the day before)', async () => {
        expect(Number((await run(T))['Made'])).toBe(0);
        expect(Number((await run(T))['Sent'])).toBe(4);                  // four charges at a step that went (six rows: two payers of Luka)
        const next = await run(day(1));
        expect(Number(next['Made'])).toBe(1);                     // the partly paid charge: no payment on T+1
        const s = await sentRows();
        expect(s.filter((x) => Number(x['ChargeID']) === c.paid).map((x) => x['StepKey'])).toEqual(['after']);
        expect(s.length).toBe(7);
        expect(Number((await run(day(1)))['Made'])).toBe(0);
    });

    it('THE LANGUAGE AND THE MESSAGE: the worker\'s claim groups by payer and member; each payer gets the step\'s text in their language; one alert each', async () => {
        const claim = await call('CALL `DunningMessageClaim`(?)', [200]);
        const items = (claim['items'] ?? []).filter((i) => Number(i['ClubID']) === clubID);
        const groups = new Map<string, Array<Record<string, unknown>>>();
        for (const it of items) {
            const k = `${String(it['PayerUserID'])}:${String(it['MemberID'])}:${String(it['RunDay'])}`;
            groups.set(k, [...(groups.get(k) ?? []), it]);
        }
        expect(groups.size).toBe(4);                              // mama + tata (Luka), adult (Ana), adult (Petar, T+1)
        const mama = groups.get(`${String(u.mama)}:${String(m.minor)}:${T}`)!;
        const tata = groups.get(`${String(u.tata)}:${String(m.minor)}:${T}`)!;
        const ana = groups.get(`${String(u.adult)}:${String(m.adult)}:${T}`)!;
        const hr = dunningMessage(mama as never, mailLangOf(mama[0]['LangID']));
        const en = dunningMessage(tata as never, mailLangOf(tata[0]['LangID']));
        const a = dunningMessage(ana as never, mailLangOf(ana[0]['LangID']));
        expect([hr.lang, hr.step, en.lang, en.step, a.lang, a.step]).toEqual(['hr', 'after', 'en', 'after', 'en', 'monthly']);
        expect(hr.text).toMatch(/^Podsjetnik iz kluba Du spec \d+: članarina za Luka S\. \(55,00 €\) dospjela je /);
        expect(en.text).toMatch(/^A reminder from Du spec \d+: the fee for Luka S\. \(55\.00 €\) was due on /);
        expect(a.text).toMatch(/^Repeated overdue notice from Du spec \d+: 70\.00 € for Ana S\. is still open/);
        expect([hr.push, hr.email, hr.withSlip, hr.withCard, a.push, a.email, a.withCard]).toEqual([true, true, true, false, false, true, true]);
        // the done: the mail went to the guardians; the monthly one has no push -> no alert unless there is no address
        for (const [g, msg, result, alert] of [[mama, hr, 'sent', true], [tata, en, 'sent', true], [ana, a, 'sent', false]] as const) {
            const d = await call('CALL `DunningMessageDone`(?, ?, ?, ?, ?)', [JSON.stringify(g.map((x) => Number(x['SentID']))), result, alert ? 1 : 0, 'req-spec', msg.alert]);
            expect(d.exit).toBe(0);
            expect((d['alerts'] ?? []).length).toBe(alert ? 1 : 0);
        }
        const alerts = await rows("SELECT `UserID`, `RefID`, `Message` FROM `Notifications` WHERE `Type` = 'fee_reminder' AND `UserID` IN (?, ?, ?) ORDER BY `NotificationID`", [u.mama, u.tata, u.adult]);
        expect(alerts.map((x) => [Number(x['UserID']), Number(x['RefID']), String(x['Message']).slice(0, 12)]))
            .toEqual([[u.mama, m.minor, 'Podsjetnik i'], [u.tata, m.minor, 'A reminder f']]);
        expect(DUNNING_TEXTS.after.en.startsWith('A reminder from')).toBe(true);
    });

    it('THE WORKER RE-CHECKS: a reminder queued for a charge paid since the run is dropped, never sent', async () => {
        const s = await sentRows();
        const petar = s.find((x) => Number(x['ChargeID']) === c.paid && x['State'] !== 'queued');
        if (petar) await conn.query("UPDATE `DunningSent` SET `State` = 'queued', `ClaimedAt` = NULL WHERE `SentID` = ?", [petar['SentID']]);
        await conn.query("UPDATE `Charges` SET `PaidCents` = `AmountCents`, `Status` = 'paid' WHERE `ChargeID` = ?", [c.paid]);
        const claim = await call('CALL `DunningMessageClaim`(?)', [200]);
        expect((claim['items'] ?? []).some((i) => Number(i['ChargeID']) === c.paid)).toBe(false);
        const row = (await rows('SELECT `State`, `DropReason` FROM `DunningSent` WHERE `ChargeID` = ?', [c.paid]))[0];
        expect([row['State'], row['DropReason']]).toEqual(['dropped', 'paid']);
    });

    it('THE STATEMENT STOP: more than 10 days since the last import -> the whole club waits (and says why); 10 days is still fine; none at all -> noStatement', async () => {
        c.fresh = await charge(m.adult, -7);
        await conn.query('UPDATE `BankStatements` SET `ImportedAt` = NOW() - INTERVAL 11 DAY WHERE `ClubID` = ?', [clubID]);
        const old = await run(T);
        expect([old['Stop'], Number(old['Made']), Number(old['Stopped']) >= 1]).toEqual(['statementOld', 0, true]);
        expect((await preview(T))['state'][0]['Stop']).toBe('statementOld');
        await conn.query('UPDATE `BankStatements` SET `ImportedAt` = NOW() - INTERVAL 10 DAY WHERE `ClubID` = ?', [clubID]);
        expect((await preview(T))['state'][0]['Stop']).toBe('');
        await conn.query('UPDATE `BankStatements` SET `ImportedAt` = NOW() - INTERVAL 11 DAY WHERE `ClubID` = ?', [clubID]);
        await conn.query('UPDATE `BankStatements` SET `ClubID` = `ClubID` WHERE `ClubID` = ?', [clubID]);
        const stmt = (await rows('SELECT `StatementID` FROM `BankStatements` WHERE `ClubID` = ?', [clubID]))[0]['StatementID'];
        await conn.query('DELETE FROM `BankStatements` WHERE `StatementID` = ?', [stmt]);
        expect((await preview(T))['state'][0]['Stop']).toBe('noStatement');
        expect(Number((await run(T))['Made'])).toBe(0);
        await conn.query("INSERT INTO `BankStatements` (`ClubID`, `BankAccountID`, `Format`, `FileSha256`) VALUES (?, ?, 'camt053', ?)", [clubID, accountID, `du2${String(Date.now())}`.padEnd(64, '1')]);
        expect(Number((await run(T))['Made'])).toBe(1);          // fresh again: the new charge goes, once
    });

    it('A CLUB IN SETUP SENDS NOTHING (not even taken by the run; the preview says notActive)', async () => {
        await charge(m.adult, -21, 1000);
        await conn.query("UPDATE `Clubs` SET `Status` = 'setup' WHERE `ClubID` = ?", [clubID]);
        const r = await call('CALL `DunningRun`(?, ?)', [T, clubID]);
        expect(r['clubs'] ?? []).toEqual([]);
        expect((await preview(T))['state'][0]['Stop']).toBe('notActive');
        await conn.query("UPDATE `Clubs` SET `Status` = 'active' WHERE `ClubID` = ?", [clubID]);
    });

    it('THE STEPS A CLUB SAVES: out of range or out of order -> 117662; saved -> the run and "owes long" follow', async () => {
        const save = (steps: Partial<DunningStep>[]) => call('CALL `ClubDunningStepsSave`(?, ?, ?)', [u.treasurer, clubID, JSON.stringify(steps)]);
        expect((await save([{ StepKey: 'after', Enabled: 1, Days: 0, Push: 1, Email: 1, WithSlip: 1, WithCard: 0 }])).exit).toBe(117662);
        expect((await save([{ StepKey: 'warning', Enabled: 1, Days: 7, Push: 0, Email: 1, WithSlip: 1, WithCard: 1 }])).exit).toBe(117662);
        expect((await save([{ StepKey: 'before', Enabled: 1, Days: -3, Push: 0, Email: 0, WithSlip: 0, WithCard: 0 }])).exit).toBe(117662);
        expect((await call('CALL `ClubDunningStepsSave`(?, ?, ?)', [u.secretary, clubID, JSON.stringify([{ StepKey: 'warning', Enabled: 1, Days: 14 }])])).exit).toBe(117002);
        const ok = await save([{ StepKey: 'warning', Enabled: 1, Days: 14, Push: 1, Email: 1, WithSlip: 1, WithCard: 1, TextHr: 'Opomena: {{member}} duguje {{amount}}.' }]);
        expect(ok.exit).toBe(0);
        expect(ok['steps'].find((s) => s['StepKey'] === 'warning')).toMatchObject({ Days: 14, Push: 1, Custom: 1, TextHr: 'Opomena: {{member}} duguje {{amount}}.' });
        const state = (await rows('SELECT `OwesLongDays`, `FeeState` FROM `MemberFeeState` WHERE `MemberID` = ?', [m.adult]))[0];
        expect(Number(state['OwesLongDays'])).toBe(14);
        expect(state['FeeState']).toBe('bad');
    });

    it('A PAUSE (the treasurer): an end in the past is refused, a second pause ends the first, ending twice is refused; the secretary may not', async () => {
        expect((await call('CALL `ClubDunningPauseSet`(?, ?, ?, ?, ?)', [u.treasurer, m.adult, T, 'Dogovor', T])).exit).toBe(117663);
        expect((await call('CALL `ClubDunningPauseSet`(?, ?, ?, ?, ?)', [u.secretary, m.adult, day(10), 'Dogovor', T])).exit).toBe(117002);
        const one = await call('CALL `ClubDunningPauseSet`(?, ?, ?, ?, ?)', [u.treasurer, m.adult, day(10), 'Dogovor s upravom', T]);
        const two = await call('CALL `ClubDunningPauseSet`(?, ?, ?, ?, ?)', [u.treasurer, m.adult, day(20), 'Novi dogovor', T]);
        expect([one.exit, two.exit]).toEqual([0, 0]);
        const open = await rows('SELECT `PauseID` FROM `DunningPauses` WHERE `MemberID` = ? AND `EndedAt` IS NULL', [m.adult]);
        expect(open.map((x) => Number(x['PauseID']))).toEqual([Number(two['pause'][0]['PauseID'])]);
        const pid = Number(two['pause'][0]['PauseID']);
        expect((await call('CALL `ClubDunningPauseEnd`(?, ?)', [u.treasurer, pid])).exit).toBe(0);
        expect((await call('CALL `ClubDunningPauseEnd`(?, ?)', [u.treasurer, pid])).exit).toBe(117664);
    });

    it('DEBTORS BY ROLE: the treasurer amounts, the last reminder and the pause\'s REASON; the secretary only who owes', async () => {
        const full = await call('CALL `ClubDebtorsList`(?, ?, 0)', [u.treasurer, clubID]);
        expect(full['my'][0]['View']).toBe('full');
        const paused = full['debtors'].find((d) => Number(d['MemberID']) === m.paused)!;
        expect(paused).toMatchObject({ PauseReason: 'Socijalni slučaj' });
        const minor = full['debtors'].find((d) => Number(d['MemberID']) === m.minor)!;
        expect([String(minor['LastReminderDay']), minor['LastReminderStep'], Number(minor['OverdueCents'])]).toEqual([T, 'after', 2000]);
        const owes = await call('CALL `ClubDebtorsList`(?, ?, 0)', [u.secretary, clubID]);
        expect(owes['my'][0]['View']).toBe('owes');
        for (const d of owes['debtors']) {
            for (const f of ['BalanceCents', 'OverdueCents', 'PauseReason', 'PauseUntil', 'LastReminderDay', 'FeeState']) expect(f in d).toBe(false);
        }
        expect(owes['debtors'].some((d) => Number(d['MemberID']) === m.minor)).toBe(true);
    });
});
