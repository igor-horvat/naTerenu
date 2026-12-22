import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { addDays } from '../ladder/ladderRules';
import { DrawEntry, DrawFormat, makeDraw, makeKnockoutFromGroups, nextPow2, roundsOf } from './tournamentRules';
import { eventPage } from './tournamentViews';

const API_ROOT = join(__dirname, '../../../..');

/**
 * TASK 74 ON THE REAL DATABASE (PLAN §4.21): club tournaments on the demo's TK Primjer -- Tea Tenisić (predsjednik.tk@, the
 * president), Boris Lobić (igrac.tk@), the four adults without an account (Ivan Forić, Marko Bekić, Petar Gemić, Nika Ritić; the
 * ladder "Seniori - singl" has them 1 Ivan, 2 Marko, 3 Tea, 4 Petar, 5 Boris, 6 Nika), Mia Servić (a child: mama.servic@ her full
 * guardian, baka.horvat@ made a helper here), the coach trener.tk@ (a referee from the court side), dino.maric@ (not of the club).
 * The draw is made as the API makes it (tournamentRules.ts makeDraw, then TournamentDrawSave checks it).
 *
 *   npx jest tournaments.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 *
 *  1. WHO SEES A TOURNAMENT: a draft only the staff; published the members and full guardians; never a helper or an outsider
 *  2. ENTRIES: a member enters himself (the fee a charge 'event_fee' on his account), the board enters members and a guest, a
 *     helper never, nobody twice, not past the field; A DOUBLES PARTNER CONFIRMS (the entry waits, the partner's yes makes it
 *     and both fees), only the partner answers, once; a withdrawal in time gives the fee back
 *  3. THE TASK'S STORY: six entries in a singles knockout, two seeds from the ladder; the draw gives the seeds the byes; THE REDRAW
 *     ONLY BEFORE THE FIRST RESULT; the first round on courts 1 and 2 on Saturday at 9 HOLDS THEM (a member's booking refused;
 *     a booking in the way offered, cancelled, then set; an event or a block refused; the block cannot be removed by hand);
 *     confirmed results (a side's and the other's, a referee's) FILL THE SEMI-FINALS; a pending result confirmed by the hourly
 *     run after 48 hours, once; the final finishes the event
 *  4. SEEDS AND BYES FOR EVERY FIELD SIZE 2-64 through the proc (the draw accepted, the byes on, the bracket linked); ROUND
 *     ROBIN 3-8; GROUPS INTO A KNOCKOUT (only once every group match is played, once)
 *  5. A DISPUTED RESULT: nothing moves, a referee enters the right one (the old 'replaced'); the round robin's table
 *  6. CANCELLED: the fees back, the courts free; AN ERASED PLAYER is "Bivši korisnik" on the draw; the export
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

describeWithMysql('club tournaments, on the real database (task 74)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let club = 0;
    let section = 0;
    let ladder = 0;
    let today = '';
    let saturday = '';
    let tour = 0;
    const u: Record<string, number> = {};
    const member: Record<string, number> = {};
    const court: Record<string, number> = {};
    const email: Record<number, string> = {};
    const ev: Record<string, number> = {};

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
    const alerted = (got: Sets): number[] => [...new Set((got['alerts'] ?? []).map((r) => Number(r['UserID'])))].sort((a, b) => a - b);
    const memberNamed = async (full: string): Promise<number> => num("SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = ? AND CONCAT(`Name`, ' ', `Surname`) = ?", [club, full]);
    /** A new event of a tournament as the president; its id. */
    const newEvent = async (t: number, name: string, extra: Partial<Record<'kind' | 'format' | 'max' | 'fee' | 'gc' | 'adv', unknown>> = {}): Promise<number> => {
        const got = await call('TournamentEventSave', [u.pres, t, 0, name, extra.kind ?? 'singles', 'all', null, null, null, extra.max ?? 64, day(1),
            extra.fee ?? 0, extra.format ?? 'knockout', extra.gc ?? 0, extra.adv ?? 0]);
        expect({ name, exit: got.exit }).toEqual({ name, exit: 0 });
        return Number(got['event']?.[0]?.['TournamentEventID'] ?? 0);
    };
    const enter = (by: number, event: number, m: number, partner = 0, guest = '', pguest = ''): Promise<Sets> => call('TournamentEnter', [by, event, m, partner, guest, pguest]);
    const entryOf = (got: Sets): number => Number(got['entry']?.[0]?.['EntryID'] ?? 0);
    /** Entered guests by SQL (the field for the size runs: the draw is what is under test there). */
    const guests = async (event: number, t: number, n: number, seeds: number): Promise<void> => {
        const values = Array.from({ length: n }, (_, i) => [event, t, club, `Gost ${String(i + 1)}`, 1, 'entered', i < seeds ? i + 1 : null, 'board', u.pres, 'Tea Tenisić']);
        await conn.query('INSERT INTO `TournamentEntries` (`TournamentEventID`, `TournamentID`, `ClubID`, `Name`, `Guest`, `Status`, `Seed`, `Source`, `EnteredByUserID`, `EnteredByName`) VALUES ?', [values]);
    };
    /** THE DRAW AS THE API MAKES IT (tournaments.controller.ts draw): the entered entries with their seeds, the plan, the proc. */
    const draw = async (event: number, randomSeed = 12345, by = u.pres): Promise<Sets> => {
        const d = await call('TournamentEventGet', [by, event]);
        const e = d['event']?.[0] ?? {};
        const entries: DrawEntry[] = (d['entries'] ?? []).filter((x) => x['Status'] === 'entered')
            .map((x) => ({ e: Number(x['EntryID']), s: x['Seed'] === null ? null : Number(x['Seed']) })).sort((a, b) => a.e - b.e);
        const plan = makeDraw((typeof e['Format'] === 'string' ? e['Format'] : 'knockout') as DrawFormat, entries, { groupCount: Number(e['GroupCount'] ?? 2) }, randomSeed);
        return call('TournamentDrawSave', [by, event, 'main', randomSeed, plan.size, JSON.stringify(entries), plan.groups ? JSON.stringify(plan.groups) : null, JSON.stringify(plan.matches)]);
    };
    const knockout = async (event: number): Promise<Sets> => {
        const page = eventPage(Object.values(await rawEventGet(event)));
        const standings = (page['tables'] as { rows: { entryId: number }[] }[]).map((t) => t.rows.map((r) => r.entryId));
        const plan = makeKnockoutFromGroups(standings, Number((page['event'] as Row)['Advance'] ?? 2));
        return call('TournamentDrawSave', [u.pres, event, 'knockout', 0, plan.size, null, null, JSON.stringify(plan.matches)]);
    };
    /** TournamentEventGet's sets as the controller reads them (a list of row lists). */
    const rawEventGet = async (event: number, by = u.pres): Promise<Row[][]> => {
        const res = (await conn.query<RowDataPacket[][]>('CALL `TournamentEventGet`(?, ?)', [by, event]))[0] as unknown as Row[][];
        return res.filter((x) => Array.isArray(x) && x.length > 0 && !('exit_code' in x[0]));
    };
    const matches = async (event: number): Promise<Row[]> => rows(
        "SELECT m.* FROM `TournamentMatches` m INNER JOIN `TournamentDraws` d ON d.`DrawID` = m.`DrawID` AND d.`Status` = 'current' WHERE m.`TournamentEventID` = ? ORDER BY m.`Stage` = 'knockout', m.`GroupNo`, m.`Round`, m.`Slot`", [event]);
    const referee = (m: number, sets: number[][]): Promise<Sets> => call('TournamentResultEnter', [u.coach, m, 'sets', JSON.stringify(sets), 0, 0]);
    const nameOf = async (entry: unknown): Promise<string> => {
        const name = (await one('SELECT `Name` FROM `TournamentEntries` WHERE `EntryID` = ?', [entry]))['Name'];
        return typeof name === 'string' ? name : '';
    };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4' });
        club = await num("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer'");
        if (!club) throw new Error('the demo needs TK Primjer');
        u.pres = await userOf('predsjednik.tk@naterenu.test');
        u.coach = await userOf('trener.tk@naterenu.test');
        u.mama = await userOf('mama.servic@naterenu.test');
        u.baka = await userOf('baka.horvat@naterenu.test');
        u.boris = await userOf('igrac.tk@naterenu.test');
        u.dino = await userOf('dino.maric@naterenu.test');
        u.admin = await userOf('admin@naterenu.test');
        for (const [k, v] of Object.entries(u)) if (!v) throw new Error(`the demo has no ${k}`);
        for (const n of ['Tea Tenisić', 'Boris Lobić', 'Mia Servić', 'Ivan Forić', 'Marko Bekić', 'Petar Gemić', 'Nika Ritić']) member[n.split(' ')[0].toLowerCase()] = await memberNamed(n);
        for (const r of await rows("SELECT `PlaceID`, `Name` FROM `Places` WHERE `ClubID` = ? AND `Kind` = 'court'", [club])) court[String(r['Name']).replace('Teren ', 't')] = Number(r['PlaceID']);
        section = await num("SELECT `SectionID` FROM `Sections` WHERE `ClubID` = ? AND `Sport` = 'Tenis'", [club]);
        ladder = await num("SELECT `LadderID` FROM `Ladders` WHERE `ClubID` = ? AND `Name` = 'Seniori - singl'", [club]);
        if (!section || !ladder || !court.t1 || !court.t2 || !court.t3 || Object.values(member).some((m) => !m)) throw new Error('the demo needs TK Primjer\'s members, courts, ladder');
        const mia = await num('SELECT `PersonID` FROM `ClubMembers` WHERE `MemberID` = ?', [member.mia]);
        await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`, `AddedByUserID`) VALUES (?, ?, 'grandmother', 'helper', ?)", [mia, u.baka, u.mama]);
        // members may pick an adult partner: the club shows its members' list (PLAN §9 question 11)
        await conn.query('UPDATE `Clubs` SET `MembersSeeList` = 1 WHERE `ClubID` = ?', [club]);
        expect((await call('ClubCourtRulesSave', [u.pres, club, 60, 60, 120, 60, 20, 24, 0])).exit).toBe(0);
        today = String((await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'), '%Y-%m-%d') AS d"))['d']);
        // the next Saturday at least two days away (the entries close the day before it)
        const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
        let ahead = (6 - dow + 7) % 7;
        if (ahead < 2) ahead += 7;
        saturday = day(ahead);
    }, 240000);
    afterAll(async () => {
        await conn?.end();
        await mysqlServer?.stop();
    }, 60000);

    it('a tournament: the board makes it (the values, the section); a draft only the staff see; published the members and full guardians', async () => {
        expect((await call('TournamentSave', [u.coach, club, 0, section, 'Zimski turnir', saturday, addDays(saturday, 1), 90, '', 'draft'])).exit).toBe(117002);
        expect((await call('TournamentSave', [u.pres, club, 0, section, 'Z', saturday, addDays(saturday, 1), 90, '', 'draft'])).exit).toBe(118126);
        expect((await call('TournamentSave', [u.pres, club, 0, section, 'Zimski turnir', saturday, addDays(saturday, 1), 100, '', 'draft'])).exit).toBe(118126);
        const made = await call('TournamentSave', [u.pres, club, 0, section, 'Zimski turnir', saturday, addDays(saturday, 1), 90, 'Za sve članove.', 'draft']);
        expect(made.exit).toBe(0);
        tour = Number(made['tournament']?.[0]?.['TournamentID']);
        expect(tour).toBeGreaterThan(0);
        expect((await call('TournamentGet', [u.coach, tour])).exit).toBe(0);
        expect((await call('TournamentGet', [u.boris, tour])).exit).toBe(118128);           // a draft
        ev.singles = await newEvent(tour, 'Muški singl', { max: 16, fee: 1000 });
        ev.doubles = await newEvent(tour, 'Mješoviti parovi', { kind: 'doubles', max: 8, fee: 500 });
        ev.rr = await newEvent(tour, 'Veterani', { format: 'roundrobin', max: 3 });
        ev.groups = await newEvent(tour, 'Kup kluba', { format: 'groups_knockout', max: 16, gc: 2, adv: 2 });
        expect((await call('TournamentEventSave', [u.pres, tour, 0, 'Loše', 'singles', 'all', null, null, null, 16, day(1), 0, 'groups_knockout', 2, 3])).exit).toBe(118129);
        expect((await enter(u.boris, ev.singles, member.boris)).exit).toBe(118130);           // not published yet: no such event to a member
        expect((await call('TournamentSave', [u.pres, club, tour, section, 'Zimski turnir', saturday, addDays(saturday, 1), 90, 'Za sve članove.', 'published'])).exit).toBe(0);
        for (const who of [u.boris, u.mama, u.coach]) expect((await call('TournamentGet', [who, tour])).exit).toBe(0);
        expect((await call('TournamentGet', [u.baka, tour])).exit).toBe(118128);            // a helper
        expect((await call('TournamentGet', [u.dino, tour])).exit).toBe(118128);            // not of the club
        const mine = await call('TournamentsMine', [u.boris]);
        expect((mine['tournaments'] ?? []).map((t) => Number(t['TournamentID']))).toContain(tour);
    });

    it('ENTRIES: himself with the fee on his account, the board for others and a guest, never a helper, nobody twice; a withdrawal in time gives the fee back', async () => {
        const boris = await enter(u.boris, ev.singles, member.boris);
        expect(boris.exit).toBe(0);
        expect(boris['entry']?.[0]).toMatchObject({ Status: 'entered' });
        const charge = Number(boris['entry']?.[0]?.['ChargeID']);
        const c = await one('SELECT `MemberID`, `IncomeType`, `Status`, `PlanName` FROM `Charges` WHERE `ChargeID` = ?', [charge]);
        expect(c).toMatchObject({ MemberID: member.boris, IncomeType: 'event_fee', Status: 'open', PlanName: 'Kotizacija: Zimski turnir – Muški singl' });
        expect((await enter(u.boris, ev.singles, member.boris)).exit).toBe(118136);           // twice
        expect((await enter(u.boris, ev.singles, member.ivan)).exit).toBe(118134);            // not his to enter
        expect((await enter(u.baka, ev.singles, member.mia)).exit).toBe(118130);              // a helper sees no tournament
        expect((await enter(u.boris, ev.singles, 0, 0, 'Gost')).exit).toBe(118134);           // a guest is the board's
        // the mother enters her child, then takes the entry back while the entries are open: the fee goes too
        const mia = await enter(u.mama, ev.singles, member.mia);
        expect(mia.exit).toBe(0);
        const miaCharge = Number(mia['entry']?.[0]?.['ChargeID']);
        expect((await call('TournamentEntryWithdraw', [u.baka, entryOf(mia), '', 0])).exit).toBe(118138);
        const back = await call('TournamentEntryWithdraw', [u.mama, entryOf(mia), '', 0]);
        expect(back.exit).toBe(0);
        expect(Number(back['entry']?.[0]?.['FeeBack'])).toBe(1);
        expect((await one('SELECT `Status` FROM `Charges` WHERE `ChargeID` = ?', [miaCharge]))['Status']).toBe('cancelled');
        // the board: Tea herself and the four without an account; then a guest in the cup
        for (const m of ['tea', 'ivan', 'marko', 'petar', 'nika']) {
            const got = await enter(u.pres, ev.singles, member[m]);
            expect({ m, exit: got.exit, status: got['entry']?.[0]?.['Status'] }).toEqual({ m, exit: 0, status: 'entered' });
        }
        expect(await num("SELECT COUNT(*) FROM `TournamentEntries` WHERE `TournamentEventID` = ? AND `Status` = 'entered'", [ev.singles])).toBe(6);
        expect(await num("SELECT COUNT(*) FROM `Charges` c INNER JOIN `TournamentEntries` e ON e.`ChargeID` = c.`ChargeID` WHERE e.`TournamentEventID` = ? AND c.`Status` = 'open'", [ev.singles])).toBe(6);
    });

    it('A DOUBLES PARTNER CONFIRMS: the entry waits for the partner, only the partner answers, once; the yes makes it and both fees', async () => {
        expect((await enter(u.boris, ev.doubles, member.boris)).exit).toBe(118137);           // doubles needs a partner
        const pair = await enter(u.boris, ev.doubles, member.boris, member.tea);
        expect(pair.exit).toBe(0);
        expect(pair['entry']?.[0]).toMatchObject({ Status: 'partner', ChargeID: null });
        expect(alerted(pair)).toEqual([u.pres]);                                              // Tea is asked
        const entry = entryOf(pair);
        expect((await call('TournamentPartnerAnswer', [u.boris, entry, 1])).exit).toBe(118138);   // not the partner
        expect((await call('TournamentPartnerAnswer', [u.dino, entry, 1])).exit).toBe(118138);
        const yes = await call('TournamentPartnerAnswer', [u.pres, entry, 1]);
        expect(yes.exit).toBe(0);
        expect(yes['entry']?.[0]).toMatchObject({ Status: 'entered' });
        expect(Number(yes['entry']?.[0]?.['ChargeID'])).toBeGreaterThan(0);
        expect(Number(yes['entry']?.[0]?.['PartnerChargeID'])).toBeGreaterThan(0);
        expect(alerted(yes)).toEqual([u.boris]);
        expect((await call('TournamentPartnerAnswer', [u.pres, entry, 0])).exit).toBe(118139);   // once
        const mine = await call('TournamentsMine', [u.pres]);
        expect((mine['partner'] ?? []).length).toBe(0);
    });

    it('SEEDS: by hand at most half the field, 1..k; from the ladder its order (Ivan 1, Marko 2); THE DRAW ONLY ONCE THE ENTRIES CLOSE', async () => {
        const entries = await rows("SELECT `EntryID`, `MemberID` FROM `TournamentEntries` WHERE `TournamentEventID` = ? AND `Status` = 'entered' ORDER BY `EntryID`", [ev.singles]);
        const seeds = (k: number[]): string => JSON.stringify(k.map((s, i) => ({ e: entries[i]['EntryID'], s })));
        expect((await call('TournamentSeedsSet', [u.pres, ev.singles, seeds([1, 2, 3, 4]), 0, 0])).exit).toBe(118141);   // more than half
        expect((await call('TournamentSeedsSet', [u.pres, ev.singles, seeds([1, 3]), 0, 0])).exit).toBe(118141);         // not 1..k
        expect((await call('TournamentSeedsSet', [u.coach, ev.singles, seeds([1]), 0, 0])).exit).toBe(117002);
        const fromLadder = await call('TournamentSeedsSet', [u.pres, ev.singles, null, ladder, 2]);
        expect(fromLadder.exit).toBe(0);
        const seeded = await rows("SELECT `MemberID`, `Seed` FROM `TournamentEntries` WHERE `TournamentEventID` = ? AND `Seed` IS NOT NULL ORDER BY `Seed`", [ev.singles]);
        expect(seeded.map((r) => [r['MemberID'], r['Seed']])).toEqual([[member.ivan, 1], [member.marko, 2]]);
        expect((await draw(ev.singles)).exit).toBe(118142);                                   // the entries are open
        expect((await call('TournamentEventStatusSet', [u.pres, ev.singles, 'closed'])).exit).toBe(0);
        expect((await enter(u.boris, ev.singles, member.mia)).exit).toBe(118134);
    });

    it('THE TASK\'S DRAW: six entries, two seeds -> the seeds have the byes; again until the first result (the old one kept)', async () => {
        const first = await draw(ev.singles, 777);
        expect(first.exit).toBe(0);
        expect(first['draw']?.[0]).toMatchObject({ Version: 1, Matches: 7 });                // 4 + 2 + 1
        const again = await draw(ev.singles, 778);
        expect(again.exit).toBe(0);
        expect(again['draw']?.[0]).toMatchObject({ Version: 2 });
        expect(await num("SELECT COUNT(*) FROM `TournamentDraws` WHERE `TournamentEventID` = ? AND `Status` = 'replaced'", [ev.singles])).toBe(1);
        expect(await num('SELECT `RandomSeed` FROM `TournamentDraws` WHERE `TournamentEventID` = ? AND `Version` = 2', [ev.singles])).toBe(778);
        const ms = await matches(ev.singles);
        expect(ms).toHaveLength(7);
        const r1 = ms.filter((m) => Number(m['Round']) === 1);
        const byes = r1.filter((m) => m['Status'] === 'bye');
        expect(byes).toHaveLength(2);
        const byeTo = (await Promise.all(byes.map((m) => nameOf(m['WinnerEntryID'])))).sort();
        expect(byeTo).toEqual(['Ivan Forić', 'Marko Bekić']);
        // the byes are on already: each semi-final has its seed and waits for the other side
        const semis = ms.filter((m) => Number(m['Round']) === 2);
        expect(semis).toHaveLength(2);
        expect(semis.every((m) => m['Status'] === 'waiting' && (m['Entry1ID'] !== null) !== (m['Entry2ID'] !== null))).toBe(true);
        // a member sees the draw (the names), the seeds' lines: 1 at the top, 2 at the bottom
        const page = eventPage(Object.values(await rawEventGet(ev.singles, u.boris)));
        expect((page['matches'] as Row[]).length).toBe(7);
        expect(await nameOf(r1[0]['Entry1ID'])).toBe('Ivan Forić');
        expect(await nameOf(r1[3]['Entry2ID'])).toBe('Marko Bekić');
        expect(page['rounds']).toBe(3);
        // nobody withdraws after the draw (a walkover is entered instead)
        const borisEntry = await num("SELECT `EntryID` FROM `TournamentEntries` WHERE `TournamentEventID` = ? AND `MemberID` = ?", [ev.singles, member.boris]);
        expect((await call('TournamentEntryWithdraw', [u.boris, borisEntry, '', 0])).exit).toBe(118140);
        expect((await call('TournamentEntryWithdraw', [u.pres, borisEntry, 'Ozljeda', 1])).exit).toBe(118140);
    });

    it('THE ORDER OF PLAY: the first round on Teren 1 and 2 on Saturday at 9 holds them; a booking in the way offered, cancelled, set; an event or a block refused', async () => {
        const r1 = (await matches(ev.singles)).filter((m) => Number(m['Round']) === 1 && m['Status'] === 'ready');
        expect(r1).toHaveLength(2);
        const at9 = `${saturday} 09:00:00`;
        expect((await call('TournamentMatchSchedule', [u.coach, r1[0]['MatchID'], court.t1, at9, 0])).exit).toBe(117002);
        expect((await call('TournamentMatchSchedule', [u.pres, r1[0]['MatchID'], court.t1, `${saturday} 09:10:00`, 0])).exit).toBe(118149);   // off the grid
        expect((await call('TournamentMatchSchedule', [u.pres, r1[0]['MatchID'], court.t1, `${addDays(saturday, 2)} 09:00:00`, 0])).exit).toBe(118149);   // not a tournament day
        const set1 = await call('TournamentMatchSchedule', [u.pres, r1[0]['MatchID'], court.t1, at9, 0]);
        expect(set1.exit).toBe(0);
        expect(set1['match']?.[0]).toMatchObject({ Scheduled: 1, PlaceID: court.t1 });
        const block = Number(set1['match']?.[0]?.['BlockID']);
        expect(await one('SELECT `PlaceID`, `TournamentMatchID`, DATE_FORMAT(`StartLocal`, "%Y-%m-%d %H:%i") AS s, DATE_FORMAT(`EndLocal`, "%H:%i") AS e FROM `CourtBlocks` WHERE `BlockID` = ?', [block]))
            .toEqual({ PlaceID: court.t1, TournamentMatchID: Number(r1[0]['MatchID']), s: `${saturday} 09:00`, e: '10:30' });
        // the court is held: a member's booking then is refused, and the block is the tournament's to remove
        expect((await call('BookingCreate', [u.boris, club, court.t1, `${saturday} 09:00:00`, `${saturday} 10:00:00`, member.boris, '', '[]'])).exit).toBe(118060);
        expect((await call('CourtBlockRemove', [u.pres, block])).exit).toBe(118146);
        // Teren 2 is booked by Boris at 9: the match is not set, the booking is offered; cancelled (as the API does on the board's yes), then set
        const booked = await call('BookingCreate', [u.boris, club, court.t2, `${saturday} 09:00:00`, `${saturday} 10:00:00`, member.boris, '', '[]']);
        expect(booked.exit).toBe(0);
        const bookingID = Number(booked['booking']?.[0]?.['BookingID']);
        const offered = await call('TournamentMatchSchedule', [u.pres, r1[1]['MatchID'], court.t2, at9, 0]);
        expect(offered.exit).toBe(0);
        expect(offered['match']?.[0]).toMatchObject({ Scheduled: 0 });
        expect((offered['bookingClashes'] ?? []).map((b) => Number(b['BookingID']))).toEqual([bookingID]);
        expect(await num('SELECT COUNT(*) FROM `CourtBlocks` WHERE `TournamentMatchID` = ?', [r1[1]['MatchID']])).toBe(0);
        expect((await call('BookingCancel', [u.pres, bookingID, 'Teren je potreban za meč turnira kluba.', 1])).exit).toBe(0);
        const set2 = await call('TournamentMatchSchedule', [u.pres, r1[1]['MatchID'], court.t2, at9, 0]);
        expect(set2['match']?.[0]).toMatchObject({ Scheduled: 1, PlaceID: court.t2 });
        // the players' adults are told (Boris has an account; whoever else plays has none -- or is Tea, the president who set it)
        const sides = [...(await rows('SELECT e.`MemberID` FROM `TournamentEntries` e WHERE e.`EntryID` IN (?, ?, ?, ?)',
            [r1[0]['Entry1ID'], r1[0]['Entry2ID'], r1[1]['Entry1ID'], r1[1]['Entry2ID']]))].map((r) => Number(r['MemberID']));
        expect(sides).toContain(member.boris);
        expect([...alerted(set1), ...alerted(set2)]).toEqual([u.boris]);
        // a block of the board on Teren 3 refuses a match there (not offered: only members' bookings are)
        expect((await call('ClubCourtBlockAdd', [u.pres, club, court.t3, 'Održavanje', `${saturday} 08:00:00`, `${saturday} 12:00:00`, 0, null])).exit).toBe(0);
        const semi = (await matches(ev.singles)).find((m) => Number(m['Round']) === 2) ?? {};
        expect((await call('TournamentMatchSchedule', [u.pres, semi['MatchID'], court.t3, `${saturday} 11:00:00`, 0])).exit).toBe(118148);
        // "ne prije 11:00" with no court; then taken off and on again
        const later = await call('TournamentMatchSchedule', [u.pres, semi['MatchID'], 0, `${saturday} 11:00:00`, 1]);
        expect(later['match']?.[0]).toMatchObject({ Scheduled: 1, BlockID: null });
        // Boris's next match is on his list (and his Početna on the day)
        const mine = await call('TournamentsMine', [u.boris]);
        expect((mine['matches'] ?? []).some((m) => m['StartLocal'] === `${saturday} 09:00`)).toBe(true);
        const order = await call('TournamentGet', [u.boris, tour]);
        expect((order['schedule'] ?? []).map((m) => [m['Court'], m['StartLocal']]).slice(0, 2).sort()).toEqual([['Teren 1', `${saturday} 09:00`], ['Teren 2', `${saturday} 09:00`]]);
    });

    it('RESULTS FILL THE SEMI-FINALS: a side enters, the other confirms (or the hourly run after 48 hours, once); a referee\'s at once; no redraw any more', async () => {
        const r1 = (await matches(ev.singles)).filter((m) => Number(m['Round']) === 1 && m['Status'] === 'ready');
        let bm: Row = {};
        for (const m of r1) if ([await nameOf(m['Entry1ID']), await nameOf(m['Entry2ID'])].includes('Boris Lobić')) bm = m;
        expect(bm['MatchID']).toBeDefined();
        const other = r1.find((m) => m['MatchID'] !== bm['MatchID']) ?? {};
        const borisSide = (await nameOf(bm['Entry1ID'])) === 'Boris Lobić' ? 1 : 2;
        expect((await call('TournamentResultEnter', [u.dino, bm['MatchID'], 'sets', '[[6,4],[6,3]]', 0, 0])).exit).toBe(118147);
        expect((await call('TournamentResultEnter', [u.boris, other['MatchID'], 'sets', '[[6,4],[6,3]]', 0, 0])).exit).toBe(118147);   // not his match
        expect((await call('TournamentResultEnter', [u.boris, bm['MatchID'], 'sets', '[[6,4],[5,3]]', 0, 0])).exit).toBe(118119);       // not a tennis score
        // Boris wins 6:4 6:3, entered from side 1's view
        const sets = borisSide === 1 ? [[6, 4], [6, 3]] : [[4, 6], [3, 6]];
        const entered = await call('TournamentResultEnter', [u.boris, bm['MatchID'], 'sets', JSON.stringify(sets), 0, 0]);
        expect(entered.exit).toBe(0);
        expect(entered['result']?.[0]).toMatchObject({ Status: 'pending', WinnerSide: borisSide });
        expect((await call('TournamentResultEnter', [u.boris, bm['MatchID'], 'sets', JSON.stringify(sets), 0, 0])).exit).toBe(118151);   // one waits already
        expect((await call('TournamentResultConfirm', [u.boris, bm['MatchID']])).exit).toBe(118120);   // the side that entered it
        // the redraw is over: a result is in
        expect((await draw(ev.singles, 9)).exit).toBe(118142);
        // nobody answers: the hourly run confirms it after 48 hours, once
        const at = String((await one("SELECT DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL 49 HOUR, '%Y-%m-%d %H:%i:%s') AS t"))['t']);
        const early = await call('TournamentResultsRun', [String((await one("SELECT DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL 47 HOUR, '%Y-%m-%d %H:%i:%s') AS t"))['t'])]);
        expect(Number(early['summary']?.[0]?.['Confirmed'])).toBe(0);
        const run1 = await call('TournamentResultsRun', [at]);
        expect(Number(run1['summary']?.[0]?.['Confirmed'])).toBe(1);
        expect(alerted(run1)).toContain(u.boris);
        const run2 = await call('TournamentResultsRun', [at]);
        expect(Number(run2['summary']?.[0]?.['Confirmed'])).toBe(0);
        expect(await one('SELECT `Status`, `ConfirmedHow` FROM `MatchResults` WHERE `ResultID` = ?', [entered['result']?.[0]?.['ResultID']])).toEqual({ Status: 'confirmed', ConfirmedHow: 'timeout' });
        // the other first-round match: the coach from the court side, confirmed at once
        const ref = await referee(Number(other['MatchID']), [[7, 5], [6, 7], [10, 8]]);
        expect(ref.exit).toBe(0);
        expect(ref['result']?.[0]).toMatchObject({ Status: 'confirmed', WinnerSide: 1 });
        // THE SEMI-FINALS ARE FULL: each seed against a first-round winner, both ready
        const semis = (await matches(ev.singles)).filter((m) => Number(m['Round']) === 2);
        expect(semis.every((m) => m['Status'] === 'ready' && m['Entry1ID'] !== null && m['Entry2ID'] !== null)).toBe(true);
        const semiNames = (await Promise.all(semis.flatMap((m) => [nameOf(m['Entry1ID']), nameOf(m['Entry2ID'])])));
        expect(semiNames).toContain('Boris Lobić');
        expect(semiNames).toContain('Ivan Forić');
        expect(semiNames).toContain('Marko Bekić');
        // the semis and the final by the referee: the event finishes with its winner
        for (const s of semis) expect((await referee(Number(s['MatchID']), [[6, 2], [6, 2]])).exit).toBe(0);
        const fin = (await matches(ev.singles)).find((m) => Number(m['Round']) === 3) ?? {};
        expect(fin['Status']).toBe('ready');
        expect((await referee(Number(fin['MatchID']), [[2, 6], [6, 3], [10, 7]])).exit).toBe(0);
        const e = await one('SELECT `Status`, `WinnerEntryID` FROM `TournamentEvents` WHERE `TournamentEventID` = ?', [ev.singles]);
        expect(e['Status']).toBe('finished');
        expect(Number(e['WinnerEntryID'])).toBe(Number(fin['Entry1ID']));
        expect((await referee(Number(fin['MatchID']), [[6, 0], [6, 0]])).exit).toBe(118151);   // decided
    });

    it('A DISPUTED RESULT: nothing moves; a referee enters the right one (the old \'replaced\'); the round robin\'s table; the event finishes', async () => {
        for (const m of ['boris', 'tea', 'ivan']) expect((await enter(u.pres, ev.rr, member[m])).exit).toBe(0);
        expect((await call('TournamentEventStatusSet', [u.pres, ev.rr, 'closed'])).exit).toBe(0);
        expect((await draw(ev.rr, 5)).exit).toBe(0);
        const ms = await matches(ev.rr);
        expect(ms).toHaveLength(3);
        expect(ms.every((m) => m['Status'] === 'ready' && m['Stage'] === 'group')).toBe(true);
        const bt = (await Promise.all(ms.map(async (m) => [m, [await nameOf(m['Entry1ID']), await nameOf(m['Entry2ID'])].sort().join()] as const)))
            .find(([, n]) => n === 'Boris Lobić,Tea Tenisić')?.[0] ?? {};
        const teaSide = (await nameOf(bt['Entry1ID'])) === 'Tea Tenisić' ? 1 : 2;
        const borisWins = teaSide === 1 ? [[3, 6], [4, 6]] : [[6, 3], [6, 4]];
        expect((await call('TournamentResultEnter', [u.boris, bt['MatchID'], 'sets', JSON.stringify(borisWins), 0, 0])).exit).toBe(0);
        expect((await call('TournamentResultDispute', [u.pres, bt['MatchID'], 'x'])).exit).toBe(118121);
        const disputed = await call('TournamentResultDispute', [u.pres, bt['MatchID'], 'Bilo je 6:3 3:6 10:8 za mene.']);
        expect(disputed.exit).toBe(0);
        expect(alerted(disputed)).toEqual([]);                                                 // the board is Tea herself: nobody else to tell
        expect(await num("SELECT COUNT(*) FROM `TournamentMatches` WHERE `MatchID` = ? AND `Status` = 'ready'", [bt['MatchID']])).toBe(1);
        // the hourly run leaves a disputed result alone
        const at = String((await one("SELECT DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL 72 HOUR, '%Y-%m-%d %H:%i:%s') AS t"))['t']);
        expect(Number((await call('TournamentResultsRun', [at]))['summary']?.[0]?.['Confirmed'])).toBe(0);
        // the coach enters the right one: Tea won in a super tie-break
        const right = teaSide === 1 ? [[6, 3], [3, 6], [10, 8]] : [[3, 6], [6, 3], [8, 10]];
        const fixed = await referee(Number(bt['MatchID']), right);
        expect(fixed.exit).toBe(0);
        expect(await num("SELECT COUNT(*) FROM `MatchResults` WHERE `Context` = 'tournament' AND `RefID` = ? AND `Status` = 'replaced'", [bt['MatchID']])).toBe(1);
        // the other two by the referee: Ivan beats Boris 6:0 6:0, Tea beats Ivan 6:4 6:4
        for (const m of ms.filter((x) => x['MatchID'] !== bt['MatchID'])) {
            const n1 = await nameOf(m['Entry1ID']);
            const n2 = await nameOf(m['Entry2ID']);
            const winner = [n1, n2].includes('Boris Lobić') ? 'Ivan Forić' : 'Tea Tenisić';
            const score = winner === 'Ivan Forić' ? [[6, 0], [6, 0]] : [[6, 4], [6, 4]];
            expect((await referee(Number(m['MatchID']), n1 === winner ? score : score.map(([a, b]) => [b, a]))).exit).toBe(0);
        }
        expect((await one('SELECT `Status` FROM `TournamentEvents` WHERE `TournamentEventID` = ?', [ev.rr]))['Status']).toBe('finished');
        // the table by wins: Tea 2, Ivan 1 (he beat Boris), Boris 0
        const page = eventPage(Object.values(await rawEventGet(ev.rr, u.boris)));
        const table = (page['tables'] as { rows: { Name: string; wins: number; setsWon: number; setsLost: number }[] }[])[0].rows;
        expect(table.map((r) => [r.Name, r.wins])).toEqual([['Tea Tenisić', 2], ['Ivan Forić', 1], ['Boris Lobić', 0]]);
        expect(table[0]).toMatchObject({ setsWon: 4, setsLost: 1 });
    });

    it('GROUPS INTO A KNOCKOUT: two groups of three, the knockout only once every group match is played, once; A1 meets B2', async () => {
        for (let i = 1; i <= 6; i++) expect((await enter(u.pres, ev.groups, 0, 0, `Gost ${String(i)}`)).exit).toBe(0);
        expect((await call('TournamentEventStatusSet', [u.pres, ev.groups, 'closed'])).exit).toBe(0);
        expect((await draw(ev.groups, 31)).exit).toBe(0);
        const ms = await matches(ev.groups);
        expect(ms).toHaveLength(6);
        expect((await knockout(ev.groups)).exit).toBe(118145);
        // the first entry of each pair wins (side 1)
        for (const m of ms) expect((await referee(Number(m['MatchID']), [[6, 1], [6, 1]])).exit).toBe(0);
        const ko = await knockout(ev.groups);
        expect(ko.exit).toBe(0);
        expect((await knockout(ev.groups)).exit).toBe(118142);
        const kms = (await matches(ev.groups)).filter((m) => m['Stage'] === 'knockout');
        expect(kms).toHaveLength(3);                                                          // 2 semis + the final
        const r1 = kms.filter((m) => Number(m['Round']) === 1);
        expect(r1.map((m) => [m['Label1'], m['Label2']])).toEqual([['A1', 'B2'], ['A2', 'B1']]);
        expect(r1.every((m) => m['Status'] === 'ready')).toBe(true);
        expect(await num('SELECT `Size` FROM `TournamentDraws` WHERE `TournamentEventID` = ? AND `Status` = ?', [ev.groups, 'current'])).toBe(4);
    });

    it('SEEDS AND BYES FOR EVERY FIELD SIZE 2-64 THROUGH THE PROC: the draw accepted, the byes on, the bracket linked; round robin 3-8; groups', async () => {
        const t = Number((await call('TournamentSave', [u.pres, club, 0, section, 'Probni ždrijebovi', saturday, addDays(saturday, 1), 60, '', 'draft']))['tournament']?.[0]?.['TournamentID']);
        expect(t).toBeGreaterThan(0);
        for (let n = 2; n <= 64; n++) {
            const e = await newEvent(t, `Ždrijeb ${String(n)}`);
            const k = Math.floor(n / 2);
            await guests(e, t, n, k);
            expect((await call('TournamentEventStatusSet', [u.pres, e, 'closed'])).exit).toBe(0);
            const got = await draw(e, 1000 + n);
            expect({ n, exit: got.exit }).toEqual({ n, exit: 0 });
            const size = nextPow2(n);
            const ms = await matches(e);
            expect({ n, matches: ms.length }).toEqual({ n, matches: size - 1 });
            const byes = ms.filter((m) => m['Status'] === 'bye');
            expect({ n, byes: byes.length }).toEqual({ n, byes: size - n });
            // the byes face the top seeds: seeds 1..min(byes, k), the rest unseeded
            const byeSeeds = (await Promise.all(byes.map((m) => one('SELECT `Seed` FROM `TournamentEntries` WHERE `EntryID` = ?', [m['WinnerEntryID']]))))
                .map((r) => Number(r['Seed'] ?? 0)).sort((a, b) => a - b);
            const seededByes = Math.min(size - n, k);
            expect({ n, byeSeeds }).toEqual({ n, byeSeeds: [...Array.from({ length: size - n - seededByes }, () => 0), ...Array.from({ length: seededByes }, (_, i) => i + 1)] });
            // every match but the final goes on to one of the next round, as side 1 or 2; every winner of a bye is in its next match
            const R = roundsOf(size);
            for (const m of ms) {
                if (Number(m['Round']) === R) { expect(m['NextMatchID']).toBeNull(); continue; }
                const next = ms.find((x) => x['MatchID'] === m['NextMatchID']) ?? {};
                expect({ n, round: Number(next['Round']) }).toEqual({ n, round: Number(m['Round']) + 1 });
                if (m['Status'] === 'bye') expect(next[`Entry${String(m['NextSide'])}ID`]).toBe(m['WinnerEntryID']);
            }
        }
        for (let n = 3; n <= 8; n++) {
            const e = await newEvent(t, `Krug ${String(n)}`, { format: 'roundrobin', max: 8 });
            await guests(e, t, n, 0);
            expect((await call('TournamentEventStatusSet', [u.pres, e, 'closed'])).exit).toBe(0);
            expect({ n, exit: (await draw(e, n)).exit }).toEqual({ n, exit: 0 });
            expect({ n, matches: (await matches(e)).length }).toEqual({ n, matches: (n * (n - 1)) / 2 });
        }
        for (const [gc, n] of [[2, 7], [3, 12], [4, 16], [8, 24]] as const) {
            const e = await newEvent(t, `Skupine ${String(gc)}`, { format: 'groups_knockout', max: n, gc, adv: 2 });
            await guests(e, t, n, gc);
            expect((await call('TournamentEventStatusSet', [u.pres, e, 'closed'])).exit).toBe(0);
            expect({ gc, n, exit: (await draw(e, gc)).exit }).toEqual({ gc, n, exit: 0 });
            const per = (await rows("SELECT `GroupNo`, COUNT(*) AS c FROM `TournamentMatches` WHERE `TournamentEventID` = ? GROUP BY `GroupNo`", [e])).length;
            expect(per).toBe(gc);
        }
        // a draw that is not the entries' is refused (118143); a field that does not fit the format (118144)
        const e = await newEvent(t, 'Loš ždrijeb');
        await guests(e, t, 5, 0);
        expect((await call('TournamentEventStatusSet', [u.pres, e, 'closed'])).exit).toBe(0);
        expect((await call('TournamentDrawSave', [u.pres, e, 'main', 1, 8, '[]', null, '[]'])).exit).toBe(118143);
        const small = await newEvent(t, 'Premalo', { format: 'roundrobin', max: 8 });
        await guests(small, t, 2, 0);
        expect((await call('TournamentEventStatusSet', [u.pres, small, 'closed'])).exit).toBe(0);
        expect((await draw(small, 1)).exit).toBe(118144);
    }, 240000);

    it('CANCELLED: the fees back and the courts free; AN ERASED PLAYER is "Bivši korisnik" on the draw; the export has his entries', async () => {
        // the doubles event cancelled: both charges of the pair cancelled
        const pair = await one('SELECT `ChargeID`, `PartnerChargeID` FROM `TournamentEntries` WHERE `TournamentEventID` = ? AND `Status` = ?', [ev.doubles, 'entered']);
        const cancel = await call('TournamentEventStatusSet', [u.pres, ev.doubles, 'cancelled']);
        expect(cancel.exit).toBe(0);
        expect(alerted(cancel)).toContain(u.boris);
        for (const c of [pair['ChargeID'], pair['PartnerChargeID']]) expect((await one('SELECT `Status` FROM `Charges` WHERE `ChargeID` = ?', [c]))['Status']).toBe('cancelled');
        expect((await call('TournamentEventStatusSet', [u.pres, ev.doubles, 'open'])).exit).toBe(118131);
        // the export of Boris: his entries and matches
        const exp = await call('UserDataExportGet', [u.boris, 0]);
        expect((exp['tournamentEntriesOfYou'] ?? []).length).toBeGreaterThanOrEqual(3);
        expect((exp['tournamentMatchesOfYou'] ?? []).length).toBeGreaterThanOrEqual(2);
        expect((exp['tournamentResultsByYou'] ?? []).length).toBeGreaterThanOrEqual(1);
        // erased: his entries "Bivši korisnik" without the member record, the matches and results stay
        await conn.query("INSERT INTO `DataDeletionRequests` (`UserID`, `Reason`, `Source`, `ExportedAt`) VALUES (?, 'tournaments.db.spec', 'console', NOW())", [u.boris]);
        const erased = await call('AdminUserErase', [u.admin, u.boris, email[u.boris], 0, 1]);
        expect(erased.exit).toBe(0);
        expect(await num("SELECT COUNT(*) FROM `TournamentEntries` WHERE `Name` LIKE '%Lobić%' OR `PartnerName` LIKE '%Lobić%' OR `EnteredByName` LIKE '%Lobić%'")).toBe(0);
        expect(await num("SELECT COUNT(*) FROM `TournamentEntries` WHERE `Name` = 'Bivši korisnik' AND `MemberID` IS NULL")).toBeGreaterThanOrEqual(3);
        expect(await num('SELECT COUNT(*) FROM `TournamentEntries` WHERE `EnteredByUserID` = ?', [u.boris])).toBe(0);
        expect(await num("SELECT COUNT(*) FROM `MatchResults` WHERE `Context` = 'tournament' AND `EnteredByUserID` = ?", [u.boris])).toBe(0);
        expect(await num("SELECT COUNT(*) FROM `TournamentEvents` WHERE `TournamentEventID` = ? AND `Status` = 'finished'", [ev.singles])).toBe(1);
    });
});
