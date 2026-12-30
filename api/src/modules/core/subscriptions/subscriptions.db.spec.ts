import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { PLAN_FEATURES, addDays, coverOf, periodsFrom, stateOf } from './subscriptionRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * THE CLUB'S SUBSCRIPTION ON THE REAL DATABASE (task 84; PLAN §4.29), on the demo's two clubs (NK Primjer and TK Primjer):
 *   the days and the money (the procs take "today", so a test stands on any day): the free days, a payment, the month's end, the count kept
 *   on a period's first day at 100 / 101 and 250 / 251, a changed price, an agreed one, the pilot's end, late then paid, two of our staff
 *   at once, a cancelled payment; who may look (the president, the treasurer); the mails; the switch and the 30 days;
 *   WITH beta_all_free OFF: every feature of Uprava and Tereni reads and exports as before and takes nothing new, nothing is deleted.
 *
 *   npx jest subscriptions.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

describeWithMysql('the club\'s subscription and the gate (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    let conn: Connection;
    const u: Record<string, number> = {};
    let nk = 0; let tk = 0; let today = '';

    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const one = async (sql: string, p: unknown[] = []): Promise<Row> => (await rows(sql, p))[0] ?? {};
    const call = async (proc: string, p: unknown[]): Promise<Sets> => {
        const [res] = await conn.query<RowDataPacket[][]>(`CALL \`${proc}\`(${p.map(() => '?').join(',')})`, p);
        const out = { exit: -1 } as Sets;
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Row;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            if (typeof first['_set'] === 'string') out[first['_set']] = rs as Row[];
        }
        if (out.exit === 117010) throw new Error(`117010 from ${proc}: ${JSON.stringify(await rows('SELECT `Log` FROM `Log4Procedures` ORDER BY 1 DESC LIMIT 3'))}`);
        return out;
    };
    const config = (key: string, value: string) => conn.query('UPDATE `AppConfig` SET `ConfigValue` = ? WHERE `ConfigKey` = ?', [value, key]);
    const beta = (on: boolean) => config('beta_all_free', on ? '1' : '0');
    /** The club's agreement, our staff's save. */
    const agree = (club: number, day: string, o: { plan?: 1 | 2; courts?: 0 | 1; pilot?: 0 | 1; free: string | null; period?: 'month' | 'year'; agreed?: number | null }) =>
        call('AdminSubscriptionSave', [u.admin, club, day, o.plan ?? 2, o.courts ?? 0, o.pilot ?? 0, o.free, o.period ?? 'month', o.agreed ?? null, '']);
    const pay = (club: number, day: string, from: string, n = 1, cents = 1900) => call('AdminSubscriptionPaymentAdd', [u.admin, club, day, from, n, day, cents, 'R-1', '']);
    const get = async (club: number, day: string): Promise<Row & Sets> => { const r = await call('AdminSubscriptionGet', [u.admin, club, day]); return { ...r, ...r['subscriptions'][0] } as Row & Sets; };
    const clean = async (): Promise<void> => { for (const t of ['SubscriptionPayments', 'SubscriptionCounts', 'SubscriptionNotices', 'ClubSubscriptions']) await conn.query(`DELETE FROM \`${t}\``); };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...mysqlServer.connectOptions, dateStrings: true, charset: 'utf8mb4' });
        today = String((await one("SELECT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')) AS d"))['d']);
        for (const [k, mail] of [['admin', 'admin'], ['pres', 'predsjednik'], ['treas', 'blagajnik'], ['sec', 'tajnik'], ['coach', 'trener1'], ['mama', 'mama.horvat'], ['presTk', 'predsjednik.tk'],
            ['coachTk', 'trener.tk'], ['player', 'igrac.tk']]) u[k] = Number((await one('SELECT `UserID` FROM `Users` WHERE `Email` = ?', [`${mail}@naterenu.test`]))['UserID']);
        nk = Number((await one("SELECT `ClubID` FROM `Clubs` WHERE `ShortName` = 'NK Primjer'"))['ClubID']);
        tk = Number((await one("SELECT `ClubID` FROM `Clubs` WHERE `ShortName` = 'TK Primjer'"))['ClubID']);
        await config('subscription_starts_on', '2026-06-01');
    });
    afterAll(async () => { await conn?.end(); await mysqlServer?.stop(); });

    it('a club that goes active gets its free days once; the daily step catches one that has none', async () => {
        await clean();
        expect((await one('SELECT COUNT(*) AS n FROM `ClubSubscriptions`'))['n']).toBe(0);
        expect((await call('SubscriptionsDaily', ['2027-01-10']))['summary'][0]).toMatchObject({ Started: 2 });
        expect(await get(nk, '2027-01-10')).toMatchObject({ State: 'free', FreeUntil: '2027-03-11', Due: 0, PlanID: 1, NextFrom: null });
        expect((await call('SubscriptionsDaily', ['2027-02-10']))['summary'][0]).toMatchObject({ Started: 0 });
        expect((await get(nk, '2027-02-10'))['FreeUntil']).toBe('2027-03-11');
        await conn.query('DELETE FROM `ClubSubscriptions` WHERE `ClubID` = ?', [tk]);
        await conn.query("UPDATE `Clubs` SET `Status` = 'paused' WHERE `ClubID` = ?", [tk]);
        const r = await call('AdminClubStatusSet', [u.admin, tk, 'active']);
        if (r.exit === 0) expect((await one('SELECT `FreeUntil` AS d FROM `ClubSubscriptions` WHERE `ClubID` = ?', [tk]))['d']).toBe(addDays(today, 60));
        else { expect(r.exit).toBe(117025); await conn.query("UPDATE `Clubs` SET `Status` = 'active' WHERE `ClubID` = ?", [tk]); }
    });

    it('free, soon, late, paid: the states by the day, the periods over the month\'s end, the last payment cancelled with a reason', async () => {
        await clean();
        await agree(nk, '2027-01-01', { free: '2027-01-30' });
        for (const [day, state] of [['2027-01-15', 'free'], ['2027-01-16', 'soon'], ['2027-01-30', 'soon'], ['2027-01-31', 'late']]) expect({ day, s: (await get(nk, day))['State'] }).toEqual({ day, s: state });
        const late = await get(nk, '2027-02-10');
        expect(late['periods'].slice(0, 3).map((p) => [p['PeriodFrom'], p['PeriodUntil'], Number(p['Late'])])).toEqual([['2027-01-31', '2027-02-27', 1], ['2027-02-28', '2027-03-30', 0], ['2027-03-31', '2027-04-29', 0]]);
        expect(late['periods'].map((p) => ({ from: p['PeriodFrom'], until: p['PeriodUntil'] }))).toEqual(periodsFrom('2027-01-31', 31, 'month', 12));
        expect(late['periods'][0]).toMatchObject({ MonthCents: 1900, AmountCents: 1900 });
        // LATE, THEN PAID: three months from the first unpaid day; the anchor day stays the 31st
        const paid = await pay(nk, '2027-02-10', '2027-01-31', 3, 5700);
        expect(paid.exit).toBe(0);
        expect(paid['subscriptions'][0]).toMatchObject({ State: 'paid', PaidUntil: '2027-04-29', NextFrom: '2027-04-30' });
        expect(paid['payments'][0]).toMatchObject({ ExpectedCents: 5700, AmountCents: 5700, Periods: 3, IsLast: 1 });
        expect(paid['periods'][1]).toMatchObject({ PeriodFrom: '2027-05-31' });
        // somebody else recorded meanwhile; a day to come; no periods
        expect((await pay(nk, '2027-02-10', '2027-01-31')).exit).toBe(117409);
        expect((await call('AdminSubscriptionPaymentAdd', [u.admin, nk, '2027-02-10', '2027-04-30', 1, '2027-02-11', 1900, '', ''])).exit).toBe(117410);
        expect((await call('AdminSubscriptionPaymentAdd', [u.admin, nk, '2027-02-10', '2027-04-30', 37, '2027-02-10', 1900, '', ''])).exit).toBe(117410);
        const second = await pay(nk, '2027-02-11', '2027-04-30');
        const [last, first] = second['payments'].map((p) => Number(p['PaymentID']));
        expect((await call('AdminSubscriptionPaymentCancel', [u.admin, nk, '2027-02-12', first, 'Krivi klub'])).exit).toBe(117412);
        expect((await call('AdminSubscriptionPaymentCancel', [u.admin, nk, '2027-02-12', last, ' x '])).exit).toBe(117413);
        expect((await call('AdminSubscriptionPaymentCancel', [u.admin, tk, '2027-02-12', last, 'Krivi klub'])).exit).toBe(117411);
        const back = await call('AdminSubscriptionPaymentCancel', [u.admin, nk, '2027-02-12', last, 'Krivi klub']);
        expect(back['subscriptions'][0]).toMatchObject({ PaidUntil: '2027-04-29' });
        expect(back['payments'][0]).toMatchObject({ CancelReason: 'Krivi klub' });
        expect((await one('SELECT COUNT(*) AS n FROM `SubscriptionPayments`'))['n']).toBe(2);             // never deleted
        expect((await one("SELECT COUNT(*) AS n FROM `SubscriptionCounts` WHERE `PeriodFrom` = '2027-04-30'"))['n']).toBe(0);
    });

    it('the members are counted on the period\'s first day and kept: 100 / 101, 250 / 251; supporters and former members do not count', async () => {
        await clean();
        await conn.query('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`, `PlanID`) VALUES (?, ?, ?, ?, ?, 2)', ['70000000001', 'Brojimo', 'Brojimo', 'brojimo', 'active']);
        const club = Number((await one("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'brojimo'"))['ClubID']);
        let no = 0;
        const add = async (n: number, joined: string, category = 'active', left: string | null = null): Promise<void> => {
            const v = Array.from({ length: n }, () => [club, ++no, 'Član', 'Broj', category, joined, left]);
            await conn.query('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `Category`, `JoinedDate`, `LeftDate`) VALUES ?', [v]);
        };
        await agree(club, '2027-01-01', { free: '2027-01-31' });
        await add(100, '2026-05-01');
        await add(30, '2026-05-01', 'supporting');
        await add(5, '2026-05-01', 'active', '2027-02-01');          // left on the first day: not counted
        await add(1, '2027-02-02');                                  // joined on the second: not in February
        const next = async (day: string): Promise<Row> => (await get(club, day))['periods'][0];
        expect(await next('2027-02-20')).toMatchObject({ Members: 100, AmountCents: 1900, Estimate: 0 });
        await call('SubscriptionsDaily', ['2027-02-01']);
        await add(200, '2026-05-01');                                // typed in later with an old day: the kept count stands
        expect(await next('2027-02-20')).toMatchObject({ Members: 100, AmountCents: 1900 });
        await pay(club, '2027-02-20', '2027-02-01');
        expect(await next('2027-02-20')).toMatchObject({ PeriodFrom: '2027-03-01', Members: 301, AmountCents: 4900, Estimate: 1 });
        // March: 101, 250 and 251
        const keep = async (n: number): Promise<Row> => {
            await conn.query("DELETE FROM `ClubMembers` WHERE `ClubID` = ?", [club]); await add(n, '2026-05-01');
            await conn.query("DELETE FROM `SubscriptionCounts` WHERE `ClubID` = ? AND `PeriodFrom` = '2027-03-01'", [club]);
            await call('SubscriptionsDaily', ['2027-03-01']);
            return next('2027-03-01');
        };
        expect(await keep(101)).toMatchObject({ Members: 101, AmountCents: 2900 });
        expect(await keep(250)).toMatchObject({ Members: 250, AmountCents: 2900 });
        expect(await keep(251)).toMatchObject({ Members: 251, AmountCents: 4900 });
        // A CHANGED PRICE holds from its day, never for a period that has begun; an agreed one stays
        expect((await call('AdminSubscriptionPricesSet', [u.admin, '2027-03-01', '2027-03-01', 100, 2100, 250, 3100, 5500, 1200, 10])).exit).toBe(117414);
        expect((await call('AdminSubscriptionPricesSet', [u.admin, '2027-03-01', '2027-04-01', 100, 2100, 100, 3100, 5500, 1200, 10])).exit).toBe(117414);
        expect((await call('AdminSubscriptionPricesSet', [u.admin, '2027-03-01', '2027-04-01', 100, 2100, 250, 3100, 5500, 1200, 10])).exit).toBe(0);
        expect((await get(club, '2027-03-01'))['periods'].slice(0, 2).map((p) => p['AmountCents'])).toEqual([4900, 5500]);
        await agree(club, '2027-03-01', { free: '2027-01-31', agreed: 1500, period: 'year' });
        expect((await get(club, '2027-03-01'))['periods'][0]).toMatchObject({ PeriodFrom: '2027-03-01', PeriodUntil: '2028-02-29', MonthCents: 1500, AmountCents: 15000 });
        await conn.query("DELETE FROM `SubscriptionPrices` WHERE `ValidFrom` = '2027-04-01'");
        await conn.query('UPDATE `Clubs` SET `Status` = ? WHERE `ClubID` = ?', ['closed', club]);
    });

    it('the pilot: free for its year and always with an end; Tereni per court; what to invoice', async () => {
        await clean();
        expect((await agree(tk, '2027-01-01', { pilot: 1, free: null })).exit).toBe(117406);
        expect((await agree(tk, '2027-01-01', { pilot: 1, free: '2028-01-02' })).exit).toBe(117406);
        expect((await agree(tk, '2027-01-01', { pilot: 1, courts: 1, free: '2027-12-31' })).exit).toBe(0);
        expect(await get(tk, '2027-12-01')).toMatchObject({ State: 'free', Pilot: 1 });
        expect(await get(tk, '2028-01-01')).toMatchObject({ State: 'late' });
        const courts = Number((await one("SELECT COUNT(*) AS n FROM `Places` WHERE `ClubID` = ? AND `Kind` = 'court' AND `Active` = 1", [tk]))['n']);
        expect(courts).toBeGreaterThan(0);
        const due = await call('AdminSubscriptionsDue', [u.admin, '2028-01-01', 31]);
        expect(due['due'].map((d) => [d['ClubID'], d['PeriodFrom'], Number(d['AmountCents'])])).toEqual([[tk, '2028-01-01', 1900 + courts * 1000], [tk, '2028-02-01', 1900 + courts * 1000]]);
        expect((await call('AdminSubscriptionsDue', [u.admin, '2027-11-01', 30]))['due'] ?? []).toEqual([]);
        // a free club with no add-on has nothing to pay
        await agree(nk, '2027-01-01', { plan: 1, free: '2027-01-31' });
        expect((await pay(nk, '2027-02-10', '2027-02-01')).exit).toBe(117408);
        expect(await get(nk, '2027-02-10')).toMatchObject({ State: 'core', IsReadOnly: 1 });
    });

    it('who may look: the president and the treasurer; the secretary, a coach and a parent get a 403; our pages are our admin\'s', async () => {
        await clean();
        await agree(nk, '2027-01-01', { free: '2027-01-31' });
        for (const [who, code] of [['pres', 0], ['treas', 0], ['sec', 117002], ['coach', 117002], ['mama', 117001], ['presTk', 117001]] as const) {
            expect({ who, c: (await call('ClubSubscriptionGet', [u[who], nk, '2027-02-10'])).exit }).toEqual({ who, c: code });
            expect({ who, c: (await call('ClubPlanGet', [u[who], nk])).exit }).toEqual({ who, c: code });
        }
        for (const p of [['AdminSubscriptionsList', '2027-02-10'], ['AdminSubscriptionGet', nk, '2027-02-10'], ['AdminSubscriptionsDue', '2027-02-10', 30], ['AdminPlanLossGet', '2027-02-10', null]] as const) {
            expect((await call(p[0], [u.pres, ...p.slice(1)])).exit).toBe(115203);
        }
        const mine = await call('ClubSubscriptionGet', [u.treas, nk, '2027-02-10']);
        expect(mine['subscription'][0]).toMatchObject({ State: 'late', NextFrom: '2027-02-01', NextCents: 1900 });
        expect(mine['subscription'][0]).not.toHaveProperty('Note');
        expect(mine['slip']).toBeUndefined();                                              // our account is not set
        await config('subscription_iban', 'HR1210010051863000160');
        expect((await call('ClubSubscriptionGet', [u.treas, nk, '2027-02-10']))['slip'][0]).toMatchObject({ AmountCents: '1900', PeriodFrom: '2027-02-01', PeriodUntil: '2027-02-28' });
        await config('subscription_iban', '');
    });

    it('the mails: none while the beta is on; one before and one after, to the president and the treasurer; a mail that did not go is tried again', async () => {
        await clean();
        await agree(nk, '2027-01-01', { free: '2027-01-31' });
        const claim = (day: string) => call('SubscriptionRemindClaim', [nk, day]);
        expect((await claim('2027-01-20'))['notices']).toBeUndefined();
        await beta(false);
        const before = await claim('2027-01-20');
        expect(before['notices'][0]).toMatchObject({ Kind: 'before', CoveredUntil: '2027-01-31', AmountCents: 1900 });
        expect(before['people'].map((p) => p['Email']).sort()).toEqual(['blagajnik@naterenu.test', 'predsjednik@naterenu.test']);
        await call('SubscriptionNoticeDone', [before['notices'][0]['NoticeID'], 0]);
        const again = await claim('2027-01-21');
        expect(again['notices']).toHaveLength(1);
        await call('SubscriptionNoticeDone', [again['notices'][0]['NoticeID'], 2]);
        for (const day of ['2027-01-22', '2027-01-31', '2027-02-02']) expect((await claim(day))['notices']).toBeUndefined();
        const after = await claim('2027-02-03');
        expect(after['notices'][0]).toMatchObject({ Kind: 'after', NextFrom: '2027-02-01' });
        await call('SubscriptionNoticeDone', [after['notices'][0]['NoticeID'], 2]);
        expect((await claim('2027-02-04'))['notices']).toBeUndefined();
        expect((await one("SELECT COUNT(*) AS n FROM `Notifications` WHERE `Message` LIKE '%plać%do%Na Terenu%'"))['n']).toBe(0);
        await beta(true);
    });

    it('the switch: refused while a club that would lose something was not told 30 days before; a club can be told ahead of a planned day', async () => {
        await clean();
        await agree(nk, today, { plan: 1, free: addDays(today, -1) });
        await agree(tk, today, { plan: 2, courts: 1, free: addDays(today, 300) });
        const loss = await call('AdminPlanLossGet', [u.admin, today, null]);
        expect(loss['loss'].map((l) => l['ClubID'])).toEqual([nk]);
        expect(loss['loss'][0]).toMatchObject({ LosesUprava: 1, LosesCourts: 0, IsTold: 0 });
        expect(String(loss['loss'][0]['Uses']).split(',')).toEqual(expect.arrayContaining(['coaches', 'treasury', 'decisions']));
        expect(loss['switch'][0]).toMatchObject({ BetaAllFree: 1, MayTurnOff: 0 });
        // a planned day after TK's free days: both would lose something then
        expect((await call('AdminPlanLossGet', [u.admin, today, addDays(today, 330)]))['loss'].map((l) => l['ClubID']).sort()).toEqual([nk, tk].sort());
        expect((await call('AdminFlagsSet', [u.admin, null, null, 0])).exit).toBe(117405);
        expect((await one("SELECT `ConfigValue` AS v FROM `AppConfig` WHERE `ConfigKey` = 'beta_all_free'"))['v']).toBe('1');
        const notice = (day: string, told: string | null, how: string) => call('AdminPlanNoticeAdd', [u.admin, today, null, day, told, how, 'Telefonom']);
        expect((await notice(addDays(today, 29), null, 'mail')).exit).toBe(117407);
        expect((await notice(today, addDays(today, -29), 'other')).exit).toBe(117407);
        const mail = await notice(addDays(today, 30), null, 'mail');
        expect(mail['notices'].map((n) => n['ClubID'])).toEqual([nk]);
        expect(mail['people'].map((p) => p['Email']).sort()).toEqual(['blagajnik@naterenu.test', 'predsjednik@naterenu.test']);
        await call('SubscriptionNoticeDone', [mail['notices'][0]['NoticeID'], 2]);
        expect((await notice(addDays(today, 30), null, 'mail'))['notices']).toBeUndefined();                      // told once
        expect((await call('AdminFlagsSet', [u.admin, null, null, 0])).exit).toBe(117405);                        // told, but not 30 days ago
        expect((await call('AdminPlanLossGet', [u.admin, today, addDays(today, 30)]))['switch'][0]).toMatchObject({ MayTurnOff: 1 });
        expect((await notice(today, addDays(today, -30), 'other')).exit).toBe(0);
        expect((await call('AdminFlagsSet', [u.admin, null, null, 0])).exit).toBe(0);
        await beta(true);
    });

    // -------------------------------------------------------------------------------------------- the gate, with the beta off
    /** One write of every feature: who, the proc, its values. `closed` = the code when the club's plan does not hold it. */
    const writes = async (): Promise<Array<[feature: string, proc: string, params: unknown[]]>> => {
        const child = Number((await one("SELECT `MemberID` AS id FROM `ClubMembers` WHERE `ClubID` = ? AND `Name` = 'Luka' ORDER BY 1 LIMIT 1", [nk]))['id']);
        const court = Number((await one("SELECT MIN(`PlaceID`) AS id FROM `Places` WHERE `ClubID` = ? AND `Kind` = 'court'", [tk]))['id']);
        const section = Number((await one('SELECT MIN(`SectionID`) AS id FROM `Sections` WHERE `ClubID` = ?', [tk]))['id']);
        const cash = Number((await one("SELECT MIN(`AccountID`) AS id FROM `TreasuryAccounts` WHERE `ClubID` = ? AND `Kind` = 'cash'", [nk]))['id']);
        const later = addDays(today, 5);
        return [
            ['medical', 'MedicalCheckSave', [u.sec, child, 0, addDays(today, -3), null, 1, null]],
            ['medical', 'MedicalCheckSave', [u.mama, child, 0, addDays(today, -2), null, 1, null]],
            ['coaches', 'CoachProfileSave', [u.sec, nk, u.coach, JSON.stringify({ Level: '' })]],
            ['background', 'BackgroundCheckSave', [u.pres, nk, 0, u.coach, addDays(today, -9), addDays(today, -8), null, null, null, null]],
            ['treasury', 'ClubTreasuryEntrySave', [u.treas, nk, 0, cash, 0, today, 'in', 1000, 'other', 'Test', '', 0, null, null, '', 0, 0]],
            ['decisions', 'ClubDecisionCreate', [u.pres, nk, 'board', today, '', 'Odluka', 'Tekst', 'members', 0, 0, '', '[]', 1]],
            ['votes', 'ClubBodyMembersSet', [u.pres, nk, 'board', '[]']],
            ['volunteers', 'ClubVolunteerActionSave', [u.pres, nk, 0, 'Uređenje', '', '', '', later, null, later, null, 2, 0, 0, 0, 0, '', 0, 0, 0, '', 'physical']],
            ['courts', 'ClubCourtSave', [u.presTk, tk, 0, 'Teren 9', '', 'clay', 0, 0, 1, 1, JSON.stringify([section])]],
            ['booking', 'BookingCreate', [u.presTk, tk, court, `${later} 06:00:00`, `${later} 07:00:00`, 0, 'Gost', '[]']],
            ['courtPrices', 'ClubCourtPriceSettingsSave', [u.presTk, tk, 'month', 8, 'charge', 0, 0]],
            ['lessons', 'ClubLessonSettingsSave', [u.presTk, tk, 'booking', 8, 24, 'charge', 0]],
            ['ladder', 'LadderSave', [u.presTk, tk, 0, section, 'Nova', 'all', '[]', 3, 3, 7, 'nothing', 7, 0, 30, 'open']],
            ['tournaments', 'TournamentSave', [u.presTk, tk, 0, section, 'Novi turnir', later, later, 60, '', 'draft']],
        ];
    };
    const reads = (): Array<[feature: string, proc: string, params: unknown[], set: string]> => {
        const from = `${today.slice(0, 4)}-01-01`; const near = addDays(today, -20); const to = addDays(today, 20); const year = Number(today.slice(0, 4));
        return [
            ['membersRegister', 'ClubMembersRegisterGet', [u.sec, nk, today, 1], 'register'],
            ['medical', 'ClubMedicalList', [u.sec, nk, 0, '', 0, null], 'members'], ['medical', 'ClubMedicalList', [u.sec, nk, 0, '', 1, null], 'members'],
            ['coaches', 'ClubCoachesList', [u.sec, nk], 'coaches'], ['coaches', 'CoachProfileGet', [u.coach, nk, 0], 'profile'],
            ['background', 'BackgroundList', [u.pres, nk, null], 'people'],
            ['treasury', 'ClubTreasuryGet', [u.treas, nk], 'accounts'], ['treasury', 'ClubTreasuryExportGet', [u.treas, nk, from, today], 'accounts'], ['treasury', 'ClubTreasuryBooksGet', [u.treas, nk, from, today], ''],
            ['decisions', 'ClubDecisionsList', [u.pres, nk, year, '', 0], 'access'], ['decisions', 'ClubDecisionsList', [u.pres, nk, year, '', 1], 'club'],
            ['votes', 'ClubStatuteGet', [u.pres, nk], ''], ['votes', 'ClubVotesList', [u.pres, nk], ''],
            ['volunteers', 'ClubVolunteersGet', [u.pres, nk, year], 'my'], ['volunteers', 'ClubVolunteerReportGet', [u.pres, nk, year], ''], ['volunteers', 'VolunteeringMine', [u.mama], ''],
            ['courts', 'ClubCourtsGet', [u.presTk, tk], 'courts'], ['booking', 'BookingDayGet', [u.player, tk, today], 'courts'], ['booking', 'ClubBookingsList', [u.presTk, tk, near, to, 0], ''],
            ['courtPrices', 'ClubCourtPricesGet', [u.presTk, tk], ''], ['lessons', 'ClubLessonsGet', [u.presTk, tk], ''], ['lessons', 'ClubLessonsList', [u.presTk, tk, near, to, 0], ''],
            ['ladder', 'ClubLaddersGet', [u.presTk, tk], 'ladders'], ['tournaments', 'ClubTournamentsGet', [u.presTk, tk], 'tournaments'],
        ];
    };
    const TABLES = ['MedicalChecks', 'CoachProfiles', 'BackgroundChecks', 'TreasuryEntries', 'Decisions', 'ClubStatutes', 'VolunteerActions', 'Places', 'Bookings', 'CourtPriceRules', 'LessonTypes', 'Ladders', 'Tournaments', 'ClubMembers', 'Charges'];
    const counts = async (): Promise<Record<string, unknown>> => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, (await one(`SELECT COUNT(*) AS n FROM \`${t}\``))['n']])));
    const shape = async (): Promise<Array<{ p: string; exit: number; sets: Record<string, number> }>> => {
        const out = [];
        for (const [, p, params, set] of reads()) {
            const r = await call(p, params);
            if (set) expect({ p, has: (r[set] ?? []).length > 0 }).toEqual({ p, has: true });
            out.push({ p, exit: r.exit, sets: Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'exit').map(([k, v]) => [k, (v as Row[]).length])) });
        }
        return out;
    };

    it('EVERY FEATURE OF UPRAVA AND TERENI, WITH THE SWITCH OFF: a club that does not pay reads and exports as before, enters nothing, loses nothing', async () => {
        const w = await writes();
        const paidFeatures = Object.entries(PLAN_FEATURES).filter(([, need]) => need !== 'free').map(([f]) => f).sort();
        expect([...new Set(w.map(([f]) => f))].sort()).toEqual(paidFeatures);                                       // no feature forgotten here
        expect([...new Set(reads().map(([f]) => f))].filter((f) => f !== 'membersRegister').sort()).toEqual(paidFeatures);
        await clean();
        const open = await shape();
        expect(open.filter((r) => r.exit !== 0)).toEqual([]);
        await beta(false);
        // free days over, late past the days of patience (both clubs have both parts)
        for (const c of [nk, tk]) await agree(c, today, { plan: 2, courts: 1, free: addDays(today, -20) });
        const before = await counts();
        for (const [f, p, params] of w) expect({ f, p, code: (await call(p, params)).exit }).toEqual({ f, p, code: PLAN_FEATURES[f] === 'uprava' ? 117401 : 117403 });
        expect(await shape()).toEqual(open);                                                                        // the same sets, the same number of rows
        expect(await counts()).toEqual(before);
        // the clients' list says the same
        const ro = (await call('ClubsMine', [u.pres]))['readOnly'];
        expect(ro.filter((x) => x['ClubID'] === nk).map((x) => String(x['Feature'])).sort()).toEqual(paidFeatures);
    });

    it('what stays open then: a ban, a cancelled action, a booking given back, the club\'s whole export; the free core works on', async () => {
        const later = addDays(today, 4);
        await beta(true);
        const act = Number((await call('ClubVolunteerActionSave', [u.pres, nk, 0, 'Uređenje', '', '', '', later, null, later, null, 2, 0, 0, 0, 0, '', 0, 0, 0, '', 'physical']))['action'][0]['ActionID']);
        const court = Number((await one("SELECT MIN(`PlaceID`) AS id FROM `Places` WHERE `ClubID` = ? AND `Kind` = 'court'", [tk]))['id']);
        const [ins] = await conn.query("INSERT INTO `Bookings` (`ClubID`, `PlaceID`, `BookedByUserID`, `ForName`, `StartLocal`, `EndLocal`, `StartUtc`, `EndUtc`) VALUES (?, ?, ?, 'Gost', ?, ?, ?, ?)", [tk, court, u.presTk, `${later} 05:00:00`, `${later} 06:00:00`, `${later} 04:00:00`, `${later} 05:00:00`]);
        await beta(false);
        expect((await call('ClubVolunteerActionStatus', [u.pres, act, 'closed', ''])).exit).toBe(117401);
        expect((await call('ClubVolunteerActionStatus', [u.pres, act, 'cancelled', 'Kiša'])).exit).toBe(0);
        expect((await call('BookingCancel', [u.presTk, (ins as { insertId: number }).insertId, '', 0])).exit).toBe(0);
        const ban = await call('ChildWorkBanCreate', [u.pres, nk, u.coach, 'charges', today, null, null]);
        expect([117401]).not.toContain(ban.exit);
        expect((await call('BackgroundList', [u.pres, nk, null]))['my'][0]).toMatchObject({ CanWrite: 0, CanBan: 1 });
        expect((await call('ClubTreasuryGet', [u.treas, nk]))['club'][0]).toMatchObject({ CanWrite: 0 });
        expect((await call('ClubStatuteGet', [u.pres, nk])).exit).toBe(0);
        const [q] = await conn.query("INSERT INTO `ClubExports` (`ClubID`, `Kind`, `RequestedByUserID`, `Status`) VALUES (?, 'export', ?, 'running')", [nk, u.pres]);
        const whole = await call('ClubExportData', [(q as { insertId: number }).insertId]);
        expect(whole.exit).toBe(0); expect(whole['members'].length).toBeGreaterThan(0);
        // the core: a member's fee, an announcement's reach, attendance do not ask the plan (subscriptions.spec.ts reads every proc); one of them here
        expect((await call('ClubsMine', [u.pres])).exit).toBe(0);
    });

    it('late then paid: writing is back the same day; the days of patience hold the club\'s own plan; only Tereni opens only Tereni', async () => {
        const uprava = (await writes()).find(([f]) => f === 'votes'); const tereni = (await writes()).find(([f]) => f === 'courtPrices');
        if (!uprava || !tereni) throw new Error('writes');
        const codes = async (): Promise<number[]> => [(await call(uprava[1], uprava[2])).exit, (await call(tereni[1], tereni[2])).exit];
        const opened = (n: number): boolean => ![117401, 117403].includes(n);
        await clean();
        for (const c of [nk, tk]) await agree(c, today, { plan: 2, courts: 1, free: addDays(today, -15) });
        expect(await codes()).toEqual([117401, 117403]);
        for (const c of [nk, tk]) expect((await pay(c, today, addDays(today, -14))).exit).toBe(0);
        expect((await codes()).map(opened)).toEqual([true, true]);
        await clean();
        for (const c of [nk, tk]) await agree(c, today, { plan: 1, courts: 1, free: addDays(today, -14) });          // the last day of patience
        expect((await codes()).map(opened)).toEqual([false, true]);
        for (const c of [nk, tk]) await agree(c, today, { plan: 1, courts: 0, free: today });                         // the last free day
        expect((await codes()).map(opened)).toEqual([true, true]);
        await beta(true);
    });

    it('the view and SubscriptionFill against their twins coverOf and stateOf, on 60 random clubs', async () => {
        const rnd = (n: number): number => Math.floor(Math.random() * n);
        await clean();
        for (let i = 0; i < 60; i++) {
            const isBeta = rnd(3) === 0; const plan = 1 + rnd(2) as 1 | 2; const courts = rnd(2) as 0 | 1;
            const free = rnd(5) === 0 ? null : addDays(today, rnd(80) - 60);
            const startsOn = addDays(today, rnd(60) - 50);
            await conn.query('DELETE FROM `SubscriptionPayments`'); await beta(isBeta); await config('subscription_starts_on', startsOn);
            await agree(nk, today, { plan, courts, free });
            const paid = rnd(2) === 0 ? null : addDays(today, rnd(60) - 30);
            if (paid) await conn.query("INSERT INTO `SubscriptionPayments` (`ClubID`, `PaidOn`, `AmountCents`, `ExpectedCents`, `PlanID`, `Courts`, `Period`, `Periods`, `PeriodFrom`, `PeriodUntil`, `AnchorDay`) VALUES (?, ?, 1, 1, 2, 0, 'month', 1, ?, ?, 1)", [nk, today, addDays(paid, -30), paid]);
            const v = await one('SELECT * FROM `ClubCover` WHERE `ClubID` = ?', [nk]);
            const c = coverOf({ sub: { freeUntil: free, courts: courts === 1 }, planID: plan, paidUntil: paid, startsOn, graceDays: 14, beta: isBeta, today });
            expect({ i, free: v['FreeUntil'], covered: v['CoveredUntil'], open: v['OpenUntil'], due: Number(v['Due']) === 1, uprava: Number(v['EffPlanID']) > 1, tereni: Number(v['EffCourts']) === 1 })
                .toEqual({ i, free: c.freeUntil, covered: c.coveredUntil, open: c.openUntil, due: c.due, uprava: c.uprava, tereni: c.tereni });
            expect({ i, s: (await get(nk, today))['State'] }).toEqual({ i, s: stateOf(c, paid, today, 14) });
        }
        await beta(true);
    });
});
