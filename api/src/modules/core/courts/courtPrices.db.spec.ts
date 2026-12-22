import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { DEFAULT_RULES, addDays, type CourtRules } from './bookingRules';
import {
    COURT_PLAN_NO, bookingChargeName, courtPrice, fromMinutes, monthlyChargeName, noShowChargeName, priceRuleClash, type PriceRule,
} from './courtPriceRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * TASK 71 ON THE REAL DATABASE (PLAN §4.18 steps 11-16): court prices on the member's account, on the demo's TK Primjer (its
 * three courts: Teren 1 and 2 with lights, Teren 3 without; Boris Lobić an adult member with an account, Mia Servić a child
 * whose mother books for her). A default bank account is added here, so the charges get their slips.
 *
 *   npx jest courtPrices.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 *
 *  1. THE TWIN: CourtPriceFill = courtPrice() on 1 000 random asks over random rules (windows, periods, guests, lights)
 *  2. the rules never overlap in one scope (118078) and priceRuleClash says which; a court's own over the club's is no overlap
 *  3. the task's prices: members free in the day and 8 EUR an hour after 18:00, guests 12 EUR; a member with a guest 19-20 = 12 EUR;
 *     PER BOOKING its charge at once, with its reference, name, due date and slip
 *  4. cancelled in time the charge goes (what was paid becomes a credit, and pays the next one); late the club's rule
 *     (all, half, none) unless waived
 *  5. MONTHLY over two runs: one charge per member and month, then nothing more; the daily step the same
 *  6. a no-show keeps the price and adds the club's fee as its own charge; taken back it goes; before the start 118082
 *  7. the overdue stop: a member above the club's amount books nothing (118080, and the day says so), staff still can
 *  8. who: the president and the treasurer price; the feature off = free
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

/** A repeatable random 0..n-1 (mulberry32). */
const randomOf = (seed: number): ((n: number) => number) => {
    let a = seed >>> 0;
    return (n: number): number => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return (((t ^ (t >>> 14)) >>> 0) % n);
    };
};

