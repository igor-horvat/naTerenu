import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import {
    DEFAULT_RULES, addDays, bookingRefusal, courtHoursOn, expandBlocks, freeStarts, rulesProblem, type BlockRow, type CourtRules, type HoursRow, type PeriodRow,
} from './bookingRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * TASK 70 ON THE REAL DATABASE (PLAN §4.18): courts and the booking calendar, on the demo's TK Primjer (demoCourts.sql: Teren
 * 1-3, the hours Zima / Ljeto, the U10 series on Teren 2 on weekdays 16-18, the Monday block on Teren 3, two bookings).
 *
 *   npx jest courts.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 *
 *  1. an adult member books Teren 1 tomorrow 18-19; the same slot is refused to the next person; touching ends are free
 *  2. PARALLEL: eight connections book one slot at the same moment -- exactly one booking, seven 118058
 *  3. hours and periods: CourtHoursFill = courtHoursOn for every court and day of 60; a court's own period; the save's checks
 *  4. blocks from events and series: the series hides its slots, the coach's new event over a booking shows it (bookingClashes),
 *     the board's block (CourtBlocksFill = expandBlocks) refuses and shows the bookings under it
 *  5. THE TWIN: BookingCreate's code = bookingRefusal() on 240 random asks, as staff and as a member
 *  6. the cancel window; the board's cancel with a reason and the booker's alert
 *  7. who may book for whom: own, a guardian's child, never a helper, another family or a stranger; staff for anyone; the players
 *  8. the switch off; NK Primjer (football) has no courts anywhere
 *  9. setup and paused
 * 10. what a member sees of other bookings ("zauzeto", unless the club shows names); never a contact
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

