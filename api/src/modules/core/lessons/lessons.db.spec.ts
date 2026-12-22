import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { addDays } from './lessonRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * TASK 72 ON THE REAL DATABASE (PLAN §4.19): private lessons with a coach, on the demo's TK Primjer -- Toni Reketić (trener.tk@) the
 * coach, with NO criminal-record check in the demo; Dino Marić (dino.maric@) a second coach made here, of no group; Mia Servić (born
 * 2017) a child whose mother (mama.servic@) is her full guardian -- her father (tata.kovac@, made her second full guardian here) and a
 * grandmother (baka.horvat@, her helper here) --; Boris Lobić (igrac.tk@) an adult member. A default bank account is added, so the
 * charges get their slips.
 *
 *   npx jest lessons.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 *
 *  1. who gives lessons: only a coach the president or the secretary marked (118084); THE COACH'S CHECKS WITH A MINOR -- no check,
 *     an out-of-date one, a ban -- refuse a minor's lesson with one neutral code (118094) and the coach's own page says why; an adult
 *     is booked all the same
 *  2. A SLOT HOLDS ITS COURT: Tuesdays 17-18 on Teren 3 for four weeks; the court is then busy for everybody (BookingCreate 118083,
 *     CourtBusyFill 'lesson'); a slot on a taken court is refused (a booking, the U10 series, the Monday block: 118088), and so is the
 *     coach's own overlap (118089); a coach no longer giving lessons frees the court
 *  3. booking FOR MY CHILD (a full guardian) yes, AS A HELPER never (118103); the coach gets the alert
 *  4. PACKS: bought with the first lesson (one charge, 'training'), counted down lesson by lesson, refused once used up, expired or
 *     past its weeks (118095); a lesson cancelled in time gives its pack lesson back
 *  5. a single lesson's money: at booking or after it was held (BillAt); a member is refused late (118097), the coach cancels late
 *     with the club's rule (all / half / none, waived); a no-show keeps the price and adds the club's fee, taken back it goes
 *  6. THE GUARDIANS ON EVERY MESSAGE ABOUT A LESSON WITH A MINOR: the coach's cancel reaches both full guardians (not the helper);
 *     "Poruka igraču i roditeljima" opens for the lesson's coach with every guardian in it (rule 2), never a private chat
 *  7. Održan in one tap, the coach hours per month; the task's story: Tuesdays 17-18 on Teren 3, a mother books for her child from a
 *     pack of 5, Teren 3 is not free then, Održan -> the pack shows 4
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

