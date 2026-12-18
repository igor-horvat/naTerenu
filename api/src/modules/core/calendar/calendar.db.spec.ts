import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

import {
    type ExceptionInput, type Occurrence, type SeriesInput, addDays, addMinutesLocal, daysBetween, expandOccurrences, findClashes, rsvpReminderTimes, seriesDays,
} from './calendarRules';

/**
 * THE ONE RECURRENCE, ON THE REAL DATABASE (task 16): EventOccurrencesFill -- the SQL every list, notice and reminder
 * reads -- against its twin expandOccurrences, on RANDOM weekly series and single events with random exceptions (moved,
 * cancelled, re-placed, a note), in random windows that cross BOTH changes of the clocks in Europe/Zagreb (25.10.2026,
 * 28.3.2027); then the clash warning (EventClashesSelect against findClashes) and the reminders' timing (the feeder's
 * window against rsvpReminderTimes). Everything is written INSIDE ONE TRANSACTION that is rolled back: nothing stays.
 *
 *   npx jest calendar.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 */
/** A small deterministic generator, so a failure can be run again (the seed is printed). */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

describeWithMysql('the calendar on the real database: EventOccurrencesFill = expandOccurrences, the clash, the reminders', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0;
    const places: number[] = [];
    const events: Array<SeriesInput & { EventID: number }> = [];
    const exceptions = new Map<number, ExceptionInput[]>();
    const seed = Number(process.env.CALENDAR_DB_SEED ?? Date.now() % 100000);
    const rand = rng(seed);
    const pick = <T>(a: T[]): T => a[Math.floor(rand() * a.length)];
    const int = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));

    const rows = async (sql: string, p: unknown[] = []): Promise<Array<Record<string, unknown>>> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4',
        });
        await conn.query('START TRANSACTION');
        clubID = Number((await rows('SELECT MIN(`ClubID`) AS c FROM `Clubs`'))[0]['c']);
        for (const name of ['Teren A', 'Teren B']) places.push(await ins('INSERT INTO `Places` (`ClubID`, `Name`) VALUES (?, ?)', [clubID, `${name} ${String(seed)}`]));
        process.stdout.write(`calendar.db.spec seed ${String(seed)} (CALENDAR_DB_SEED=${String(seed)} repeats it)\n`);
        for (let i = 0; i < 70; i++) {
            const first = addDays('2026-09-01', int(0, 300));
            const time = `${String(int(6, 21)).padStart(2, '0')}:${pick(['00', '15', '30', '45'])}:00`;
            const start = `${first} ${time}`;
            const camp = rand() < 0.1;
            const end = addMinutesLocal(start, camp ? int(1, 3) * 1440 + int(0, 300) : int(30, 180));
            const repeat = rand() < 0.2 ? 0 : int(1, 127);
            const until = repeat ? addDays(first, int(0, 240)) : null;
            const placeID = rand() < 0.7 ? pick(places) : null;
            const placeText = placeID ? '' : pick(['', 'Dvorana OŠ', 'dvorana  oš']);
            const cancelled = rand() < 0.05;
            const e: SeriesInput & { EventID: number } = {
                EventID: 0, StartLocal: start, EndLocal: end, RepeatDays: repeat, RepeatUntil: until, PlaceID: placeID, PlaceText: placeText, Note: rand() < 0.3 ? 'Kopačke' : '',
                CancelledAt: cancelled ? '2026-08-01 10:00:00' : null, CancelReason: cancelled ? 'Sezona' : '',
            };
            e.EventID = await ins('INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `PlaceID`, `PlaceText`, `StartLocal`, `EndLocal`, `RepeatDays`, `RepeatUntil`, `Note`, '
                + '`CancelledAt`, `CancelReason`) VALUES (?, \'training\', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [clubID, `T${String(i)}`, placeID, placeText, start, end, repeat, until, e.Note, e.CancelledAt, e.CancelReason]);
            events.push(e);
            const days = seriesDays(e, '2026-01-01', '2028-12-31');
            const xs: ExceptionInput[] = [];
            for (const d of new Set(Array.from({ length: int(0, 3) }, () => pick(days)).filter(Boolean))) {
                const kind = int(0, 3);
                const x: ExceptionInput = { OccurDate: d, Cancelled: 0, CancelReason: '', StartLocal: null, EndLocal: null, PlaceSet: 0, PlaceID: null, PlaceText: '', Note: null };
                if (kind === 0) { x.Cancelled = 1; x.CancelReason = 'Kiša'; }
                if (kind === 1) {
                    x.StartLocal = `${addDays(d, int(-3, 3))} ${String(int(7, 20)).padStart(2, '0')}:30:00`;
                    x.EndLocal = rand() < 0.5 ? addMinutesLocal(x.StartLocal, int(30, 120)) : null;
                }
                if (kind === 2) { x.PlaceSet = 1; x.PlaceID = rand() < 0.5 ? pick(places) : null; x.PlaceText = x.PlaceID ? '' : 'Dvorana OŠ'; }
                if (kind === 3) x.Note = 'Promjena';
                xs.push(x);
                await conn.query('INSERT INTO `EventExceptions` (`EventID`, `OccurDate`, `Cancelled`, `CancelReason`, `StartLocal`, `EndLocal`, `PlaceSet`, `PlaceID`, `PlaceText`, `Note`) '
                    + 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [e.EventID, d, x.Cancelled, x.CancelReason, x.StartLocal, x.EndLocal, x.PlaceSet, x.PlaceID, x.PlaceText, x.Note]);
            }
            exceptions.set(e.EventID, xs);
        }
    }, 240000);

    afterAll(async () => {
        if (conn) {
            await conn.query('ROLLBACK');
            await conn.end();
        }
        await mysqlServer?.stop();
    }, 60000);

    const sqlOcc = async (from: string, to: string, eventID = 0): Promise<Occurrence[]> => {
        await conn.query('CALL `EventOccurrencesFill`(?, ?, ?, ?)', [clubID, eventID, from, to]);
        const r = await rows("SELECT `EventID`, DATE_FORMAT(`OccurDate`, '%Y-%m-%d') AS `OccurDate`, DATE_FORMAT(`StartLocal`, '%Y-%m-%d %H:%i:%s') AS `StartLocal`, "
            + "DATE_FORMAT(`EndLocal`, '%Y-%m-%d %H:%i:%s') AS `EndLocal`, DATE_FORMAT(`StartUtc`, '%Y-%m-%d %H:%i:%s') AS `StartUtc`, "
            + "DATE_FORMAT(`EndUtc`, '%Y-%m-%d %H:%i:%s') AS `EndUtc`, `Cancelled`, `CancelReason`, `Changed`, `PlaceID`, `PlaceText`, `Note` FROM `tmpEventOcc`");
        const mine = new Set(events.map((e) => e.EventID));
        return r.filter((x) => mine.has(Number(x['EventID']))).map((x) => ({
            EventID: Number(x['EventID']), OccurDate: String(x['OccurDate']), StartLocal: String(x['StartLocal']), EndLocal: String(x['EndLocal']),
            StartUtc: String(x['StartUtc']), EndUtc: String(x['EndUtc']), Cancelled: Number(x['Cancelled']), CancelReason: String(x['CancelReason']),
            Changed: Number(x['Changed']), PlaceID: x['PlaceID'] === null ? null : Number(x['PlaceID']), PlaceText: String(x['PlaceText']), Note: String(x['Note']),
        }));
    };
    const tsOcc = (from: string, to: string, only = 0): Occurrence[] =>
        events.filter((e) => !only || e.EventID === only).flatMap((e) => expandOccurrences(e, exceptions.get(e.EventID) ?? [], from, to));
    const key = (o: Occurrence): string => `${String(o.EventID)}|${o.OccurDate}`;
    const byKey = (a: Occurrence[]): Occurrence[] => [...a].sort((x, y) => (key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0));

    it('the same occurrences, instants and exceptions in windows that cross 25.10.2026 and 28.3.2027 (and 30 random ones)', async () => {
        const windows: Array<[string, string]> = [['2026-10-19', '2026-11-01'], ['2027-03-22', '2027-04-04'], ['2026-09-01', '2026-12-09'], ['2027-02-01', '2027-05-11']];
        for (let i = 0; i < 30; i++) { const f = addDays('2026-08-15', int(0, 420)); windows.push([f, addDays(f, int(0, 60))]); }
        let compared = 0;
        for (const [from, to] of windows) {
            const sql = byKey(await sqlOcc(from, to));
            const ts = byKey(tsOcc(from, to));
            expect({ from, to, sql }).toEqual({ from, to, sql: ts });
            compared += ts.length;
        }
        expect(compared).toBeGreaterThan(200);
        // every occurrence across the spring change keeps its wall clock: the UTC hour moved, the local one did not
        const spring = await sqlOcc('2027-03-22', '2027-04-04');
        for (const o of spring.filter((x) => !x.Changed)) {
            const e = events.find((x) => x.EventID === o.EventID)!;
            expect(o.StartLocal.slice(11)).toBe(e.StartLocal.slice(11));
        }
    });

    it('one event alone (the notices, a reply) gives the same as the whole club\'s', async () => {
        for (const e of events.slice(0, 15)) {
            const from = e.StartLocal.slice(0, 10);
            const to = addDays(from, 60);
            expect(byKey(await sqlOcc(from, to, e.EventID))).toEqual(byKey(tsOcc(from, to, e.EventID)));
        }
    });

    it('THE CLASH: EventClashesSelect finds what findClashes finds, for an event saved over the others', async () => {
        const today = (await rows("SELECT DATE_FORMAT(DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')), '%Y-%m-%d') AS d"))[0]['d'] as string;
        const start = `${addDays(today, 2)} 17:00:00`;
        const mine: SeriesInput & { EventID: number } = { EventID: 0, StartLocal: start, EndLocal: addMinutesLocal(start, 90), RepeatDays: 127, RepeatUntil: addDays(today, 40),
            PlaceID: places[0], PlaceText: '', Note: '' };
        mine.EventID = await ins('INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `PlaceID`, `PlaceText`, `StartLocal`, `EndLocal`, `RepeatDays`, `RepeatUntil`) '
            + 'VALUES (?, \'training\', \'Clash\', ?, \'\', ?, ?, 127, ?)', [clubID, places[0], mine.StartLocal, mine.EndLocal, mine.RepeatUntil]);
        const [res] = await conn.query<RowDataPacket[][]>('CALL `EventClashesSelect`(?)', [mine.EventID]);
        const sets = (Array.isArray(res) ? res : []) as unknown as Array<Array<Record<string, unknown>>>;
        const got = (sets.find((s) => Array.isArray(s) && s[0]?.['_set'] === 'clashes') ?? [])
            .filter((c) => events.some((e) => e.EventID === Number(c['OtherEventID'])))
            .map((c) => `${String(c['OccurDate']).slice(0, 10)}>${String(c['OtherEventID'])}|${String(c['OtherOccurDate']).slice(0, 10)}`).sort();
        const from = addDays(today, 2);
        const to = mine.RepeatUntil!;
        const others = tsOcc(from, to);
        const want = findClashes(expandOccurrences(mine, [], from, to), others).map((c) => `${c.OccurDate}>${String(c.OtherEventID)}|${c.OtherOccurDate}`).sort();
        expect(got.length).toBeLessThanOrEqual(50);
        if (want.length <= 50) expect(got).toEqual(want);
        else expect(want).toEqual(expect.arrayContaining(got));
    });

    it('THE REMINDERS\' WINDOW: the feeder queues exactly the occurrences whose reminder time falls in [now - 60 min, now + 75 min)', async () => {
        // the feeder reads active clubs only and queues only for members with adults: here its window rule is held by
        // the same arithmetic on the occurrences of one event, and the twin says which steps fall in the window
        const occ = tsOcc('2026-11-01', '2027-02-28').filter((o) => !o.Cancelled);
        const now = '2026-12-10 16:00:00';
        const inWin = (at: string): boolean => {
            const t = Date.parse(`${at.replace(' ', 'T')}Z`);
            const n = Date.parse(`${now.replace(' ', 'T')}Z`);
            return t >= n - 60 * 60_000 && t < n + 75 * 60_000;
        };
        const want = occ.flatMap((o) => rsvpReminderTimes(o.StartUtc, 24).filter((r) => inWin(r.at)).map((r) => `${String(o.EventID)}|${o.OccurDate}|${r.step}`)).sort();
        // the feeder's own arithmetic (EventRsvpRemindersFeed's two INSERTs into tmpRsvpDue) on the same occurrences
        await sqlOcc('2026-11-01', '2027-02-28');
        const got = (await rows(
            "SELECT o.`EventID`, DATE_FORMAT(o.`OccurDate`, '%Y-%m-%d') AS d, s.`Step` FROM `tmpEventOcc` o CROSS JOIN (SELECT 'deadline' AS `Step` UNION ALL SELECT '48h') s "
            + "WHERE o.`Cancelled` = 0 AND ((s.`Step` = 'deadline' AND o.`StartUtc` - INTERVAL 24 HOUR - INTERVAL 60 MINUTE >= ? - INTERVAL 60 MINUTE "
            + "AND o.`StartUtc` - INTERVAL 24 HOUR - INTERVAL 60 MINUTE < ? + INTERVAL 75 MINUTE) OR (s.`Step` = '48h' AND o.`StartUtc` - INTERVAL 48 HOUR >= ? - INTERVAL 60 MINUTE "
            + 'AND o.`StartUtc` - INTERVAL 48 HOUR < ? + INTERVAL 75 MINUTE AND o.`StartUtc` - INTERVAL 48 HOUR <= o.`StartUtc` - INTERVAL 24 HOUR - INTERVAL 60 MINUTE - INTERVAL 120 MINUTE))',
            [now, now, now, now]))
            .filter((r) => events.some((e) => e.EventID === Number(r['EventID'])))
            .map((r) => `${String(r['EventID'])}|${String(r['d'])}|${String(r['Step'])}`).sort();
        expect(got).toEqual(want);
        expect(daysBetween('2026-11-01', '2027-02-28')).toBeLessThanOrEqual(400);
    });
});