describeWithMysql('courts and the booking calendar, on the real database (task 70)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let club = 0;
    let nk = 0;
    let nkPres = 0;
    const u: Record<string, number> = {};
    const court: Record<string, number> = {};
    const member: Record<string, number> = {};
    let today = '';
    let tomorrow = '';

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
    const callOn = async (c: Connection, name: string, params: unknown[]): Promise<Sets> =>
        parse((await c.query<RowDataPacket[][]>(`CALL \`${name}\`(${params.map(() => '?').join(', ')})`, params))[0]);
    const call = (name: string, params: unknown[]): Promise<Sets> => callOn(conn, name, params);
    const userOf = async (email: string): Promise<number> => Number((await one('SELECT `UserID` FROM `Users` WHERE `Email` = ?', [email]))['UserID'] ?? 0);
    const book = (by: number, placeID: number, start: string, end: string, forMember: number, forName = '', players: unknown[] = []): Promise<Sets> =>
        call('BookingCreate', [by, club, placeID, `${start}:00`, `${end}:00`, forMember, forName, JSON.stringify(players)]);
    const setRules = async (r: Partial<CourtRules>): Promise<void> => {
        const x = { ...DEFAULT_RULES, ...r };
        const got = await call('ClubCourtRulesSave', [u.pres, club, x.SlotMinutes, x.MinMinutes, x.MaxMinutes, x.DaysAhead, x.MaxOpen, x.CancelHours, x.MembersSeeNames]);
        expect(got.exit).toBe(0);
    };
    const dayOf = async (userID: number, day: string): Promise<Sets> => call('BookingDayGet', [userID, club, day]);
    /** The next day from today + n that is a weekday (Mon-Fri) / a Monday. */
    const nextWeekday = (n: number): string => {
        let d = addDays(today, n);
        while ([0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay())) d = addDays(d, 1);
        return d;
    };
    const cancelAll = async (): Promise<void> => {
        await conn.query("UPDATE `Bookings` SET `Status` = 'cancelled', `CancelledBy` = 'staff', `CancelReason` = 'spec' WHERE `ClubID` = ? AND `Status` = 'booked'", [club]);
    };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4' });
        club = Number((await one("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer'"))['ClubID'] ?? 0);
        nk = Number((await one("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer'"))['ClubID'] ?? 0);
        if (!club || !nk) throw new Error('the demo needs TK Primjer and NK Primjer');
        nkPres = Number((await one("SELECT `UserID` FROM `ClubRoles` WHERE `ClubID` = ? AND `Role` = 'president' AND `Active` = 1 LIMIT 1", [nk]))['UserID']);
        u.pres = await userOf('predsjednik.tk@naterenu.test');
        u.coach = await userOf('trener.tk@naterenu.test');
        u.mama = await userOf('mama.servic@naterenu.test');
        u.boris = await userOf('igrac.tk@naterenu.test');
        u.helper = await userOf('baka.horvat@naterenu.test');     // made Mia's helper (pratnja) below
        u.stranger = await userOf('mama.kovac@naterenu.test');    // nobody of TK Primjer
        for (const [k, v] of Object.entries(u)) if (!v) throw new Error(`the demo has no ${k}`);
        for (const r of await rows("SELECT `PlaceID`, `Name` FROM `Places` WHERE `ClubID` = ? AND `Kind` = 'court'", [club])) court[String(r['Name']).replace('Teren ', 't')] = Number(r['PlaceID']);
        for (const r of await rows('SELECT `MemberID`, `MemberNo` FROM `ClubMembers` WHERE `ClubID` = ?', [club])) member[`n${String(r['MemberNo'])}`] = Number(r['MemberID']);
        const mia = Number((await one('SELECT `PersonID` FROM `ClubMembers` WHERE `MemberID` = ?', [member.n3]))['PersonID']);
        await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`, `AddedByUserID`) VALUES (?, ?, 'grandmother', 'helper', ?)", [mia, u.helper, u.mama]);
        today = String((await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'), '%Y-%m-%d') AS d"))['d']);
        tomorrow = addDays(today, 1);
    });
    afterAll(async () => {
        await conn?.end();
        await server().stop();
    });

    it('THE DEMO: three courts with the hours, the U10 series on Teren 2, the Monday block on Teren 3, two bookings on Teren 1', async () => {
        expect(Object.keys(court).sort()).toEqual(['t1', 't2', 't3']);
        const got = await call('ClubCourtsGet', [u.pres, club]);
        expect(got.exit).toBe(0);
        expect(got['courts'].map((r) => [r['Name'], r['Surface'], Number(r['Bookable'])])).toEqual([['Teren 1', 'clay', 1], ['Teren 2', 'clay', 1], ['Teren 3', 'clay', 1]]);
        expect(got['periods'].map((r) => String(r['Name'])).sort()).toEqual(['Ljeto', 'Zima']);
        expect(got['rules'][0]).toMatchObject({ ...DEFAULT_RULES } as Record<string, unknown>);
        expect(got['my'][0]).toMatchObject({ CanEdit: 1, CanBlock: 1 });
        expect((await call('ClubCourtsGet', [u.coach, club]))['my'][0]).toMatchObject({ CanEdit: 0, CanBlock: 0 });
        expect((await call('ClubCourtsGet', [u.boris, club])).exit).toBe(117001);
        const wd = nextWeekday(1);
        const day = await dayOf(u.boris, wd);
        expect(day.exit).toBe(0);
        expect(day['courts'].length).toBe(3);
        const series = (day['busy'] ?? []).filter((b) => Number(b['PlaceID']) === court.t2 && b['Kind'] === 'event');
        expect(series.map((b) => [b['StartLocal'], b['EndLocal'], b['EventKind'], b['Title']])).toEqual([[`${wd} 16:00`, `${wd} 18:00`, 'training', '']]);
        expect(day['mine'].map((m) => Number(m['MemberID']))).toEqual([member.n2]);
        expect((await dayOf(u.mama, wd))['mine'].map((m) => [Number(m['MemberID']), m['Level']])).toEqual([[member.n3, 'full']]);
    });

    it('AN ADULT MEMBER BOOKS TEREN 1 TOMORROW 18-19; the same slot is refused to the next person; touching ends are free', async () => {
        const mine = await book(u.boris, court.t1, `${tomorrow} 18:00`, `${tomorrow} 19:00`, member.n2, '', [{ Name: 'Marko' }]);
        expect(mine.exit).toBe(0);
        const id = Number(mine['booking'][0]['BookingID']);
        expect(await one('SELECT `ForName`, `Source`, `Status`, `BookedByUserID` FROM `Bookings` WHERE `BookingID` = ?', [id])).toEqual({ ForName: 'Boris Lobić', Source: 'member', Status: 'booked', BookedByUserID: u.boris });
        expect((await book(u.mama, court.t1, `${tomorrow} 18:00`, `${tomorrow} 19:00`, member.n3)).exit).toBe(118058);
        expect((await book(u.pres, court.t1, `${tomorrow} 18:00`, `${tomorrow} 19:00`, 0, 'Gost Ivo')).exit).toBe(118058);   // staff too
        // Mia's demo booking is tomorrow 17-18 on Teren 1: 19-20 touches Boris's, and is free
        const touch = await book(u.mama, court.t1, `${tomorrow} 19:00`, `${tomorrow} 20:00`, member.n3);
        expect(touch.exit).toBe(0);
        expect(Number((await one("SELECT COUNT(*) AS n FROM `Bookings` WHERE `PlaceID` = ? AND `Status` = 'booked' AND DATE(`StartLocal`) = ?", [court.t1, tomorrow]))['n'])).toBe(3);
        await conn.query("UPDATE `Bookings` SET `Status` = 'cancelled' WHERE `BookingID` = ?", [Number(touch['booking'][0]['BookingID'])]);
    });

    it('PARALLEL CALLS FOR ONE SLOT: exactly one booking wins, the others get 118058 (the court\'s lock)', async () => {
        const day = addDays(today, 3);
        const conns = await Promise.all(Array.from({ length: 8 }, () => createConnection({ ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4' })));
        try {
            for (let round = 0; round < 3; round++) {
                const start = `${day} ${String(10 + round * 2).padStart(2, '0')}:00:00`;
                const end = `${day} ${String(11 + round * 2).padStart(2, '0')}:00:00`;
                const got = await Promise.all(conns.map((c, i) => callOn(c, 'BookingCreate', [u.pres, club, court.t3, start, end, 0, `Gost ${String(round)}-${String(i)}`, '[]'])));
                const exits = got.map((g) => g.exit).sort((a, b) => a - b);
                expect(exits).toEqual([0, 118058, 118058, 118058, 118058, 118058, 118058, 118058]);
                expect(Number((await one("SELECT COUNT(*) AS n FROM `Bookings` WHERE `PlaceID` = ? AND `Status` = 'booked' AND `StartLocal` = ?", [court.t3, start]))['n'])).toBe(1);
            }
            // two members at once, overlapping by half: one wins
            await setRules({ SlotMinutes: 30, MinMinutes: 60, MaxMinutes: 120, MaxOpen: 20 });
            const [a, b] = await Promise.all([
                callOn(conns[0], 'BookingCreate', [u.boris, club, court.t3, `${day} 17:00:00`, `${day} 18:00:00`, member.n2, '', '[]']),
                callOn(conns[1], 'BookingCreate', [u.mama, club, court.t3, `${day} 17:30:00`, `${day} 18:30:00`, member.n3, '', '[]']),
            ]);
            expect([a.exit, b.exit].sort((x, y) => x - y)).toEqual([0, 118058]);
        } finally {
            await Promise.all(conns.map((c) => c.end()));
            await setRules({});
        }
    });

    it('HOURS AND PERIODS: CourtHoursFill = courtHoursOn for every court and 60 days; a court\'s own period wins; the save\'s checks', async () => {
        // Teren 3 gets its own "Balon" for ten days from the day after tomorrow, Monday to Friday 09-21
        const from = addDays(today, 2);
        const own = await call('ClubCourtPeriodSave', [u.pres, club, 0, court.t3, 'Balon', from, addDays(from, 9),
            JSON.stringify([0, 1, 2, 3, 4].map((w) => ({ Weekday: w, OpensAt: '09:00', ClosesAt: '21:00' })))]);
        expect(own.exit).toBe(0);
        const periods = (await rows('SELECT `PeriodID`, `PlaceID`, `Name`, DATE_FORMAT(`FromDate`, \'%Y-%m-%d\') AS `FromDate`, DATE_FORMAT(`ToDate`, \'%Y-%m-%d\') AS `ToDate` FROM `CourtPeriods` WHERE `ClubID` = ?', [club]))
            .map((r) => ({ PeriodID: Number(r['PeriodID']), PlaceID: r['PlaceID'] === null ? null : Number(r['PlaceID']), Name: String(r['Name']), FromDate: String(r['FromDate']), ToDate: String(r['ToDate']) })) as PeriodRow[];
        const hours = (await rows("SELECT h.`PeriodID`, h.`Weekday`, TIME_FORMAT(h.`OpensAt`, '%H:%i') AS `OpensAt`, TIME_FORMAT(h.`ClosesAt`, '%H:%i') AS `ClosesAt` FROM `CourtHours` h INNER JOIN `CourtPeriods` p ON p.`PeriodID` = h.`PeriodID` WHERE p.`ClubID` = ?", [club]))
            .map((r) => ({ PeriodID: Number(r['PeriodID']), Weekday: Number(r['Weekday']), OpensAt: String(r['OpensAt']), ClosesAt: String(r['ClosesAt']) })) as HoursRow[];
        let compared = 0;
        for (let i = 0; i < 60; i++) {
            const d = addDays(today, i);
            await conn.query('CALL `CourtHoursFill`(?, ?)', [club, d]);
            const got = await rows("SELECT `PlaceID`, `PeriodID`, `PeriodName`, TIME_FORMAT(`OpensAt`, '%H:%i') AS `OpensAt`, TIME_FORMAT(`ClosesAt`, '%H:%i') AS `ClosesAt` FROM `tmpCourtHours` ORDER BY `PlaceID`");
            for (const r of got) {
                const want = courtHoursOn(periods, hours, Number(r['PlaceID']), d);
                expect({ d, p: r['PlaceID'], got: { PeriodID: r['PeriodID'] === null ? null : Number(r['PeriodID']), PeriodName: r['PeriodName'], OpensAt: r['OpensAt'], ClosesAt: r['ClosesAt'] } })
                    .toEqual({ d, p: r['PlaceID'], got: want });
                compared += 1;
            }
        }
        expect(compared).toBe(180);
        // in the balloon's days Teren 3 opens at 09: an 08:00 booking there is refused, on Teren 1 it is not
        const wdInBalloon = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => addDays(from, n)).find((d) => ![0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()))!;
        if (wdInBalloon <= addDays(today, 7)) {
            expect((await book(u.boris, court.t3, `${wdInBalloon} 08:00`, `${wdInBalloon} 09:00`, member.n2)).exit).toBe(118057);
        }
        // the checks
        const bad = (hrs: unknown, a = from, b = addDays(from, 9)) => call('ClubCourtPeriodSave', [u.pres, club, 0, 0, 'Krivo', a, b, JSON.stringify(hrs)]);
        expect((await bad([{ Weekday: 0, OpensAt: '07:15', ClosesAt: '20:00' }])).exit).toBe(118069);
        expect((await bad([{ Weekday: 0, OpensAt: '07:00', ClosesAt: '20:00' }, { Weekday: 0, OpensAt: '08:00', ClosesAt: '09:00' }])).exit).toBe(118069);
        expect((await bad([{ Weekday: 0, OpensAt: '21:00', ClosesAt: '20:00' }])).exit).toBe(118069);
        expect((await bad([], from, addDays(from, -1))).exit).toBe(118074);
        expect((await call('ClubCourtPeriodSave', [u.coach, club, 0, 0, 'Trener', from, from, '[]'])).exit).toBe(117002);
        expect((await call('ClubCourtPeriodDelete', [u.stranger, Number(own['period'][0]['PeriodID'])])).exit).toBe(118071);
        expect((await call('ClubCourtPeriodDelete', [u.pres, Number(own['period'][0]['PeriodID'])])).exit).toBe(0);
    });

    it('BLOCKS FROM EVENTS AND SERIES: the series hides its slots; the coach\'s event over a booking shows it; the board\'s block refuses and shows them', async () => {
        const wd = nextWeekday(1);
        if (wd <= addDays(today, 7)) {
            expect((await book(u.boris, court.t2, `${wd} 16:00`, `${wd} 17:00`, member.n2)).exit).toBe(118059);
            const day = await dayOf(u.boris, wd);
            const t2 = day['courts'].find((c) => Number(c['PlaceID']) === court.t2)!;
            const starts = freeStarts(wd, 60, { rules: DEFAULT_RULES, staff: false, now: String(day['my'][0]['Now']), hours: { OpensAt: String(t2['OpensAt']), ClosesAt: String(t2['ClosesAt']) },
                busy: (day['busy'] ?? []).filter((b) => Number(b['PlaceID']) === court.t2).map((b) => ({ PlaceID: court.t2, StartLocal: String(b['StartLocal']), EndLocal: String(b['EndLocal']), Kind: String(b['Kind']) })) });
            expect(starts).not.toContain(`${wd} 16:00`);
            expect(starts).not.toContain(`${wd} 17:00`);
            expect(starts).toContain(`${wd} 18:00`);
        }
        // the coach's tournament on Teren 1 tomorrow 17-20 comes over Boris's 18-19 (and Mia's 17-18): both in bookingClashes
        const u10 = Number((await one("SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = ? AND `Name` = 'Teniska škola U10'", [club]))['GroupID']);
        const ev = await call('ClubEventCreate', [u.coach, club, 'tournament', 'Turnir U10', JSON.stringify([u10]), court.t1, '', `${tomorrow} 17:00:00`, `${tomorrow} 20:00:00`,
            null, 0, null, 0, 0, 0, '', '']);
        expect(ev.exit).toBe(0);
        expect((ev['bookingClashes'] ?? []).map((b) => [b['Court'], b['StartLocal'], b['ForName']])).toEqual([
            ['Teren 1', `${tomorrow} 17:00`, 'Mia Servić'], ['Teren 1', `${tomorrow} 18:00`, 'Boris Lobić']]);
        expect((await book(u.pres, court.t1, `${tomorrow} 19:00`, `${tomorrow} 20:00`, 0, 'Gost')).exit).toBe(118059);
        // the board's block on every court the day after tomorrow 07-10 covers nothing booked; a weekly one on Teren 1 over Boris's demo booking shows it
        const d2 = addDays(today, 2);
        const all = await call('ClubCourtBlockAdd', [u.pres, club, 0, 'Čišćenje', `${d2} 07:00:00`, `${d2} 10:00:00`, 0, null]);
        expect(all.exit).toBe(0);
        expect(all['bookingClashes'] ?? []).toEqual([]);
        expect((await book(u.pres, court.t2, `${d2} 08:00`, `${d2} 09:00`, 0, 'Gost')).exit).toBe(118060);
        const weekly = await call('ClubCourtBlockAdd', [u.pres, club, court.t1, 'Rasvjeta', `${d2} 19:00:00`, `${d2} 21:00:00`, 1 << ((new Date(`${d2}T12:00:00Z`).getUTCDay() + 6) % 7), addDays(d2, 30)]);
        expect(weekly.exit).toBe(0);
        expect((weekly['bookingClashes'] ?? []).map((b) => [b['StartLocal'], b['ForName']])).toEqual([[`${d2} 19:00`, 'Boris Lobić']]);
        expect((await call('ClubCourtBlockAdd', [u.coach, club, court.t1, 'Trener', `${d2} 07:00:00`, `${d2} 08:00:00`, 0, null])).exit).toBe(117002);
        expect((await call('ClubCourtBlockAdd', [u.pres, club, court.t1, 'Krivo', `${d2} 07:00:00`, `${d2} 06:00:00`, 0, null])).exit).toBe(118072);
        // CourtBlocksFill = expandBlocks over 40 days
        const blocks = (await rows("SELECT `BlockID`, `PlaceID`, `Reason`, DATE_FORMAT(`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`, `RepeatDays`, DATE_FORMAT(`RepeatUntil`, '%Y-%m-%d') AS `RepeatUntil` FROM `CourtBlocks` WHERE `ClubID` = ? AND `RemovedAt` IS NULL", [club]))
            .map((r) => ({ ...r, BlockID: Number(r['BlockID']), PlaceID: r['PlaceID'] === null ? null : Number(r['PlaceID']), RepeatDays: Number(r['RepeatDays']) })) as unknown as BlockRow[];
        await conn.query('CALL `CourtBlocksFill`(?, ?, ?)', [club, today, addDays(today, 40)]);
        const got = (await rows("SELECT `BlockID`, `PlaceID`, `Reason`, DATE_FORMAT(`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal` FROM `tmpCourtBlocks` ORDER BY `StartLocal`, `BlockID`"))
            .map((r) => ({ ...r, BlockID: Number(r['BlockID']), PlaceID: r['PlaceID'] === null ? null : Number(r['PlaceID']) }));
        const want = expandBlocks(blocks, today, addDays(today, 40)).sort((a, b) => (a.StartLocal < b.StartLocal ? -1 : a.StartLocal > b.StartLocal ? 1 : a.BlockID - b.BlockID));
        expect(got).toEqual(want);
        expect(got.length).toBeGreaterThanOrEqual(6);
        // removing a block frees its time; another club's president cannot
        expect((await call('CourtBlockRemove', [nkPres, Number(all['block'][0]['BlockID'])])).exit).toBe(118071);
        expect((await call('CourtBlockRemove', [u.pres, Number(all['block'][0]['BlockID'])])).exit).toBe(0);
        expect((await call('CourtBlockRemove', [u.pres, Number(weekly['block'][0]['BlockID'])])).exit).toBe(0);
        await conn.query('UPDATE `Events` SET `DeletedAt` = UTC_TIMESTAMP() WHERE `EventID` = ?', [Number(ev['event'][0]['EventID'])]);
    });

    it('THE TWIN: BookingCreate refuses exactly where bookingRefusal() does, on 240 random asks (staff and a member)', async () => {
        await cancelAll();
        await setRules({ MaxOpen: 20 });
        const rnd = randomOf(70);
        const seen = new Map<number | null, number>();
        try {
            for (let i = 0; i < 240; i++) {
                const staff = i % 2 === 0;
                const by = staff ? u.pres : u.boris;
                const place = [court.t1, court.t2, court.t3][rnd(3)];
                const day = addDays(today, rnd(10));
                const startMin = (6 + rnd(17)) * 60 + 30 * rnd(2);
                const len = 30 * (1 + rnd(8));
                const hhmm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
                const start = `${day} ${hhmm(startMin)}`;
                const end = startMin + len >= 1440 ? `${addDays(day, 1)} ${hhmm(startMin + len - 1440)}` : `${day} ${hhmm(startMin + len)}`;
                const sheet = await dayOf(by, day);
                const my = sheet['my'][0];
                const c = sheet['courts'].find((x) => Number(x['PlaceID']) === place)!;
                const want = bookingRefusal({
                    start, end, staff, now: String(my['Now']),
                    rules: { SlotMinutes: Number(my['SlotMinutes']), MinMinutes: Number(my['MinMinutes']), MaxMinutes: Number(my['MaxMinutes']), DaysAhead: Number(my['DaysAhead']),
                        MaxOpen: Number(my['MaxOpen']), CancelHours: Number(my['CancelHours']), MembersSeeNames: Number(my['MembersSeeNames']) },
                    hours: { OpensAt: (c['OpensAt'] as string | null) ?? null, ClosesAt: (c['ClosesAt'] as string | null) ?? null },
                    busy: (sheet['busy'] ?? []).filter((b) => Number(b['PlaceID']) === place).map((b) => ({ PlaceID: place, StartLocal: String(b['StartLocal']), EndLocal: String(b['EndLocal']), Kind: String(b['Kind']) })),
                    openCount: staff ? 0 : Number(((sheet['mine'] ?? []).find((m) => Number(m['MemberID']) === member.n2) ?? {})['OpenCount'] ?? 0),
                });
                const got = await book(by, place, start, end, staff ? 0 : member.n2, staff ? 'Gost twin' : '');
                expect({ i, start, end, place, staff, code: got.exit === 0 ? null : got.exit }).toEqual({ i, start, end, place, staff, code: want });
                seen.set(want, (seen.get(want) ?? 0) + 1);
                // keep about a third of the successes, so later asks meet bookings too
                if (got.exit === 0 && rnd(3) !== 0) await conn.query('DELETE FROM `Bookings` WHERE `BookingID` = ?', [Number(got['booking'][0]['BookingID'])]);
            }
        } finally {
            await setRules({});
        }
        // the asks reached every kind of answer that can come up here
        for (const code of [null, 118053, 118054, 118056, 118057]) expect({ code, n: (seen.get(code) ?? 0) > 0 }).toEqual({ code, n: true });
        await cancelAll();
    });

    it('THE CANCEL WINDOW: a member until CancelHours before; after that 118066 (the club\'s contact); staff any time with a reason, the booker told', async () => {
        await setRules({ CancelHours: 168 });
        const b1 = await book(u.mama, court.t1, `${addDays(today, 2)} 09:00`, `${addDays(today, 2)} 10:00`, member.n3);
        expect(b1.exit).toBe(0);
        const id1 = Number(b1['booking'][0]['BookingID']);
        expect((await call('BookingCancel', [u.mama, id1, '', 0])).exit).toBe(118066);
        const page = await call('BookingGet', [u.mama, id1]);
        expect(page['my'][0]).toMatchObject({ CanCancel: 0, TooLate: 1, Mine: 1 });
        expect(page['club'][0]).toMatchObject({ ClubName: 'TK Primjer' });
        expect((await call('BookingCancel', [u.coach, id1, '', 0])).exit).toBe(118068);           // staff: a reason
        const staff = await call('BookingCancel', [u.coach, id1, 'Turnir na terenu', 0]);
        expect(staff.exit).toBe(0);
        expect(staff['alerts'].map((a) => [Number(a['UserID']), a['Type'], Number(a['RefID'])])).toEqual([[u.mama, 'booking_cancelled', id1]]);
        expect(String(staff['alerts'][0]['Message'])).toMatch(/^Rezervacija je otkazana: Teren 1, .*09:00–10:00 \(Turnir na terenu\)$/);
        expect(await one('SELECT `Status`, `CancelledBy`, `CancelReason` FROM `Bookings` WHERE `BookingID` = ?', [id1])).toEqual({ Status: 'cancelled', CancelledBy: 'staff', CancelReason: 'Turnir na terenu' });
        expect((await call('BookingCancel', [u.coach, id1, 'opet', 0])).exit).toBe(118067);
        // with no window, the member cancels herself, and nobody is told
        await setRules({ CancelHours: 0 });
        const b2 = await book(u.mama, court.t1, `${addDays(today, 2)} 09:00`, `${addDays(today, 2)} 10:00`, member.n3);
        const id2 = Number(b2['booking'][0]['BookingID']);
        expect((await call('BookingCancel', [u.helper, id2, '', 0])).exit).toBe(118065);          // pratnja reads, never cancels
        expect((await call('BookingCancel', [u.boris, id2, '', 0])).exit).toBe(118065);
        const self = await call('BookingCancel', [u.mama, id2, '', 0]);
        expect(self.exit).toBe(0);
        expect(self['alerts'] ?? []).toEqual([]);
        expect(await one('SELECT `CancelledBy` FROM `Bookings` WHERE `BookingID` = ?', [id2])).toEqual({ CancelledBy: 'booker' });
        await setRules({});
    });

    it('WHO MAY BOOK FOR WHOM: own and a guardian\'s child; never a helper, another family or a stranger; staff for anyone; the players and the limit', async () => {
        await cancelAll();
        const d = addDays(today, 4);
        expect((await book(u.helper, court.t2, `${d} 09:00`, `${d} 10:00`, member.n3)).exit).toBe(118062);   // pratnja
        expect((await book(u.mama, court.t2, `${d} 09:00`, `${d} 10:00`, member.n2)).exit).toBe(118062);     // another family's
        expect((await book(u.boris, court.t2, `${d} 09:00`, `${d} 10:00`, member.n3)).exit).toBe(118062);
        expect((await book(u.stranger, court.t2, `${d} 09:00`, `${d} 10:00`, member.n3)).exit).toBe(118062);
        expect((await book(u.boris, court.t2, `${d} 09:00`, `${d} 10:00`, 0, 'Ja')).exit).toBe(118062);       // a member names a member record
        expect((await book(u.pres, court.t2, `${d} 09:00`, `${d} 10:00`, 0, '')).exit).toBe(118076);          // staff: a name for a non-member
        const st = await book(u.coach, court.t2, `${d} 09:00`, `${d} 10:00`, member.n4);                       // a child without an account
        expect(st.exit).toBe(0);
        expect(await one('SELECT `Source`, `ForName` FROM `Bookings` WHERE `BookingID` = ?', [Number(st['booking'][0]['BookingID'])])).toEqual({ Source: 'staff', ForName: 'Jakov Smečić' });
        // a member who left is not a current member
        await conn.query('UPDATE `ClubMembers` SET `LeftDate` = ? WHERE `MemberID` = ?', [addDays(today, -1), member.n2]);
        expect((await book(u.boris, court.t2, `${d} 11:00`, `${d} 12:00`, member.n2)).exit).toBe(118063);
        await conn.query('UPDATE `ClubMembers` SET `LeftDate` = NULL WHERE `MemberID` = ?', [member.n2]);
        // the players: a member only from the members' list as members see it (task 08's switch, adults only)
        expect((await book(u.boris, court.t2, `${d} 11:00`, `${d} 12:00`, member.n2, '', [{ MemberID: member.n1 }])).exit).toBe(118073);
        await conn.query('UPDATE `Clubs` SET `MembersSeeList` = 1 WHERE `ClubID` = ?', [club]);
        expect((await book(u.boris, court.t2, `${d} 11:00`, `${d} 12:00`, member.n2, '', [{ MemberID: member.n4 }])).exit).toBe(118064);   // a child
        expect((await book(u.boris, court.t2, `${d} 11:00`, `${d} 12:00`, member.n2, '', [{ Name: 'A' }])).exit).toBe(118064);
        expect((await book(u.boris, court.t2, `${d} 11:00`, `${d} 12:00`, member.n2, '', [{ Name: 'Ana' }, { Name: 'Iva' }, { Name: 'Eva' }, { Name: 'Ida' }])).exit).toBe(118064);
        const withTea = await book(u.boris, court.t2, `${d} 11:00`, `${d} 12:00`, member.n2, '', [{ MemberID: member.n1 }, { Name: 'Gost Marko' }]);
        expect(withTea.exit).toBe(0);
        const players = await call('BookingPlayersFind', [u.boris, club, 'Ten']);
        expect(players['players'].map((p) => p['Name'])).toEqual(['Tea']);                                    // adults only, names only
        expect(Object.keys(players['players'][0]).sort()).toEqual(['MemberID', 'Name', 'Surname', '_set']);
        expect((await call('BookingPlayersFind', [u.pres, club, 'Sme']))['players'].map((p) => p['Name'])).toEqual(['Jakov']);
        await conn.query('UPDATE `Clubs` SET `MembersSeeList` = 0 WHERE `ClubID` = ?', [club]);
        expect((await call('BookingPlayersFind', [u.boris, club, 'Ten'])).exit).toBe(118073);
        // the open-bookings limit (2): Boris has one; a second goes, a third does not; staff are not held to it
        expect((await book(u.boris, court.t2, `${d} 13:00`, `${d} 14:00`, member.n2)).exit).toBe(0);
        expect((await book(u.boris, court.t2, `${d} 15:00`, `${d} 16:00`, member.n2)).exit).toBe(118061);
        expect((await book(u.pres, court.t2, `${d} 15:00`, `${d} 16:00`, member.n2)).exit).toBe(0);
        // days ahead: a member 7, staff any
        expect((await book(u.mama, court.t1, `${addDays(today, 8)} 10:00`, `${addDays(today, 8)} 11:00`, member.n3)).exit).toBe(118056);
        expect((await book(u.pres, court.t1, `${addDays(today, 8)} 10:00`, `${addDays(today, 8)} 11:00`, 0, 'Gost')).exit).toBe(0);
        // BookingOptionsMine: where and for whom
        const opt = await call('BookingOptionsMine', [u.mama]);
        expect(opt['clubs'].map((c) => [c['ClubName'], Number(c['Staff'])])).toEqual([['TK Primjer', 0]]);
        expect(opt['members'].map((m) => [Number(m['MemberID']), m['Level']])).toEqual([[member.n3, 'full']]);
        expect((await call('BookingOptionsMine', [u.helper]))['clubs'] ?? []).toEqual([]);
        await cancelAll();
    });

    it('THE SWITCH OFF: booking off refuses the sheet and a booking (cancelling still works); courts off hides Tereni; NK Primjer has none anywhere', async () => {
        const keep = await book(u.mama, court.t1, `${addDays(today, 3)} 09:00`, `${addDays(today, 3)} 10:00`, member.n3);
        expect(keep.exit).toBe(0);
        await conn.query("INSERT INTO `ClubFeatureSwitches` (`ClubID`, `Feature`, `Enabled`) VALUES (?, 'booking', 0)", [club]);
        expect((await dayOf(u.boris, tomorrow)).exit).toBe(118037);
        expect((await book(u.boris, court.t1, `${addDays(today, 3)} 11:00`, `${addDays(today, 3)} 12:00`, member.n2)).exit).toBe(118037);
        expect((await call('ClubBookingsList', [u.pres, club, today, addDays(today, 7), 0])).exit).toBe(118037);
        expect((await call('BookingOptionsMine', [u.mama]))['clubs'] ?? []).toEqual([]);
        expect((await call('ClubCourtsGet', [u.pres, club])).exit).toBe(0);                   // Tereni stays with 'courts' on
        await setRules({ CancelHours: 0 });
        expect((await call('BookingCancel', [u.mama, Number(keep['booking'][0]['BookingID']), '', 0])).exit).toBe(0);
        await setRules({});
        await conn.query("INSERT INTO `ClubFeatureSwitches` (`ClubID`, `Feature`, `Enabled`) VALUES (?, 'courts', 0)", [club]);
        expect((await call('ClubCourtsGet', [u.pres, club])).exit).toBe(118037);
        await conn.query('DELETE FROM `ClubFeatureSwitches` WHERE `ClubID` = ?', [club]);
        // NK Primjer: football, so neither is offered
        expect((await call('ClubCourtsGet', [nkPres, nk])).exit).toBe(118036);
        expect((await call('BookingDayGet', [nkPres, nk, today])).exit).toBe(118036);
        expect((await call('ClubBookingsList', [nkPres, nk, today, today, 0])).exit).toBe(118036);
        expect((await call('ClubCourtSave', [nkPres, nk, 0, 'Teren', '', 'clay', 0, 0, 1, 1, '[]'])).exit).toBe(118036);
        expect((await call('BookingOptionsMine', [await userOf('mama.horvat@naterenu.test')]))['clubs'] ?? []).toEqual([]);
        expect((await call('BookingOptionsMine', [nkPres]))['clubs'] ?? []).toEqual([]);
    });

    it('SETUP AND PAUSED: no booking in setup (the members cannot even read); paused reads and books nothing; closed nothing', async () => {
        const at = `${addDays(today, 3)} 13:00`;
        const to = `${addDays(today, 3)} 14:00`;
        try {
            await conn.query("UPDATE `Clubs` SET `Status` = 'setup' WHERE `ClubID` = ?", [club]);
            expect((await dayOf(u.boris, tomorrow)).exit).toBe(117009);
            expect((await dayOf(u.pres, tomorrow)).exit).toBe(0);                                // staff prepare
            expect((await book(u.boris, court.t1, at, to, member.n2)).exit).toBe(117009);
            expect((await book(u.pres, court.t1, at, to, 0, 'Gost')).exit).toBe(117009);
            expect((await call('ClubCourtSave', [u.pres, club, court.t1, 'Teren 1', 'Teniski centar Primjer', 'clay', 0, 1, 1, 1, null])).exit).toBe(0);
            await conn.query("UPDATE `Clubs` SET `Status` = 'paused' WHERE `ClubID` = ?", [club]);
            expect((await dayOf(u.boris, tomorrow)).exit).toBe(0);
            expect((await book(u.boris, court.t1, at, to, member.n2)).exit).toBe(117004);
            expect((await call('ClubCourtBlockAdd', [u.pres, club, 0, 'Pauza', `${at}:00`, `${to}:00`, 0, null])).exit).toBe(117004);
            await conn.query("UPDATE `Clubs` SET `Status` = 'closed' WHERE `ClubID` = ?", [club]);
            expect((await dayOf(u.boris, tomorrow)).exit).toBe(117003);
            expect((await book(u.pres, court.t1, at, to, 0, 'Gost')).exit).toBe(117003);
        } finally {
            await conn.query("UPDATE `Clubs` SET `Status` = 'active' WHERE `ClubID` = ?", [club]);
        }
        expect((await book(u.boris, court.t1, at, to, member.n2)).exit).toBe(0);
        await cancelAll();
    });

    it('WHAT A MEMBER SEES OF OTHER BOOKINGS: "zauzeto" (no name, no id) unless the club shows names; their own named; staff every name; never a contact', async () => {
        const d = addDays(today, 2);
        const mia = await book(u.mama, court.t1, `${d} 10:00`, `${d} 11:00`, member.n3, '', [{ Name: 'Lana' }]);
        const boris = await book(u.boris, court.t1, `${d} 12:00`, `${d} 13:00`, member.n2);
        expect([mia.exit, boris.exit]).toEqual([0, 0]);
        const miaID = Number(mia['booking'][0]['BookingID']);
        const seen = async (userID: number): Promise<Row[]> => ((await dayOf(userID, d))['busy'] ?? []).filter((b) => b['Kind'] === 'booking' && Number(b['PlaceID']) === court.t1)
            .map((b) => ({ at: b['StartLocal'], Title: b['Title'], RefID: Number(b['RefID']), Mine: Number(b['Mine']), Players: b['Players'] }));
        expect(await seen(u.boris)).toEqual([
            { at: `${d} 10:00`, Title: '', RefID: 0, Mine: 0, Players: '' },
            { at: `${d} 12:00`, Title: 'Boris Lobić', RefID: Number(boris['booking'][0]['BookingID']), Mine: 1, Players: null },
        ]);
        expect((await seen(u.helper))[0]).toEqual({ at: `${d} 10:00`, Title: 'Mia Servić', RefID: miaID, Mine: 1, Players: 'Lana' });   // pratnja sees the child's
        expect((await seen(u.coach)).map((r) => r['Title'])).toEqual(['Mia Servić', 'Boris Lobić']);
        await setRules({ MembersSeeNames: 1 });
        expect((await seen(u.boris))[0]).toMatchObject({ Title: 'Mia Servić', RefID: 0, Mine: 0, Players: 'Lana' });
        await setRules({});
        // one booking's page: the booker, the member, the guardian, pratnja and staff; never another family
        expect((await call('BookingGet', [u.boris, miaID])).exit).toBe(118065);
        expect((await call('BookingGet', [u.stranger, miaID])).exit).toBe(118065);
        const asHelper = await call('BookingGet', [u.helper, miaID]);
        expect(asHelper.exit).toBe(0);
        expect(asHelper['my'][0]).toMatchObject({ Level: 'helper', Mine: 0, CanCancel: 0 });
        expect(asHelper['booking'][0]['BookedByName']).toBe('');                                   // who booked: staff and the booker
        expect((await call('BookingGet', [u.coach, miaID]))['booking'][0]['BookedByName']).not.toBe('');
        // Raspored's list: mine and my people's
        const mineM = await call('BookingsMine', [u.mama, today, addDays(today, 7)]);
        expect(mineM['bookings'].filter((b) => b['Status'] === 'booked').map((b) => [Number(b['BookingID']), b['Level'], Number(b['BookedByMe'])])).toEqual([[miaID, 'full', 1]]);
        expect((await call('BookingsMine', [u.helper, today, addDays(today, 7)]))['bookings'].filter((b) => b['Status'] === 'booked').map((b) => [Number(b['BookingID']), Number(b['CanCancel'])])).toEqual([[miaID, 0]]);
        expect((await call('BookingsMine', [u.boris, today, addDays(today, 7)]))['bookings'].filter((b) => b['Status'] === 'booked').map((b) => b['ForName'])).toEqual(['Boris Lobić']);
        expect((await call('BookingsMine', [u.boris, today, addDays(today, 200)])).exit).toBe(117711);
        // no route of the members' side carries a contact column but the club's own
        for (const [who, proc, params] of [[u.boris, 'BookingDayGet', [club, d]], [u.mama, 'BookingsMine', [today, addDays(today, 7)]], [u.mama, 'BookingOptionsMine', []], [u.helper, 'BookingGet', [miaID]]] as [number, string, unknown[]][]) {
            const sets = await call(proc, [who, ...params]);
            for (const [name, list] of Object.entries(sets)) {
                if (name === 'exit' || name === 'club') continue;
                for (const r of list as Row[]) for (const k of Object.keys(r)) expect({ proc, name, k, contact: /mail|phone|address|oib/i.test(k) }).toEqual({ proc, name, k, contact: false });
            }
        }
        // the console's list and grid: names for staff, the events and blocks too
        const list = await call('ClubBookingsList', [u.pres, club, today, addDays(today, 7), 0]);
        expect(list.exit).toBe(0);
        expect(list['bookings'].filter((b) => b['Status'] === 'booked').map((b) => b['ForName'])).toEqual(expect.arrayContaining(['Mia Servić', 'Boris Lobić']));
        expect((list['busy'] ?? []).some((b) => b['Kind'] === 'event')).toBe(true);
        expect((await call('ClubBookingsList', [u.boris, club, today, today, 0])).exit).toBe(117001);
        // the rules' ranges: ClubCourtRulesSave = rulesProblem on random values
        const rnd = randomOf(7);
        for (let i = 0; i < 60; i++) {
            const r: CourtRules = { SlotMinutes: [30, 45, 60][rnd(3)], MinMinutes: 30 * rnd(10), MaxMinutes: 30 * rnd(18), DaysAhead: rnd(95), MaxOpen: rnd(23), CancelHours: rnd(175), MembersSeeNames: rnd(2) };
            const got = await call('ClubCourtRulesSave', [u.pres, club, r.SlotMinutes, r.MinMinutes, r.MaxMinutes, r.DaysAhead, r.MaxOpen, r.CancelHours, r.MembersSeeNames]);
            expect({ r, code: got.exit === 0 ? null : got.exit }).toEqual({ r, code: rulesProblem(r) });
        }
        await setRules({});
        expect((await call('ClubCourtRulesSave', [u.coach, club, 60, 60, 120, 7, 2, 24, 0])).exit).toBe(117002);
    });
});