describeWithMysql('private lessons with a coach, on the real database (task 72)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let club = 0;
    const u: Record<string, number> = {};
    const court: Record<string, number> = {};
    const member: Record<string, number> = {};
    let today = '';
    let type60 = 0;
    let typeGroup = 0;
    let offer5 = 0;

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
    const day = (n: number): string => addDays(today, n);
    /** The first `weekday` (0 Sunday .. 6 Saturday) from today + n. */
    const nextWeekday = (weekday: number, n: number): string => {
        let d = day(n);
        while (new Date(`${d}T12:00:00Z`).getUTCDay() !== weekday) d = addDays(d, 1);
        return d;
    };
    const open = (by: number, coach: number, place: number, d: string, from: string, to: string, slot = 0, until: string | null = null): Promise<Sets> =>
        call('LessonSlotsOpen', [by, club, coach, place, `${d} ${from}:00`, `${d} ${to}:00`, slot, until]);
    const slotAt = async (coach: number, d: string, from: string): Promise<number> =>
        Number((await one("SELECT `SlotID` FROM `LessonSlots` WHERE `ClubID` = ? AND `CoachUserID` = ? AND `StartLocal` = ? AND `Status` = 'open'",
            [club, coach, `${d} ${from}:00`]))['SlotID'] ?? 0);
    const book = (by: number, slot: number, type: number, forMember: number, pack = 0, offer = 0): Promise<Sets> =>
        call('LessonBook', [by, slot, type, forMember, pack, offer]);
    const lessonOf = (got: Sets): Row => got['lesson']?.[0] ?? {};
    const settings = async (s: Partial<{ BillAt: string; DueDays: number; CancelHours: number; LateCancel: string; NoShowCents: number }>): Promise<void> => {
        const x = { BillAt: 'booking', DueDays: 8, CancelHours: 24, LateCancel: 'all', NoShowCents: 0, ...s };
        expect((await call('ClubLessonSettingsSave', [u.pres, club, x.BillAt, x.DueDays, x.CancelHours, x.LateCancel, x.NoShowCents])).exit).toBe(0);
    };
    const charge = (id: unknown): Promise<Row> => one('SELECT `ChargeID`, `PlanNo`, `PlanName`, `IncomeType`, `AmountCents`, `Status`, `FeePlanID`, `Reference` '
        + 'FROM `Charges` WHERE `ChargeID` = ?', [Number(id ?? 0)]);
    const player = (lesson: unknown, m: number): Promise<Row> => one('SELECT * FROM `LessonPlayers` WHERE `LessonID` = ? AND `MemberID` = ? ORDER BY `LessonPlayerID` DESC LIMIT 1',
        [Number(lesson ?? 0), m]);
    /** Move a lesson (and its slot) into the past, so it can be marked: as if the day came. */
    const inThePast = async (lesson: unknown, hoursAgo = 2): Promise<void> => {
        const id = Number(lesson ?? 0);
        const at = String((await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb') - INTERVAL ? HOUR, '%Y-%m-%d %H:00:00') AS t", [hoursAgo]))['t']);
        await conn.query('UPDATE `Lessons` SET `StartLocal` = ?, `EndLocal` = ? + INTERVAL `Minutes` MINUTE, `StartUtc` = CONVERT_TZ(?, \'Europe/Zagreb\', \'UTC\'), '
            + '`EndUtc` = CONVERT_TZ(? + INTERVAL `Minutes` MINUTE, \'Europe/Zagreb\', \'UTC\') WHERE `LessonID` = ?', [at, at, at, at, id]);
        await conn.query('UPDATE `LessonSlots` s INNER JOIN `Lessons` l ON l.`SlotID` = s.`SlotID` SET s.`StartLocal` = l.`StartLocal`, s.`EndLocal` = l.`EndLocal`, '
            + 's.`StartUtc` = l.`StartUtc`, s.`EndUtc` = l.`EndUtc` WHERE l.`LessonID` = ?', [id]);
    };
    /** Move a lesson to start in `hours` from now (inside the cancel window). */
    const startsIn = async (lesson: unknown, hours: number): Promise<void> => {
        const id = Number(lesson ?? 0);
        const at = String((await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb') + INTERVAL ? HOUR, '%Y-%m-%d %H:00:00') AS t", [hours]))['t']);
        await conn.query('UPDATE `Lessons` SET `StartLocal` = ?, `EndLocal` = ? + INTERVAL `Minutes` MINUTE WHERE `LessonID` = ?', [at, at, id]);
    };
    const clearChecks = async (): Promise<void> => {
        await conn.query('DELETE FROM `BackgroundChecks` WHERE `ClubID` = ? AND `UserID` IN (?, ?)', [club, u.coach, u.dino]);
        await conn.query('UPDATE `ChildWorkBans` SET `LiftedAt` = NOW(), `LiftReason` = \'other\' WHERE `ClubID` = ? AND `UserID` IN (?, ?) AND `LiftedAt` IS NULL', [club, u.coach, u.dino]);
    };
    const clearCheck = async (who: number, next: string | null): Promise<void> => {
        await conn.query("INSERT INTO `BackgroundChecks` (`ClubID`, `UserID`, `PersonName`, `ConsentOn`, `RequestedOn`, `IssuedOn`, `Clear`, `NextCheckOn`, `EnteredRole`, `EnteredByUserID`) "
            + "VALUES (?, ?, 'spec', ?, ?, ?, 1, ?, 'president', ?)", [club, who, day(-30), day(-30), day(-20), next, u.pres]);
    };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4' });
        club = Number((await one("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer'"))['ClubID'] ?? 0);
        if (!club) throw new Error('the demo needs TK Primjer');
        u.pres = await userOf('predsjednik.tk@naterenu.test');
        u.coach = await userOf('trener.tk@naterenu.test');
        u.mama = await userOf('mama.servic@naterenu.test');
        u.tata = await userOf('tata.kovac@naterenu.test');
        u.baka = await userOf('baka.horvat@naterenu.test');
        u.boris = await userOf('igrac.tk@naterenu.test');
        u.dino = await userOf('dino.maric@naterenu.test');
        for (const [k, v] of Object.entries(u)) if (!v) throw new Error(`the demo has no ${k}`);
        for (const r of await rows("SELECT `PlaceID`, `Name` FROM `Places` WHERE `ClubID` = ? AND `Kind` = 'court'", [club])) court[String(r['Name']).replace('Teren ', 't')] = Number(r['PlaceID']);
        for (const r of await rows('SELECT `MemberID`, `MemberNo`, `PersonID` FROM `ClubMembers` WHERE `ClubID` = ?', [club])) member[`n${String(r['MemberNo'])}`] = Number(r['MemberID']);
        const mia = Number((await one('SELECT `PersonID` FROM `ClubMembers` WHERE `MemberID` = ?', [member.n3]))['PersonID'] ?? 0);
        await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`, `AddedByUserID`) VALUES (?, ?, 'father', 'full', ?), (?, ?, 'grandmother', 'helper', ?)",
            [mia, u.tata, u.mama, mia, u.baka, u.mama]);
        await conn.query("INSERT INTO `ClubBankAccounts` (`ClubID`, `Iban`, `BankName`, `HolderName`, `OpeningBalance`, `OpeningDate`, `IsDefault`) VALUES (?, 'HR1210010051863000160', 'Demo banka', 'TENISKI KLUB PRIMJER', 0, '2026-08-01', 1)", [club]);
        // Dino: a coach of the club, of no group (the lesson is his only way to the parents' chat)
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`, `GivenByUserID`) VALUES (?, ?, 'coach', CURDATE(), ?)", [club, u.dino, u.pres]);
        today = String((await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'), '%Y-%m-%d') AS d"))['d']);
        // the demo's lessons (demoLessons.sql: Toni marked, his types, Thursdays 10-12, Boris's lesson) go: this spec starts from none
        expect(Number((await one('SELECT COUNT(*) AS n FROM `Lessons` WHERE `ClubID` = ?', [club]))['n'])).toBeGreaterThan(0);
        for (const t of ['LessonPlayers` WHERE `LessonID` IN (SELECT `LessonID` FROM `Lessons` WHERE `ClubID` = ?)', 'Lessons` WHERE `ClubID` = ?', 'LessonPacks` WHERE `ClubID` = ?',
            'LessonSlots` WHERE `ClubID` = ?', 'LessonTypes` WHERE `ClubID` = ?', 'LessonCoaches` WHERE `ClubID` = ?', 'LessonSettings` WHERE `ClubID` = ?']) {
            await conn.query(`DELETE FROM \`${t}`, [club]);
        }
        // the court rules: members book 60 days ahead, 20 open bookings (the slots are weeks ahead)
        expect((await call('ClubCourtRulesSave', [u.pres, club, 60, 60, 120, 60, 20, 24, 0])).exit).toBe(0);
    });
    afterAll(async () => {
        await conn?.end();
        await server().stop();
    });

    it('who gives lessons: only a coach the president or the secretary marked -- the free times wait for the mark', async () => {
        const tue = nextWeekday(2, 3);
        expect((await open(u.coach, u.coach, 0, tue, '10:00', '11:00')).exit).toBe(118084);
        // a coach marks nobody; a member is no coach
        expect((await call('ClubLessonCoachSet', [u.coach, club, u.coach, 1])).exit).toBe(117002);
        expect((await call('ClubLessonCoachSet', [u.pres, club, u.boris, 1])).exit).toBe(118084);
        const got = await call('ClubLessonCoachSet', [u.pres, club, u.coach, 1]);
        expect(got.exit).toBe(0);
        expect(Number(got['coach']?.[0]?.['GivesLessons'])).toBe(1);
        expect((await call('ClubLessonCoachSet', [u.pres, club, u.dino, 1])).exit).toBe(0);
        // the coach's own type (60 min, one player, 25 EUR) with a pack of 5 for 110 EUR valid 10 weeks (a coach may set them up before
        // the mark: only the free times wait for it); the board's group type
        const t = await call('LessonTypeSave', [u.coach, club, 0, u.coach, 'Privatni sat 60 min', 60, 1, 2500, 1,
            JSON.stringify([{ OfferID: null, Lessons: 5, PriceCents: 11000, ValidWeeks: 10 }])]);
        expect(t.exit).toBe(0);
        type60 = Number(t['type']?.[0]?.['TypeID'] ?? 0);
        offer5 = Number((await one('SELECT `OfferID` FROM `LessonPackOffers` WHERE `TypeID` = ?', [type60]))['OfferID'] ?? 0);
        expect(offer5).toBeGreaterThan(0);
        // a coach changes only their own; the board any; the ranges (118086)
        const g = await call('LessonTypeSave', [u.pres, club, 0, 0, 'Sat u grupi 60 min', 60, 4, 1200, 1, '[]']);
        expect(g.exit).toBe(0);
        typeGroup = Number(g['type']?.[0]?.['TypeID'] ?? 0);
        expect((await call('LessonTypeSave', [u.dino, club, type60, u.dino, 'Moj', 60, 1, 2500, 1, '[]'])).exit).toBe(118085);
        expect((await call('LessonTypeSave', [u.coach, club, 0, u.coach, 'Pet', 60, 5, 2500, 1, '[]'])).exit).toBe(118086);
        expect((await call('LessonTypeSave', [u.coach, club, 0, u.coach, 'Pet', 7, 1, 2500, 1, '[]'])).exit).toBe(118086);
    });

    it('THE COACH\'S CHECKS WITH A MINOR: no check, an out-of-date one, a ban refuse a minor\'s lesson (118094, neutral); the coach\'s page says why; an adult is booked', async () => {
        const wed = nextWeekday(3, 3);
        expect((await open(u.coach, u.coach, 0, wed, '10:00', '12:00', 60)).exit).toBe(0);
        const s1 = await slotAt(u.coach, wed, '10:00');
        const s2 = await slotAt(u.coach, wed, '11:00');
        expect(s1 * s2).toBeGreaterThan(0);
        const why = async (): Promise<Row> => (await call('LessonsCoachGet', [u.coach, club, today, day(30)]))['me']?.[0] ?? {};
        await clearChecks();
        // no check on file
        expect((await why())['MinorsWhy']).toBe('missing');
        expect((await call('LessonFreeGet', [u.mama, club, u.coach, type60, member.n3, today, day(30)])).exit).toBe(118094);
        expect((await book(u.mama, s1, type60, member.n3)).exit).toBe(118094);
        // the board's list says yes / no only; a member never learns why
        const board = await call('ClubLessonsGet', [u.pres, club]);
        const toni = (board['coaches'] ?? []).find((r) => Number(r['CoachUserID']) === u.coach) ?? {};
        expect(Number(toni['MinorsOk'])).toBe(0);
        expect(toni['MinorsWhy']).toBeUndefined();
        // an out-of-date check: its next check was due yesterday
        await clearCheck(u.coach, day(-1));
        expect((await why())['MinorsWhy']).toBe('expired');
        expect((await book(u.mama, s1, type60, member.n3)).exit).toBe(118094);
        // ON THE LESSON'S DAY: a check good today but due before the lesson is not enough for that lesson
        await clearChecks();
        await clearCheck(u.coach, day(1));
        expect((await why())['MinorsWhy']).toBe('');
        expect((await book(u.mama, s1, type60, member.n3)).exit).toBe(118094);
        // a current clear check: the minor is booked
        await clearChecks();
        await clearCheck(u.coach, day(300));
        expect((await why())['MinorsWhy']).toBe('');
        expect(Number((await why())['MinorsOk'])).toBe(1);
        expect((await call('LessonFreeGet', [u.mama, club, u.coach, type60, member.n3, today, day(30)])).exit).toBe(0);
        // a ban in force wins over a clear check
        await conn.query("INSERT INTO `ChildWorkBans` (`ClubID`, `UserID`, `PersonName`, `Kind`, `FromDate`, `CreatedByUserID`) VALUES (?, ?, 'spec', 'pending', ?, ?)", [club, u.coach, today, u.pres]);
        expect((await why())['MinorsWhy']).toBe('ban');
        expect((await book(u.mama, s1, type60, member.n3)).exit).toBe(118094);
        // an adult is booked all the same (the rule is the minor's)
        const b = await book(u.boris, s2, type60, member.n2);
        expect(b.exit).toBe(0);
        expect(Number(lessonOf(b)['BillCents'])).toBe(2500);
        await clearChecks();
        await clearCheck(u.coach, day(300));
        await clearCheck(u.dino, day(300));
        const ok = await book(u.mama, s1, type60, member.n3);
        expect(ok.exit).toBe(0);
        // the alert to the coach, in the coach's language
        const alert = (ok['alerts'] ?? [])[0] ?? {};
        expect(Number(alert['UserID'])).toBe(u.coach);
        expect(alert['Type']).toBe('lesson_booked');
        expect(String(alert['Message'])).toContain('Mia Servić');
        // the coach takes them back (whole lessons: nobody owes)
        for (const got of [b, ok]) expect((await call('LessonCancel', [u.coach, lessonOf(got)['LessonID'], 0, 'spec', 0])).exit).toBe(0);
    });

    it('A SLOT HOLDS ITS COURT: Tuesdays 17-18 on Teren 3 -- busy for everybody (118083, CourtBusyFill "lesson"); a taken court refuses a slot (118088); the coach\'s overlap 118089', async () => {
        const tue = nextWeekday(2, 3);
        const until = addDays(tue, 21);
        // the court's hours, an event (the U10 series on Teren 2 weekdays 16-18) and a block (Teren 3, Mondays 07-09) refuse
        expect((await open(u.coach, u.coach, court.t2, tue, '17:00', '18:00')).exit).toBe(118088);
        expect((await open(u.coach, u.coach, court.t3, nextWeekday(1, 3), '08:00', '09:00')).exit).toBe(118088);
        expect((await open(u.coach, u.coach, court.t3, tue, '22:00', '23:00')).exit).toBe(118088);
        // a booking on the court refuses too, and any taken week refuses the whole series (nothing is opened half)
        const wk3 = addDays(tue, 14);
        const bk = await call('BookingCreate', [u.boris, club, court.t3, `${wk3} 17:00:00`, `${wk3} 18:00:00`, member.n2, '', '[]']);
        expect(bk.exit).toBe(0);
        const before = Number((await one('SELECT COUNT(*) AS n FROM `LessonSlots` WHERE `ClubID` = ?', [club]))['n']);
        expect((await open(u.coach, u.coach, court.t3, tue, '17:00', '18:00', 0, until)).exit).toBe(118088);
        expect(Number((await one('SELECT COUNT(*) AS n FROM `LessonSlots` WHERE `ClubID` = ?', [club]))['n'])).toBe(before);
        expect((await call('BookingCancel', [u.boris, bk['booking']?.[0]?.['BookingID'], '', 0])).exit).toBe(0);
        // THE TASK'S SLOTS: Tuesdays 17-18 on Teren 3, four weeks
        const got = await open(u.coach, u.coach, court.t3, tue, '17:00', '18:00', 0, until);
        expect(got.exit).toBe(0);
        expect(Number(got['slots']?.[0]?.['Created'])).toBe(4);
        expect(Number(got['slots']?.[0]?.['SeriesID'])).toBeGreaterThan(0);
        // the court is the lesson's now: nobody books it, the day sheet shows it
        for (const d of [tue, addDays(tue, 7), until]) {
            expect((await call('BookingCreate', [u.boris, club, court.t3, `${d} 17:00:00`, `${d} 18:00:00`, member.n2, '', '[]'])).exit).toBe(118083);
            expect((await call('BookingCreate', [u.pres, club, court.t3, `${d} 16:00:00`, `${d} 18:00:00`, member.n2, '', '[]'])).exit).toBe(118083);
        }
        expect((await call('BookingCreate', [u.boris, club, court.t3, `${tue} 18:00:00`, `${tue} 19:00:00`, member.n2, '', '[]'])).exit).toBe(0);
        await conn.query('CALL `CourtBusyFill`(?, ?, ?)', [club, tue, tue]);
        const busy = await rows("SELECT `Kind`, `Title` FROM `tmpCourtBusy` WHERE `PlaceID` = ? AND `Kind` = 'lesson'", [court.t3]);
        expect(busy.length).toBe(1);
        expect(String(busy[0]['Title'])).toContain('Toni');
        // another coach's slot on the same court and time is refused; the coach's own overlap is 118089
        expect((await open(u.dino, u.dino, court.t3, tue, '17:00', '18:00')).exit).toBe(118088);
        expect((await open(u.coach, u.coach, 0, tue, '17:30', '18:30')).exit).toBe(118089);
        // a coach who no longer gives lessons: the free slots go, the court is free again; marked again, the slots are opened anew
        const off = await call('ClubLessonCoachSet', [u.pres, club, u.dino, 0]);
        expect(off.exit).toBe(0);
        expect((await open(u.dino, u.dino, court.t1, tue, '08:00', '09:00')).exit).toBe(118084);
        expect((await call('ClubLessonCoachSet', [u.pres, club, u.dino, 1])).exit).toBe(0);
    });

    it('booking FOR MY CHILD as a full guardian yes, AS A HELPER never (118103), nor for a stranger; one lesson per slot', async () => {
        const tue = nextWeekday(2, 3);
        const slot = await slotAt(u.coach, addDays(tue, 7), '17:00');
        expect(slot).toBeGreaterThan(0);
        expect((await book(u.baka, slot, type60, member.n3)).exit).toBe(118103);
        expect((await book(u.boris, slot, type60, member.n3)).exit).toBe(118103);
        expect((await book(u.mama, slot, type60, member.n2)).exit).toBe(118103);
        // the helper has nobody to book for (task 70's 118062: "Ne možete rezervirati za tu osobu.")
        expect((await call('LessonFreeGet', [u.baka, club, u.coach, type60, member.n3, today, day(30)])).exit).toBe(118062);
        // the lesson is in every full guardian's Raspored, never the helper's; she cannot cancel it
        const ok = await book(u.tata, slot, type60, member.n3);
        expect(ok.exit).toBe(0);
        const lesson = lessonOf(ok)['LessonID'];
        expect((await book(u.boris, slot, type60, member.n2)).exit).toBe(118092);
        expect((await book(u.mama, slot, type60, member.n3)).exit).toBe(118093);
        for (const [who, sees] of [[u.mama, true], [u.tata, true], [u.baka, false], [u.coach, true], [u.boris, false]] as [number, boolean][]) {
            const mine = await call('LessonsMine', [who, today, day(40)]);
            expect((mine['lessons'] ?? []).some((r) => Number(r['LessonID']) === Number(lesson))).toBe(sees);
        }
        expect((await call('LessonCancel', [u.baka, lesson, member.n3, '', 0])).exit).toBe(118096);
        expect((await call('LessonCancel', [u.tata, lesson, member.n3, '', 0])).exit).toBe(0);
        // the free time shows again
        const free = await call('LessonFreeGet', [u.mama, club, u.coach, type60, member.n3, today, day(30)]);
        expect((free['slots'] ?? []).some((r) => Number(r['SlotID']) === slot)).toBe(true);
    });

    it('PACKS: bought with the first lesson (one "training" charge), counted down, refused used up, expired or past its weeks (118095); cancelled in time a lesson comes back', async () => {
        await settings({ BillAt: 'booking' });
        const thu = nextWeekday(4, 3);
        expect((await open(u.coach, u.coach, 0, thu, '08:00', '14:00', 60, addDays(thu, 7))).exit).toBe(0);
        const slots: number[] = [];
        for (const d of [thu, addDays(thu, 7)]) for (const h of ['08', '09', '10', '11', '12', '13']) slots.push(await slotAt(u.coach, d, `${h}:00`));
        expect(slots.every((s) => s > 0)).toBe(true);
        // pack AND offer at once: one or the other
        expect((await book(u.boris, slots[0], type60, member.n2, 1, offer5)).exit).toBe(118095);
        const first = await book(u.boris, slots[0], type60, member.n2, 0, offer5);
        expect(first.exit).toBe(0);
        const pack = Number(lessonOf(first)['PackID']);
        expect(Number(lessonOf(first)['PackLeft'])).toBe(4);
        expect(Number(lessonOf(first)['BillCents'])).toBe(0);
        const pc = await charge(lessonOf(first)['PackChargeID']);
        expect(pc['IncomeType']).toBe('training');
        expect(Number(pc['AmountCents'])).toBe(11000);
        expect(pc['PlanName']).toBe('Paket 5 × Privatni sat 60 min');
        expect(pc['FeePlanID']).toBeNull();
        expect(Number(pc['PlanNo'])).toBeGreaterThanOrEqual(9001);
        expect(String(pc['Reference'] ?? '')).not.toBe('');
        // lesson by lesson
        let left = 4;
        const lessons: unknown[] = [lessonOf(first)['LessonID']];
        for (const s of slots.slice(1, 5)) {
            const got = await book(u.boris, s, type60, member.n2, pack);
            expect(got.exit).toBe(0);
            left -= 1;
            expect(Number(lessonOf(got)['PackLeft'])).toBe(left);
            expect(lessonOf(got)['ChargeID']).toBeNull();
            lessons.push(lessonOf(got)['LessonID']);
        }
        // used up
        expect((await book(u.boris, slots[5], type60, member.n2, pack)).exit).toBe(118095);
        // cancelled in time by the member: the pack lesson comes back
        expect((await call('LessonCancel', [u.boris, lessons[4], member.n2, '', 0])).exit).toBe(0);
        expect(Number((await one('SELECT `Lessons` - `Used` AS n FROM `LessonPacks` WHERE `PackID` = ?', [pack]))['n'])).toBe(1);
        // past its weeks: a lesson after ValidUntil is refused; an expired pack is refused
        await conn.query('UPDATE `LessonPacks` SET `ValidUntil` = ? WHERE `PackID` = ?', [addDays(thu, 3), pack]);
        expect((await book(u.boris, slots[7], type60, member.n2, pack)).exit).toBe(118095);
        await conn.query('UPDATE `LessonPacks` SET `ValidUntil` = ? WHERE `PackID` = ?', [day(-1), pack]);
        expect((await book(u.boris, slots[5], type60, member.n2, pack)).exit).toBe(118095);
        await conn.query('UPDATE `LessonPacks` SET `ValidUntil` = ? WHERE `PackID` = ?', [addDays(thu, 60), pack]);
        expect((await book(u.boris, slots[5], type60, member.n2, pack)).exit).toBe(0);
        // a pack of another member, or of another type, is refused
        expect((await book(u.mama, slots[6], type60, member.n3, pack)).exit).toBe(118095);
        // the pack is not cancelled once used (118102); the treasurer's rule
        expect((await call('LessonPackCancel', [u.pres, pack, 'spec'])).exit).toBe(118102);
        expect((await call('LessonPackCancel', [u.boris, pack, 'spec'])).exit).toBe(118101);
        // a used-up pack is no longer offered to book from
        const opts = await call('LessonOptionsMine', [u.boris]);
        expect((opts['packs'] ?? []).some((r) => Number(r['PackID']) === pack)).toBe(false);
    });

    it('a single lesson\'s money: at booking or when held (BillAt); late -- the member refused (118097), the coach with the club\'s rule; a no-show adds the fee, taken back it goes', async () => {
        await settings({ BillAt: 'held', LateCancel: 'half', NoShowCents: 1000 });
        const fri = nextWeekday(5, 3);
        expect((await open(u.coach, u.coach, 0, fri, '08:00', '12:00', 60)).exit).toBe(0);
        const s = [await slotAt(u.coach, fri, '08:00'), await slotAt(u.coach, fri, '09:00'), await slotAt(u.coach, fri, '10:00'), await slotAt(u.coach, fri, '11:00')];
        // held: nothing at booking, the price once it is marked Održan
        const a = await book(u.boris, s[0], type60, member.n2);
        expect(a.exit).toBe(0);
        expect(Number(lessonOf(a)['BillCents'])).toBe(0);
        expect(lessonOf(a)['ChargeID']).toBeNull();
        expect((await call('LessonMark', [u.coach, lessonOf(a)['LessonID'], member.n2, 'held'])).exit).toBe(118099);
        await inThePast(lessonOf(a)['LessonID']);
        // the coach of the lesson or the board, nobody else
        expect((await call('LessonMark', [u.dino, lessonOf(a)['LessonID'], member.n2, 'held'])).exit).toBe(118096);
        const held = await call('LessonMark', [u.coach, lessonOf(a)['LessonID'], member.n2, 'held']);
        expect(held.exit).toBe(0);
        const hp = held['player']?.[0] ?? {};
        expect(Number(hp['BillCents'])).toBe(2500);
        const hc = await charge(hp['ChargeID']);
        expect(hc['IncomeType']).toBe('training');
        expect(Number(hc['AmountCents'])).toBe(2500);
        expect(String(hc['PlanName'])).toMatch(/^Privatni sat 60 min, \d{1,2}\.\d{1,2}\. \d{2}:\d{2}-\d{2}:\d{2}$/);
        // a no-show: the price stays, the club's fee is its own charge; taken back both go
        const ns = await call('LessonMark', [u.coach, lessonOf(a)['LessonID'], member.n2, 'no_show']);
        expect(ns.exit).toBe(0);
        const np = ns['player']?.[0] ?? {};
        expect(Number(np['BillCents'])).toBe(2500);
        const fee = await charge(np['FeeChargeID']);
        expect(Number(fee['AmountCents'])).toBe(1000);
        expect(String(fee['PlanName'])).toMatch(/^Nedolazak: Privatni sat 60 min, /);
        const back = await call('LessonMark', [u.coach, lessonOf(a)['LessonID'], member.n2, '']);
        expect(back.exit).toBe(0);
        expect(Number(back['player']?.[0]?.['BillCents'])).toBe(0);
        expect((await charge(np['FeeChargeID']))['Status']).toBe('cancelled');
        expect((await charge(hp['ChargeID']))['Status']).toBe('cancelled');
        // at booking: the charge at once; cancelled in time it goes
        await settings({ BillAt: 'booking', LateCancel: 'half', NoShowCents: 1000 });
        const b = await book(u.boris, s[1], type60, member.n2);
        expect(Number(lessonOf(b)['BillCents'])).toBe(2500);
        const bc = lessonOf(b)['ChargeID'];
        expect((await charge(bc))['Status']).toBe('open');
        // late: the member is refused (the club's contact), the coach cancels with a reason under the club's rule (half)
        await startsIn(lessonOf(b)['LessonID'], 5);
        expect((await call('LessonCancel', [u.boris, lessonOf(b)['LessonID'], member.n2, '', 0])).exit).toBe(118097);
        expect((await call('LessonCancel', [u.coach, lessonOf(b)['LessonID'], member.n2, '', 0])).exit).toBe(118068);
        const late = await call('LessonCancel', [u.coach, lessonOf(b)['LessonID'], member.n2, 'Javio se kasno', 0]);
        expect(late.exit).toBe(0);
        expect(Number(late['lesson']?.[0]?.['Late'])).toBe(1);
        const lp = await player(lessonOf(b)['LessonID'], member.n2);
        expect(Number(lp['CancelLate'])).toBe(1);
        expect(Number(lp['BillCents'])).toBe(1250);
        const lc = await charge(lp['ChargeID']);
        expect(Number(lc['AmountCents'])).toBe(1250);
        expect(String(lc['PlanName'])).toContain('kasno otkazano');
        // waived: nothing owed
        const c = await book(u.boris, s[2], type60, member.n2);
        await startsIn(lessonOf(c)['LessonID'], 5);
        expect((await call('LessonCancel', [u.coach, lessonOf(c)['LessonID'], member.n2, 'Kiša', 1])).exit).toBe(0);
        expect(Number((await player(lessonOf(c)['LessonID'], member.n2))['BillCents'])).toBe(0);
        // in time by the member: the charge goes
        const d = await book(u.boris, s[3], type60, member.n2);
        expect((await call('LessonCancel', [u.boris, lessonOf(d)['LessonID'], member.n2, '', 0])).exit).toBe(0);
        expect((await charge(lessonOf(d)['ChargeID']))['Status']).toBe('cancelled');
        await settings({});
    });

    it('THE GUARDIANS ON EVERY MESSAGE ABOUT A LESSON WITH A MINOR: the coach\'s cancel reaches both full guardians, not the helper; "Poruka igraču i roditeljima" for the lesson\'s coach', async () => {
        const mon = nextWeekday(1, 3);
        expect((await open(u.dino, u.dino, 0, mon, '15:00', '16:00')).exit).toBe(0);
        const slot = await slotAt(u.dino, mon, '15:00');
        // before any lesson Dino (of no group) cannot open the parents' conversation of Mia
        expect((await call('ConversationForMemberEnsure', [u.dino, member.n3])).exit).toBe(117829);
        const got = await book(u.mama, slot, typeGroup, member.n3);
        expect(got.exit).toBe(0);
        const lesson = lessonOf(got)['LessonID'];
        // the lesson's coach: the conversation of the coach and every full guardian (rule 2), never a private chat with the child
        const conv = await call('ConversationForMemberEnsure', [u.dino, member.n3]);
        expect(conv.exit).toBe(0);
        const cid = Number(conv['conversation']?.[0]?.['ConversationID'] ?? 0);
        const people = (await rows('SELECT `UserID` FROM `ConversationMembers` WHERE `ConversationID` = ? AND `LeftAt` IS NULL', [cid])).map((r) => Number(r['UserID']));
        expect(people).toEqual(expect.arrayContaining([u.dino, u.mama, u.tata]));
        expect(people).not.toContain(u.baka);
        // the coach cancels: every full guardian and the booker are told, the helper is not
        const c = await call('LessonCancel', [u.dino, lesson, 0, 'Bolestan sam', 0]);
        expect(c.exit).toBe(0);
        const told = (c['alerts'] ?? []).map((r) => Number(r['UserID']));
        expect(told).toEqual(expect.arrayContaining([u.mama, u.tata]));
        expect(told).not.toContain(u.baka);
        expect(new Set(told).size).toBe(told.length);
        expect((c['alerts'] ?? []).every((r) => r['Type'] === 'lesson_cancelled' && String(r['Message']).includes('Bolestan sam'))).toBe(true);
        // a member's own cancel tells the coach
        const again = await book(u.mama, slot, typeGroup, member.n3);
        const mc = await call('LessonCancel', [u.mama, lessonOf(again)['LessonID'], member.n3, '', 0]);
        expect((mc['alerts'] ?? []).map((r) => Number(r['UserID']))).toEqual([u.dino]);
    });

    it('THE TASK\'S STORY: Tuesdays 17-18 on Teren 3, a mother books for her son from a pack of 5, Teren 3 is not free then, Održan -> the pack shows 4; the coach hours', async () => {
        const tue = nextWeekday(2, 3);
        const slot = await slotAt(u.coach, tue, '17:00');
        expect(slot).toBeGreaterThan(0);
        const got = await book(u.mama, slot, type60, member.n3, 0, offer5);
        expect(got.exit).toBe(0);
        const lesson = lessonOf(got)['LessonID'];
        const pack = Number(lessonOf(got)['PackID']);
        expect(Number(lessonOf(got)['PackLeft'])).toBe(4);
        expect((await call('BookingCreate', [u.boris, club, court.t3, `${tue} 17:00:00`, `${tue} 18:00:00`, member.n2, '', '[]'])).exit).toBe(118083);
        // the lesson's page: the mother sees her child, the coach every player and may mark once it started
        const page = await call('LessonGet', [u.mama, lesson]);
        expect(page.exit).toBe(0);
        expect(Number(page['my']?.[0]?.['CanCancel'])).toBe(1);
        expect(Number(page['my']?.[0]?.['CanMark'])).toBe(0);
        expect((await call('LessonGet', [u.boris, lesson])).exit).toBe(118096);
        await inThePast(lesson);
        const coachPage = await call('LessonGet', [u.coach, lesson]);
        expect(Number(coachPage['my']?.[0]?.['CanMark'])).toBe(1);
        expect((coachPage['players'] ?? []).map((r) => Number(r['MemberID']))).toEqual([member.n3]);
        // the medical icons of the lesson's players: logged ('lesson')
        const med = await call('MedicalLessonStatus', [u.coach, lesson, 'spec-session']);
        expect(med.exit).toBe(0);
        expect(Number(med['my']?.[0]?.['CanSee'])).toBe(1);
        expect(Number((await one("SELECT COUNT(*) AS n FROM `SensitiveAccessLog` WHERE `ClubID` = ? AND `Context` = 'lesson'", [club]))['n'])).toBeGreaterThan(0);
        expect(Number((await call('MedicalLessonStatus', [u.mama, lesson, 'spec-session']))['my']?.[0]?.['CanSee'] ?? 0)).toBe(0);
        // Održan in one tap: the pack shows 4
        expect((await call('LessonMark', [u.coach, lesson, member.n3, 'held'])).exit).toBe(0);
        expect(Number((await one('SELECT `Lessons` - `Used` AS n FROM `LessonPacks` WHERE `PackID` = ?', [pack]))['n'])).toBe(4);
        const opts = await call('LessonOptionsMine', [u.mama]);
        const p = (opts['packs'] ?? []).find((r) => Number(r['PackID']) === pack) ?? {};
        expect(Number(p['Left'])).toBe(4);
        // the coach hours of this month: the coach their own, the board every coach's
        const month = String((await one('SELECT DATE_FORMAT(`StartLocal`, \'%Y%m\') AS m FROM `Lessons` WHERE `LessonID` = ?', [lesson]))['m']);
        const mine = await call('ClubLessonHours', [u.coach, club, month, 0]);
        expect(mine.exit).toBe(0);
        expect((mine['hours'] ?? []).every((r) => Number(r['CoachUserID']) === u.coach)).toBe(true);
        expect(Number((mine['hours'] ?? [])[0]?.['Held'])).toBeGreaterThanOrEqual(1);
        const all = await call('ClubLessonHours', [u.pres, club, month, 0]);
        expect(all.exit).toBe(0);
        expect((await call('ClubLessonHours', [u.boris, club, month, 0])).exit).toBe(117002);
    });
});
