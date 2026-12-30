import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

import {
    ATTENDANCE_STATUSES, type AttendanceStatus, type CountedRow, type LoggedChange, type SheetRow, addDays, countRows, logKnows, markOutcome, sheetAccess,
} from './attendanceRules';

/**
 * ATTENDANCE ON THE REAL DATABASE (task 17): the procs against their twins, on a throw-away club made INSIDE ONE
 * TRANSACTION that is rolled back (nothing stays; the procs used here open no transaction of their own):
 *   * AttendanceAccessCheck against sheetAccess on every day from 12 days ago to 2 days ahead, for the president, a coach,
 *     a team manager (the club's switch off and on) and the treasurer -- THE 7-DAY RULE;
 *   * AttendanceMarkApply against markOutcome on random taps -- resends, older taps, changes -- THE CHANGE LOG and AN
 *     IDEMPOTENT RESEND (the rows and the log equal the twin's at the end);
 *   * ClubAttendanceStats and MemberAttendanceGet against countRows on random sheets with excused, guests and a cancelled
 *     training -- THE PERCENT -- and who may read whose numbers.
 *
 *   npx jest attendance.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

type Sets = Record<string, Array<Record<string, unknown>>>;

describeWithMysql('attendance on the real database: the 7-day rule, the writer, the numbers', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0;
    let g1 = 0;
    let g2 = 0;
    let eventID = 0;
    let today = '';
    const users: number[] = [];
    const g1Members: number[] = [];
    const g2Members: number[] = [];
    const seed = Number(process.env.ATTENDANCE_DB_SEED ?? Date.now() % 100000);
    const rand = rng(seed);
    const int = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
    const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];

    const rows = async (sql: string, p: unknown[] = []): Promise<Array<Record<string, unknown>>> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const callSets = async (sql: string, p: unknown[]): Promise<{ exit: number; sets: Sets }> => {
        const [res] = await conn.query(sql, p);
        const sets: Sets = {};
        let exit = -1;
        for (const part of res as unknown as unknown[]) {
            if (!Array.isArray(part)) continue;
            for (const row of part as Array<Record<string, unknown>>) {
                if ('exit_code' in row) { exit = Number(row['exit_code']); continue; }
                const name = String(row['_set'] ?? '');
                (sets[name] ??= []).push(row);
            }
        }
        return { exit, sets };
    };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4',
        });
        await conn.query('START TRANSACTION');
        process.stdout.write(`attendance.db.spec seed ${String(seed)} (ATTENDANCE_DB_SEED=${String(seed)} repeats it)\n`);
        today = String((await rows("SELECT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')) AS d"))[0]['d']);
        const stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '7'), `Attendance spec ${stamp}`, `Att spec ${stamp}`, `att-spec-${stamp}`, 'active']);
        const season = await ins('INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, ?, ?, ?, 1)', [clubID, 'Spec', addDays(today, -200), addDays(today, 100)]);
        const section = await ins("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'ostalo'), 'Spec')", [clubID]);
        g1 = await ins("INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, 'G1')", [clubID, season, section]);
        g2 = await ins("INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, 'G2')", [clubID, season, section]);
        for (let i = 1; i <= 15; i++) {
            const m = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`) VALUES (?, ?, ?, ?)', [clubID, i, `M${String(i)}`, `Spec${String(i).padStart(2, '0')}`]);
            await ins('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, ?)', [m, i <= 12 ? g1 : g2, addDays(today, -100)]);
            (i <= 12 ? g1Members : g2Members).push(m);
        }
        // the president, a coach of G1, a team manager of G1, the treasurer: four existing accounts, roles in this club only
        for (const r of await rows('SELECT `UserID` FROM `Users` ORDER BY `UserID` LIMIT 4')) users.push(Number(r['UserID']));
        const roles = ['president', 'coach', 'team_manager', 'treasurer'];
        for (let i = 0; i < 4; i++) {
            const role = await ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, ?)', [clubID, users[i], roles[i], addDays(today, -100)]);
            if (roles[i] === 'coach' || roles[i] === 'team_manager') await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [role, g1]);
        }
        // a daily G1 training at 17:00 from 12 days ago to 3 days ahead; the one 2 days ago cancelled
        eventID = await ins("INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `StartLocal`, `EndLocal`, `RepeatDays`, `RepeatUntil`) VALUES (?, 'training', 'Spec', ?, ?, 127, ?)",
            [clubID, `${addDays(today, -12)} 17:00:00`, `${addDays(today, -12)} 18:30:00`, addDays(today, 3)]);
        await ins('INSERT INTO `EventGroups` (`EventID`, `GroupID`) VALUES (?, ?)', [eventID, g1]);
        await ins("INSERT INTO `EventExceptions` (`EventID`, `OccurDate`, `Cancelled`, `CancelReason`) VALUES (?, ?, 1, 'Kiša')", [eventID, addDays(today, -2)]);
    }, 240000);

    afterAll(async () => {
        if (conn) { await conn.query('ROLLBACK'); await conn.end(); }
        await mysqlServer?.stop();
    }, 60000);

    it('THE 7-DAY RULE: AttendanceAccessCheck = sheetAccess for every day, role and switch', async () => {
        const [pres, coach, mgr, treas] = users;
        for (const switchOn of [0, 1]) {
            await conn.query('UPDATE `Clubs` SET `ManagersTakeAttendance` = ? WHERE `ClubID` = ?', [switchOn, clubID]);
            for (let k = -12; k <= 2; k++) {
                const day = addDays(today, k);
                for (const [user, who] of [[pres, 'board'], [coach, 'coach'], [mgr, 'manager'], [treas, 'treasurer']] as const) {
                    await conn.query('CALL `AttendanceAccessCheck`(?, ?, ?, @c, @club, @board, @wc, @until)', [user, eventID, day]);
                    const got = (await rows('SELECT @c AS c, @wc AS wc, @until AS u'))[0];
                    const want = sheetAccess({
                        hasRole: true, isBoard: who === 'board', coachOf: who === 'coach', managerOf: who === 'manager', managersTakeAttendance: switchOn === 1,
                        occurs: true, cancelled: k === -2, clubWriteCode: 0, today, day,
                    });
                    expect(`${who} ${day} switch ${String(switchOn)}: ${String(got['c'])}/${want.code === 0 ? String(got['wc']) : '-'}`)
                        .toBe(`${who} ${day} switch ${String(switchOn)}: ${String(want.code)}/${want.code === 0 ? String(want.writeCode) : '-'}`);
                }
            }
        }
        // a day that is not one of the series' (it ends 3 days ahead): 117707
        await conn.query('CALL `AttendanceAccessCheck`(?, ?, ?, @c, @club, @board, @wc, @until)', [pres, eventID, addDays(today, 9)]);
        expect(Number((await rows('SELECT @c AS c'))[0]['c'])).toBe(117707);
    });

    it('THE WRITER AND ITS LOG: AttendanceMarkApply = markOutcome on random taps, resends and older taps', async () => {
        const day = addDays(today, -1);
        const base = Date.parse(`${day}T16:00:00Z`);
        // every new tap its own millisecond, so no two taps of one member share an instant (a tie would be a change both ways)
        const at = (sec: number, ms: number): string => new Date(base + sec * 1000 + ms).toISOString().replace('T', ' ').replace('Z', '');
        const sheet = new Map<number, SheetRow>();
        // task 78: an older tap that said something else is logged once as lost, unless the log already knows it (logKnows)
        const staleLost = (row: SheetRow | undefined, mark: { m: number; Status: AttendanceStatus; Reason: string; TappedAt: string }): number => {
            const key = `m:${String(mark.m)}`;
            if (!row || markOutcome(row, mark) !== 'stale' || (row.Status === mark.Status && row.Reason === mark.Reason) || logKnows(log, key, mark)) return 0;
            log.push({ key, OldStatus: row.Status, NewStatus: mark.Status, OldReason: row.Reason, NewReason: mark.Reason, TappedAt: mark.TappedAt, Outcome: 'lost', PrevMarkedAt: row.MarkedAt });
            return 1;
        };
        const sent: Array<{ m: number; Status: AttendanceStatus; Reason: string; TappedAt: string }> = [];
        let changes = 0;
        let lost = 0;
        const log: LoggedChange[] = [];
        let clock = 0;
        for (let i = 0; i < 400; i++) {
            let mark: { m: number; Status: AttendanceStatus; Reason: string; TappedAt: string };
            const roll = rand();
            if (roll < 0.25 && sent.length) mark = pick(sent);                         // a resend of something already sent
            else {
                clock += roll < 0.35 ? int(-120, -1) : int(1, 40);                      // now and then a tap from before (an offline phone)
                mark = { m: pick(g1Members), Status: pick(ATTENDANCE_STATUSES), Reason: rand() < 0.3 ? pick(['Bolesna', 'Izlet', '']) : '', TappedAt: at(clock, i) };
                sent.push(mark);
            }
            const want = markOutcome(sheet.get(mark.m) ?? null, mark);
            await conn.query('CALL `AttendanceMarkApply`(?, ?, ?, \'member\', ?, ?, 0, 0, \'\', ?, ?, 0, ?, ?, \'Spec\', 1, \'tap\', \'\', @res)',
                [clubID, eventID, day, mark.m, g1, mark.Status, mark.Reason, mark.TappedAt, users[1]]);
            const got = String((await rows('SELECT @res AS r'))[0]['r']);
            expect(`${String(i)}: ${got}`).toBe(`${String(i)}: ${want}`);
            const row = sheet.get(mark.m);
            if (want === 'new') sheet.set(mark.m, { Status: mark.Status, Reason: mark.Reason, MarkedAt: mark.TappedAt, Guest: 0 });
            if (want === 'changed' && row) {
                log.push({ key: `m:${String(mark.m)}`, OldStatus: row.Status, NewStatus: mark.Status, OldReason: row.Reason, NewReason: mark.Reason, TappedAt: mark.TappedAt, Outcome: 'changed', PrevMarkedAt: row.MarkedAt });
                sheet.set(mark.m, { ...row, Status: mark.Status, Reason: mark.Reason, MarkedAt: mark.TappedAt }); changes++;
            }
            if (want === 'same' && row && mark.TappedAt > row.MarkedAt) sheet.set(mark.m, { ...row, MarkedAt: mark.TappedAt });
            lost += staleLost(row, mark);
        }
        const db = await rows('SELECT `MemberID`, `Status`, `Reason`, `MarkedAt` FROM `Attendance` WHERE `EventID` = ? AND `OccurDate` = ? ORDER BY `MemberID`', [eventID, day]);
        expect(db.map((r) => `${String(r['MemberID'])} ${String(r['Status'])} ${String(r['Reason'])} ${String(r['MarkedAt'])}`))
            .toEqual([...sheet].sort((a, b) => a[0] - b[0]).map(([m, r]) => `${String(m)} ${r.Status} ${r.Reason} ${r.MarkedAt}`));
        const countOf = async (outcome: string): Promise<number> => Number((await rows('SELECT COUNT(*) AS n FROM `AttendanceChanges` ch INNER JOIN `Attendance` a ON a.`AttendanceID` = ch.`AttendanceID` WHERE a.`EventID` = ? AND a.`OccurDate` = ? AND ch.`Outcome` = ?', [eventID, day, outcome]))[0]['n']);
        const logged = Number((await rows('SELECT COUNT(*) AS n FROM `AttendanceChanges` ch INNER JOIN `Attendance` a ON a.`AttendanceID` = ch.`AttendanceID` WHERE a.`EventID` = ? AND a.`OccurDate` = ?', [eventID, day]))[0]['n']);
        expect(await countOf('changed')).toBe(changes);
        expect(await countOf('lost')).toBe(lost);
        expect(lost).toBeGreaterThan(0);
        expect(logged).toBe(changes + lost);
        // AN IDEMPOTENT RESEND: every tap once more, in the same order -- each 'same' or 'stale', no row moves, no change logged;
        // a lost row only where the twin writes one (a tap that agreed with the row when it came and lost later), and a third
        // send adds nothing at all
        let lostResend = 0;
        for (const mark of sent) {
            lostResend += staleLost(sheet.get(mark.m), mark);
            await conn.query('CALL `AttendanceMarkApply`(?, ?, ?, \'member\', ?, ?, 0, 0, \'\', ?, ?, 0, ?, ?, \'Spec\', 1, \'tap\', \'\', @res)',
                [clubID, eventID, day, mark.m, g1, mark.Status, mark.Reason, mark.TappedAt, users[1]]);
            const got = String((await rows('SELECT @res AS r'))[0]['r']);
            expect(['same', 'stale']).toContain(got);
        }
        const loggedAgain = Number((await rows('SELECT COUNT(*) AS n FROM `AttendanceChanges` ch INNER JOIN `Attendance` a ON a.`AttendanceID` = ch.`AttendanceID` WHERE a.`EventID` = ? AND a.`OccurDate` = ?', [eventID, day]))[0]['n']);
        expect(loggedAgain).toBe(changes + lost + lostResend);
        expect(await countOf('changed')).toBe(changes);
        for (const mark of sent) {
            await conn.query('CALL `AttendanceMarkApply`(?, ?, ?, \'member\', ?, ?, 0, 0, \'\', ?, ?, 0, ?, ?, \'Spec\', 1, \'tap\', \'\', @res)',
                [clubID, eventID, day, mark.m, g1, mark.Status, mark.Reason, mark.TappedAt, users[1]]);
            expect(staleLost(sheet.get(mark.m), mark)).toBe(0);
        }
        const loggedThird = Number((await rows('SELECT COUNT(*) AS n FROM `AttendanceChanges` ch INNER JOIN `Attendance` a ON a.`AttendanceID` = ch.`AttendanceID` WHERE a.`EventID` = ? AND a.`OccurDate` = ?', [eventID, day]))[0]['n']);
        expect(loggedThird).toBe(loggedAgain);
        const dbAgain = await rows('SELECT `MemberID`, `Status`, `Reason`, `MarkedAt` FROM `Attendance` WHERE `EventID` = ? AND `OccurDate` = ? ORDER BY `MemberID`', [eventID, day]);
        expect(dbAgain).toEqual(db);
    }, 120000);

    it('THE PERCENT AND WHO READS IT: ClubAttendanceStats and MemberAttendanceGet = countRows (excused, guests, a cancelled training)', async () => {
        await conn.query('DELETE ch FROM `AttendanceChanges` ch INNER JOIN `Attendance` a ON a.`AttendanceID` = ch.`AttendanceID` WHERE a.`ClubID` = ?', [clubID]);
        await conn.query('DELETE FROM `Attendance` WHERE `ClubID` = ?', [clubID]);
        const counted = new Map<number, CountedRow[]>();
        let tap = 0;
        for (let k = -10; k <= -1; k++) {
            const day = addDays(today, k);
            const players = [...g1Members.map((m) => ({ m, guest: 0, group: g1 })), ...g2Members.filter(() => rand() < 0.4).map((m) => ({ m, guest: 1, group: g2 }))];
            for (const p of players) {
                if (rand() < 0.1) continue;                                                // not marked on that sheet
                const status = pick(ATTENDANCE_STATUSES);
                await conn.query('CALL `AttendanceMarkApply`(?, ?, ?, \'member\', ?, ?, ?, 0, \'\', ?, \'\', 0, ?, ?, \'Spec\', 0, \'tap\', \'\', @res)',
                    [clubID, eventID, day, p.m, p.group, p.guest, status, `${day} 16:00:${String(tap++ % 60).padStart(2, '0')}.000`, users[1]]);
                if (k !== -2) (counted.get(p.m) ?? counted.set(p.m, []).get(p.m))?.push({ Status: status, Guest: p.guest });
            }
        }
        const stats = await callSets('CALL `ClubAttendanceStats`(?, ?, ?, ?, 0)', [users[0], clubID, addDays(today, -30), today]);
        expect(stats.exit).toBe(0);
        for (const p of stats.sets['players'] ?? []) {
            const want = countRows(counted.get(Number(p['MemberID'])) ?? []);
            expect({ m: p['MemberID'], Present: Number(p['Present']), Late: Number(p['Late']), Excused: Number(p['Excused']), Absent: Number(p['Absent']), Guest: Number(p['Guest']), Percent: p['Percent'] === null ? null : Number(p['Percent']) })
                .toEqual({ m: p['MemberID'], ...want });
        }
        expect((stats.sets['players'] ?? []).length).toBe(counted.size);
        // the cancelled day (2 days ago) is not a sheet that counts
        expect((stats.sets['sheets'] ?? []).map((s) => String(s['OccurDate']))).not.toContain(addDays(today, -2));
        const g1Row = (stats.sets['groups'] ?? []).find((g) => Number(g['GroupID']) === g1);
        const all = countRows(g1Members.flatMap((m) => counted.get(m) ?? []).filter((r) => r.Guest === 0));
        expect(Number(g1Row?.['Percent'])).toBe(all.Percent);
        // a player's own numbers, as the president sees them: the season = every counted row
        const m = pick(g1Members);
        const mine = await callSets('CALL `MemberAttendanceGet`(?, ?)', [users[0], m]);
        expect(mine.exit).toBe(0);
        const season = (mine.sets['totals'] ?? []).find((t) => t['Scope'] === 'season');
        expect(season?.['Percent'] === null ? null : Number(season?.['Percent'])).toBe(countRows(counted.get(m) ?? []).Percent);
        expect(mine.sets['member']?.[0]?.['View']).toBe('staff');
        // who reads whose: the coach of G1 reads G1 and not G2 (117728); the treasurer nothing (117728); the coach a G2 member 117501
        expect((await callSets('CALL `ClubAttendanceStats`(?, ?, ?, ?, ?)', [users[1], clubID, addDays(today, -30), today, g1])).exit).toBe(0);
        expect((await callSets('CALL `ClubAttendanceStats`(?, ?, ?, ?, ?)', [users[1], clubID, addDays(today, -30), today, g2])).exit).toBe(117728);
        expect((await callSets('CALL `ClubAttendanceStats`(?, ?, ?, ?, 0)', [users[3], clubID, addDays(today, -30), today])).exit).toBe(117728);
        expect((await callSets('CALL `MemberAttendanceGet`(?, ?)', [users[1], g2Members[0]])).exit).toBe(117501);
        expect((await callSets('CALL `MemberAttendanceGet`(?, ?)', [users[1], g1Members[0]])).exit).toBe(0);
        expect((await callSets('CALL `ClubAttendanceStats`(?, ?, ?, ?, 0)', [users[0], clubID, addDays(today, -400), today])).exit).toBe(117729);
    }, 120000);
});
