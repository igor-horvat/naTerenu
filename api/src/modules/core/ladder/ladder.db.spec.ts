import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { scoreCheck } from '../matchResults/matchResultRules';
import { DEFAULT_LADDER_RULES, addDays, answerBy, inRange, placeSet, placesWhole, playBy, safeUntil } from './ladderRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * TASK 73 ON THE REAL DATABASE (PLAN §4.20): the ladder and challenges, on the demo's TK Primjer -- the ladder "Seniori - singl"
 * (demoLadder.sql) with six players: 1 Ivan Forić, 2 Marko Bekić, 3 Tea Tenisić (predsjednik.tk@, the president), 4 Petar Gemić,
 * 5 Boris Lobić (igrac.tk@), 6 Nika Ritić -- the four without an account answer nothing, so their challenges run out by
 * themselves. Mia Servić (born 2017) is a child: her mother (mama.servic@) and her father (tata.kovac@, made her second full
 * guardian here) act for her, her grandmother (baka.horvat@, a helper here) never. Dino Marić (dino.maric@) is not of the club.
 *
 *   npx jest ladder.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 *
 *  1. WHO SEES A LADDER: the club's staff, a member for their own record, a full guardian; never a helper, never an outsider (118109)
 *  2. THE RANGE: every pair on the ladder against ladderRules.ts inRange (up to three places up, never down or oneself); only the
 *     player's adult challenges (118106)
 *  3. THE TASK'S STORY: the 5th challenges the 3rd, who accepts with times; a court booked from the challenge (task 70, both players
 *     in it); 6:4 6:3 entered by one side and confirmed by the other puts the 5th in 3rd place and moves the 3rd and 4th down one;
 *     every move logged
 *  4. THE SAFE DAYS: a player who defended is safe from the same challenger for 7 days (118115), the 8th day not
 *  5. THE DEADLINES RUN BY THEMSELVES OVER TWO RUNS OF THE DAILY STEP: the last day to answer reminded once, an unanswered challenge
 *     a loss (the challenger takes the place) once; the last days to play reminded once, an unplayed challenge lapsed once; a result
 *     unconfirmed after 48 hours confirmed once (the hourly run)
 *  6. A DISPUTED RESULT: the 48 hours stop, the board decides (only the president or the secretary), the replaced result is kept
 *  7. THE HAND MOVE: the board's, with a reason, logged with who and why; the players between shift by one
 *  8. LadderPlaceSet = ladderRules.ts placeSet on random ladders: no place lost, none twice, every change one LadderMoves row
 *  9. MatchScoreCheck = matchResultRules.ts scoreCheck on random scores (task 74's tournaments reuse it)
 * 10. A MINOR'S GUARDIANS ACT (both full guardians, never the helper), the groups' rule, the court booked with the opponent child,
 *     AND NO CONVERSATION IS MADE BY ANY OF IT
 * 11. AN ERASED PLAYER LEAVES THE LADDER, THEIR NAME ON IT AND ON THE RESULTS "Bivši korisnik"
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

describeWithMysql('the ladder and challenges, on the real database (task 73)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let club = 0;
    let section = 0;
    let u10 = 0;
    let ladder = 0;
    let today = '';
    let conversations = 0;
    let conversationMembers = 0;
    const u: Record<string, number> = {};
    const member: Record<string, number> = {};
    const court: Record<string, number> = {};
    const email: Record<number, string> = {};

    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const one = async (sql: string, p: unknown[] = []): Promise<Row> => (await rows(sql, p))[0] ?? {};
    const num = async (sql: string, p: unknown[] = []): Promise<number> => Number(Object.values(await one(sql, p))[0] ?? 0);
    const parse = (res: unknown): Sets => {
        const out = { exit: -1 } as Sets;
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Row;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const tag = first['_set'];
            if (typeof tag === 'string' && tag) out[tag] = rs as Row[];
        }
        if (out.exit === -1) out.exit = 0;
        return out;
    };
    const call = async (name: string, params: unknown[]): Promise<Sets> =>
        parse((await conn.query<RowDataPacket[][]>(`CALL \`${name}\`(${params.map(() => '?').join(', ')})`, params))[0]);
    const userOf = async (e: string): Promise<number> => {
        const id = await num('SELECT `UserID` FROM `Users` WHERE `Email` = ?', [e]);
        email[id] = e;
        return id;
    };
    const day = (n: number): string => addDays(today, n);
    /** The ladder's players by place, their names. */
    const order = async (l = ladder): Promise<string[]> =>
        (await rows('SELECT `Name` FROM `LadderPlayers` WHERE `LadderID` = ? AND `Position` IS NOT NULL ORDER BY `Position`', [l])).map((r) => String(r['Name']));
    const pid = async (name: string, l = ladder): Promise<number> => num('SELECT `LadderPlayerID` FROM `LadderPlayers` WHERE `LadderID` = ? AND `Name` = ?', [l, name]);
    const challenge = async (by: number, a: number, b: number): Promise<Sets> => call('LadderChallengeCreate', [by, a, b]);
    const chOf = (got: Sets): number => Number(got['challenge']?.[0]?.['ChallengeID'] ?? 0);
    const accept = (by: number, ch: number, times: string[]): Promise<Sets> => call('LadderChallengeAnswer', [by, ch, 1, JSON.stringify(times)]);
    const enter = (by: number, ch: number, sets: number[][]): Promise<Sets> => call('LadderResultEnter', [by, ch, 'sets', JSON.stringify(sets), null, null]);
    const alerted = (got: Sets): number[] => [...new Set((got['alerts'] ?? []).map((r) => Number(r['UserID'])))].sort((a, b) => a - b);
    const sorted = (...ids: number[]): number[] => [...ids].sort((a, b) => a - b);
    /** The daily step's instant for a Zagreb day: 07:00 there, in UTC. */
    const stepAt = async (d: string): Promise<string> =>
        String((await one("SELECT DATE_FORMAT(CONVERT_TZ(?, 'Europe/Zagreb', 'UTC'), '%Y-%m-%d %H:%i:%s') AS t", [`${d} 07:00:00`]))['t']);
    const hoursOn = async (h: number): Promise<string> =>
        String((await one("SELECT DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL ? HOUR, '%Y-%m-%d %H:%i:%s') AS t", [h]))['t']);
    const run = async (asOf: string, only: 'all' | 'confirm' = 'all'): Promise<Row> => {
        const got = await call('LadderDeadlinesRun', [asOf, only]);
        expect(got.exit).toBe(0);
        const s = got['summary']?.[0] ?? {};
        return { Expired: Number(s['Expired']), Lapsed: Number(s['Lapsed']), Confirmed: Number(s['Confirmed']), Reminders: Number(s['Reminders']), Drops: Number(s['Drops']) };
    };
    const none = { Expired: 0, Lapsed: 0, Confirmed: 0, Reminders: 0, Drops: 0 };
    const counts = async (): Promise<number[]> => [
        await num('SELECT COUNT(*) FROM `Notifications`'), await num('SELECT COUNT(*) FROM `LadderMoves`'),
        await num('SELECT COUNT(*) FROM `MatchResults`'), await num("SELECT COUNT(*) FROM `LadderChallenges` WHERE `Live` = 1"),
    ];
    const noLive = async (): Promise<void> => expect(await num('SELECT COUNT(*) FROM `LadderChallenges` WHERE `Live` = 1')).toBe(0);
    /** A booking that gets a free court: the first free hour from day +n (BookingCreate's own refusals before the court come first). */
    const bookFree = async (by: number, forMember: number, players: unknown[], from = 3): Promise<Sets> => {
        let last: Sets = { exit: -1 } as Sets;
        for (let d = from; d < from + 10; d += 1) {
            for (const h of [20, 19, 18, 21, 15]) {
                last = await call('BookingCreate', [by, club, court.t1, `${day(d)} ${h}:00:00`, `${day(d)} ${h + 1}:00:00`, forMember, '', JSON.stringify(players)]);
                if (last.exit === 0 || ![118057, 118058, 118059, 118060, 118083].includes(last.exit)) return last;
            }
        }
        return last;
    };
    const noConversation = async (): Promise<void> => {
        expect(await num('SELECT COUNT(*) FROM `Conversations`')).toBe(conversations);
        expect(await num('SELECT COUNT(*) FROM `ConversationMembers`')).toBe(conversationMembers);
    };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4' });
        club = await num("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer'");
        if (!club) throw new Error('the demo needs TK Primjer');
        u.pres = await userOf('predsjednik.tk@naterenu.test');
        u.coach = await userOf('trener.tk@naterenu.test');
        u.mama = await userOf('mama.servic@naterenu.test');
        u.tata = await userOf('tata.kovac@naterenu.test');
        u.baka = await userOf('baka.horvat@naterenu.test');
        u.boris = await userOf('igrac.tk@naterenu.test');
        u.dino = await userOf('dino.maric@naterenu.test');
        u.admin = await userOf('admin@naterenu.test');
        for (const [k, v] of Object.entries(u)) if (!v) throw new Error(`the demo has no ${k}`);
        for (const r of await rows('SELECT `MemberID`, `MemberNo` FROM `ClubMembers` WHERE `ClubID` = ?', [club])) member[`n${String(r['MemberNo'])}`] = Number(r['MemberID']);
        for (const r of await rows("SELECT `PlaceID`, `Name` FROM `Places` WHERE `ClubID` = ? AND `Kind` = 'court'", [club])) court[String(r['Name']).replace('Teren ', 't')] = Number(r['PlaceID']);
        section = await num("SELECT `SectionID` FROM `Sections` WHERE `ClubID` = ? AND `Sport` = 'Tenis'", [club]);
        u10 = await num("SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = ? AND `Name` = 'Teniska škola U10'", [club]);
        ladder = await num("SELECT `LadderID` FROM `Ladders` WHERE `ClubID` = ? AND `Name` = 'Seniori - singl'", [club]);
        if (!ladder || !section || !u10 || !court.t1) throw new Error('the demo needs TK Primjer\'s ladder, its Tenis section, U10 and Teren 1');
        const mia = await num('SELECT `PersonID` FROM `ClubMembers` WHERE `MemberID` = ?', [member.n3]);
        await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`, `AddedByUserID`) VALUES (?, ?, 'father', 'full', ?), (?, ?, 'grandmother', 'helper', ?)",
            [mia, u.tata, u.mama, mia, u.baka, u.mama]);
        // the court rules: members book 60 days ahead, 20 open bookings
        expect((await call('ClubCourtRulesSave', [u.pres, club, 60, 60, 120, 60, 20, 24, 0])).exit).toBe(0);
        today = String((await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'), '%Y-%m-%d') AS d"))['d']);
        conversations = await num('SELECT COUNT(*) FROM `Conversations`');
        conversationMembers = await num('SELECT COUNT(*) FROM `ConversationMembers`');
    }, 240000);
    afterAll(async () => {
        await conn?.end();
        await mysqlServer?.stop();
    }, 60000);

    it('the demo: six players in the task\'s order, each joined at the bottom (one move each)', async () => {
        expect(await order()).toEqual(['Ivan Forić', 'Marko Bekić', 'Tea Tenisić', 'Petar Gemić', 'Boris Lobić', 'Nika Ritić']);
        const moves = await rows("SELECT `FromPos`, `ToPos`, `Reason`, `Main` FROM `LadderMoves` WHERE `LadderID` = ? ORDER BY `MoveID`", [ladder]);
        expect(moves.map((m) => [m['FromPos'], Number(m['ToPos']), m['Reason'], Number(m['Main'])])).toEqual([1, 2, 3, 4, 5, 6].map((p) => [null, p, 'join', 1]));
        const l = await one('SELECT * FROM `Ladders` WHERE `LadderID` = ?', [ladder]);
        for (const k of ['RangeUp', 'AnswerDays', 'PlayDays', 'SafeDays', 'DropPlaces'] as const) expect(Number(l[k])).toBe(DEFAULT_LADDER_RULES[k]);
        expect(l['Unanswered']).toBe(DEFAULT_LADDER_RULES.Unanswered);
    });

    it('WHO SEES A LADDER: the staff, a member for their own record, a full guardian -- never a helper, never an outsider (118109)', async () => {
        for (const who of [u.pres, u.coach, u.boris, u.mama, u.tata]) {
            const got = await call('LadderGet', [who, ladder]);
            expect(got.exit).toBe(0);
            expect((got['players'] ?? []).map((r) => String(r['Name']))).toHaveLength(6);
        }
        // Boris's own place is his "mine"; the mother is on no ladder: she may join her child, not herself
        const boris = await call('LadderGet', [u.boris, ladder]);
        expect((boris['players'] ?? []).filter((r) => Number(r['Mine']) === 1).map((r) => r['Name'])).toEqual(['Boris Lobić']);
        expect((await call('LadderGet', [u.baka, ladder])).exit).toBe(118109);
        expect((await call('LadderGet', [u.dino, ladder])).exit).toBe(118109);
        expect((await call('LadderPlayerGet', [u.baka, await pid('Tea Tenisić')])).exit).toBe(118109);
        expect((await call('LadderPlayerGet', [u.boris, await pid('Tea Tenisić')])).exit).toBe(0);
        // the lists: nothing of the club's for the helper; the board's page for the president (CanEdit), the coach reads (Staff)
        expect(((await call('LaddersMine', [u.baka]))['ladders'] ?? []).length).toBe(0);
        expect(((await call('LaddersMine', [u.boris]))['ladders'] ?? []).map((r) => Number(r['LadderID']))).toContain(ladder);
        const board = await call('ClubLaddersGet', [u.pres, club]);
        expect(board.exit).toBe(0);
        expect(Number(board['my']?.[0]?.['CanEdit'])).toBe(1);
        const coach = await call('ClubLaddersGet', [u.coach, club]);
        expect(Number(coach['my']?.[0]?.['CanEdit'])).toBe(0);
        expect((await call('ClubLaddersGet', [u.boris, club])).exit).toBe(117002);
        expect((await call('LadderMovesList', [u.boris, ladder])).exit).toBe(118109);
        expect((await call('LadderMovesList', [u.pres, ladder])).exit).toBe(0);
        // the board's values (ladderRefusal's order) and a racket section only
        expect((await call('LadderSave', [u.pres, club, 0, section, 'X', 'all', null, 3, 7, 14, 'loss', 7, 0, 30, 'open'])).exit).toBe(118104);
        expect((await call('LadderSave', [u.pres, club, 0, section, 'Spec', 'all', null, 11, 7, 14, 'loss', 7, 0, 30, 'open'])).exit).toBe(118104);
        expect((await call('LadderSave', [u.coach, club, 0, section, 'Spec', 'all', null, 3, 7, 14, 'loss', 7, 0, 30, 'open'])).exit).toBe(117002);
    });

    it('THE RANGE: every pair against inRange (three places up, never down or oneself); only the player\'s own adult challenges (118106)', async () => {
        const names = await order();
        const before = await counts();
        // the demo's one closed challenge (Tea took back hers to Marko: demoLadder.sql)
        const withdrawn0 = (await rows("SELECT 1 FROM `LadderChallenges` WHERE `LadderID` = ? AND `Status` = 'withdrawn'", [ladder])).length;
        expect(withdrawn0).toBe(1);
        for (const [actor, me] of [[u.pres, 'Tea Tenisić'], [u.boris, 'Boris Lobić']] as const) {
            const from = names.indexOf(me) + 1;
            for (const [i, other] of names.entries()) {
                const got = await challenge(actor, await pid(me), await pid(other));
                if (inRange(from, i + 1, DEFAULT_LADDER_RULES.RangeUp)) {
                    expect([me, other, got.exit]).toEqual([me, other, 0]);
                    expect((await call('LadderChallengeWithdraw', [actor, chOf(got)])).exit).toBe(0);
                } else {
                    expect([me, other, got.exit]).toEqual([me, other, 118113]);
                }
            }
        }
        // Tea at 3 may challenge the 1st and the 2nd; Boris at 5 the 2nd to the 4th
        expect(await rows("SELECT 1 FROM `LadderChallenges` WHERE `LadderID` = ? AND `Status` = 'withdrawn'", [ladder])).toHaveLength(withdrawn0 + 5);
        // only the player's adult: not the president for Boris, not the coach
        expect((await challenge(u.pres, await pid('Boris Lobić'), await pid('Tea Tenisić'))).exit).toBe(118106);
        expect((await challenge(u.coach, await pid('Boris Lobić'), await pid('Tea Tenisić'))).exit).toBe(118106);
        // somebody not of the club: no such ladder for them
        expect((await challenge(u.dino, await pid('Boris Lobić'), await pid('Tea Tenisić'))).exit).toBe(118109);
        expect(await order()).toEqual(names);
        expect((await counts())[1]).toBe(before[1]);
        await noLive();
        await noConversation();
    });

    it('THE TASK\'S STORY: the 5th challenges the 3rd, who accepts; a court booked from it; 6:4 6:3 confirmed puts the 5th 3rd, the 3rd and 4th down one', async () => {
        const boris = await pid('Boris Lobić');
        const tea = await pid('Tea Tenisić');
        const made = await challenge(u.boris, boris, tea);
        expect(made.exit).toBe(0);
        const ch = chOf(made);
        expect(String(made['challenge']?.[0]?.['AnswerBy']).slice(0, 10)).toBe(answerBy(today, DEFAULT_LADDER_RULES));
        expect(alerted(made)).toEqual([u.pres]);
        expect((await one("SELECT `Type` FROM `Notifications` WHERE `RefID` = ? AND `UserID` = ? ORDER BY `NotificationID` DESC LIMIT 1", [ch, u.pres]))['Type']).toBe('ladder_challenged');
        // one live challenge each: Boris cannot challenge another, nobody can challenge Tea
        expect((await challenge(u.boris, boris, await pid('Petar Gemić'))).exit).toBe(118114);
        // the challenge's page: Tea answers, Boris waits; a stranger has no page
        const teaPage = await call('LadderChallengeGet', [u.pres, ch]);
        expect(Number(teaPage['my']?.[0]?.['CanAnswer'])).toBe(1);
        expect(Number((await call('LadderChallengeGet', [u.boris, ch]))['my']?.[0]?.['CanAnswer'])).toBe(0);
        expect((await call('LadderChallengeGet', [u.mama, ch])).exit).toBe(118116);
        expect((await call('LadderChallengeAnswer', [u.boris, ch, 1, JSON.stringify([`${day(1)} 10:00`])])).exit).toBe(118116);
        // Prihvaćam: one to three times, later than now, by the last day to play
        expect((await call('LadderChallengeAnswer', [u.pres, ch, 1, '[]'])).exit).toBe(118118);
        expect((await accept(u.pres, ch, [`${day(-1)} 10:00`])).exit).toBe(118118);
        expect((await accept(u.pres, ch, [`${day(15)} 10:00`])).exit).toBe(118118);
        expect((await accept(u.pres, ch, [`${day(1)} 10:00`, `${day(1)} 10:00`])).exit).toBe(118118);
        const ok = await accept(u.pres, ch, [`${day(1)} 10:00`, `${day(2)} 18:00`]);
        expect(ok.exit).toBe(0);
        expect(String(ok['challenge']?.[0]?.['PlayBy']).slice(0, 10)).toBe(playBy(today, DEFAULT_LADDER_RULES));
        expect(alerted(ok)).toEqual([u.boris]);
        expect((await call('LadderChallengePick', [u.pres, ch, 1])).exit).toBe(118116);
        expect((await call('LadderChallengePick', [u.boris, ch, 3])).exit).toBe(118118);
        expect((await call('LadderChallengePick', [u.boris, ch, 2])).exit).toBe(0);
        // Rezerviraj teren: Boris books with Tea as his player (the opponent: the members' list closed does not stop it)
        await conn.query('UPDATE `Clubs` SET `MembersSeeList` = 0 WHERE `ClubID` = ?', [club]);
        const booked = await bookFree(u.boris, member.n2, [{ MemberID: member.n1 }]);
        expect(booked.exit).toBe(0);
        const booking = Number(booked['booking']?.[0]?.['BookingID']);
        // a booking without Tea is not this challenge's
        const alone = await bookFree(u.boris, member.n2, [], 12);
        expect(alone.exit).toBe(0);
        expect((await call('LadderChallengeBookingSet', [u.boris, ch, Number(alone['booking']?.[0]?.['BookingID'])])).exit).toBe(118123);
        expect((await call('LadderChallengeBookingSet', [u.mama, ch, booking])).exit).toBe(118116);
        expect((await call('LadderChallengeBookingSet', [u.boris, ch, booking])).exit).toBe(0);
        expect(Number((await call('LadderChallengeGet', [u.pres, ch]))['booking']?.[0]?.['BookingID'])).toBe(booking);
        // the result: entered by one side, the form is tennis's (118119)
        expect((await enter(u.boris, ch, [[6, 4], [6, 6]])).exit).toBe(118119);
        expect((await enter(u.mama, ch, [[6, 4], [6, 3]])).exit).toBe(118116);
        const res = await enter(u.boris, ch, [[6, 4], [6, 3]]);
        expect(res.exit).toBe(0);
        expect(res['result']?.[0]?.['Status']).toBe('pending');
        expect(res['result']?.[0]?.['ScoreText']).toBe('6:4 6:3');
        expect(Number(res['result']?.[0]?.['Moved'])).toBe(0);
        expect(alerted(res)).toEqual([u.pres]);
        expect((await enter(u.pres, ch, [[6, 4], [6, 3]])).exit).toBe(118124);
        // the side that entered it does not confirm it; the other side does
        expect((await call('LadderResultConfirm', [u.boris, ch])).exit).toBe(118120);
        expect(await order()).toEqual(['Ivan Forić', 'Marko Bekić', 'Tea Tenisić', 'Petar Gemić', 'Boris Lobić', 'Nika Ritić']);
        const conf = await call('LadderResultConfirm', [u.pres, ch]);
        expect(conf.exit).toBe(0);
        expect(Number(conf['result']?.[0]?.['Moved'])).toBe(1);
        expect(alerted(conf)).toEqual([u.boris]);
        expect(await order()).toEqual(['Ivan Forić', 'Marko Bekić', 'Boris Lobić', 'Tea Tenisić', 'Petar Gemić', 'Nika Ritić']);
        // EVERY MOVE LOGGED: who moved, from where to where, why (the challenge)
        const moves = await rows('SELECT `LadderPlayerID`, `FromPos`, `ToPos`, `Reason`, `Main` FROM `LadderMoves` WHERE `ChallengeID` = ? ORDER BY `MoveID`', [ch]);
        expect(moves.map((m) => [Number(m['LadderPlayerID']), Number(m['FromPos']), Number(m['ToPos']), m['Reason'], Number(m['Main'])])).toEqual([
            [boris, 5, 3, 'challenge', 1], [tea, 3, 4, 'challenge', 0], [await pid('Petar Gemić'), 4, 5, 'challenge', 0]]);
        const c = await one('SELECT `Status`, `Outcome`, `Live`, `Moved` FROM `LadderChallenges` WHERE `ChallengeID` = ?', [ch]);
        expect([c['Status'], c['Outcome'], Number(c['Live']), Number(c['Moved'])]).toEqual(['played', 'challenger', 0, 1]);
        const r = await one('SELECT `Status`, `ConfirmedHow`, `WinnerSide` FROM `MatchResults` WHERE `Context` = \'ladder\' AND `RefID` = ?', [ch]);
        expect([r['Status'], r['ConfirmedHow'], Number(r['WinnerSide'])]).toEqual(['confirmed', 'player', 1]);
        // the ladder's page shows it; a player's results
        const page = await call('LadderGet', [u.coach, ladder]);
        expect((page['results'] ?? []).map((x) => Number(x['ChallengeID']))).toContain(ch);
        const borisPage = await call('LadderPlayerGet', [u.pres, boris]);
        expect((borisPage['results'] ?? [])[0]?.['ScoreText']).toBe('6:4 6:3');
        await noLive();
        await noConversation();
    });

    it('THE SAFE DAYS: who defended is safe from the same challenger for 7 days (118115); on the 8th day not', async () => {
        const boris = await pid('Boris Lobić');
        const tea = await pid('Tea Tenisić');
        const made = await challenge(u.pres, tea, boris);
        expect(made.exit).toBe(0);
        const ch = chOf(made);
        expect((await accept(u.boris, ch, [`${day(1)} 19:00`])).exit).toBe(0);
        // Tea enters Boris's win (from her side: 3:6 4:6), Boris confirms: Boris defended, nobody moves
        const res = await enter(u.pres, ch, [[3, 6], [4, 6]]);
        expect(Number(res['result']?.[0]?.['WinnerSide'])).toBe(2);
        const conf = await call('LadderResultConfirm', [u.boris, ch]);
        expect(conf.exit).toBe(0);
        expect(Number(conf['result']?.[0]?.['Moved'])).toBe(0);
        expect(await order()).toEqual(['Ivan Forić', 'Marko Bekić', 'Boris Lobić', 'Tea Tenisić', 'Petar Gemić', 'Nika Ritić']);
        expect((await one('SELECT `Outcome` FROM `LadderChallenges` WHERE `ChallengeID` = ?', [ch]))['Outcome']).toBe('challenged');
        expect((await challenge(u.pres, tea, boris)).exit).toBe(118115);
        // the ladder's page tells Tea until when
        const page = await call('LadderGet', [u.pres, ladder]);
        expect(String(page['safe']?.[0]?.['SafeUntil']).slice(0, 10)).toBe(safeUntil(today, DEFAULT_LADDER_RULES));
        // played 7 days ago: still safe today (the last day inclusive); 8 days ago: not
        await conn.query('UPDATE `LadderChallenges` SET `ClosedAt` = `ClosedAt` - INTERVAL 7 DAY WHERE `ChallengeID` = ?', [ch]);
        expect((await challenge(u.pres, tea, boris)).exit).toBe(118115);
        await conn.query('UPDATE `LadderChallenges` SET `ClosedAt` = `ClosedAt` - INTERVAL 1 DAY WHERE `ChallengeID` = ?', [ch]);
        const again = await challenge(u.pres, tea, boris);
        expect(again.exit).toBe(0);
        expect((await call('LadderChallengeWithdraw', [u.boris, chOf(again)])).exit).toBe(118116);
        expect((await call('LadderChallengeWithdraw', [u.pres, chOf(again)])).exit).toBe(0);
        // the safe days are only from that challenger: Petar may be challenged by Tea, Boris by nobody else here
        await noLive();
    });

    it('THE DEADLINES RUN BY THEMSELVES, over two runs of the daily step: reminded once, a loss once, lapsed once, confirmed after 48 h once', async () => {
        const boris = await pid('Boris Lobić');
        const tea = await pid('Tea Tenisić');
        const ivan = await pid('Ivan Forić');
        // Boris (3rd) challenges Ivan (1st), who has nobody to answer for him
        const made = await challenge(u.boris, boris, ivan);
        expect(made.exit).toBe(0);
        const ch = chOf(made);
        // the step before the last day changes nothing
        expect(await run(await stepAt(day(1)))).toEqual(none);
        // the last day to answer: a reminder (to Ivan's side: nobody to tell, the stamp all the same), once
        expect(await run(await stepAt(day(7)))).toEqual({ ...none, Reminders: 1 });
        expect(await run(await stepAt(day(7)))).toEqual(none);
        // the day after: no answer counts as a loss -- Boris takes Ivan's place; the second run does nothing
        expect(await run(await stepAt(day(8)))).toEqual({ ...none, Expired: 1 });
        const after = await counts();
        expect(await run(await stepAt(day(8)))).toEqual(none);
        expect(await counts()).toEqual(after);
        expect(await order()).toEqual(['Boris Lobić', 'Ivan Forić', 'Marko Bekić', 'Tea Tenisić', 'Petar Gemić', 'Nika Ritić']);
        const c = await one('SELECT `Status`, `Outcome`, `Moved` FROM `LadderChallenges` WHERE `ChallengeID` = ?', [ch]);
        expect([c['Status'], c['Outcome'], Number(c['Moved'])]).toEqual(['expired', 'challenger', 1]);
        expect((await one('SELECT `Reason` FROM `LadderMoves` WHERE `ChallengeID` = ? AND `Main` = 1', [ch]))['Reason']).toBe('no_answer');
        const told = await rows("SELECT `UserID` FROM `Notifications` WHERE `Type` = 'ladder_deadline' AND `RefID` = ?", [ch]);
        expect(told.map((r) => Number(r['UserID']))).toEqual([u.boris]);

        // LAPSED: Tea (4th) challenges Boris (1st), he accepts, nobody plays
        const m2 = await challenge(u.pres, tea, boris);
        expect(m2.exit).toBe(0);
        const ch2 = chOf(m2);
        expect((await accept(u.boris, ch2, [`${day(1)} 18:00`])).exit).toBe(0);
        expect(await run(await stepAt(day(11)))).toEqual(none);
        expect(await run(await stepAt(day(12)))).toEqual({ ...none, Reminders: 1 });
        expect(await run(await stepAt(day(13)))).toEqual(none);
        expect(await run(await stepAt(day(14)))).toEqual(none);
        expect(await run(await stepAt(day(15)))).toEqual({ ...none, Lapsed: 1 });
        expect(await run(await stepAt(day(15)))).toEqual(none);
        expect((await one('SELECT `Status`, `Moved` FROM `LadderChallenges` WHERE `ChallengeID` = ?', [ch2]))['Status']).toBe('lapsed');
        expect(await order()).toEqual(['Boris Lobić', 'Ivan Forić', 'Marko Bekić', 'Tea Tenisić', 'Petar Gemić', 'Nika Ritić']);

        // CONFIRMED BY TIMEOUT: again, Tea enters her win, Boris says nothing for 48 hours (the hourly run)
        const m3 = await challenge(u.pres, tea, boris);
        expect(m3.exit).toBe(0);
        const ch3 = chOf(m3);
        expect((await accept(u.boris, ch3, [`${day(1)} 18:00`])).exit).toBe(0);
        expect((await enter(u.pres, ch3, [[6, 1], [6, 1]])).exit).toBe(0);
        expect(await run(await hoursOn(47), 'confirm')).toEqual(none);
        expect(await run(await hoursOn(49), 'confirm')).toEqual({ ...none, Confirmed: 1 });
        const after3 = await counts();
        expect(await run(await hoursOn(49), 'confirm')).toEqual(none);
        expect(await run(await hoursOn(50))).toEqual(none);
        expect(await counts()).toEqual(after3);
        expect(await order()).toEqual(['Tea Tenisić', 'Boris Lobić', 'Ivan Forić', 'Marko Bekić', 'Petar Gemić', 'Nika Ritić']);
        const r = await one("SELECT `Status`, `ConfirmedHow` FROM `MatchResults` WHERE `Context` = 'ladder' AND `RefID` = ?", [ch3]);
        expect([r['Status'], r['ConfirmedHow']]).toEqual(['confirmed', 'timeout']);
        await noLive();
        await noConversation();
    });

    it('A DISPUTED RESULT: the 48 hours stop, only the president or the secretary decides, the replaced result is kept', async () => {
        // Dino the club's secretary for this test: the board that is not a side (Tea, the president, is one here)
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`, `GivenByUserID`) VALUES (?, ?, 'secretary', CURDATE(), ?)", [club, u.dino, u.pres]);
        const boris = await pid('Boris Lobić');
        const tea = await pid('Tea Tenisić');
        const made = await challenge(u.boris, boris, tea);
        expect(made.exit).toBe(0);
        const ch = chOf(made);
        expect((await accept(u.pres, ch, [`${day(2)} 18:00`])).exit).toBe(0);
        const res = await enter(u.boris, ch, [[6, 4], [6, 4]]);
        expect(res.exit).toBe(0);
        const resultID = Number(res['result']?.[0]?.['ResultID']);
        expect((await call('LadderResultDispute', [u.boris, ch, 'Nije točno.'])).exit).toBe(118120);
        expect((await call('LadderResultDispute', [u.pres, ch, ''])).exit).toBe(118121);
        const d = await call('LadderResultDispute', [u.pres, ch, 'Nije točno: bilo je 4:6 3:6.']);
        expect(d.exit).toBe(0);
        expect(d['result']?.[0]?.['Status']).toBe('disputed');
        // the board is told -- the president disputed it herself, so the secretary
        expect(alerted(d)).toEqual([u.dino]);
        // the 48 hours stop: no confirmation by timeout, nobody moves
        expect(await run(await hoursOn(49), 'confirm')).toEqual(none);
        expect((await call('LadderResultConfirm', [u.pres, ch])).exit).toBe(118117);
        expect(await order()).toEqual(['Tea Tenisić', 'Boris Lobić', 'Ivan Forić', 'Marko Bekić', 'Petar Gemić', 'Nika Ritić']);
        const ask = (by: number, decision: string, sets: number[][] | null, note: string): Promise<Sets> =>
            call('LadderDisputeDecide', [by, ch, decision, 'sets', sets ? JSON.stringify(sets) : null, null, null, note]);
        expect((await ask(u.coach, 'replaced', [[4, 6], [3, 6]], 'Prema zapisniku.')).exit).toBe(117002);
        expect((await ask(u.boris, 'replaced', [[4, 6], [3, 6]], 'Prema zapisniku.')).exit).toBe(118116);
        expect((await ask(u.dino, 'replaced', [[4, 6], [3, 6]], '')).exit).toBe(118121);
        expect((await ask(u.dino, 'replaced', [[4, 6], [3, 7]], 'Prema zapisniku.')).exit).toBe(118119);
        expect((await ask(u.dino, 'other', null, 'Prema zapisniku.')).exit).toBe(118125);
        const dec = await ask(u.dino, 'replaced', [[4, 6], [3, 6]], 'Prema zapisniku suca.');
        expect(dec.exit).toBe(0);
        expect([dec['result']?.[0]?.['Decision'], dec['result']?.[0]?.['ScoreText'], Number(dec['result']?.[0]?.['Moved'])]).toEqual(['replaced', '4:6 3:6', 0]);
        expect(alerted(dec)).toEqual(sorted(u.boris, u.pres));
        // the entered result is kept, marked replaced; the board's is the confirmed one
        const all = await rows("SELECT `ResultID`, `Status`, `ConfirmedHow`, `Decision` FROM `MatchResults` WHERE `Context` = 'ladder' AND `RefID` = ? ORDER BY `ResultID`", [ch]);
        expect(all.map((x) => [Number(x['ResultID']) === resultID, x['Status']])).toEqual([[true, 'replaced'], [false, 'confirmed']]);
        expect(all[1]?.['ConfirmedHow']).toBe('board');
        expect((await ask(u.pres, 'upheld', null, 'Još jednom.')).exit).toBe(118125);
        expect((await one("SELECT `DecidedByName`, `DecisionNote` FROM `MatchResults` WHERE `ResultID` = ?", [resultID]))['DecisionNote']).toBe('Prema zapisniku suca.');
        await conn.query("DELETE FROM `ClubRoles` WHERE `ClubID` = ? AND `UserID` = ? AND `Role` = 'secretary'", [club, u.dino]);
        expect(await order()).toEqual(['Tea Tenisić', 'Boris Lobić', 'Ivan Forić', 'Marko Bekić', 'Petar Gemić', 'Nika Ritić']);
        // Tea defended (the board's result): safe from Boris
        expect((await challenge(u.boris, boris, tea)).exit).toBe(118115);
        await noLive();
    });

    it('THE HAND MOVE: the board\'s, with a reason, logged with who and why; the players between shift by one', async () => {
        const nika = await pid('Nika Ritić');
        const move = (by: number, to: number, why: string): Promise<Sets> => call('LadderHandMove', [by, nika, to, why]);
        expect((await move(u.coach, 2, 'Povratak nakon ozljede.')).exit).toBe(117002);
        expect((await move(u.boris, 2, 'Povratak nakon ozljede.')).exit).toBe(118109);
        expect((await move(u.pres, 2, '')).exit).toBe(118122);
        expect((await move(u.pres, 6, 'Povratak nakon ozljede.')).exit).toBe(118122);
        expect((await move(u.pres, 7, 'Povratak nakon ozljede.')).exit).toBe(118122);
        expect((await move(u.pres, 0, 'Povratak nakon ozljede.')).exit).toBe(118122);
        const before = await num('SELECT IFNULL(MAX(`MoveID`), 0) FROM `LadderMoves`');
        const got = await move(u.pres, 2, 'Povratak nakon ozljede.');
        expect(got.exit).toBe(0);
        expect([Number(got['move']?.[0]?.['FromPos']), Number(got['move']?.[0]?.['ToPos'])]).toEqual([6, 2]);
        expect(await order()).toEqual(['Tea Tenisić', 'Nika Ritić', 'Boris Lobić', 'Ivan Forić', 'Marko Bekić', 'Petar Gemić']);
        const moves = await rows('SELECT `LadderPlayerID`, `FromPos`, `ToPos`, `Reason`, `Main`, `ByUserID`, `ByName`, `Note`, `ChallengeID` FROM `LadderMoves` WHERE `MoveID` > ? ORDER BY `MoveID`', [before]);
        expect(moves.map((m) => [Number(m['FromPos']), Number(m['ToPos']), m['Reason'], Number(m['Main'])])).toEqual([
            [6, 2, 'hand', 1], [2, 3, 'hand', 0], [3, 4, 'hand', 0], [4, 5, 'hand', 0], [5, 6, 'hand', 0]]);
        expect([Number(moves[0]?.['ByUserID']), moves[0]?.['ByName'], moves[0]?.['Note'], moves[0]?.['ChallengeID']]).toEqual([u.pres, 'Tea Tenisić', 'Povratak nakon ozljede.', null]);
        // the board's list of moves shows who and why; a player's page shows the why to the staff and the player only
        const list = await call('LadderMovesList', [u.pres, ladder]);
        const hand = (list['moves'] ?? []).find((m) => m['Reason'] === 'hand' && Number(m['Main']) === 1) ?? {};
        expect([hand['ByName'], hand['Note']]).toEqual(['Tea Tenisić', 'Povratak nakon ozljede.']);
        const borisSees = await call('LadderPlayerGet', [u.boris, nika]);
        const seen = (borisSees['moves'] ?? []).find((m) => m['Reason'] === 'hand') ?? {};
        expect(seen['Note'] ?? '').toBe('');
        const coachSees = await call('LadderPlayerGet', [u.coach, nika]);
        expect(((coachSees['moves'] ?? []).find((m) => m['Reason'] === 'hand') ?? {})['Note']).toBe('Povratak nakon ozljede.');
    });

    it('LadderPlaceSet = placeSet on random ladders: no place lost or doubled, every change one LadderMoves row', async () => {
        const saved = await call('LadderSave', [u.pres, club, 0, section, 'Spec - nasumično', 'all', null, 3, 7, 14, 'loss', 7, 0, 30, 'open']);
        expect(saved.exit).toBe(0);
        const rl = Number(saved['ladder']?.[0]?.['LadderID']);
        const ids: number[] = [];
        for (let i = 1; i <= 12; i += 1) {
            await conn.query("INSERT INTO `LadderPlayers` (`LadderID`, `MemberID`, `Name`, `Position`, `Status`) VALUES (?, NULL, ?, NULL, 'active')", [rl, `R${i}`]);
            ids.push(await num('SELECT LAST_INSERT_ID()'));
        }
        let model: number[] = [];
        let seed = 73;
        const rnd = (n: number): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
        for (let step = 0; step < 500; step += 1) {
            const id = ids[rnd(ids.length)] as number;
            const to = rnd(5) === 0 ? null : rnd(16) - 1;
            const want = placeSet(model, id, to);
            const last = await num('SELECT IFNULL(MAX(`MoveID`), 0) FROM `LadderMoves`');
            await conn.query('START TRANSACTION');
            await conn.query('SELECT `LadderID` FROM `Ladders` WHERE `LadderID` = ? FOR UPDATE', [rl]);
            await conn.query("CALL `LadderPlaceSet`(?, ?, ?, 'hand', NULL, NULL, '', '')", [rl, id, to]);
            await conn.query('COMMIT');
            const got = (await rows('SELECT `LadderPlayerID`, `Position` FROM `LadderPlayers` WHERE `LadderID` = ? AND `Position` IS NOT NULL ORDER BY `Position`', [rl]));
            expect([step, got.map((r) => Number(r['LadderPlayerID']))]).toEqual([step, want.order]);
            expect(placesWhole(got.map((r) => Number(r['Position'])))).toBe(true);
            const logged = await rows('SELECT `LadderPlayerID`, `FromPos`, `ToPos` FROM `LadderMoves` WHERE `MoveID` > ? ORDER BY `MoveID`', [last]);
            const key = (c: { id: number; from: number | null; to: number | null }): string => `${c.id}:${c.from ?? '-'}>${c.to ?? '-'}`;
            expect([step, logged.map((m) => key({ id: Number(m['LadderPlayerID']), from: m['FromPos'] === null ? null : Number(m['FromPos']), to: m['ToPos'] === null ? null : Number(m['ToPos']) }))])
                .toEqual([step, want.changes.map(key)]);
            model = want.order;
        }
        expect(model.length).toBeGreaterThan(0);
        await conn.query('DELETE FROM `Ladders` WHERE `LadderID` = ?', [rl]);
    }, 120000);

    it('MatchScoreCheck = scoreCheck on random scores (the form task 74 reuses)', async () => {
        let seed = 2026;
        const rnd = (n: number): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
        const pick = <T>(list: readonly T[]): T => list[rnd(list.length)] as T;
        // side 1's won sets, super tie-breaks, and what is no set (a draw, too short, too long)
        const won: number[][] = [[6, 4], [7, 5], [7, 6], [6, 0], [6, 3], [6, 2], [6, 1]];
        const stb: number[][] = [[10, 8], [11, 9], [10, 5], [12, 10], [10, 0]];
        const junk: number[][] = [[6, 5], [6, 6], [5, 3], [8, 6], [7, 7], [3, 3], [0, 0], [31, 29], [10, 9], [9, 7]];
        const match = (): number[][] => {
            const w = rnd(2) === 0 ? 1 : 2;
            const forW = (x: number[]): number[] => (w === 1 ? [...x] : [x[1] as number, x[0] as number]);
            const forL = (x: number[]): number[] => (w === 1 ? [x[1] as number, x[0] as number] : [...x]);
            const sets = rnd(2) === 0 ? [forW(pick(won)), forW(pick(won))] : [forW(pick(won)), forL(pick(won)), rnd(2) === 0 ? forW(pick(stb)) : forW(pick(won))];
            if (rnd(4) === 0) sets.splice(rnd(sets.length), 1, rnd(2) === 0 ? [...pick(junk)] : [rnd(14), rnd(14)]);     // one set spoilt
            if (rnd(8) === 0) sets.push(forW(pick(won)));                                                                // a set too many
            return sets;
        };
        const retiredSets = (): number[][] => {
            const sets = match().slice(0, rnd(3));
            if (rnd(2) === 0) sets.push([rnd(8), rnd(8)]);                                                               // the set when they gave up
            return sets;
        };
        let oks = 0;
        for (let i = 0; i < 1500; i += 1) {
            const kind = pick(['sets', 'sets', 'sets', 'retired', 'retired', 'walkover', 'other']);
            const sets = kind === 'retired' ? retiredSets() : kind === 'walkover' && rnd(2) === 0 ? [] : match();
            const winner = pick([null, 1, 2, 3]);
            const retired = pick([null, 1, 2, 0]);
            const asJson = rnd(12) === 0 ? null : JSON.stringify(sets);
            await conn.query('CALL `MatchScoreCheck`(?, ?, ?, ?, @w, @t, @c)', [kind, asJson, winner, retired]);
            const got = await one('SELECT @w AS w, @t AS t, @c AS c');
            const want = scoreCheck({ kind, sets: asJson === null ? null : sets, winnerSide: winner, retiredSide: retired });
            const input = JSON.stringify({ kind, asJson, winner, retired });
            if (want.ok) {
                oks += 1;
                expect([input, Number(got['c']), Number(got['w']), got['t']]).toEqual([input, 0, want.winnerSide, want.text]);
            } else {
                expect([input, Number(got['c'])]).toEqual([input, want.code]);
            }
        }
        expect(oks).toBeGreaterThan(400);
    }, 120000);

    it('A MINOR\'S GUARDIANS ACT (both full guardians, never the helper); the groups\' rule; the court with the opponent child; NO CONVERSATION', async () => {
        const save = (id: number, scope: string, groups: number[] | null): Promise<Sets> =>
            call('LadderSave', [u.pres, club, id, section, 'Juniori do 14', scope, groups ? JSON.stringify(groups) : null, 3, 7, 14, 'loss', 7, 0, 30, 'open']);
        const s = await save(0, 'groups', [u10]);
        expect(s.exit).toBe(0);
        const jl = Number(s['ladder']?.[0]?.['LadderID']);
        // the groups: Boris (Odrasli) may not join; the helper may not join Mia; her mother does
        expect((await call('LadderJoin', [u.boris, jl, member.n2])).exit).toBe(118107);
        expect((await call('LadderJoin', [u.baka, jl, member.n3])).exit).toBe(118109);
        expect((await call('LadderJoin', [u.boris, jl, member.n3])).exit).toBe(118106);
        const joined = await call('LadderJoin', [u.mama, jl, member.n3]);
        expect(joined.exit).toBe(0);
        expect(Number(joined['player']?.[0]?.['Position'])).toBe(1);
        expect((await call('LadderJoin', [u.tata, jl, member.n3])).exit).toBe(118108);
        // open to every member: Boris joins at the bottom and challenges Mia
        expect((await save(jl, 'all', null)).exit).toBe(0);
        expect((await call('LadderJoin', [u.boris, jl, member.n2])).exit).toBe(0);
        const mia = await pid('Mia Servić', jl);
        const boris = await pid('Boris Lobić', jl);
        expect(await order(jl)).toEqual(['Mia Servić', 'Boris Lobić']);
        const made = await challenge(u.boris, boris, mia);
        expect(made.exit).toBe(0);
        const ch = chOf(made);
        // the alert to both full guardians, not to the helper
        expect(alerted(made)).toEqual(sorted(u.mama, u.tata));
        expect((await call('LadderGet', [u.baka, jl])).exit).toBe(118109);
        expect((await call('LadderChallengeGet', [u.baka, ch])).exit).toBe(118116);
        expect((await accept(u.baka, ch, [`${day(1)} 17:00`])).exit).toBe(118116);
        // the guardians see everything: both on the challenge's page with what it waits for
        for (const g of [u.mama, u.tata]) {
            const page = await call('LadderChallengeGet', [g, ch]);
            expect(page.exit).toBe(0);
            expect(Number(page['my']?.[0]?.['CanAnswer'])).toBe(1);
        }
        // the father answers
        const ok = await accept(u.tata, ch, [`${day(1)} 17:00`, `${day(3)} 17:00`]);
        expect(ok.exit).toBe(0);
        expect(alerted(ok)).toEqual([u.boris]);
        // the court: Boris may book with Mia, his opponent, the list closed or open; never with another child (118073 / 118064)
        // (at 11:00, open every day of both periods: the demo's winter weekends close at 20:00, 118057 would come first)
        await conn.query('UPDATE `Clubs` SET `MembersSeeList` = 0 WHERE `ClubID` = ?', [club]);
        expect((await call('BookingCreate', [u.boris, club, court.t1, `${day(4)} 11:00:00`, `${day(4)} 12:00:00`, member.n2, '', JSON.stringify([{ MemberID: member.n4 }])])).exit).toBe(118073);
        await conn.query('UPDATE `Clubs` SET `MembersSeeList` = 1 WHERE `ClubID` = ?', [club]);
        expect((await call('BookingCreate', [u.boris, club, court.t1, `${day(4)} 11:00:00`, `${day(4)} 12:00:00`, member.n2, '', JSON.stringify([{ MemberID: member.n4 }])])).exit).toBe(118064);
        expect((await call('BookingCreate', [u.boris, club, court.t1, `${day(4)} 11:00:00`, `${day(4)} 12:00:00`, member.n2, '', JSON.stringify([{ MemberID: member.n3 }, { MemberID: member.n4 }])])).exit).toBe(118064);
        const booked = await bookFree(u.boris, member.n2, [{ MemberID: member.n3 }], 5);
        expect(booked.exit).toBe(0);
        const booking = Number(booked['booking']?.[0]?.['BookingID']);
        expect((await call('LadderChallengeBookingSet', [u.baka, ch, booking])).exit).toBe(118116);
        expect((await call('LadderChallengeBookingSet', [u.mama, ch, booking])).exit).toBe(0);
        // the mother enters Mia's win (from Boris's side 2:6 1:6); the father is her side too, so Boris confirms
        const res = await enter(u.mama, ch, [[2, 6], [1, 6]]);
        expect(res.exit).toBe(0);
        expect(alerted(res)).toEqual([u.boris]);
        expect((await call('LadderResultConfirm', [u.tata, ch])).exit).toBe(118120);
        expect((await call('LadderResultConfirm', [u.baka, ch])).exit).toBe(118116);
        const conf = await call('LadderResultConfirm', [u.boris, ch]);
        expect(conf.exit).toBe(0);
        expect(alerted(conf)).toEqual(sorted(u.mama, u.tata));
        expect(await order(jl)).toEqual(['Mia Servić', 'Boris Lobić']);
        // Mia's results for her guardians
        expect(((await call('LadderPlayerGet', [u.tata, mia]))['results'] ?? [])[0]?.['ScoreText']).toBe('2:6 1:6');
        // NO CONVERSATION WAS MADE by any challenge, answer, booking or result of this spec (PLAN §4.9 rule 1)
        await noConversation();
        await noLive();
    });

    it('AN ERASED PLAYER LEAVES THE LADDER: "Bivši korisnik", off the places (the rest move up), their names on the results gone', async () => {
        expect(await order()).toEqual(['Tea Tenisić', 'Nika Ritić', 'Boris Lobić', 'Ivan Forić', 'Marko Bekić', 'Petar Gemić']);
        // a challenge of his still open goes void with the erase
        const live = await challenge(u.boris, await pid('Boris Lobić'), await pid('Nika Ritić'));
        expect(live.exit).toBe(0);
        await conn.query("INSERT INTO `DataDeletionRequests` (`UserID`, `Reason`, `Source`, `ExportedAt`) VALUES (?, 'ladder.db.spec', 'console', NOW())", [u.boris]);
        const erased = await call('AdminUserErase', [u.admin, u.boris, email[u.boris], 0, 1]);
        expect(erased.exit).toBe(0);
        expect(await order()).toEqual(['Tea Tenisić', 'Nika Ritić', 'Ivan Forić', 'Marko Bekić', 'Petar Gemić']);
        expect(await order(await num("SELECT `LadderID` FROM `Ladders` WHERE `ClubID` = ? AND `Name` = 'Juniori do 14'", [club]))).toEqual(['Mia Servić']);
        const gone = await rows("SELECT `Status`, `Position`, `MemberID`, `Name`, `JoinedByUserID` FROM `LadderPlayers` WHERE `Name` = 'Bivši korisnik'");
        expect(gone).toHaveLength(2);
        for (const g of gone) expect([g['Status'], g['Position'], g['MemberID'], g['JoinedByUserID']]).toEqual(['left', null, null, null]);
        expect((await one('SELECT `Status`, `Live` FROM `LadderChallenges` WHERE `ChallengeID` = ?', [chOf(live)]))['Status']).toBe('void');
        // his name and his account nowhere in the ladder's tables
        for (const [t, cols] of [['LadderPlayers', ['Name', 'JoinedByName', 'LeftByName']], ['LadderChallenges', ['CreatedByName', 'AnsweredByName']],
            ['MatchResults', ['EnteredByName', 'ConfirmedByName', 'DisputedByName', 'DecidedByName']], ['LadderMoves', ['ByName']]] as const) {
            for (const c of cols) expect([t, c, await num(`SELECT COUNT(*) FROM \`${t}\` WHERE \`${c}\` LIKE '%Lobić%'`)]).toEqual([t, c, 0]);
        }
        for (const [t, c] of [['LadderPlayers', 'JoinedByUserID'], ['LadderChallenges', 'CreatedByUserID'], ['LadderChallenges', 'AnsweredByUserID'],
            ['MatchResults', 'EnteredByUserID'], ['MatchResults', 'ConfirmedByUserID'], ['MatchResults', 'DisputedByUserID'], ['LadderMoves', 'ByUserID']] as const) {
            expect([t, c, await num(`SELECT COUNT(*) FROM \`${t}\` WHERE \`${c}\` = ?`, [u.boris])]).toEqual([t, c, 0]);
        }
        // the results stay (the other players' history): the story's 6:4 6:3 is there, its winner "Bivši korisnik"
        expect(await num("SELECT COUNT(*) FROM `MatchResults` WHERE `ScoreText` = '6:4 6:3' AND `Status` = 'confirmed'")).toBe(1);
        expect(await num("SELECT COUNT(*) FROM `MatchResults` WHERE `EnteredByName` = 'Bivši korisnik'")).toBeGreaterThan(0);
        await noConversation();
    });
});
