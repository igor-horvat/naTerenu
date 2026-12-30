import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import {
    DEFAULT_RULES, RULE_RANGES, SURFACES, addDays, bookingRefusal, cancelOpen, cancelUntil, courtHoursOn, expandBlocks, freeStarts, hoursProblem,
    lengthChoices, rulesProblem, weekdayOf, type BookingAsk, type CourtRules,
} from './bookingRules';
import { COURT_PROCS } from './courts.service';
import { BookingCreateDto, BookingsCancelDto, CourtBlockDto, CourtPeriodDto, CourtRulesDto, CourtSaveDto } from './dto';

/**
 * TASK 70 WITHOUT A DATABASE (PLAN §4.18): the booking rules (bookingRules.ts, the procs' twin -- courts.db.spec.ts runs both
 * on the same data), the defaults and ranges written once in each place, the DTOs, and the procs' shape: every writer asks
 * ClubWriteCheck after its role check, BookingCreate locks the court before it counts the overlap, the alerts wait for
 * ClubSendCheck.
 */
const API_ROOT = join(__dirname, '../../../..');
const read = (rel: string): string => readFileSync(join(API_ROOT, rel), 'utf8');
const proc = (name: string): string => read(`mysql/proc/Courts/${name}.sql`);
const noComments = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const codes = (o: object): string[] => validateSync(o).flatMap(function walk(e): string[] {
    return [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(walk)];
});

const RULES: CourtRules = { ...DEFAULT_RULES };
const ask = (over: Partial<BookingAsk>): BookingAsk => ({
    start: '2027-01-12 18:00', end: '2027-01-12 19:00', rules: RULES, staff: false, now: '2027-01-11 10:00',
    hours: { OpensAt: '08:00', ClosesAt: '22:00' }, busy: [], openCount: 0, ...over,
});

