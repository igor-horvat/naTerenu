import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import {
    COACH_EDIT_DAYS, MAX_MARKS, type LoggedChange, type Mark, type SheetAccessInput, type SheetRow, addDays, applyMarks, attendancePercent, cellLetter, countRows,
    markOutcome, memberAttendanceView, normTappedAt, sheetAccess, statsScope,
} from './attendanceRules';
import { attendanceGrid } from './attendanceExport';
import { AttendanceExportQuery, AttendanceGuestsQuery, AttendanceSaveDto, AttendanceStatsQuery } from './dto';

/**
 * ATTENDANCE (task 17; PLAN §4.8, §5.6): the rules as pure functions -- THE 7-DAY RULE, THE CHANGE LOG, AN IDEMPOTENT
 * RESEND, THE PERCENT WITH EXCUSED AND GUESTS, WHO MAY READ WHOSE NUMBERS -- and the procs HELD TO THEM by reading their
 * SQL (no database here: attendance.db.spec.ts runs AttendanceMarkApply, AttendanceAccessCheck and the numbers against
 * their twins on the local database; bin/e2eTask17.sh the whole flow through the API).
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const att = (name: string): string => proc('Attendance', name);
const allProcs = (): Array<{ dir: string; name: string; sql: string }> => readdirSync(join(API, 'mysql/proc'))
    .flatMap((dir) => readdirSync(join(API, 'mysql/proc', dir)).filter((f) => f.endsWith('.sql')).map((f) => ({ dir, name: f.replace(/\.sql$/, ''), sql: proc(dir, f.replace(/\.sql$/, '')) })));
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o) as VErr[]).flatMap(flat);

const D = '2026-11-16';
const coach = (over: Partial<SheetAccessInput> = {}): SheetAccessInput => ({
    hasRole: true, isBoard: false, coachOf: true, managerOf: false, managersTakeAttendance: false, occurs: true, cancelled: false, clubWriteCode: 0,
    today: D, day: D, ...over,
});

describe('THE 7-DAY RULE (AttendanceAccessCheck\'s twin): the coach for 7 days after the day, then the secretary and the president', () => {
    it('the coach of one of its groups writes from its day to the 7th day after it, not on the 8th', () => {
        expect(COACH_EDIT_DAYS).toBe(7);
        expect(sheetAccess(coach()).writeCode).toBe(0);
        expect(sheetAccess(coach({ today: addDays(D, 7) })).writeCode).toBe(0);
        expect(sheetAccess(coach({ today: addDays(D, 8) }))).toEqual({ code: 0, writeCode: 117725, until: addDays(D, 7) });
        // and still READS it (code 0): the sheet is there, only no longer theirs to change
        expect(sheetAccess(coach({ today: addDays(D, 60) })).code).toBe(0);
    });
    it('the secretary and the president correct it any time after its day', () => {
        expect(sheetAccess(coach({ isBoard: true, coachOf: false, today: addDays(D, 8) })).writeCode).toBe(0);
        expect(sheetAccess(coach({ isBoard: true, coachOf: false, today: addDays(D, 300) })).writeCode).toBe(0);
    });
    it('nobody before its day (117723), nobody on a cancelled one (117722), nobody in a paused or closed club', () => {
        expect(sheetAccess(coach({ today: addDays(D, -1) })).writeCode).toBe(117723);
        expect(sheetAccess(coach({ isBoard: true, today: addDays(D, -1) })).writeCode).toBe(117723);
        expect(sheetAccess(coach({ cancelled: true })).writeCode).toBe(117722);
        expect(sheetAccess(coach({ isBoard: true, cancelled: true })).writeCode).toBe(117722);
        expect(sheetAccess(coach({ clubWriteCode: 117004 })).writeCode).toBe(117004);
        expect(sheetAccess(coach({ isBoard: true, clubWriteCode: 117003 })).writeCode).toBe(117003);
    });
    it('a team manager reads it, and writes only while the club allows it (117724), then as a coach (7 days)', () => {
        const mgr = (o: Partial<SheetAccessInput> = {}) => coach({ coachOf: false, managerOf: true, ...o });
        expect(sheetAccess(mgr())).toEqual({ code: 0, writeCode: 117724, until: addDays(D, 7) });
        expect(sheetAccess(mgr({ managersTakeAttendance: true })).writeCode).toBe(0);
        expect(sheetAccess(mgr({ managersTakeAttendance: true, today: addDays(D, 8) })).writeCode).toBe(117725);
    });
    it('the treasurer, a coach of another group and a parent read nothing (117721, a 403)', () => {
        expect(sheetAccess(coach({ coachOf: false })).code).toBe(117721);
        expect(sheetAccess(coach({ hasRole: false, coachOf: false })).code).toBe(117721);
        expect(FORBIDDEN_EXIT_CODES.has(117721)).toBe(true);
        expect(FORBIDDEN_EXIT_CODES.has(117728)).toBe(true);
    });
    it('the proc says the same, in the same order', () => {
        const sql = att('AttendanceAccessCheck');
        expect(sql).toMatch(/SET _Until = myday \+ INTERVAL 7 DAY/);
        const order = ['IF mywc <> 0', 'ELSEIF mycancelled = 1', 'SET _WriteCode = 117722', 'ELSEIF mytoday < myday', 'SET _WriteCode = 117723',
            'ELSEIF _IsBoard = 1', 'ELSEIF mycoachof = 0 AND mymgrok = 0', 'SET _WriteCode = 117724', 'ELSEIF mytoday > _Until', 'SET _WriteCode = 117725'];
        let at = 0;
        for (const step of order) { const i = sql.indexOf(step, at); expect(i).toBeGreaterThan(-1); at = i; }
        // READ: the board, or a coach / team manager of ONE of its groups (an active role); the treasurer is not named
        expect(sql).toMatch(/IF myrole = 0 OR \(_IsBoard = 0 AND mycoachof = 0 AND mymgrof = 0\) THEN\s+SET _Code = 117721/);
        expect(sql).toMatch(/SET _IsBoard = IF\(mypres = 1 OR mysec = 1, 1, 0\)/);
        // every sheet proc asks it first
        for (const name of ['AttendanceSheetGet', 'AttendanceSave', 'AttendanceGuestsFind']) {
            const body = att(name);
            expect(body.indexOf('CALL `AttendanceAccessCheck`')).toBeGreaterThan(-1);
            expect(body.indexOf('CALL `AttendanceAccessCheck`')).toBeLessThan(body.search(/SELECT '[a-z]+' AS _set/));
        }
        // and the save and the guest picker refuse when it may not write
        expect(att('AttendanceSave')).toMatch(/IF mywc <> 0 THEN\s+SELECT mywc AS exit_code/);
        expect(att('AttendanceGuestsFind')).toMatch(/IF mywc <> 0 THEN\s+SELECT mywc AS exit_code/);
    });
    it('Danas\' flag (ClubEventsList AttCanWrite) is the same rule for the list', () => {
        const sql = proc('Events', 'ClubEventsList');
        expect(sql).toMatch(/IF\(f\.`CanAttend` = 1 AND o\.`Cancelled` = 0 AND mystatus IN \('setup', 'active'\) AND DATE\(o\.`StartLocal`\) <= mytoday\s+AND \(myboard = 1 OR DATE\(o\.`StartLocal`\) >= mytoday - INTERVAL 7 DAY\), 1, 0\) AS `AttCanWrite`/);
        expect(sql).toMatch(/MAX\(IF\(r\.`Role` = 'coach' OR myattok = 1, 1, 0\)\)/);
    });
});

describe('THE CHANGE LOG: every change after the first save, and nothing else; a sheet is never deleted', () => {
    const t = (s: number): string => `2026-11-16 16:${String(s).padStart(2, '0')}:00.000`;
    it('"Svi prisutni", then a tap on Luka = one change present -> absent (the tap on the field is a change too)', () => {
        const sheet = new Map<string, SheetRow>();
        const r = applyMarks(sheet, { allPresentAt: t(1), listed: ['m:1', 'm:2', 'm:3'], marks: [{ key: 'm:2', Status: 'absent', TappedAt: t(2) }], now: t(30) });
        expect(r.allPresentNew).toBe(3);
        expect(r.outcomes).toEqual(['changed']);
        expect(r.changes).toEqual([{ key: 'm:2', OldStatus: 'present', NewStatus: 'absent', OldReason: '', NewReason: '', TappedAt: t(2) }]);
        expect([...sheet.values()].map((x) => x.Status)).toEqual(['present', 'absent', 'present']);
    });
    it('an RSVP "Ne dolazim" with its reason is saved as excused by "Svi prisutni" -- a first save, not a change', () => {
        const sheet = new Map<string, SheetRow>();
        const r = applyMarks(sheet, { allPresentAt: t(1), listed: ['m:1', 'm:2'], noReplies: { 'm:2': 'Bolesna' }, marks: [], now: t(5) });
        expect(r.changes).toEqual([]);
        expect(sheet.get('m:2')).toEqual({ Status: 'excused', Reason: 'Bolesna', MarkedAt: t(1), Guest: 0 });
        // a new reason is a change (reason only)
        const r2 = applyMarks(sheet, { marks: [{ key: 'm:2', Status: 'excused', Reason: 'Bolesna, temperatura', TappedAt: t(3) }], now: t(5) });
        expect(r2.changes).toEqual([{ key: 'm:2', OldStatus: 'excused', NewStatus: 'excused', OldReason: 'Bolesna', NewReason: 'Bolesna, temperatura', TappedAt: t(3) }]);
    });
    it('AttendanceMarkApply logs in its "changed" branch and (task 78) a LOST tap in "stale", once -- never in "new" or "same"', () => {
        const sql = att('AttendanceMarkApply');
        const iNew = sql.indexOf("SET _Result = 'new'");
        const iStale = sql.indexOf('ELSEIF _TappedAt < mymarked THEN');
        const iSame = sql.indexOf('ELSEIF myold = _Status AND myoldreason = myreason THEN');
        const logs = [...sql.matchAll(/INSERT INTO `AttendanceChanges`/g)].map((m) => m.index ?? -1);
        expect(iNew).toBeGreaterThan(-1);
        expect(iStale).toBeGreaterThan(iNew);
        expect(iSame).toBeGreaterThan(iStale);
        expect(logs.length).toBe(2);
        // the lost row: inside "stale", only when it said something else and NOT ALREADY LOGGED (a resend finds it)
        expect(logs[0]).toBeGreaterThan(iStale);
        expect(logs[0]).toBeLessThan(iSame);
        const stale = sql.slice(iStale, iSame);
        expect(stale).toMatch(/IF NOT \(myold = _Status AND myoldreason = myreason\) AND NOT EXISTS \(/);
        expect(stale).toMatch(/\(x\.`TappedAt` = _TappedAt AND x\.`NewStatus` = _Status AND x\.`NewReason` = myreason\)\s+OR \(x\.`PrevMarkedAt` = _TappedAt AND x\.`OldStatus` = _Status AND x\.`OldReason` = myreason\)/);
        expect(stale).toContain("'lost'");
        expect(stale).not.toMatch(/UPDATE `Attendance`/);
        // the change: after "same"
        expect(logs[1]).toBeGreaterThan(iSame);
        expect(sql.slice(logs[1])).toContain("'changed'");
        expect(sql).not.toMatch(/START TRANSACTION|COMMIT/);
    });
    it('TWO COACHES, ONE CHILD (task 78): the later tap wins, the earlier one is logged as lost ONCE (a resend adds nothing)', () => {
        const sheet = new Map<string, SheetRow>();
        const log: LoggedChange[] = [];
        // Iva (online) taps Luka present at :10; Toni's phone was offline and tapped him absent at :05
        applyMarks(sheet, { marks: [{ key: 'm:2', Status: 'present', TappedAt: t(10) }], now: t(11), log });
        const r = applyMarks(sheet, { marks: [{ key: 'm:2', Status: 'absent', TappedAt: t(5) }], now: t(12), log });
        expect(r.outcomes).toEqual(['stale']);
        expect(r.changes).toEqual([]);
        expect(r.lost).toEqual([{ key: 'm:2', OldStatus: 'present', NewStatus: 'absent', OldReason: '', NewReason: '', TappedAt: t(5), PrevMarkedAt: t(10) }]);
        expect(sheet.get('m:2')?.Status).toBe('present');
        const again = applyMarks(sheet, { marks: [{ key: 'm:2', Status: 'absent', TappedAt: t(5) }], now: t(13), log });
        expect(again.outcomes).toEqual(['stale']);
        expect(again.lost).toEqual([]);
        // an older tap that AGREES is not lost
        expect(applyMarks(sheet, { marks: [{ key: 'm:2', Status: 'present', TappedAt: t(4) }], now: t(14), log }).lost).toEqual([]);
        // the other way round: the offline tap is the LATER one -> it wins, logged as a change
        const r2 = applyMarks(sheet, { marks: [{ key: 'm:2', Status: 'late', TappedAt: t(15) }], now: t(16), log });
        expect(r2.outcomes).toEqual(['changed']);
        expect(r2.changes).toEqual([{ key: 'm:2', OldStatus: 'present', NewStatus: 'late', OldReason: '', NewReason: '', TappedAt: t(15) }]);
    });
    it('THE ONE WRITER: no proc but AttendanceMarkApply logs a change; no proc deletes or rewrites a change or deletes a mark', () => {
        for (const p of allProcs()) {
            if (p.name !== 'AttendanceMarkApply') expect(`${p.name}: ${String(/INSERT\s+INTO\s+`AttendanceChanges`/.test(p.sql))}`).toBe(`${p.name}: false`);
            expect(`${p.name}: ${String(/DELETE[\s\S]{0,40}FROM\s+`Attendance(Changes)?`/.test(p.sql))}`).toBe(`${p.name}: false`);
            // a change row is never updated (an erase clears ByUserID and, task 26, puts "Bivši korisnik" for ByName)
            const upd = [...p.sql.matchAll(/UPDATE\s+`AttendanceChanges`\s+SET\s+([^;]+);/g)].map((m) => m[1]);
            for (const u of upd) {
                expect([`${p.name}: \`ByUserID\` = NULL WHERE \`ByUserID\` = _TargetUserID`, `${p.name}: \`ByName\` = myformer WHERE \`ByUserID\` = _TargetUserID`,
                    // task 78: the replaced mark's holder on a change / lost row, the same way
                    `${p.name}: \`PrevByUserID\` = NULL WHERE \`PrevByUserID\` = _TargetUserID`, `${p.name}: \`PrevByName\` = myformer WHERE \`PrevByUserID\` = _TargetUserID`])
                    .toContain(`${p.name}: ${u.trim()}`);
            }
        }
        // a row is inserted by the writer or by "Svi prisutni" only (which inserts what is missing)
        const writers = allProcs().filter((p) => /INSERT\s+INTO\s+`Attendance`\s*\(/.test(p.sql)).map((p) => p.name).sort();
        expect(writers).toEqual(['AttendanceMarkApply', 'AttendanceSave']);
        // a row's status is changed only by the writer; the others move a sheet with its series or clear an erased id
        const updaters = allProcs().filter((p) => /UPDATE\s+`Attendance`\s+SET/.test(p.sql)).map((p) => p.name).sort();
        expect(updaters).toEqual(['AdminUserErase', 'AttendanceMarkApply', 'EventCancel', 'EventUpdate']);
        for (const name of ['EventCancel', 'EventUpdate']) {
            expect(proc('Events', name)).toMatch(/UPDATE `Attendance` SET `EventID` = mynew WHERE `EventID` = _EventID AND `OccurDate` >= _OccurDate;/);
        }
        // an event with a sheet is not deleted (117730), and the foreign keys never cascade a sheet away
        expect(proc('Events', 'EventDelete')).toMatch(/IF EXISTS \(SELECT 1 FROM `Attendance` a WHERE a\.`EventID` = _EventID\) THEN\s+SELECT 117730 AS exit_code/);
        for (const t of ['255_Attendance.sql', '256_AttendanceChanges.sql']) {
            const ddl = readFileSync(join(API, 'mysql/tables', t), 'utf8');
            expect(ddl).not.toMatch(/ON DELETE CASCADE/);
            expect(ddl).toMatch(/ON DELETE RESTRICT/);
        }
    });
    it('"Svi prisutni" only adds the rows that are missing, and pre-fills excused from "Ne dolazim"', () => {
        const sql = att('AttendanceSave');
        expect(sql).toMatch(/IF\(r\.`Answer` = 'no', 'excused', 'present'\), IF\(r\.`Answer` = 'no', r\.`Reason`, ''\)/);
        expect(sql).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM `Attendance` a WHERE a\.`EventID` = _EventID AND a\.`OccurDate` = _OccurDate AND a\.`MemberID` = om\.`MemberID`\)/);
        // each tap through the one writer, in the order tapped
        expect(sql).toMatch(/CALL `AttendanceMarkApply`\(/);
        expect(sql).toMatch(/WHERE t\.`Code` = 0 ORDER BY t\.`Idx`/);
    });
});

describe('AN IDEMPOTENT RESEND: the same taps twice change nothing; an older tap loses to a newer one', () => {
    const t = (s: number): string => `2026-11-16 17:00:${String(s).padStart(2, '0')}.000`;
    const batch = (): { allPresentAt: string; listed: string[]; noReplies: Record<string, string>; marks: Mark[]; now: string } => ({
        allPresentAt: t(1), listed: ['m:1', 'm:2', 'm:3', 'm:4'], noReplies: { 'm:4': 'Školski izlet' },
        marks: [
            { key: 'm:2', Status: 'absent', TappedAt: t(5) },
            { key: 'm:3', Status: 'late', TappedAt: t(8) },
            { key: 'm:9', Status: 'present', Guest: 1, TappedAt: t(9) },
            { key: 'c:7', Status: 'present', TappedAt: t(10) },
        ],
        now: t(40),
    });
    it('a phone that lost the answer sends the whole batch again: every mark "same", no change, no new row', () => {
        const sheet = new Map<string, SheetRow>();
        const first = applyMarks(sheet, batch());
        expect(first.outcomes).toEqual(['changed', 'changed', 'new', 'new']);
        expect(first.changes.length).toBe(2);
        const before = JSON.stringify([...sheet]);
        const again = applyMarks(sheet, batch());
        expect(again.allPresentNew).toBe(0);
        expect(again.outcomes).toEqual(['same', 'same', 'same', 'same']);
        expect(again.changes).toEqual([]);
        expect(JSON.stringify([...sheet])).toBe(before);
        // and a third time, now later on the server's clock: still nothing
        expect(applyMarks(sheet, { ...batch(), now: '2026-11-17 09:00:00.000' }).changes).toEqual([]);
    });
    it('a tap kept offline (16:59) arriving after a newer one from another phone (17:00:05) is stale: the newer stays', () => {
        const sheet = new Map<string, SheetRow>([['m:2', { Status: 'present', Reason: '', MarkedAt: t(5), Guest: 0 }]]);
        const r = applyMarks(sheet, { marks: [{ key: 'm:2', Status: 'absent', TappedAt: '2026-11-16 16:59:00.000' }], now: t(40) });
        expect(r.outcomes).toEqual(['stale']);
        expect(r.changes).toEqual([]);
        expect(sheet.get('m:2')?.Status).toBe('present');
    });
    it('a newer tap that agrees moves the row\'s time on: an older offline tap arriving after it is stale, and the resend is "same"', () => {
        // the row: present at :05; phone B taps present again at :30 ("same"); phone A's offline absent from :20 arrives last
        const sheet = new Map<string, SheetRow>([['m:1', { Status: 'present', Reason: '', MarkedAt: t(5), Guest: 0 }]]);
        const r = applyMarks(sheet, { marks: [{ key: 'm:1', Status: 'present', TappedAt: t(30) }, { key: 'm:1', Status: 'absent', TappedAt: t(20) }], now: t(40) });
        expect(r.outcomes).toEqual(['same', 'stale']);
        expect(sheet.get('m:1')).toEqual({ Status: 'present', Reason: '', MarkedAt: t(30), Guest: 0 });
        expect(applyMarks(sheet, { marks: [{ key: 'm:1', Status: 'present', TappedAt: t(30) }], now: t(40) }).outcomes).toEqual(['same']);
        expect(att('AttendanceMarkApply')).toMatch(/UPDATE `Attendance` SET `MarkedAt` = _TappedAt WHERE `AttendanceID` = myid AND `MarkedAt` < _TappedAt;\s+SET _Result = 'same';/);
    });
    it('the offline queue sent in tap order ends where the coach\'s last tap left it', () => {
        const sheet = new Map<string, SheetRow>();
        const r = applyMarks(sheet, { allPresentAt: t(1), listed: ['m:1'], marks: [
            { key: 'm:1', Status: 'absent', TappedAt: t(2) }, { key: 'm:1', Status: 'late', TappedAt: t(3) }, { key: 'm:1', Status: 'present', TappedAt: t(4) },
        ], now: t(40) });
        expect(r.outcomes).toEqual(['changed', 'changed', 'changed']);
        expect(sheet.get('m:1')?.Status).toBe('present');
    });
    it('a tap from the future (the phone\'s clock ahead) counts as now, so it cannot lock the row', () => {
        const sheet = new Map<string, SheetRow>();
        applyMarks(sheet, { marks: [{ key: 'm:1', Status: 'absent', TappedAt: '2026-11-16 23:00:00.000' }], now: t(40) });
        expect(sheet.get('m:1')?.MarkedAt).toBe(t(40));
        expect(markOutcome(sheet.get('m:1') ?? null, { Status: 'present', TappedAt: '2026-11-16 17:01:00.000' })).toBe('changed');
    });
    it('the proc clamps the same way and copies the tap\'s own time into the row and the log', () => {
        const sql = att('AttendanceSave');
        expect(sql).toMatch(/UPDATE `tmpAttMarks` SET `TappedAt` = mynow WHERE `TappedAt` IS NULL OR `TappedAt` > mynow;/);
        expect(sql).toMatch(/SET myallat = LEAST\(_AllPresentAt, mynow\);/);
        expect(att('AttendanceMarkApply')).toMatch(/`MarkedAt` = _TappedAt/);
    });
    it('the instant a phone sends becomes the procs\' UTC with milliseconds', () => {
        expect(normTappedAt('2026-11-16T16:05:03.12Z')).toBe('2026-11-16 16:05:03.120');
        expect(normTappedAt('2026-11-16T16:05:03Z')).toBe('2026-11-16 16:05:03.000');
        expect(normTappedAt('2026-11-16 16:05:03')).toBeNull();
        expect(normTappedAt('2026-11-16T16:05:03+01:00')).toBeNull();
        expect(normTappedAt(undefined)).toBeNull();
    });
});

describe('THE PERCENT: (present + late) / (present + late + absent); excused never against, a guest apart', () => {
    it('excused is shown and not counted; a late player came', () => {
        expect(attendancePercent({ present: 8, late: 1, absent: 1 })).toBe(90);
        const rows = [...Array(8).fill({ Status: 'present', Guest: 0 }), { Status: 'late', Guest: 0 }, { Status: 'absent', Guest: 0 },
            { Status: 'excused', Guest: 0 }, { Status: 'excused', Guest: 0 }];
        expect(countRows(rows)).toEqual({ Present: 8, Late: 1, Excused: 2, Absent: 1, Guest: 0, Percent: 90 });
        // only excused: nothing counts
        expect(countRows([{ Status: 'excused', Guest: 0 }])).toEqual({ Present: 0, Late: 0, Excused: 1, Absent: 0, Guest: 0, Percent: null });
        expect(attendancePercent({ present: 0, late: 0, absent: 0 })).toBeNull();
    });
    it('a guest\'s appearance (at another group\'s session) is counted apart and never in the percent -- never over 100 %', () => {
        const rows = [{ Status: 'present', Guest: 0 }, { Status: 'absent', Guest: 0 }, { Status: 'present', Guest: 1 }, { Status: 'late', Guest: 1 }, { Status: 'absent', Guest: 1 }] as const;
        expect(countRows([...rows])).toEqual({ Present: 1, Late: 0, Excused: 0, Absent: 1, Guest: 2, Percent: 50 });
        expect(countRows([{ Status: 'present', Guest: 1 }])).toEqual({ Present: 0, Late: 0, Excused: 0, Absent: 0, Guest: 1, Percent: null });
    });
    it('rounded half up in integers (1/8 = 12.5 -> 13, 7/8 = 87.5 -> 88, 2/3 -> 67, 1/3 -> 33), equal to exact arithmetic on random counts', () => {
        expect(attendancePercent({ present: 1, late: 0, absent: 7 })).toBe(13);
        expect(attendancePercent({ present: 7, late: 0, absent: 1 })).toBe(88);
        expect(attendancePercent({ present: 1, late: 1, absent: 1 })).toBe(67);
        expect(attendancePercent({ present: 0, late: 1, absent: 2 })).toBe(33);
        let s = 12345;
        const rnd = (n: number): number => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
        for (let i = 0; i < 5000; i++) {
            const p = rnd(400); const l = rnd(50); const a = rnd(400);
            // the reference: the one r with (2r - 1) n <= 200 came < (2r + 1) n (half up), found by search, not by the formula
            const n = p + l + a;
            const exact = n === 0 ? null : [...Array(101).keys()].find((r) => (2 * r - 1) * n <= 200 * (p + l) && 200 * (p + l) < (2 * r + 1) * n) ?? -1;
            expect(attendancePercent({ present: p, late: l, absent: a })).toBe(exact);
        }
    });
    it('every Percent the procs answer is the same integer formula (no ROUND, no float)', () => {
        const formula = /\(200 \* \(([a-z])\.`Present` \+ \1\.`Late`\) \+ \(\1\.`Present` \+ \1\.`Late` \+ \1\.`Absent`\)\) DIV \(2 \* \(\1\.`Present` \+ \1\.`Late` \+ \1\.`Absent`\)\)\) AS `Percent`/g;
        expect((att('ClubAttendanceStats').match(formula) ?? []).length).toBe(4);
        expect((att('MemberAttendanceGet').match(formula) ?? []).length).toBe(2);
        for (const name of ['ClubAttendanceStats', 'MemberAttendanceGet']) expect(att(name)).not.toMatch(/ROUND\(/);
        // the sums: the own list by status, a guest's present / late apart
        expect(att('ClubAttendanceStats')).toMatch(/SUM\(r\.`Guest` = 1 AND r\.`Status` IN \('present', 'late'\)\)/);
        expect(att('ClubAttendanceStats')).toMatch(/SUM\(r\.`Guest` = 0 AND r\.`Status` = 'excused'\)/);
    });
    it('what counts is one place: a cancelled occurrence is nobody\'s absence', () => {
        const sql = att('AttendanceRowsFill');
        expect(sql).toMatch(/WHERE o\.`Cancelled` = 0 AND a\.`ClubID` = _ClubID/);
        for (const name of ['ClubAttendanceStats', 'MemberAttendanceGet', 'ClubAttendanceExport']) expect(att(name)).toMatch(/CALL `AttendanceRowsFill`\(/);
    });
});

describe('WHO MAY READ WHOSE NUMBERS', () => {
    it('staff: the board every group; a coach / team manager their own groups only (117728); no role 117001', () => {
        expect(statsScope({ hasRole: true, isBoard: true, myGroupIDs: [], groupID: 0 })).toBe(0);
        expect(statsScope({ hasRole: true, isBoard: true, myGroupIDs: [], groupID: 9 })).toBe(0);
        expect(statsScope({ hasRole: true, isBoard: false, myGroupIDs: [2, 3], groupID: 0 })).toBe(0);
        expect(statsScope({ hasRole: true, isBoard: false, myGroupIDs: [2, 3], groupID: 3 })).toBe(0);
        expect(statsScope({ hasRole: true, isBoard: false, myGroupIDs: [2, 3], groupID: 9 })).toBe(117728);
        expect(statsScope({ hasRole: true, isBoard: false, myGroupIDs: [], groupID: 0 })).toBe(117728);    // the treasurer
        expect(statsScope({ hasRole: false, isBoard: false, myGroupIDs: [], groupID: 0 })).toBe(117001);
    });
    it('a player\'s numbers: the mother (guardian), the grandmother (helper) and the player themself -- own child only; staff of the player\'s group', () => {
        const view = (o: Partial<Parameters<typeof memberAttendanceView>[0]>) => memberAttendanceView({ isBoard: false, coachOfMembersGroup: false, level: '', clubStatus: 'active', ...o });
        expect(view({ level: 'full' })).toBe('parent');
        expect(view({ level: 'helper' })).toBe('parent');
        expect(view({ level: 'own' })).toBe('parent');
        expect(view({ level: '' })).toBeNull();                          // another child: "not found"
        expect(view({ level: 'full', clubStatus: 'setup' })).toBeNull(); // nothing to parents in setup
        expect(view({ coachOfMembersGroup: true })).toBe('staff');
        expect(view({ isBoard: true, clubStatus: 'setup' })).toBe('staff');
    });
    it('the procs: MemberAccessCheck for the parents\' side, 117501 otherwise; the coach\'s rows cut to their groups; who marked is staff-only', () => {
        const m = att('MemberAttendanceGet');
        expect(m).toMatch(/CALL `MemberAccessCheck`\(_UserID, _MemberID, mylevel, mymemberclub\);\s+IF mylevel = '' OR mymemberclub <> myclub OR mystatus NOT IN \('active', 'paused'\) THEN\s+SELECT 117501 AS exit_code/);
        expect(m).toMatch(/DELETE FROM `tmpAttRows` WHERE NOT \(`MemberID` <=> _MemberID\);/);
        // the parents' "recent" has no ByName column at all (absent, not NULL)
        const parentRecent = m.slice(m.indexOf('    ELSE\n        SELECT \'recent\''));
        expect(parentRecent.slice(0, parentRecent.indexOf('LIMIT 40'))).not.toMatch(/ByName/);
        const s = att('ClubAttendanceStats');
        expect(s).toMatch(/IF myboard = 0 AND NOT EXISTS \(SELECT 1 FROM `tmpAttMyGroups`\) THEN\s+SELECT 117728 AS exit_code/);
        expect(s).toMatch(/OR \(myboard = 0 AND NOT EXISTS \(SELECT 1 FROM `tmpAttMyGroups` g WHERE g\.`GroupID` = r\.`GroupID`\)\)\);/);
        expect(att('ClubAttendanceExport')).toMatch(/SELECT 117728 AS exit_code/);
        // a sheet shows a coach no OIB, no contact, no amount (PLAN §5.12)
        expect(att('AttendanceSheetGet')).not.toMatch(/Oib|MemberContacts|Cents|Address/);
        expect(att('AttendanceGuestsFind')).not.toMatch(/Oib|MemberContacts|Cents|Address/);
    });
});

describe('the DTOs, the Excel, the coverage', () => {
    it('a save: the day, the marks (at most 300), each a status and an ISO instant; a bad one is 42136', () => {
        const ok = plainToInstance(AttendanceSaveDto, { Date: '2026-11-16', AllPresentAt: '2026-11-16T16:05:00.000Z', Marks: [{ MemberID: 5, Status: 'absent', TappedAt: '2026-11-16T16:06:00.120Z' }, { CoachUserID: 3, Status: 'present' }] });
        expect(codes(ok)).toEqual([]);
        expect(codes(plainToInstance(AttendanceSaveDto, { Date: '2026-11-16', Marks: [] }))).toEqual([]);
        expect(codes(plainToInstance(AttendanceSaveDto, { Date: '16.11.2026', Marks: [] }))).toEqual(['42136']);
        expect(codes(plainToInstance(AttendanceSaveDto, { Date: '2026-11-16', Marks: [{ MemberID: 5, Status: 'gone' }] }))).toEqual(['42136']);
        expect(codes(plainToInstance(AttendanceSaveDto, { Date: '2026-11-16', Marks: [{ MemberID: 5, Status: 'late', TappedAt: '2026-11-16 16:06' }] }))).toEqual(['42136']);
        expect(new Set(codes(plainToInstance(AttendanceSaveDto, { Date: '2026-11-16', Marks: Array(MAX_MARKS + 1).fill({ MemberID: 1, Status: 'present' }) })))).toEqual(new Set(['42136']));
        expect(codes(plainToInstance(AttendanceGuestsQuery, { Date: '2026-11-16', Q: 'a' }))).toEqual(['42138']);
        expect(codes(plainToInstance(AttendanceStatsQuery, { From: '2026-11-01', To: '2026-11-30', GroupID: '' }))).toEqual([]);
        expect(codes(plainToInstance(AttendanceExportQuery, { From: '2026-11-01', To: '2026-11-30' }))).toContain('42137');
    });
    it('the Excel: the players by the dates, a letter per mark, the sums and the percent as on every screen', () => {
        const g = attendanceGrid({
            clubName: 'NK Primjer', groupName: 'U11', from: '2026-11-01', to: '2026-11-30',
            sheets: [{ EventID: 1, OccurDate: '2026-11-02', Day: '2026-11-02', Kind: 'training' }, { EventID: 1, OccurDate: '2026-11-04', Day: '2026-11-04', Kind: 'training' },
                { EventID: 2, OccurDate: '2026-11-07', Day: '2026-11-07', Kind: 'match' }],
            players: [{ MemberID: 5, MemberNo: 5, Surname: 'Horvat', Name: 'Luka' }, { MemberID: 9, MemberNo: 9, Surname: '=Gost', Name: 'Ana' }],
            cells: [{ MemberID: 5, EventID: 1, OccurDate: '2026-11-02', Status: 'present', Guest: 0 }, { MemberID: 5, EventID: 1, OccurDate: '2026-11-04', Status: 'excused', Guest: 0 },
                { MemberID: 5, EventID: 2, OccurDate: '2026-11-07', Status: 'absent', Guest: 0 }, { MemberID: 9, EventID: 2, OccurDate: '2026-11-07', Status: 'present', Guest: 1 }],
            coaches: [{ CoachName: 'Toni Trener', EventID: 1, OccurDate: '2026-11-02', Status: 'present', Minutes: 90 }, { CoachName: 'Toni Trener', EventID: 2, OccurDate: '2026-11-07', Status: 'present', Minutes: 90 }],
        });
        expect(g.header).toEqual(['Br.', 'Prezime', 'Ime', '02.11. Trening', '04.11. Trening', '07.11. Utakmica', 'P', 'K', 'I', 'O', 'G', '%']);
        expect(g.rows[0]).toEqual([5, 'Horvat', 'Luka', 'P', 'I', 'O', 1, 0, 1, 1, 0, 50]);
        expect(g.rows[1]).toEqual([9, '=Gost', 'Ana', '', '', 'G', 0, 0, 0, 0, 1, null]);
        expect(g.coachRows[0]).toEqual([null, 'Toni Trener', 'trener', 'P', '', 'P', 2, null, null, null, null, 3]);
        expect(cellLetter('late', 0)).toBe('K');
        expect(cellLetter(null, 0)).toBe('');
    });
    it('the export and the erase name both tables (the club\'s sheets stay; the ids go)', () => {
        const exp = proc('Users', 'UserDataExportGet');
        const erase = proc('Users', 'AdminUserErase');
        for (const set of ['attendanceMarkedByYou', 'attendanceChangesByYou', 'attendanceAsCoach', 'attendanceOfYou']) expect(exp).toContain(`'${set}' AS _set`);
        expect(erase).toMatch(/UPDATE `Attendance` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;/);
        expect(erase).toMatch(/UPDATE `Attendance` SET `CoachUserID` = NULL WHERE `CoachUserID` = _TargetUserID;/);
        expect(erase).toMatch(/UPDATE `AttendanceChanges` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;/);
    });
});