describeWithMysql('court prices on the member\'s account, on the real database (task 71)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let club = 0;
    const u: Record<string, number> = {};
    const court: Record<string, number> = {};
    const member: Record<string, number> = {};
    let today = '';

    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const one = async (sql: string, p: unknown[] = []): Promise<Row> => (await rows(sql, p))[0] ?? {};
    const parse = (res: unknown): Sets => {
        const out = { exit: -1 } as Sets;
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Row;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const tag = first['_set'];
            if (typeof tag === 'string' && tag) out[tag] = rs as Row[];
        }
        return out;
    };
    const call = async (name: string, params: unknown[]): Promise<Sets> =>
        parse((await conn.query<RowDataPacket[][]>(`CALL \`${name}\`(${params.map(() => '?').join(', ')})`, params))[0]);
    const userOf = async (email: string): Promise<number> => Number((await one('SELECT `UserID` FROM `Users` WHERE `Email` = ?', [email]))['UserID'] ?? 0);
    const book = (by: number, placeID: number, start: string, end: string, forMember: number, forName = '', players: unknown[] = []): Promise<Sets> =>
        call('BookingCreate', [by, club, placeID, `${start}:00`, `${end}:00`, forMember, forName, JSON.stringify(players)]);
    const bookingOf = (got: Sets): Row => got['booking']?.[0] ?? {};
    const setRules = async (r: Partial<CourtRules>): Promise<void> => {
        const x = { ...DEFAULT_RULES, ...r };
        expect((await call('ClubCourtRulesSave', [u.pres, club, x.SlotMinutes, x.MinMinutes, x.MaxMinutes, x.DaysAhead, x.MaxOpen, x.CancelHours, x.MembersSeeNames])).exit).toBe(0);
    };
    const settings = async (s: Partial<{ Billing: string; DueDays: number; LateCancel: string; NoShowCents: number; StopOverdueCents: number }>): Promise<void> => {
        const x = { Billing: 'booking', DueDays: 8, LateCancel: 'all', NoShowCents: 0, StopOverdueCents: 0, ...s };
        expect((await call('ClubCourtPriceSettingsSave', [u.pres, club, x.Billing, x.DueDays, x.LateCancel, x.NoShowCents, x.StopOverdueCents])).exit).toBe(0);
    };
    const saveRule = (by: number, r: Partial<PriceRule> & { FromTime: string; ToTime: string }): Promise<Sets> =>
        call('ClubCourtPriceRuleSave', [by, club, r.RuleID ?? 0, r.PlaceID ?? 0, r.Label ?? '', r.Days ?? 127, r.FromTime, r.ToTime, r.FromDate ?? null,
            r.ToDate ?? null, r.MemberCents ?? 0, r.GuestCents ?? 0, r.LightsCents ?? 0]);
    const clearAll = async (): Promise<void> => {
        await conn.query("UPDATE `Bookings` SET `Status` = 'cancelled', `CancelledBy` = 'staff', `CancelReason` = 'spec' WHERE `ClubID` = ? AND `Status` = 'booked'", [club]);
        await conn.query('DELETE FROM `CourtPriceRules` WHERE `ClubID` = ?', [club]);
        // the earlier tests' open court charges go too: a credit would pay them first
        await conn.query("UPDATE `Charges` SET `Status` = 'cancelled', `Reason` = 'spec' WHERE `ClubID` = ? AND `IncomeType` = 'court' AND `Status` = 'open' AND `PaidCents` = 0", [club]);
    };
    const charge = (id: unknown): Promise<Row> => one('SELECT `ChargeID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `AmountCents`, `PaidCents`, `Status`, `Reason`, '
        + "DATE_FORMAT(`DueDate`, '%Y-%m-%d') AS `DueDate`, `Reference` FROM `Charges` WHERE `ChargeID` = ?", [Number(id ?? 0)]);
    /** The task's two rules: members free until 18:00 and 8 EUR after, guests 12 EUR all day. */
    const taskRules = async (): Promise<void> => {
        expect((await saveRule(u.pres, { Label: 'Dan', FromTime: '07:00', ToTime: '18:00', MemberCents: 0, GuestCents: 1200 })).exit).toBe(0);
        expect((await saveRule(u.pres, { Label: 'Večer', FromTime: '18:00', ToTime: '24:00', MemberCents: 800, GuestCents: 1200 })).exit).toBe(0);
    };
    /** Today + n, 'YYYY-MM-DD'. */
    const day = (n: number): string => addDays(today, n);
    /** The first weekday (Mon-Fri) from today + n: the demo's hours are 08-22 then in winter and summer alike. */
    const wd = (n: number): string => {
        let d = day(n);
        while ([0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay())) d = addDays(d, 1);
        return d;
    };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4' });
        club = Number((await one("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer'"))['ClubID'] ?? 0);
        if (!club) throw new Error('the demo needs TK Primjer');
        u.pres = await userOf('predsjednik.tk@naterenu.test');
        u.coach = await userOf('trener.tk@naterenu.test');
        u.mama = await userOf('mama.servic@naterenu.test');
        u.boris = await userOf('igrac.tk@naterenu.test');
        u.treas = await userOf('mama.kovac@naterenu.test');      // made TK Primjer's treasurer below (no member of it)
        for (const [k, v] of Object.entries(u)) if (!v) throw new Error(`the demo has no ${k}`);
        for (const r of await rows("SELECT `PlaceID`, `Name` FROM `Places` WHERE `ClubID` = ? AND `Kind` = 'court'", [club])) court[String(r['Name']).replace('Teren ', 't')] = Number(r['PlaceID']);
        for (const r of await rows('SELECT `MemberID`, `MemberNo` FROM `ClubMembers` WHERE `ClubID` = ?', [club])) member[`n${String(r['MemberNo'])}`] = Number(r['MemberID']);
        await conn.query("INSERT INTO `ClubBankAccounts` (`ClubID`, `Iban`, `BankName`, `HolderName`, `OpeningBalance`, `OpeningDate`, `IsDefault`) VALUES (?, 'HR1210010051863000160', 'Demo banka', 'TENISKI KLUB PRIMJER', 0, '2026-08-01', 1)", [club]);
        // a treasurer for the money (the president has every right already)
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`, `GivenByUserID`) VALUES (?, ?, 'treasurer', CURDATE(), ?)", [club, u.treas, u.pres]);
        today = String((await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'), '%Y-%m-%d') AS d"))['d']);
        await clearAll();
        await setRules({ MaxOpen: 20 });
    });
    afterAll(async () => {
        await conn?.end();
        await server().stop();
    });

    it('THE TWIN: CourtPriceFill = courtPrice() on 1 000 random asks over random rules -- windows, periods, guests, lights, a court\'s own over the club\'s', async () => {
        const rnd = randomOf(71);
        const lights: Record<number, boolean> = { [court.t1]: true, [court.t2]: true, [court.t3]: false };
        const courts = [court.t1, court.t2, court.t3];
        let priced = 0;
        let split = 0;
        for (let set = 0; set < 40; set++) {
            await conn.query('DELETE FROM `CourtPriceRules` WHERE `ClubID` = ?', [club]);
            const rules: PriceRule[] = [];
            for (let k = 0, n = 1 + rnd(6); k < n; k++) {
                const from = 30 * rnd(47);
                const to = from + 30 * (1 + rnd((1440 - from) / 30));
                const fromDate = rnd(3) === 0 ? day(rnd(120) - 40) : null;
                const toDate = rnd(3) === 0 ? day(rnd(120) - 10) : null;
                const r = {
                    PlaceID: rnd(2) === 0 ? null : courts[rnd(3)], Label: `R${String(k)}`, Days: 1 + rnd(127), FromTime: fromMinutes(from), ToTime: fromMinutes(to),
                    FromDate: fromDate, ToDate: toDate, MemberCents: 50 * rnd(40), GuestCents: 50 * rnd(60), LightsCents: 25 * rnd(20),
                };
                const [res] = await conn.query<RowDataPacket[]>('INSERT INTO `CourtPriceRules` (`ClubID`, `PlaceID`, `Label`, `Days`, `FromTime`, `ToTime`, `FromDate`, `ToDate`, `MemberCents`, `GuestCents`, `LightsCents`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [club, r.PlaceID, r.Label, r.Days, `${r.FromTime}:00`, `${r.ToTime}:00`, r.FromDate, r.ToDate, r.MemberCents, r.GuestCents, r.LightsCents]);
                rules.push({ RuleID: Number((res as unknown as { insertId: number }).insertId), ...r });
            }
            for (let a = 0; a < 25; a++) {
                const start = 30 * rnd(47);
                const end = start + 30 * (1 + rnd(Math.min(16, (1440 - start) / 30)));
                const ask = { placeID: courts[rnd(3)], day: day(rnd(150) - 50), start, end, guest: rnd(2) === 0, lights: false };
                ask.lights = lights[ask.placeID];
                await conn.query('CALL `CourtPriceFill`(?, ?, ?, ?, ?, ?, @tw)', [club, ask.placeID, ask.day, ask.start, ask.end, ask.guest ? 1 : 0]);
                const cents = Number((await one('SELECT @tw AS c'))['c']);
                const lines = (await rows('SELECT `FromMin`, `ToMin`, `Minutes`, `RuleID`, `PerHour`, `LightsPerHour`, `Label` FROM `tmpCourtPriceLines` ORDER BY `FromMin`'))
                    .map((l) => ({ From: Number(l['FromMin']), To: Number(l['ToMin']), Minutes: Number(l['Minutes']), PerHour: Number(l['PerHour']),
                        LightsPerHour: Number(l['LightsPerHour']), RuleID: l['RuleID'] === null ? null : Number(l['RuleID']), Label: String(l['Label']) }));
                const want = courtPrice(rules, ask);
                expect({ set, a, ask, cents, lines }).toEqual({ set, a, ask, cents: want.cents, lines: want.lines });
                if (want.cents > 0) priced++;
                if (want.lines.length > 1) split++;
            }
        }
        // the asks met prices and rule edges inside a booking, not only free time
        expect(priced).toBeGreaterThan(200);
        expect(split).toBeGreaterThan(100);
        await clearAll();
    });

    it('THE RULES NEVER OVERLAP IN ONE SCOPE (118078), and priceRuleClash names the same rule; a court\'s own over the club\'s is no overlap', async () => {
        await clearAll();
        const evening = await saveRule(u.pres, { Label: 'Večer', Days: 31, FromTime: '18:00', ToTime: '24:00', MemberCents: 800, GuestCents: 1200 });
        expect(evening.exit).toBe(0);
        const eveningID = Number(evening['rule'][0]['RuleID']);
        expect((await saveRule(u.pres, { Label: 'Petak', Days: 16, FromTime: '20:00', ToTime: '22:00', MemberCents: 900 })).exit).toBe(118078);
        expect((await saveRule(u.pres, { Label: 'Vikend', Days: 96, FromTime: '18:00', ToTime: '24:00', MemberCents: 900 })).exit).toBe(0);   // other days
        expect((await saveRule(u.pres, { Label: 'Dan', Days: 31, FromTime: '07:00', ToTime: '18:00' })).exit).toBe(0);                      // touching at 18:00
        expect((await saveRule(u.pres, { Label: 'Teren 1', PlaceID: court.t1, Days: 31, FromTime: '19:00', ToTime: '21:00', MemberCents: 1000 })).exit).toBe(0);
        expect((await saveRule(u.pres, { Label: 'Teren 1 b', PlaceID: court.t1, Days: 1, FromTime: '20:00', ToTime: '21:00' })).exit).toBe(118078);
        expect((await saveRule(u.pres, { Label: 'Ljeto', Days: 31, FromTime: '18:00', ToTime: '24:00', FromDate: '2030-04-01', ToDate: '2030-10-31' })).exit).toBe(118078); // the evening is all year
        // the rule changed in place does not meet itself
        expect((await saveRule(u.pres, { RuleID: eveningID, Label: 'Večer', Days: 31, FromTime: '18:00', ToTime: '23:00', MemberCents: 800, GuestCents: 1200 })).exit).toBe(0);
        // random candidates: the proc refuses exactly where priceRuleClash finds a rule
        const rnd = randomOf(7171);
        let refused = 0;
        for (let i = 0; i < 150; i++) {
            const have = (await call('ClubCourtPricesGet', [u.pres, club]))['rules'].map((r): PriceRule => ({
                RuleID: Number(r['RuleID']), PlaceID: r['PlaceID'] === null ? null : Number(r['PlaceID']), Label: String(r['Label']), Days: Number(r['Days']),
                FromTime: String(r['FromTime']), ToTime: String(r['ToTime']), FromDate: (r['FromDate'] as string | null) ?? null, ToDate: (r['ToDate'] as string | null) ?? null,
                MemberCents: Number(r['MemberCents']), GuestCents: Number(r['GuestCents']), LightsCents: Number(r['LightsCents']),
            }));
            const from = 30 * rnd(47);
            const to = from + 30 * (1 + rnd(Math.min(8, (1440 - from) / 30)));
            const year = 2027 + rnd(3);
            const cand: PriceRule = {
                RuleID: 0, PlaceID: [null, court.t1, court.t2][rnd(3)], Label: `C${String(i)}`, Days: 1 << rnd(7), FromTime: fromMinutes(from), ToTime: fromMinutes(to),
                FromDate: rnd(2) === 0 ? null : `${String(year)}-0${String(1 + rnd(5))}-01`, ToDate: rnd(2) === 0 ? null : `${String(year)}-0${String(5 + rnd(4))}-28`,
                MemberCents: 100, GuestCents: 200, LightsCents: 0,
            };
            const want = priceRuleClash(have, cand);
            const got = await saveRule(u.pres, cand);
            expect({ i, cand, code: got.exit }).toEqual({ i, cand, code: want ? 118078 : 0 });
            if (want) refused++;
        }
        expect(refused).toBeGreaterThan(20);
        // the rule's data (118077), the roles, no such rule (118081), no such court (118051)
        expect((await saveRule(u.pres, { FromTime: '18:00', ToTime: '18:00' })).exit).toBe(118077);
        expect((await saveRule(u.pres, { FromTime: '18:15', ToTime: '19:00' })).exit).toBe(118077);
        expect((await saveRule(u.pres, { Days: 0, FromTime: '18:00', ToTime: '19:00' })).exit).toBe(118077);
        expect((await saveRule(u.pres, { FromTime: '06:00', ToTime: '07:00', FromDate: '2030-05-01', ToDate: '2030-04-01' })).exit).toBe(118077);
        expect((await saveRule(u.pres, { FromTime: '06:00', ToTime: '07:00', MemberCents: 100001 })).exit).toBe(118077);
        expect((await saveRule(u.coach, { FromTime: '06:00', ToTime: '07:00' })).exit).toBe(117002);
        expect((await saveRule(u.boris, { FromTime: '06:00', ToTime: '07:00' })).exit).toBe(117001);
        expect((await saveRule(u.treas, { RuleID: 999999, FromTime: '06:00', ToTime: '07:00' })).exit).toBe(118081);   // the treasurer
        expect((await saveRule(u.pres, { PlaceID: 999999, FromTime: '06:00', ToTime: '07:00' })).exit).toBe(118051);
        expect((await call('ClubCourtPriceRuleDelete', [u.pres, club, eveningID])).exit).toBe(0);
        expect((await call('ClubCourtPriceRuleDelete', [u.pres, club, eveningID])).exit).toBe(118081);
        await clearAll();
    });

    it('THE TASK\'S PRICES, PER BOOKING: a member with a guest 19-20 pays 12 EUR, alone 8 EUR, in the day 0; the charge at once with its slip', async () => {
        await clearAll();
        await taskRules();
        await settings({ Billing: 'booking', DueDays: 8 });
        const d = wd(2);
        // the summary's twin: BookingDayGet sends the rules the app prices with
        const sheet = await call('BookingDayGet', [u.boris, club, d]);
        expect(sheet['my'][0]).toMatchObject({ PricesOn: 1, Billing: 'booking' });
        const rules = sheet['priceRules'].map((r): PriceRule => ({ RuleID: Number(r['RuleID']), PlaceID: null, Label: String(r['Label']), Days: Number(r['Days']),
            FromTime: String(r['FromTime']), ToTime: String(r['ToTime']), FromDate: null, ToDate: null, MemberCents: Number(r['MemberCents']),
            GuestCents: Number(r['GuestCents']), LightsCents: Number(r['LightsCents']) }));
        expect(courtPrice(rules, { placeID: court.t1, lights: true, day: d, start: 19 * 60, end: 20 * 60, guest: true }).cents).toBe(1200);
        // with a guest
        const g = await book(u.boris, court.t1, `${d} 19:00`, `${d} 20:00`, member.n2, '', [{ Name: 'Ivo Gost' }]);
        expect(g.exit).toBe(0);
        expect(bookingOf(g)).toMatchObject({ Priced: 1, PriceCents: 1200, PriceGuest: 1, BillCents: 1200 });
        const ch = await charge(bookingOf(g)['ChargeID']);
        const period = d.slice(0, 4) + d.slice(5, 7);
        expect(ch).toMatchObject({ Kind: 'fee', FeePlanID: null, PlanNo: COURT_PLAN_NO + 1, IncomeType: 'court', Period: period, AmountCents: 1200, Status: 'open',
            DueDate: addDays(today, 8), PlanName: bookingChargeName('Teren 1', `${d} 19:00`, `${d} 20:00`) });
        expect(String(ch['Reference'])).toMatch(new RegExp(`^2-${period}-9001\\d$`));
        expect(Number(bookingOf(g)['Slips'])).toBe(1);
        expect(await one("SELECT COUNT(*) AS n FROM `Slips` WHERE `ChargeID` = ? AND `MailState` = 'queued'", [ch['ChargeID']])).toEqual({ n: 1 });
        // the frozen lines
        const page = await call('BookingGet', [u.boris, Number(bookingOf(g)['BookingID'])]);
        const lines = page['booking'][0]['PriceLines'];
        expect(typeof lines === 'string' ? JSON.parse(lines) : lines).toEqual([{ From: 1140, To: 1200, Minutes: 60, PerHour: 1200, LightsPerHour: 0, RuleID: rules[1].RuleID, Label: 'Večer' }]);
        expect(page['charges'].map((c) => [c['For'], Number(c['AmountCents']), c['Status']])).toEqual([['booking', 1200, 'open']]);
        // alone in the evening: 8 EUR, its own charge (P3 9002)
        const alone = await book(u.boris, court.t2, `${d} 20:00`, `${d} 21:00`, member.n2);
        expect(bookingOf(alone)).toMatchObject({ PriceCents: 800, PriceGuest: 0 });
        expect(await charge(bookingOf(alone)['ChargeID'])).toMatchObject({ PlanNo: COURT_PLAN_NO + 2, AmountCents: 800 });
        // the day across 18:00: 17-19 = 0 + 8 EUR; 10-11 free, no charge
        const across = await book(u.mama, court.t3, `${d} 17:00`, `${d} 19:00`, member.n3);
        expect(bookingOf(across)).toMatchObject({ PriceCents: 800 });
        const free = await book(u.mama, court.t3, `${d} 10:00`, `${d} 11:00`, member.n3);
        expect(bookingOf(free)).toMatchObject({ Priced: 1, PriceCents: 0, ChargeID: null });
        // a rule changed later changes no booking
        await conn.query("UPDATE `CourtPriceRules` SET `GuestCents` = 5000 WHERE `ClubID` = ? AND `Label` = 'Večer'", [club]);
        expect(await one('SELECT `PriceCents` FROM `Bookings` WHERE `BookingID` = ?', [Number(bookingOf(g)['BookingID'])])).toEqual({ PriceCents: 1200 });
        // the staff's booking for somebody who is not a member: the guest's price, no charge
        const stranger = await book(u.coach, court.t1, `${d} 21:00`, `${d} 22:00`, 0, 'Marko Gost');
        expect(bookingOf(stranger)).toMatchObject({ PriceGuest: 1, ChargeID: null });
        await clearAll();
    });

    it('CANCELLED IN TIME the charge goes (paid money becomes a credit and pays the next); LATE the club\'s rule -- all, half, none -- unless waived', async () => {
        await clearAll();
        await taskRules();
        await settings({ Billing: 'booking', LateCancel: 'all' });
        await setRules({ MaxOpen: 20, CancelHours: 0 });
        const d = wd(3);
        // in time, paid in cash first
        const b1 = await book(u.boris, court.t1, `${d} 19:00`, `${d} 20:00`, member.n2);
        const c1 = Number(bookingOf(b1)['ChargeID']);
        const cash = await call('ClubCashPaymentAdd', [u.pres, member.n2, 800, JSON.stringify([{ ChargeID: c1, AmountCents: 800 }]), 'Boris Lobić', null, '']);
        expect(cash.exit).toBe(0);
        expect(await charge(c1)).toMatchObject({ Status: 'paid', PaidCents: 800 });
        const cancel1 = await call('BookingCancel', [u.boris, Number(bookingOf(b1)['BookingID']), '', 0]);
        expect(cancel1.exit).toBe(0);
        expect(cancel1['booking'][0]).toMatchObject({ Late: 0, BillCents: 0 });
        expect(await charge(c1)).toMatchObject({ Status: 'cancelled', PaidCents: 0, Reason: 'Rezervacija otkazana na vrijeme' });
        expect(await one('SELECT `CreditCents` FROM `MemberCredits` WHERE `MemberID` = ?', [member.n2])).toEqual({ CreditCents: 800 });
        // the credit pays the next court charge at once
        const b2 = await book(u.boris, court.t1, `${d} 20:00`, `${d} 21:00`, member.n2);
        expect(await charge(bookingOf(b2)['ChargeID'])).toMatchObject({ Status: 'paid', PaidCents: 800 });
        expect(Number((await one('SELECT IFNULL(SUM(`CreditCents`), 0) AS c FROM `MemberCredits` WHERE `MemberID` = ?', [member.n2]))['c'])).toBe(0);
        // a member cannot cancel late; the staff can: 'all' keeps the charge as it is
        await setRules({ MaxOpen: 20, CancelHours: 168 });
        const b3 = await book(u.mama, court.t2, `${d} 19:00`, `${d} 20:00`, member.n3, '', [{ Name: 'Gost' }]);
        expect((await call('BookingCancel', [u.mama, Number(bookingOf(b3)['BookingID']), '', 0])).exit).toBe(118066);
        const late = await call('BookingCancel', [u.coach, Number(bookingOf(b3)['BookingID']), 'Kiša', 0]);
        expect(late['booking'][0]).toMatchObject({ Late: 1, BillCents: 1200 });
        expect(await charge(bookingOf(b3)['ChargeID'])).toMatchObject({ Status: 'open', AmountCents: 1200 });
        // 'half': the old charge goes, a new one for half, named so
        await settings({ Billing: 'booking', LateCancel: 'half' });
        const b4 = await book(u.mama, court.t2, `${d} 20:00`, `${d} 21:00`, member.n3, '', [{ Name: 'Gost' }]);
        const old4 = Number(bookingOf(b4)['ChargeID']);
        const half = await call('BookingCancel', [u.coach, Number(bookingOf(b4)['BookingID']), 'Kiša', 0]);
        expect(half['booking'][0]).toMatchObject({ Late: 1, BillCents: 600 });
        expect(await charge(old4)).toMatchObject({ Status: 'cancelled', Reason: 'Rezervacija otkazana kasno: Kiša' });
        const new4 = Number(half['booking'][0]['ChargeID']);
        expect(new4).not.toBe(old4);
        expect(await charge(new4)).toMatchObject({ Status: 'open', AmountCents: 600, PlanName: bookingChargeName('Teren 2', `${d} 20:00`, `${d} 21:00`, true) });
        // waived (the clash card's cancel for the club's own event): nothing owed
        const b5 = await book(u.mama, court.t3, `${d} 19:00`, `${d} 20:00`, member.n3);
        const waived = await call('BookingCancel', [u.pres, Number(bookingOf(b5)['BookingID']), 'Turnir kluba', 1]);
        expect(waived['booking'][0]).toMatchObject({ Late: 1, BillCents: 0, ChargeID: null });
        expect(await charge(bookingOf(b5)['ChargeID'])).toMatchObject({ Status: 'cancelled' });
        // 'none'
        await settings({ Billing: 'booking', LateCancel: 'none' });
        const b6 = await book(u.mama, court.t3, `${d} 20:00`, `${d} 21:00`, member.n3);
        expect((await call('BookingCancel', [u.coach, Number(bookingOf(b6)['BookingID']), 'Kiša', 0]))['booking'][0]).toMatchObject({ Late: 1, BillCents: 0 });
        expect(await charge(bookingOf(b6)['ChargeID'])).toMatchObject({ Status: 'cancelled' });
        await setRules({ MaxOpen: 20 });
        await clearAll();
    });

    it('MONTHLY, OVER TWO RUNS: the month\'s bookings of a member in ONE charge ("Tereni, <month>: 3 h"), then nothing more; the daily step the same', async () => {
        await clearAll();
        await taskRules();
        await settings({ Billing: 'monthly', DueDays: 10 });
        await setRules({ MaxOpen: 20, CancelHours: 0 });
        const d = wd(2);
        const ids: number[] = [];
        for (const [start, end, place] of [['19:00', '20:00', court.t1], ['20:00', '22:00', court.t1], ['19:00', '20:00', court.t2]] as const) {
            const got = await book(u.boris, place, `${d} ${start}`, `${d} ${end}`, member.n2);
            expect(bookingOf(got)).toMatchObject({ Priced: 1, ChargeID: null });
            ids.push(Number(bookingOf(got)['BookingID']));
        }
        // one more for Mia, one cancelled in time (owes nothing), one free
        ids.push(Number(bookingOf(await book(u.mama, court.t3, `${d} 19:00`, `${d} 20:00`, member.n3))['BookingID']));
        const gone = Number(bookingOf(await book(u.mama, court.t3, `${d} 20:00`, `${d} 21:00`, member.n3))['BookingID']);
        expect((await call('BookingCancel', [u.mama, gone, '', 0])).exit).toBe(0);
        const free = Number(bookingOf(await book(u.mama, court.t3, `${d} 10:00`, `${d} 11:00`, member.n3))['BookingID']);
        // the month is over: they move to the 10th day before the first of this month
        const first = `${today.slice(0, 8)}01`;
        const last = addDays(first, -10);
        const period = last.slice(0, 4) + last.slice(5, 7);
        await conn.query('UPDATE `Bookings` SET `StartLocal` = TIMESTAMP(?, TIME(`StartLocal`)), `EndLocal` = TIMESTAMP(?, TIME(`EndLocal`)) WHERE `BookingID` IN (?)',
            [last, last, [...ids, gone, free]]);
        // nothing is charged before the run
        const before = await call('ClubCourtPricesGet', [u.pres, club]);
        const pend = new Map(before['pending'].map((p) => [Number(p['MemberID']), [p['Period'], Number(p['Bookings']), Number(p['Minutes']), Number(p['Cents']), Number(p['Ready'])]]));
        expect(pend.get(member.n2)).toEqual([period, 3, 240, 3200, 1]);
        expect(pend.get(member.n3)).toEqual([period, 1, 60, 800, 1]);
        // a coach does not run it; the treasurer does
        expect((await call('ClubCourtChargesRun', [u.coach, club])).exit).toBe(117002);
        const run = await call('ClubCourtChargesRun', [u.treas, club]);
        expect(run.exit).toBe(0);
        expect(run['run'][0]).toMatchObject({ Charges: 2, Cents: 4000, Slips: 2 });
        const boris = await rows("SELECT `ChargeID`, `PlanNo`, `PlanName`, `AmountCents`, `Period`, DATE_FORMAT(`DueDate`, '%Y-%m-%d') AS `DueDate` FROM `Charges` WHERE `MemberID` = ? AND `IncomeType` = 'court' AND `Status` <> 'cancelled' AND `Period` = ?", [member.n2, period]);
        expect(boris).toEqual([{ ChargeID: boris[0]['ChargeID'], PlanNo: COURT_PLAN_NO, PlanName: monthlyChargeName(period, 240), AmountCents: 3200, Period: period, DueDate: addDays(today, 10) }]);
        expect(String(boris[0]['PlanName'])).toMatch(/^Tereni, [a-zčćžšđ]+ \d{4}: 4 h$/);
        expect((await rows('SELECT DISTINCT `ChargeID` FROM `Bookings` WHERE `BookingID` IN (?)', [ids.slice(0, 3)])).map((r) => Number(r['ChargeID']))).toEqual([Number(boris[0]['ChargeID'])]);
        expect(await one('SELECT `ChargeID` FROM `Bookings` WHERE `BookingID` = ?', [free])).toEqual({ ChargeID: null });
        // THE SECOND RUN ADDS NOTHING; the daily step neither
        expect((await call('ClubCourtChargesRun', [u.treas, club]))['run'][0]).toMatchObject({ Charges: 0, Cents: 0 });
        const daily = await call('CourtChargesDaily', [today]);
        expect(daily['summary'][0]).toMatchObject({ Charges: 0, Failed: 0 });
        // a booking left uncharged (switched from per booking) is swept by the daily step, once
        const late = Number(bookingOf(await book(u.boris, court.t2, `${d} 21:00`, `${d} 22:00`, member.n2))['BookingID']);
        await conn.query('UPDATE `Bookings` SET `StartLocal` = TIMESTAMP(?, TIME(`StartLocal`)), `EndLocal` = TIMESTAMP(?, TIME(`EndLocal`)) WHERE `BookingID` = ?', [last, last, late]);
        const daily2 = await call('CourtChargesDaily', [today]);
        expect(daily2['summary'][0]).toMatchObject({ Charges: 1, Cents: 800, Failed: 0 });
        expect(daily2['clubs'].map((c) => Number(c['ClubID']))).toEqual([club]);
        expect(await charge((await one('SELECT `ChargeID` FROM `Bookings` WHERE `BookingID` = ?', [late]))['ChargeID'])).toMatchObject({ PlanNo: COURT_PLAN_NO + 1, AmountCents: 800 });
        expect((await call('CourtChargesDaily', [today]))['summary'][0]).toMatchObject({ Charges: 0 });
        // this month's bookings wait for their month
        const now = Number(bookingOf(await book(u.boris, court.t1, `${d} 21:00`, `${d} 22:00`, member.n2))['BookingID']);
        expect((await call('ClubCourtChargesRun', [u.pres, club]))['run'][0]).toMatchObject({ Charges: 0 });
        expect(await one('SELECT `ChargeID` FROM `Bookings` WHERE `BookingID` = ?', [now])).toEqual({ ChargeID: null });
        await settings({ Billing: 'booking' });
        await setRules({ MaxOpen: 20 });
        await clearAll();
    });

    it('A NO-SHOW keeps the price and adds the club\'s fee as its own charge; taken back the fee goes; before the start 118082; only staff', async () => {
        await clearAll();
        await taskRules();
        await settings({ Billing: 'booking', NoShowCents: 500 });
        const since = Number((await one('SELECT IFNULL(MAX(`ChargeID`), 0) AS m FROM `Charges`'))['m']);
        const d = wd(1);
        const b = await book(u.boris, court.t1, `${d} 19:00`, `${d} 20:00`, member.n2);
        const id = Number(bookingOf(b)['BookingID']);
        expect((await call('BookingNoShowSet', [u.coach, id, 1])).exit).toBe(118082);          // not started
        // it started half an hour ago
        await conn.query("UPDATE `Bookings` SET `StartLocal` = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb') - INTERVAL 30 MINUTE, `EndLocal` = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb') + INTERVAL 30 MINUTE, `StartUtc` = UTC_TIMESTAMP() - INTERVAL 30 MINUTE, `EndUtc` = UTC_TIMESTAMP() + INTERVAL 30 MINUTE WHERE `BookingID` = ?", [id]);
        expect((await call('BookingNoShowSet', [u.boris, id, 1])).exit).toBe(118065);          // no club role: not his to mark
        expect((await call('BookingGet', [u.coach, id]))['my'][0]).toMatchObject({ CanNoShow: 1, NoShowCents: 500 });
        const on = await call('BookingNoShowSet', [u.coach, id, 1]);
        expect(on.exit).toBe(0);
        const start = String((await one("SELECT DATE_FORMAT(`StartLocal`, '%Y-%m-%d %H:%i') AS s FROM `Bookings` WHERE `BookingID` = ?", [id]))['s']);
        const fee = await charge(on['booking'][0]['FeeChargeID']);
        expect(fee).toMatchObject({ AmountCents: 500, IncomeType: 'court', PlanName: noShowChargeName('Teren 1', start), Status: 'open' });
        expect(Number(fee['PlanNo'])).toBeGreaterThan(COURT_PLAN_NO);
        expect(fee['ChargeID']).not.toBe(bookingOf(b)['ChargeID']);
        const coachName = String((await one("SELECT TRIM(CONCAT(`Name`, ' ', `Surname`)) AS n FROM `Users` WHERE `UserID` = ?", [u.coach]))['n']);
        expect(await one('SELECT `NoShow`, `BillCents`, `NoShowByName` FROM `Bookings` WHERE `BookingID` = ?', [id])).toEqual({ NoShow: 1, BillCents: 800, NoShowByName: coachName });
        expect(await charge(bookingOf(b)['ChargeID'])).toMatchObject({ Status: 'open', AmountCents: 800 });   // the price stays
        // again: nothing more
        expect((await call('BookingNoShowSet', [u.coach, id, 1]))['booking'][0]).toMatchObject({ NoShow: 1, FeeChargeID: on['booking'][0]['FeeChargeID'] });
        expect(Number((await one("SELECT COUNT(*) AS n FROM `Charges` WHERE `MemberID` = ? AND `IncomeType` = 'court' AND `Status` <> 'cancelled' AND `ChargeID` > ?", [member.n2, since]))['n'])).toBe(2);
        // taken back
        const off = await call('BookingNoShowSet', [u.coach, id, 0]);
        expect(off['booking'][0]).toMatchObject({ NoShow: 0, FeeChargeID: null });
        expect(await charge(fee['ChargeID'])).toMatchObject({ Status: 'cancelled', Reason: 'Nedolazak povučen' });
        // with no fee, a no-show is only the mark
        await settings({ Billing: 'booking', NoShowCents: 0 });
        expect((await call('BookingNoShowSet', [u.coach, id, 1]))['booking'][0]).toMatchObject({ NoShow: 1, FeeChargeID: null });
        await clearAll();
    });

    it('THE OVERDUE STOP: a member above the club\'s amount books nothing (118080, and the day says so before); staff still can; off by default', async () => {
        await clearAll();
        await taskRules();
        await settings({ Billing: 'booking', StopOverdueCents: 0 });
        await conn.query("INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `BaseCents`, `AmountCents`, `DueDate`, `EntryDate`, `Reference`) VALUES (?, ?, 'fee', 1, 'Članarina', 'membership', '202601', 3000, 3000, '2026-01-15', '2026-01-01', '')", [club, member.n2]);
        const d = wd(2);
        const free = await book(u.boris, court.t1, `${d} 19:00`, `${d} 20:00`, member.n2);
        expect(free.exit).toBe(0);                                              // off by default
        await settings({ Billing: 'booking', StopOverdueCents: 2000 });
        const sheet = await call('BookingDayGet', [u.boris, club, d]);
        expect(sheet['mine'][0]).toMatchObject({ MemberID: member.n2, OverdueCents: 3000, Stopped: 1 });
        expect(sheet['my'][0]).toMatchObject({ StopOverdueCents: 2000 });
        expect((await book(u.boris, court.t1, `${d} 20:00`, `${d} 21:00`, member.n2)).exit).toBe(118080);
        expect((await book(u.coach, court.t1, `${d} 20:00`, `${d} 21:00`, member.n2)).exit).toBe(0);   // staff book for him
        expect(((await call('BookingDayGet', [u.coach, club, d]))['mine'] ?? []).every((m) => Number(m['Stopped']) === 0)).toBe(true);
        // a court charge not yet due does not count; above the amount it does
        await settings({ Billing: 'booking', StopOverdueCents: 5000 });
        expect((await book(u.boris, court.t2, `${d} 20:00`, `${d} 21:00`, member.n2)).exit).toBe(0);
        await conn.query("UPDATE `Charges` SET `Status` = 'cancelled' WHERE `MemberID` = ? AND `PlanNo` = 1 AND `Period` = '202601'", [member.n2]);
        await settings({ Billing: 'booking', StopOverdueCents: 0 });
        await clearAll();
    });

    it('WHO AND WHEN: the settings\' checks (118079); the prices page the president\'s and the treasurer\'s; the feature off = free, and a cancel then still works', async () => {
        await settings({});
        expect((await call('ClubCourtPriceSettingsSave', [u.pres, club, 'weekly', 8, 'all', 0, 0])).exit).toBe(118079);
        expect((await call('ClubCourtPriceSettingsSave', [u.pres, club, 'booking', 91, 'all', 0, 0])).exit).toBe(118079);
        expect((await call('ClubCourtPriceSettingsSave', [u.pres, club, 'booking', 8, 'most', 0, 0])).exit).toBe(118079);
        expect((await call('ClubCourtPriceSettingsSave', [u.pres, club, 'booking', 8, 'all', 100001, 0])).exit).toBe(118079);
        expect((await call('ClubCourtPriceSettingsSave', [u.coach, club, 'booking', 8, 'all', 0, 0])).exit).toBe(117002);
        expect((await call('ClubCourtPricesGet', [u.coach, club])).exit).toBe(117002);
        const page = await call('ClubCourtPricesGet', [u.treas, club]);
        expect(page.exit).toBe(0);
        expect(page['my'][0]).toMatchObject({ CanPrice: 1, FiscalNotice: 0 });
        expect((await call('ClubCourtsGet', [u.coach, club]))['my'][0]).toMatchObject({ PricesOn: 1, CanPrice: 0 });
        expect((await call('ClubCourtsGet', [u.pres, club]))['my'][0]).toMatchObject({ PricesOn: 1, CanPrice: 1 });
        // a club in VAT gets the fiscal notice
        await conn.query('UPDATE `Clubs` SET `InVat` = 1 WHERE `ClubID` = ?', [club]);
        expect((await call('ClubCourtPricesGet', [u.pres, club]))['my'][0]).toMatchObject({ FiscalNotice: 1 });
        await conn.query('UPDATE `Clubs` SET `InVat` = 0 WHERE `ClubID` = ?', [club]);
        // the feature switched off: no price, the page refused, a booking made before still cancels
        await clearAll();
        await taskRules();
        const d = wd(2);
        const priced = await book(u.boris, court.t1, `${d} 19:00`, `${d} 20:00`, member.n2);
        expect(bookingOf(priced)).toMatchObject({ PriceCents: 800 });
        expect((await call('ClubFeatureSet', [u.pres, club, 'courtPrices', 0])).exit).toBe(0);
        const offBooking = await book(u.boris, court.t2, `${d} 19:00`, `${d} 20:00`, member.n2);
        expect(bookingOf(offBooking)).toMatchObject({ Priced: 0, PriceCents: 0, ChargeID: null });
        expect((await call('ClubCourtPricesGet', [u.pres, club])).exit).toBe(118037);
        expect((await call('BookingDayGet', [u.boris, club, d]))['my'][0]).toMatchObject({ PricesOn: 0 });
        expect((await call('BookingCancel', [u.boris, Number(bookingOf(priced)['BookingID']), '', 0])).exit).toBe(0);
        expect(await charge(bookingOf(priced)['ChargeID'])).toMatchObject({ Status: 'cancelled' });
        expect((await call('ClubFeatureSet', [u.pres, club, 'courtPrices', 1])).exit).toBe(0);
        await clearAll();
    });
});