describe('the booking rules (bookingRules.ts; PLAN §4.18)', () => {
    it('THE DEFAULTS are written once in each place: DEFAULT_RULES = CourtRulesRead = the table\'s defaults', () => {
        const sql = proc('CourtRulesRead');
        const block = /RULES-DEFAULTS-BEGIN([\s\S]*?)RULES-DEFAULTS-END/.exec(sql)?.[1] ?? '';
        const set = Object.fromEntries([...block.matchAll(/_(\w+) = (\d+)/g)].map((m) => [m[1], Number(m[2])]));
        expect(set).toEqual(DEFAULT_RULES);
        const table = read('mysql/tables/319_CourtRules.sql');
        for (const [k, v] of Object.entries(DEFAULT_RULES)) expect(table).toMatch(new RegExp(`\`${k}\`[^\\n]*DEFAULT '${String(v)}'`));
        // members see "zauzeto" by default
        expect(DEFAULT_RULES.MembersSeeNames).toBe(0);
    });

    it('THE RANGES: rulesProblem = ClubCourtRulesSave\'s check (the numbers in its RULE-RANGES block), the DTO\'s bounds', () => {
        const block = /RULE-RANGES-BEGIN([\s\S]*?)RULE-RANGES-END/.exec(proc('ClubCourtRulesSave'))?.[1] ?? '';
        for (const n of [30, 60, 240, 480, 90, 20, 168]) expect(block).toContain(String(n));
        expect(rulesProblem(DEFAULT_RULES)).toBeNull();
        expect(rulesProblem({ ...RULES, SlotMinutes: 45 })).toBe(118070);
        expect(rulesProblem({ ...RULES, SlotMinutes: 60, MinMinutes: 90 })).toBe(118070);   // off the slot's grid
        expect(rulesProblem({ ...RULES, SlotMinutes: 30, MinMinutes: 90, MaxMinutes: 60 })).toBe(118070);
        expect(rulesProblem({ ...RULES, DaysAhead: 0 })).toBe(118070);
        expect(rulesProblem({ ...RULES, MaxOpen: 21 })).toBe(118070);
        expect(rulesProblem({ ...RULES, CancelHours: 169 })).toBe(118070);
        expect(rulesProblem({ ...RULES, CancelHours: 0 })).toBeNull();
        expect(rulesProblem({ ...RULES, SlotMinutes: 30, MinMinutes: 30, MaxMinutes: 480 })).toBeNull();
        expect(RULE_RANGES.SlotMinutes).toEqual([30, 60]);
        expect(codes(plainToInstance(CourtRulesDto, { ...RULES }))).toEqual([]);
        expect(codes(plainToInstance(CourtRulesDto, { ...RULES, SlotMinutes: 45 }))).toContain('42213');
        expect(codes(plainToInstance(CourtRulesDto, { ...RULES, DaysAhead: 91 }))).toContain('42213');
    });

    it('THE SURFACES: one list in the table, ClubCourtSave and the DTO', () => {
        expect(read('mysql/tables/214_Places.sql')).toContain(`\`Surface\`    enum('',${SURFACES.map((s) => `'${s}'`).join(',')})`);
        expect(proc('ClubCourtSave')).toContain(`NOT IN ('', ${SURFACES.map((s) => `'${s}'`).join(', ')})`);
        expect(read('mysql/tables/214_Places.sql')).toContain("`Kind`       enum('field','hall','other','court')");
        expect(codes(plainToInstance(CourtSaveDto, { Name: 'Teren 1', Surface: 'clay', Indoor: 0, Lights: 1, SectionIDs: [3] }))).toEqual([]);
        expect(codes(plainToInstance(CourtSaveDto, { Name: 'Teren 1', Surface: 'ice' }))).toContain('42212');
        expect(codes(plainToInstance(CourtSaveDto, { Name: '' }))).toContain('42212');
    });

    it('bookingRefusal: the grid, the length, the past, the days ahead, the hours, an event, a block, a booking, the open bookings -- in BookingCreate\'s order', () => {
        expect(bookingRefusal(ask({}))).toBeNull();
        expect(bookingRefusal(ask({ start: '2027-01-12 18:30', end: '2027-01-12 19:30' }))).toBe(118053);      // off the 60-minute grid
        expect(bookingRefusal(ask({ start: '2027-01-12 18:00', end: '2027-01-12 18:00' }))).toBe(118053);
        expect(bookingRefusal(ask({ start: '2027-01-12 23:00', end: '2027-01-13 01:00' }))).toBe(118053);      // over midnight
        expect(bookingRefusal(ask({ start: '2027-01-12 18:00', end: '2027-01-12 21:00' }))).toBe(118054);      // 3 h > 2 h
        expect(bookingRefusal(ask({ start: '2027-01-12 18:00', end: '2027-01-12 21:00', staff: true }))).toBeNull(); // staff: no max
        expect(bookingRefusal(ask({ rules: { ...RULES, SlotMinutes: 30, MinMinutes: 60 }, start: '2027-01-12 18:00', end: '2027-01-12 18:30' }))).toBe(118054);
        expect(bookingRefusal(ask({ now: '2027-01-12 18:00' }))).toBe(118055);
        expect(bookingRefusal(ask({ now: '2027-01-12 18:00', staff: true }))).toBe(118055);                      // nobody books the past
        expect(bookingRefusal(ask({ start: '2027-01-19 18:00', end: '2027-01-19 19:00' }))).toBe(118056);      // 8 days ahead
        expect(bookingRefusal(ask({ start: '2027-01-18 18:00', end: '2027-01-18 19:00' }))).toBeNull();        // the 7th day
        expect(bookingRefusal(ask({ start: '2027-01-19 18:00', end: '2027-01-19 19:00', staff: true }))).toBeNull();
        expect(bookingRefusal(ask({ start: '2027-01-12 07:00', end: '2027-01-12 08:00' }))).toBe(118057);
        expect(bookingRefusal(ask({ start: '2027-01-12 21:00', end: '2027-01-12 23:00' }))).toBe(118057);
        expect(bookingRefusal(ask({ hours: { OpensAt: null, ClosesAt: null } }))).toBe(118057);                // closed that day
        expect(bookingRefusal(ask({ start: '2027-01-12 23:00', end: '2027-01-13 00:00', hours: { OpensAt: '08:00', ClosesAt: '24:00' } }))).toBeNull();
        const busy = (Kind: string, s: string, e: string) => ({ PlaceID: 1, Kind, StartLocal: `2027-01-12 ${s}`, EndLocal: `2027-01-12 ${e}` });
        expect(bookingRefusal(ask({ busy: [busy('event', '17:30', '18:30')] }))).toBe(118059);
        expect(bookingRefusal(ask({ busy: [busy('block', '18:59', '20:00')] }))).toBe(118060);
        expect(bookingRefusal(ask({ busy: [busy('booking', '18:00', '19:00')] }))).toBe(118058);
        expect(bookingRefusal(ask({ busy: [busy('booking', '17:00', '18:00'), busy('booking', '19:00', '20:00')] }))).toBeNull(); // touching ends
        expect(bookingRefusal(ask({ busy: [busy('booking', '18:00', '19:00'), busy('event', '18:00', '19:00')] }))).toBe(118059);    // the event first
        expect(bookingRefusal(ask({ openCount: 2 }))).toBe(118061);
        expect(bookingRefusal(ask({ openCount: 2, staff: true }))).toBeNull();
    });

    it('freeStarts and lengthChoices: the starts the app offers are exactly those bookingRefusal lets', () => {
        const base = { rules: RULES, staff: false, now: '2027-01-12 09:10', hours: { OpensAt: '08:00', ClosesAt: '13:00' } };
        const busy = [{ PlaceID: 1, Kind: 'event', StartLocal: '2027-01-12 10:00', EndLocal: '2027-01-12 11:00' }];
        expect(freeStarts('2027-01-12', 60, { ...base, busy })).toEqual(['2027-01-12 11:00', '2027-01-12 12:00']);
        expect(freeStarts('2027-01-12', 120, { ...base, busy })).toEqual(['2027-01-12 11:00']);
        expect(freeStarts('2027-01-12', 60, { ...base, busy, hours: { OpensAt: null, ClosesAt: null } })).toEqual([]);
        expect(lengthChoices(RULES, false)).toEqual([60, 120]);
        expect(lengthChoices({ ...RULES, SlotMinutes: 30, MinMinutes: 30, MaxMinutes: 90 }, false)).toEqual([30, 60, 90]);
        expect(lengthChoices(RULES, true)).toEqual([60, 120, 180, 240]);
    });

    it('courtHoursOn (CourtHoursFill): the court\'s own period first, else the club\'s; the latest start, then the newer row; no hours = closed', () => {
        const periods = [
            { PeriodID: 1, PlaceID: null, Name: 'Zima', FromDate: '2026-11-01', ToDate: '2027-03-31' },
            { PeriodID: 2, PlaceID: null, Name: 'Božić', FromDate: '2026-12-20', ToDate: '2027-01-06' },
            { PeriodID: 3, PlaceID: 7, Name: 'Balon', FromDate: '2026-11-15', ToDate: '2027-03-15' },
        ];
        const hours = [
            { PeriodID: 1, Weekday: 0, OpensAt: '08:00', ClosesAt: '22:00' }, { PeriodID: 1, Weekday: 5, OpensAt: '08:00', ClosesAt: '20:00' },
            { PeriodID: 2, Weekday: 0, OpensAt: '10:00', ClosesAt: '14:00' },
            { PeriodID: 3, Weekday: 0, OpensAt: '07:00', ClosesAt: '23:00' },
        ];
        expect(weekdayOf('2026-12-14')).toBe(0);
        expect(courtHoursOn(periods, hours, 5, '2026-12-14')).toEqual({ PeriodID: 1, PeriodName: 'Zima', OpensAt: '08:00', ClosesAt: '22:00' });
        expect(courtHoursOn(periods, hours, 5, '2026-12-21')).toEqual({ PeriodID: 2, PeriodName: 'Božić', OpensAt: '10:00', ClosesAt: '14:00' });
        expect(courtHoursOn(periods, hours, 7, '2026-12-21')).toEqual({ PeriodID: 3, PeriodName: 'Balon', OpensAt: '07:00', ClosesAt: '23:00' });
        expect(courtHoursOn(periods, hours, 5, '2026-12-15')).toEqual({ PeriodID: 1, PeriodName: 'Zima', OpensAt: null, ClosesAt: null }); // no Tuesday
        expect(courtHoursOn(periods, hours, 5, '2027-05-03')).toEqual({ PeriodID: null, PeriodName: '', OpensAt: null, ClosesAt: null });
    });

    it('hoursProblem (ClubCourtPeriodSave): a weekday once, on the half hour, closing after opening, 24:00 at the latest', () => {
        expect(hoursProblem([{ Weekday: 0, OpensAt: '07:00', ClosesAt: '22:30' }, { Weekday: 6, OpensAt: '08:30', ClosesAt: '24:00' }])).toBeNull();
        expect(hoursProblem([])).toBeNull();
        expect(hoursProblem([{ Weekday: 0, OpensAt: '07:00', ClosesAt: '22:00' }, { Weekday: 0, OpensAt: '08:00', ClosesAt: '09:00' }])).toBe(118069);
        expect(hoursProblem([{ Weekday: 7, OpensAt: '07:00', ClosesAt: '22:00' }])).toBe(118069);
        expect(hoursProblem([{ Weekday: 1, OpensAt: '07:15', ClosesAt: '22:00' }])).toBe(118069);
        expect(hoursProblem([{ Weekday: 1, OpensAt: '22:00', ClosesAt: '22:00' }])).toBe(118069);
        expect(hoursProblem([{ Weekday: 1, OpensAt: '24:00', ClosesAt: '24:00' }])).toBe(118069);
        expect(codes(plainToInstance(CourtPeriodDto, { Name: 'Zima', FromDate: '2026-11-01', ToDate: '2027-03-31', Hours: [{ Weekday: 0, OpensAt: '08:00', ClosesAt: '22:00' }] }))).toEqual([]);
        expect(codes(plainToInstance(CourtPeriodDto, { Name: 'Zima', FromDate: '2026-11-01', ToDate: '2027-03-31', Hours: [{ Weekday: 9, OpensAt: '8', ClosesAt: '22:00' }] }))).toContain('42211');
    });

    it('expandBlocks (CourtBlocksFill): a weekly block on its days until its end, a one-off once however long, a block of every court kept as such', () => {
        const blocks = [
            { BlockID: 1, PlaceID: 3, Reason: 'Održavanje', StartLocal: '2026-12-14 07:00', EndLocal: '2026-12-14 09:00', RepeatDays: 1, RepeatUntil: '2027-01-11' },
            { BlockID: 2, PlaceID: null, Reason: 'Zatvoreno', StartLocal: '2026-11-20 00:00', EndLocal: '2027-01-02 00:00', RepeatDays: 0, RepeatUntil: null },
        ];
        const got = expandBlocks(blocks, '2026-12-21', '2026-12-31');
        expect(got.filter((b) => b.BlockID === 1).map((b) => b.StartLocal)).toEqual(['2026-12-21 07:00', '2026-12-28 07:00']);
        expect(got.filter((b) => b.BlockID === 2)).toEqual([{ BlockID: 2, PlaceID: null, Reason: 'Zatvoreno', StartLocal: '2026-11-20 00:00', EndLocal: '2027-01-02 00:00' }]);
        expect(expandBlocks(blocks, '2027-01-12', '2027-01-20')).toEqual([]);
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    });

    it('the cancel window: until CancelHours before the start (BookingCancel\'s rule, BookingGet\'s CancelUntil)', () => {
        expect(cancelUntil('2027-01-12 18:00', 24)).toBe('2027-01-11 18:00');
        expect(cancelUntil('2027-01-12 18:00', 0)).toBe('2027-01-12 18:00');
        expect(cancelOpen('2027-01-12 18:00', 24, '2027-01-11 17:59')).toBe(true);
        expect(cancelOpen('2027-01-12 18:00', 24, '2027-01-11 18:00')).toBe(false);
        expect(proc('BookingCancel')).toContain('mystart - INTERVAL mycancel HOUR <= mynow');
    });

    it('the DTOs: a booking with at most three players, the board\'s cancel with a reason, a block\'s times', () => {
        const b = { PlaceID: 5, StartLocal: '2027-01-12 18:00', EndLocal: '2027-01-12 19:00', ForMemberID: 2, Players: [{ MemberID: 4 }, { Name: 'Ivo' }] };
        expect(codes(plainToInstance(BookingCreateDto, b))).toEqual([]);
        expect(codes(plainToInstance(BookingCreateDto, { ...b, Players: [{ Name: 'a' }, { Name: 'b' }, { Name: 'c' }, { Name: 'd' }] }))).toContain('42214');
        expect(codes(plainToInstance(BookingCreateDto, { ...b, StartLocal: '12.1.2027 18:00' }))).toContain('42211');
        expect(codes(plainToInstance(BookingsCancelDto, { BookingIDs: [1, 2], Reason: 'Turnir' }))).toEqual([]);
        expect(codes(plainToInstance(BookingsCancelDto, { BookingIDs: [1], Reason: 'x' }))).toContain('42215');
        expect(codes(plainToInstance(CourtBlockDto, { Reason: 'Održavanje', StartLocal: '2027-01-12 07:00', EndLocal: '2027-01-12 09:00', RepeatDays: 1, RepeatUntil: '2027-06-30' }))).toEqual([]);
        expect(codes(plainToInstance(CourtBlockDto, { Reason: 'Održavanje', StartLocal: '2027-01-12 07:00', EndLocal: '2027-01-12 09:00', RepeatDays: 1 }))).toContain('42211');
    });
});

describe('the procs of courts and booking (mysql/proc/Courts/)', () => {
    const files = readdirSync(join(API_ROOT, 'mysql/proc/Courts')).map((f) => f.replace(/\.sql$/, '')).sort();

    it('every proc the API calls is a file of mysql/proc/Courts (or, since task 71, mysql/proc/CourtPrices)', () => {
        const there = (p: string): boolean => existsSync(join(API_ROOT, `mysql/proc/Courts/${p}.sql`)) || existsSync(join(API_ROOT, `mysql/proc/CourtPrices/${p}.sql`));
        for (const p of COURT_PROCS) expect({ p, there: there(p) }).toEqual({ p, there: true });
        expect([...files, ...readdirSync(join(API_ROOT, 'mysql/proc/CourtPrices')).map((f) => f.replace(/\.sql$/, ''))]).toEqual(expect.arrayContaining([...COURT_PROCS]));
    });

    it('EVERY WRITER asks ClubWriteCheck after its role check and before it writes', () => {
        const writers = ['ClubCourtSave', 'ClubCourtRulesSave', 'ClubCourtPeriodSave', 'ClubCourtPeriodDelete', 'ClubCourtBlockAdd', 'CourtBlockRemove', 'BookingCreate', 'BookingCancel'];
        for (const w of writers) {
            const sql = noComments(proc(w));
            const role = sql.indexOf('CALL `ClubAccessGet`');
            const check = sql.search(/CALL `Club(?:Feature)?WriteCheck`\(/);
            const write = Math.min(...['INSERT INTO `', 'UPDATE `', 'DELETE FROM `'].map((k) => {
                const i = sql.indexOf(k, check);
                return i < 0 ? Infinity : i;
            }));
            expect({ w, role: role >= 0, order: role < check && check < write }).toEqual({ w, role: true, order: true });
        }
        // the reading procs write nothing of the club's
        for (const r of ['ClubCourtsGet', 'BookingDayGet', 'BookingGet', 'BookingsMine', 'BookingOptionsMine', 'BookingPlayersFind', 'ClubBookingsList']) {
            expect({ r, writes: /\b(INSERT INTO|UPDATE|DELETE FROM) `(?!tmp)/.test(noComments(proc(r))) }).toEqual({ r, writes: false });
        }
    });

    it('THE FEATURES: the settings ask \'courts\', booking asks \'booking\' (a club without a racket sport gets 118036)', () => {
        for (const p of ['ClubCourtsGet', 'ClubCourtSave', 'ClubCourtRulesSave', 'ClubCourtPeriodSave', 'ClubCourtBlockAdd']) expect(proc(p)).toContain("CALL `ClubFeatureCheck`(_ClubID, 'courts', mycode)");
        for (const p of ['BookingCreate', 'BookingDayGet', 'ClubBookingsList']) expect(proc(p)).toContain("CALL `ClubFeatureCheck`(_ClubID, 'booking', mycode)");
        // booking only while the club is active: ClubSendCheck 'parents' (setup 117009) after ClubWriteCheck (closed, paused)
        const create = noComments(proc('BookingCreate'));
        expect(create.indexOf("CALL `ClubSendCheck`(_ClubID, 'parents', mycode)")).toBeGreaterThan(create.search(/CALL `Club(?:Feature)?WriteCheck`\(/));
    });

    it('NEVER TWO BOOKINGS ON ONE COURT AT ONE TIME: BookingCreate locks the court, then counts the overlap, then inserts -- in one transaction', () => {
        const sql = noComments(proc('BookingCreate'));
        const start = sql.indexOf('START TRANSACTION');
        const lock = sql.indexOf('FROM `Places` p WHERE p.`PlaceID` = _PlaceID FOR UPDATE');
        const count = sql.indexOf("FROM `Bookings` b\n        WHERE b.`PlaceID` = _PlaceID AND b.`Status` = 'booked'");
        const insert = sql.indexOf('INSERT INTO `Bookings`');
        const commit = sql.indexOf('COMMIT');
        expect(start).toBeGreaterThan(0);
        expect([start < lock, lock < count, count < insert, insert < commit]).toEqual([true, true, true, true]);
        // a refusal after the transaction began rolls back first
        expect(sql.slice(count, insert)).toMatch(/ROLLBACK;\s*SELECT 118058 AS exit_code/);
    });

    it('the alert to the booker goes only through ClubSendCheck, and only when staff cancelled', () => {
        const sql = noComments(proc('BookingCancel'));
        const send = sql.indexOf("CALL `ClubSendCheck`(myclub, 'parents', mycode)");
        const alert = sql.indexOf('INSERT INTO `Notifications`');
        expect(send).toBeGreaterThan(0);
        expect(alert).toBeGreaterThan(send);
        expect(sql.slice(sql.indexOf('IF mymine = 0 THEN', sql.indexOf('START TRANSACTION')), alert)).toContain('IF mycode = 0 THEN');
        expect(read('mysql/tables/29_Notifications.sql')).toContain("'booking_cancelled'");
        expect(read('src/modules/core/clubs/clubsNotify.service.ts')).toContain('booking_cancelled:');
    });

    it('the 403s: not yours to book for, no such booking for you, no such period or block', () => {
        for (const c of [118062, 118065, 118071]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [118058, 118066, 118061]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
    });

    it('an event at a court shows the bookings under it: EventClashesSelect calls CourtBookingClashesSelect; the routes answer bookingClashes', () => {
        expect(read('mysql/proc/Events/EventClashesSelect.sql')).toContain('CALL `CourtBookingClashesSelect`(myclub)');
        expect(proc('ClubCourtBlockAdd')).toContain('CALL `CourtBookingClashesSelect`(_ClubID)');
        const ctl = read('src/modules/core/calendar/calendar.controller.ts');
        expect(ctl.match(/bookingClashes: pickSet\(ret\['data'\], 'bookingClashes'\)/g)?.length).toBe(2);
        // a court is kept on Tereni: ClubPlaceSave never changes one
        expect(read('mysql/proc/Clubs/ClubPlaceSave.sql')).toContain("p.`Kind` <> 'court'");
    });

    it('the transform v21 -> v22 creates every new table and is folded back into tables/', () => {
        const tr = read('mysql/transform/ver21_to_ver22.sql');
        for (const t of ['CourtSections', 'CourtPeriods', 'CourtHours', 'CourtRules', 'CourtBlocks', 'Bookings', 'BookingPlayers']) {
            expect(tr).toContain(`CREATE TABLE IF NOT EXISTS \`${t}\``);
        }
        for (const c of ['Surface', 'Indoor', 'Lights', 'Bookable']) expect(tr).toContain(`COLUMN_NAME = '${c}'`);
        expect(tr).toContain("enum('field','hall','other','court')");
        expect(tr).toContain("'booking_cancelled'");
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 22 FROM DUAL WHERE NOT EXISTS/);
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(22);   // 23 since task 71
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(21\),\s*\(22\)/);
        // the enum of the transform is the table's, value for value, as it was then (a later transform adds on: task 72's lessons)
        const enumOf = (s: string): string => /`Type`\s+(?:ENUM|enum)\(([^)]*)\)/.exec(s)?.[1] ?? '';
        expect(enumOf(read('mysql/tables/29_Notifications.sql')).startsWith(enumOf(tr))).toBe(true);
        expect(enumOf(tr).endsWith("'booking_cancelled'")).toBe(true);
    });
});
