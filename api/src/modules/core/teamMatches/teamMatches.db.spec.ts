import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { addDays } from '../ladder/ladderRules';
import { TEAM_MATCH_SPORTS, PLAIN_LIST, code, CODES, scoreOf, seasonTable, type StoredTap, type TapKind } from './teamMatchRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * TASK 79 ON THE REAL DATABASE (PLAN §4.24): a team's match on the demo's NK Primjer -- the U11 (trener1 its coach, tajnik@ the
 * secretary, Luka Horvat with his mother mama.horvat@, his father and his grandmother baka.horvat@ a helper; Ema Kovač; Noa Blažević
 * whose certificate EXPIRED; Leon Božić), dino.maric@ of the U13 (not of this match), TK Primjer (tennis: no team matches).
 *
 *   npx jest teamMatches.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 *
 *  1. WHO: the staff and the families of the list see the match, an outsider and another team's family not; a racket club's match is
 *     not a team match (118192); only the coach or the board picks (118193)
 *  2. THE SQUAD: only "Dolazim" (118194), the expired certificate blocks (118195, named, the look LOGGED 'squad'), the size
 *  3. THE CALL: Luka's three adults told once with the meet time (match_called), nobody twice (118209), a player taken off told; a
 *     change of the event tells everyone called (EventNotify)
 *  4. THE LINEUP: not complete is refused once the players see it (118201); the families see it only then
 *  5. THE MATCH: not before its day (118203); a batch sent twice changes nothing; ONE SCORER (118202) until taken over; an undo; the
 *     score from the taps; `end` finishes it and the result is told ONCE; a result by hand wins until cleared
 *  6. THE SCORE'S TWIN: TeamMatchScoreFill = scoreOf on random taps of every sport
 *  7. A YOUNG PLAYER'S GOALS hidden from other families; the report names only with the consent; the coach's season
 *  8. THE FIXTURES' CSV: checked, made, the duplicates skipped; THE AGE LIMIT only stricter, the board's
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

describeWithMysql('a team\'s matches, on the real database (task 79)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let club = 0;
    let u11 = 0;
    let today = '';
    let ev = 0;
    let evTomorrow = 0;
    const u: Record<string, number> = {};  // coach2 (trener2) coaches the U11 too in the demo
    const m: Record<string, number> = {};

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
    const userOf = (e: string): Promise<number> => num('SELECT `UserID` FROM `Users` WHERE `Email` = ?', [e]);
    const memberNamed = (full: string): Promise<number> => num("SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = ? AND CONCAT(`Name`, ' ', `Surname`) = ?", [club, full]);
    const alerted = (got: Sets): number[] => [...new Set((got['alerts'] ?? []).map((r) => Number(r['UserID'])))].sort((a, b) => a - b);
    const answer = (event: number, day: string, member: number, a: 'yes' | 'no'): Promise<unknown> =>
        conn.query("INSERT INTO `EventReplies` (`EventID`, `OccurDate`, `MemberID`, `Answer`, `ByLevel`) VALUES (?, ?, ?, ?, 'staff') ON DUPLICATE KEY UPDATE `Answer` = VALUES(`Answer`)", [event, day, member, a]);
    let seq = 0;
    const tapOf = (t: Row): Row => ({ ClientID: `t-${String(++seq).padStart(8, '0')}`, Side: 'us', Period: 1, Points: 1, ...t });
    const taps = (by: number, list: Row[], takeOver = 0, event = ev): Promise<Sets> => call('TeamMatchEventsSave', [by, event, today, takeOver, JSON.stringify(list)]);
    const newMatchEvent = async (start: string, end: string): Promise<number> => {
        await conn.query("INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `PlaceText`, `StartLocal`, `EndLocal`, `MeetMinutes`, `RsvpOn`, `Opponent`, `CreatedByUserID`) VALUES (?, 'match', 'Utakmica U11 – NK Gost', 'Glavni teren', ?, ?, 45, 1, 'NK Gost', ?)", [club, start, end, u.coach]);
        const id = await num('SELECT LAST_INSERT_ID()');
        await conn.query('INSERT INTO `EventGroups` (`EventID`, `GroupID`) VALUES (?, ?)', [id, u11]);
        return id;
    };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4' });
        club = await num("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer'");
        u11 = await num("SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1 WHERE g.`ClubID` = ? AND g.`Name` = 'U11'", [club]);
        today = String((await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'), '%Y-%m-%d') AS d"))['d']);
        for (const [k, e] of Object.entries({ coach: 'trener1@naterenu.test', coach2: 'trener2@naterenu.test', sec: 'tajnik@naterenu.test', pres: 'predsjednik@naterenu.test',
            treas: 'blagajnik@naterenu.test', mama: 'mama.horvat@naterenu.test', tata: 'tata.horvat@naterenu.test', baka: 'baka.horvat@naterenu.test',
            kovac: 'mama.kovac@naterenu.test', dino: 'dino.maric@naterenu.test', tk: 'predsjednik.tk@naterenu.test' })) u[k] = await userOf(e);
        for (const n of ['Luka Horvat', 'Ema Kovač', 'Noa Blažević', 'Leon Božić']) m[n.split(' ')[0].toLowerCase()] = await memberNamed(n);
        if (!club || !u11 || Object.values(u).some((x) => !x) || Object.values(m).some((x) => !x)) throw new Error('the demo needs NK Primjer\'s U11, its people and TK Primjer');
        ev = await newMatchEvent(`${today} 00:05:00`, `${today} 01:35:00`);
        evTomorrow = await newMatchEvent(`${addDays(today, 1)} 10:00:00`, `${addDays(today, 1)} 11:30:00`);
        for (const e of [ev, evTomorrow]) {
            const d = e === ev ? today : addDays(today, 1);
            await answer(e, d, m.luka, 'yes'); await answer(e, d, m.leon, 'yes'); await answer(e, d, m.noa, 'yes'); await answer(e, d, m.ema, 'no');
        }
    }, 600_000);

    afterAll(async () => {
        await conn?.end();
        await mysqlServer?.stop();
    });

    it('1. who sees it, who picks: the staff and the list\'s families; not an outsider; not a racket club\'s match', async () => {
        const coach = await call('TeamMatchGet', [u.coach, ev, today, 0]);
        expect(coach.exit).toBe(0);
        expect(coach['my']?.[0]).toMatchObject({ Staff: 1, Picker: 1, Scorer: 1 });
        expect(coach['match']?.[0]).toMatchObject({ TeamMatchID: 0, SportCode: 'nogomet', Periods: 2, PeriodMinutes: 45, Status: 'planned', DayCome: 1 });
        expect((coach['candidates'] ?? []).map((r) => Number(r['MemberID']))).toEqual(expect.arrayContaining([m.luka, m.ema, m.noa, m.leon]));
        const mama = await call('TeamMatchGet', [u.mama, ev, today, 0]);
        expect(mama.exit).toBe(0);
        expect(mama['my']?.[0]).toMatchObject({ Staff: 0, Picker: 0, Scorer: 0 });
        expect(mama['candidates'] ?? []).toEqual([]);
        expect((await call('TeamMatchGet', [u.baka, ev, today, 0])).exit).toBe(0);
        expect((await call('TeamMatchGet', [u.dino, ev, today, 0])).exit).toBe(code(CODES.none));
        expect((await call('TeamMatchGet', [u.tk, ev, today, 0])).exit).toBe(code(CODES.none));
        expect((await call('TeamMatchGet', [u.coach, ev, addDays(today, 3), 0])).exit).toBe(117707);
        // the treasurer has a role (sees it) but does not pick
        expect((await call('TeamMatchGet', [u.treas, ev, today, 0]))['my']?.[0]).toMatchObject({ Staff: 1, Picker: 0, Scorer: 0 });
        expect((await call('TeamMatchSquadSet', [u.treas, ev, today, JSON.stringify([m.luka]), ''])).exit).toBe(code(CODES.notPicker));
        // a racket club's match: no team match
        const tkClub = await num("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer'");
        const tkGroup = await num('SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = ? AND `Active` = 1 ORDER BY `GroupID` LIMIT 1', [tkClub]);
        await conn.query("INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `StartLocal`, `EndLocal`, `Opponent`) VALUES (?, 'match', 'Meč', ?, ?, 'TK Gost')", [tkClub, `${today} 09:00:00`, `${today} 10:00:00`]);
        const tkEvent = await num('SELECT LAST_INSERT_ID()');
        await conn.query('INSERT INTO `EventGroups` (`EventID`, `GroupID`) VALUES (?, ?)', [tkEvent, tkGroup]);
        expect((await call('TeamMatchGet', [u.tk, tkEvent, today, 0])).exit).toBe(code(CODES.notMatch));
    });

    it('2. the squad: "Dolazim" only, the expired certificate blocks (named, logged), the size', async () => {
        const notYes = await call('TeamMatchSquadSet', [u.coach, ev, today, JSON.stringify([m.luka, m.ema]), 'sess-1']);
        expect(notYes.exit).toBe(code(CODES.notYes));
        expect((notYes['refused'] ?? []).map((r) => Number(r['MemberID']))).toEqual([m.ema]);
        const before = await num("SELECT COUNT(*) FROM `SensitiveAccessLog` WHERE `Context` = 'squad' AND `EventID` = ?", [ev]);
        const blocked = await call('TeamMatchSquadSet', [u.coach, ev, today, JSON.stringify([m.luka, m.noa, m.leon]), 'sess-1']);
        expect(blocked.exit).toBe(code(CODES.medical));
        expect((blocked['blocked'] ?? []).map((r) => Number(r['MemberID']))).toContain(m.noa);
        expect(await num("SELECT COUNT(*) FROM `SensitiveAccessLog` WHERE `Context` = 'squad' AND `EventID` = ?", [ev])).toBe(before + 1);
        // Leon's certificate: whatever the demo gave him, valid for this run (the block is Noa's)
        await conn.query("INSERT INTO `MedicalChecks` (`ClubID`, `MemberID`, `ExamDate`, `FitUntil`, `EnteredBy`, `EnteredByUserID`, `EnteredByName`) VALUES (?, ?, ?, ?, 'staff', ?, 'Test')",
            [club, m.leon, today, addDays(today, 300), u.sec]).catch(() => undefined);
        const ok = await call('TeamMatchSquadSet', [u.coach, ev, today, JSON.stringify([m.luka, m.leon]), 'sess-1']);
        expect(ok.exit).toBe(0);
        expect(ok['squad']?.[0]).toMatchObject({ Called: 2, Removed: 0, Waiting: 2 });
        expect(await num('SELECT COUNT(*) FROM `TeamMatches` WHERE `EventID` = ?', [ev])).toBe(1);
        // the families do not see the squad before the call
        expect((await call('TeamMatchGet', [u.mama, ev, today, 0]))['players'] ?? []).toEqual([]);
    });

    it('3. the call: Luka\'s adults once, with the meet time; nobody twice; a player taken off told; a change tells the called', async () => {
        const sent = await call('TeamMatchCallSend', [u.coach, ev, today]);
        expect(sent.exit).toBe(0);
        expect(alerted(sent)).toEqual(expect.arrayContaining([u.mama, u.tata, u.baka]));
        const lukas = (sent['alerts'] ?? []).find((a) => Number(a['UserID']) === u.mama);
        expect(String(lukas?.['Message'])).toMatch(/^Poziv na utakmicu: Luka Horvat, Utakmica U11 – NK Gost, \S+ \d+\.\d+\. 00:05, okupljanje 23:20$/);
        expect(lukas?.['Type']).toBe('match_called');
        expect((await call('TeamMatchCallSend', [u.coach, ev, today])).exit).toBe(code(CODES.nobodyToCall));
        const mama = await call('TeamMatchGet', [u.mama, ev, today, 0]);
        expect((mama['players'] ?? []).map((r) => Number(r['MemberID'])).sort()).toEqual([m.luka, m.leon].sort());
        expect((mama['players'] ?? []).every((r) => r['Position'] === '' && r['ShirtNo'] === null)).toBe(true);
        // Leon off, then the call tells his adults
        expect((await call('TeamMatchSquadSet', [u.coach, ev, today, JSON.stringify([m.luka]), 'sess-1'])).exit).toBe(0);
        const off = await call('TeamMatchCallSend', [u.coach, ev, today]);
        expect(off.exit).toBe(0);
        expect((off['sent'] ?? [])[0]).toMatchObject({ Called: 0, Removed: 1 });
        expect((off['alerts'] ?? []).every((a) => String(a['Message']).includes('nije u sastavu'))).toBe(true);
        expect((await call('TeamMatchSquadSet', [u.coach, ev, today, JSON.stringify([m.luka, m.leon]), 'sess-1'])).exit).toBe(0);
        expect((await call('TeamMatchCallSend', [u.coach, ev, today])).exit).toBe(0);
        // the tomorrow match: Luka called, then a change of the event tells his adults (and the coaches)
        expect((await call('TeamMatchSquadSet', [u.coach, evTomorrow, addDays(today, 1), JSON.stringify([m.luka]), 'sess-1'])).exit).toBe(0);
        await conn.query('DELETE FROM `EventReplies` WHERE `EventID` = ? AND `MemberID` = ?', [evTomorrow, m.luka]);
        const changed = await call('EventNotify', [evTomorrow, addDays(today, 1), addDays(today, 1), addDays(today, 1), u.coach, 'changed', 0, '']);
        expect(alerted(changed)).toEqual(expect.arrayContaining([u.mama, u.tata, u.baka]));
    });

    it('4. the lineup: positions and numbers by sport, complete before the players see it', async () => {
        const lines = [{ MemberID: m.luka, Starter: 1, Position: 'FW', ShirtNo: 9, Captain: 1 }, { MemberID: m.leon, Starter: 1, Position: 'GK', ShirtNo: 1 }];
        expect((await call('TeamMatchLineupSet', [u.coach, ev, today, JSON.stringify(lines), 'now'])).exit).toBe(code(CODES.incomplete));
        expect((await call('TeamMatchLineupSet', [u.coach, ev, today, JSON.stringify([{ ...lines[0], Position: 'PG' }]), 'manual'])).exit).toBe(code(CODES.position));
        expect((await call('TeamMatchLineupSet', [u.coach, ev, today, JSON.stringify([lines[0], { ...lines[1], ShirtNo: 9 }]), 'manual'])).exit).toBe(code(CODES.number));
        expect((await call('TeamMatchLineupSet', [u.coach, ev, today, JSON.stringify([...lines, { MemberID: m.ema, Starter: 0 }]), 'manual'])).exit).toBe(code(CODES.notInSquad));
        const ok = await call('TeamMatchLineupSet', [u.coach, ev, today, JSON.stringify(lines), 'manual']);
        expect(ok.exit).toBe(0);
        expect((await call('TeamMatchGet', [u.mama, ev, today, 0]))['match']?.[0]?.['LineupVisible']).toBe(0);
        // a youth 7-a-side would need 5: the plain rule for this test -- 2 starters is not complete, so the coach plays 5 with guests from the list
        await conn.query('UPDATE `TeamMatches` SET `LineupShow` = \'now\' WHERE `EventID` = ?', [ev]);
        const shown = await call('TeamMatchGet', [u.mama, ev, today, 0]);
        expect(shown['match']?.[0]?.['LineupVisible']).toBe(1);
        expect((shown['players'] ?? []).find((r) => Number(r['MemberID']) === m.luka)).toMatchObject({ Position: 'FW', ShirtNo: 9, Starter: 1, Captain: 1, Mine: 1 });
    });

    it('5. the match: not before its day; the same batch twice; one scorer; an undo; the end told once; a result by hand', async () => {
        expect((await call('TeamMatchEventsSave', [u.coach, evTomorrow, addDays(today, 1), 0, JSON.stringify([tapOf({ Kind: 'period_start' })])])).exit).toBe(code(CODES.notYet));
        const batch = [tapOf({ Kind: 'period_start', TappedAt: null }), tapOf({ Kind: 'goal', MemberID: m.luka, Minute: 7 }), tapOf({ Kind: 'goal', Side: 'them', Minute: 9 }),
            tapOf({ Kind: 'yellow', MemberID: m.leon, Minute: 20 }), tapOf({ Kind: 'yellow', Minute: 21 }), tapOf({ Kind: 'sub', MemberID: m.luka, InMemberID: m.luka, Minute: 30 })];
        const first = await taps(u.coach, batch);
        expect(first.exit).toBe(0);
        expect((first['results'] ?? []).map((r) => [r['Result'], Number(r['Code'])])).toEqual([['new', 0], ['new', 0], ['new', 0], ['new', 0], ['refused', code(CODES.notInSquad)], ['refused', code(CODES.sub)]]);
        expect(first['match']?.[0]).toMatchObject({ Status: 'live', OurScore: 1, TheirScore: 1, IsScorer: 1 });
        const again = await taps(u.coach, batch.slice(0, 4));
        expect((again['results'] ?? []).map((r) => r['Result'])).toEqual(['same', 'same', 'same', 'same']);
        expect(await num('SELECT COUNT(*) FROM `TeamMatchEvents` x INNER JOIN `TeamMatches` tm ON tm.`TeamMatchID` = x.`TeamMatchID` WHERE tm.`EventID` = ?', [ev])).toBe(4);
        // the secretary taps too: refused until they take over; a tap the coach made before that still counts
        const before = new Date(Date.now() - 1000).toISOString().replace('T', ' ').replace('Z', '');
        expect(((await taps(u.sec, [tapOf({ Kind: 'goal', MemberID: m.leon })]))['results'] ?? [])[0]?.['Code']).toBe(code(CODES.otherScorer));
        expect(((await taps(u.sec, [tapOf({ Kind: 'goal', MemberID: m.leon, Minute: 33 })], 1))['results'] ?? [])[0]?.['Result']).toBe('new');
        expect(((await taps(u.coach, [tapOf({ Kind: 'goal', Side: 'them', TappedAt: before })]))['results'] ?? [])[0]?.['Result']).toBe('new');
        expect(((await taps(u.coach, [tapOf({ Kind: 'goal', Side: 'them' })]))['results'] ?? [])[0]?.['Code']).toBe(code(CODES.otherScorer));
        // the secretary undoes the other side's late goal; an undo of nothing is refused
        const late = String((await one("SELECT x.`ClientID` FROM `TeamMatchEvents` x INNER JOIN `TeamMatches` tm ON tm.`TeamMatchID` = x.`TeamMatchID` WHERE tm.`EventID` = ? AND x.`Side` = 'them' ORDER BY x.`TeamMatchEventID` DESC LIMIT 1", [ev]))['ClientID']);
        const undo = await taps(u.sec, [tapOf({ Kind: 'undo', UndoesClientID: late }), tapOf({ Kind: 'undo', UndoesClientID: late })]);
        expect((undo['results'] ?? []).map((r) => Number(r['Code']))).toEqual([0, code(CODES.undo)]);
        expect(undo['match']?.[0]).toMatchObject({ OurScore: 2, TheirScore: 1 });
        // the end: finished, the result told once to Luka's and Leon's adults
        const end = await taps(u.sec, [tapOf({ Kind: 'period_end', Period: 2 }), tapOf({ Kind: 'end' })]);
        expect(end['match']?.[0]).toMatchObject({ Status: 'finished', OurScore: 2, TheirScore: 1 });
        expect(alerted(end)).toEqual(expect.arrayContaining([u.mama, u.tata, u.baka]));
        expect(String((end['alerts'] ?? [])[0]?.['Message'])).toBe('Rezultat: NK Primjer U11 – NK Gost 2:1');
        expect(alerted(await taps(u.sec, [tapOf({ Kind: 'yellow', MemberID: m.leon, Period: 2, Minute: 80 })]))).toEqual([]);
        expect((await call('TeamMatchSquadSet', [u.coach, ev, today, JSON.stringify([m.luka]), ''])).exit).toBe(code(CODES.finished));
        // a result by hand wins until cleared
        const hand = await call('TeamMatchResultSet', [u.coach, ev, today, 3, 1, '', 0]);
        expect(hand['match']?.[0]).toMatchObject({ OurScore: 3, TheirScore: 1, ScoreSource: 'hand', Status: 'finished' });
        expect((await taps(u.sec, [tapOf({ Kind: 'goal', MemberID: m.luka, Period: 2, Minute: 85 })]))['match']?.[0]).toMatchObject({ OurScore: 3 });
        const cleared = await call('TeamMatchResultSet', [u.coach, ev, today, null, null, '', 1]);
        expect(cleared['match']?.[0]).toMatchObject({ OurScore: 3, TheirScore: 1, ScoreSource: 'live', Status: 'finished' });
        expect((await call('TeamMatchResultSet', [u.mama, ev, today, 1, 0, '', 0])).exit).toBe(code(CODES.notPicker));
    });

    it('6. the score\'s twin: TeamMatchScoreFill = scoreOf on random taps of every sport', async () => {
        const id = await num('SELECT `TeamMatchID` FROM `TeamMatches` WHERE `EventID` = ?', [evTomorrow]);
        let rnd = 79;
        const next = (n: number): number => { rnd = (rnd * 1103515245 + 12345) % 2147483648; return rnd % n; };
        for (const sport of [...TEAM_MATCH_SPORTS, PLAIN_LIST]) {
            for (let run = 0; run < 6; run++) {
                await conn.query('DELETE FROM `TeamMatchEvents` WHERE `TeamMatchID` = ?', [id]);
                await conn.query('UPDATE `TeamMatches` SET `SportCode` = ? WHERE `TeamMatchID` = ?', [sport.code, id]);
                const list: StoredTap[] = [];
                const count = 5 + next(40);
                for (let i = 0; i < count; i++) {
                    const kinds: (TapKind | 'period_end')[] = [...sport.taps, 'period_end'];
                    const kind = kinds[next(kinds.length)];
                    const side = (kind === 'goal' || kind === 'point') && next(2) === 1 ? 'them' : 'us';
                    list.push({ ClientID: `r-${String(i)}`, Kind: kind, Side: side, Period: 1 + next(3), Points: kind === 'goal' && sport.score === 'points' ? 1 + next(3) : 1, Undone: next(7) === 0 ? 1 : 0 });
                }
                for (const t of list) {
                    await conn.query("INSERT INTO `TeamMatchEvents` (`TeamMatchID`, `ClientID`, `Kind`, `Side`, `Period`, `Points`, `Undone`, `TappedAt`, `ByName`) VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3), 'x')",
                        [id, t.ClientID, t.Kind, t.Side, t.Period, t.Points, t.Undone]);
                }
                await conn.query('CALL `TeamMatchScoreFill`(?, @o, @t, @x)', [id]);
                const got = await one('SELECT @o AS o, @t AS t, @x AS x');
                const want = scoreOf(sport, list);
                expect({ sport: sport.code, run, our: Number(got['o']), their: Number(got['t']), text: String(got['x'] ?? '') }).toEqual({ sport: sport.code, run, ...want });
            }
        }
        await conn.query("UPDATE `TeamMatches` SET `SportCode` = 'nogomet' WHERE `TeamMatchID` = ?", [id]);
        await conn.query('DELETE FROM `TeamMatchEvents` WHERE `TeamMatchID` = ?', [id]);
    });

    it('7. a young player\'s goals hidden from other families; the report by consent; the coach\'s season', async () => {
        // Luka (2016, U11) is under 12: Ema Kovač's mother (on the list, not of the squad) does not see who scored; Luka's mother does
        const kovac = await call('TeamMatchGet', [u.kovac, ev, today, 0]);
        expect(kovac.exit).toBe(0);
        const kGoals = (kovac['events'] ?? []).filter((x) => x['Kind'] === 'goal' && x['Side'] === 'us');
        expect(kGoals.length).toBeGreaterThan(0);
        expect(kGoals.every((x) => x['MemberID'] === null && Number(x['Hidden']) === 1)).toBe(true);
        const mama = await call('TeamMatchGet', [u.mama, ev, today, 0]);
        expect((mama['events'] ?? []).some((x) => Number(x['MemberID']) === m.luka && x['Kind'] === 'goal')).toBe(true);
        // the report: Luka has the consent 'results_names' (the demo's sign-up), Leon not
        const rep = await call('TeamMatchReportGet', [u.coach, ev, today]);
        expect(rep.exit).toBe(0);
        const byID = new Map((rep['players'] ?? []).map((r) => [Number(r['MemberID']), r]));
        expect(byID.get(m.luka)).toMatchObject({ Consent: 1, Young: 1 });
        expect(byID.get(m.leon)).toMatchObject({ Consent: 0 });
        expect(Object.keys(byID.get(m.luka) ?? {})).not.toContain('BirthDate');
        expect((await call('TeamMatchReportGet', [u.mama, ev, today])).exit).toBe(code(CODES.notPicker));
        // the season: the coach's; not a parent's
        const st = await call('ClubTeamMatchStats', [u.coach, club, u11]);
        expect(st.exit).toBe(0);
        // this spec's own matches (the demo seed has played one of its own: demoMatches.sql)
        const ours = new Set((await rows('SELECT `TeamMatchID` FROM `TeamMatches` WHERE `EventID` IN (?, ?)', [ev, evTomorrow])).map((r) => Number(r['TeamMatchID'])));
        const mine = (list: Row[] | undefined): Row[] => (list ?? []).filter((x) => ours.has(Number(x['TeamMatchID'])));
        expect((st['matches'] ?? []).length).toBeGreaterThan(mine(st['matches']).length);
        const table = seasonTable(
            mine(st['matches']).map((x) => ({ TeamMatchID: Number(x['TeamMatchID']), SportCode: String(x['SportCode']), Periods: Number(x['Periods']), PeriodMinutes: Number(x['PeriodMinutes']), Status: String(x['Status']), HasTaps: Number(x['HasTaps']), HasLineup: Number(x['HasLineup']) })),
            mine(st['players']).map((x) => ({ TeamMatchID: Number(x['TeamMatchID']), MemberID: Number(x['MemberID']), Starter: Number(x['Starter']) })),
            mine(st['taps']).map((x) => ({ TeamMatchID: Number(x['TeamMatchID']), ClientID: String(x['ClientID']), Kind: x['Kind'] as StoredTap['Kind'], Side: x['Side'] as 'us' | 'them', Period: Number(x['Period']), Minute: x['Minute'] === null ? null : Number(x['Minute']), MemberID: x['MemberID'] === null ? null : Number(x['MemberID']), InMemberID: null, Points: Number(x['Points']), OwnGoal: Number(x['OwnGoal']) })),
            (st['members'] ?? []).map((x) => ({ MemberID: Number(x['MemberID']), Name: String(x['Name']), Surname: String(x['Surname']), Young: Number(x['Young']) })),
        );
        const luka = table.rows.find((r) => r.MemberID === m.luka);
        expect(luka).toMatchObject({ apps: 1, starts: 1, goals: 2, Young: 1 });
        expect(table.scorers.map((r) => r.MemberID)).not.toContain(m.luka);
        expect((await call('ClubTeamMatchStats', [u.mama, club, u11])).exit).toBe(code(CODES.notAllowed));
        expect((await call('ClubTeamMatchStats', [u.treas, club, u11])).exit).toBe(code(CODES.notAllowed));
        const list = await call('ClubTeamMatchesList', [u.coach, club, u11, today, addDays(today, 7)]);
        expect((list['matches'] ?? []).map((x) => Number(x['EventID']))).toEqual(expect.arrayContaining([ev, evTomorrow]));
        expect((list['matches'] ?? []).find((x) => Number(x['EventID']) === ev)).toMatchObject({ Status: 'finished', OurScore: 3, Picker: 1, Called: 1 });
    });

    it('8. the fixtures\' CSV: checked, made, the duplicates skipped; the age limit only stricter, the board\'s', async () => {
        const d1 = addDays(today, 20); const d2 = addDays(today, 27);
        const rowsOf = [
            { Line: 2, Date: d1, Time: '10:00', Minutes: 90, Opponent: 'NK Zagorje', Venue: 'away', Place: 'Stadion Zagorje', Competition: 'Liga U11', MeetMinutes: 60 },
            { Line: 3, Date: d2, Time: '09:30', Minutes: 70, Opponent: 'NK Sava', Venue: 'home', Place: '', Competition: 'Liga U11', MeetMinutes: null },
            { Line: 4, Date: d2, Time: '09:30', Minutes: 70, Opponent: 'NK Sava', Venue: 'home', Place: '', Competition: 'Liga U11', MeetMinutes: null },
        ];
        const dry = await call('TeamMatchFixturesImport', [u.coach, club, u11, JSON.stringify(rowsOf), 0]);
        expect(dry.exit).toBe(0);
        expect((dry['rows'] ?? []).map((r) => r['Result'])).toEqual(['new', 'new', 'duplicate']);
        expect(dry['made']?.[0]).toMatchObject({ New: 0, Applied: 0 });
        const made = await call('TeamMatchFixturesImport', [u.coach, club, u11, JSON.stringify(rowsOf), 1]);
        expect(made['made']?.[0]).toMatchObject({ New: 2, Duplicates: 1, Applied: 1 });
        const madeEvent = Number((made['rows'] ?? [])[0]?.['EventID']);
        expect(await one('SELECT e.`Kind`, e.`Opponent`, e.`MeetMinutes`, tm.`Venue`, tm.`Competition`, tm.`Source` FROM `Events` e INNER JOIN `TeamMatches` tm ON tm.`EventID` = e.`EventID` WHERE e.`EventID` = ?', [madeEvent]))
            .toMatchObject({ Kind: 'match', Opponent: 'NK Zagorje', MeetMinutes: 60, Venue: 'away', Competition: 'Liga U11', Source: 'csv' });
        expect(((await call('TeamMatchFixturesImport', [u.coach, club, u11, JSON.stringify(rowsOf.slice(0, 1)), 1]))['rows'] ?? [])[0]?.['Result']).toBe('duplicate');
        const bad = await call('TeamMatchFixturesImport', [u.coach, club, u11, JSON.stringify([{ ...rowsOf[0], Date: 'nope', Line: 9 }]), 1]);
        expect(bad['made']?.[0]).toMatchObject({ Applied: 0, Refused: 1 });
        expect((await call('TeamMatchFixturesImport', [u.mama, club, u11, JSON.stringify(rowsOf), 0])).exit).toBe(code(CODES.notAllowed));
        expect((await call('TeamMatchFixturesImport', [u.treas, club, u11, JSON.stringify(rowsOf), 0])).exit).not.toBe(0);
        // the age limit
        expect((await call('ClubTeamMatchSettingsSet', [u.pres, club, 11])).exit).toBe(code(CODES.ageLimit));
        expect((await call('ClubTeamMatchSettingsSet', [u.coach, club, 14])).exit).toBe(code(CODES.notAllowed));
        expect((await call('ClubTeamMatchSettingsSet', [u.pres, club, 14])).exit).toBe(0);
        expect(await num('SELECT `MatchStatsMinAge` FROM `Clubs` WHERE `ClubID` = ?', [club])).toBe(14);
        await call('ClubTeamMatchSettingsSet', [u.pres, club, 12]);
    });

    it('9. the export: a mother gets her child\'s squads and taps, the scorer what they did; the erase keeps the match as "Bivši korisnik"', async () => {
        const mama = await call('UserDataExportGet', [u.mama, 0]);
        const squads = mama['teamMatchSquadsOfYou'] ?? [];
        expect(squads.length).toBeGreaterThanOrEqual(2);
        expect(squads.find((r) => r['OccurDate'] === today)).toMatchObject({ Name: 'Luka', Opponent: 'NK Gost', Status: 'called', Position: 'FW', ShirtNo: 9, Captain: 1 });
        expect(squads.every((r) => r['Name'] === 'Luka')).toBe(true);  // never another family's child
        const lukaTaps = mama['teamMatchTapsOfYou'] ?? [];
        expect(lukaTaps.filter((r) => r['Kind'] === 'goal').length).toBeGreaterThanOrEqual(2);
        expect(lukaTaps.some((r) => r['Kind'] === 'yellow')).toBe(false);  // Leon's card is his family's
        const sec = await call('UserDataExportGet', [u.sec, 0]);
        const kept = sec['teamMatchesKeptByYou'] ?? [];
        expect(kept.find((r) => r['What'] === 'match' && Number(r['ID']) > 0)).toMatchObject({ ScoredByYou: 1 });
        expect(Number(kept.find((r) => r['What'] === 'taps')?.['Count'] ?? 0)).toBeGreaterThanOrEqual(3);
        expect((await call('UserDataExportGet', [u.coach, 0]))['teamMatchesKeptByYou']?.some((r) => r['What'] === 'called')).toBe(true);
        // the coach erased: the match, its squad and taps stay; who made, sent and called is "Bivši korisnik" without the id
        const before = await one('SELECT `OurScore`, `TheirScore` FROM `TeamMatches` WHERE `EventID` = ? AND `OccurDate` = ?', [ev, today]);
        await conn.query("INSERT INTO `DataDeletionRequests` (`UserID`, `Reason`, `Source`, `ExportedAt`) VALUES (?, 'teamMatches.db.spec', 'console', NOW())", [u.coach]);
        const admin = await userOf('admin@naterenu.test');
        expect((await call('AdminUserErase', [admin, u.coach, 'trener1@naterenu.test', 0, 1])).exit).toBe(0);
        for (const [t, c] of [['TeamMatches', 'CreatedBy'], ['TeamMatches', 'SquadSentBy'], ['TeamMatchPlayers', 'CalledBy']]) {
            expect({ t, c, left: await num(`SELECT COUNT(*) FROM \`${t}\` WHERE \`${c}UserID\` = ?`, [u.coach]) }).toEqual({ t, c, left: 0 });
        }
        expect(await num('SELECT COUNT(*) FROM `TeamMatchEvents` WHERE `ByUserID` = ?', [u.coach])).toBe(0);
        expect(await one('SELECT `OurScore`, `TheirScore`, `SquadSentByName` FROM `TeamMatches` WHERE `EventID` = ? AND `OccurDate` = ?', [ev, today]))
            .toEqual({ ...before, SquadSentByName: 'Bivši korisnik' });
        expect(await num("SELECT COUNT(*) FROM `TeamMatchEvents` e INNER JOIN `TeamMatches` tm ON tm.`TeamMatchID` = e.`TeamMatchID` WHERE tm.`EventID` = ? AND e.`ByName` = 'Bivši korisnik'", [ev])).toBeGreaterThan(0);
        expect(await num('SELECT COUNT(*) FROM `TeamMatchPlayers` tp INNER JOIN `TeamMatches` tm ON tm.`TeamMatchID` = tp.`TeamMatchID` WHERE tm.`EventID` = ? AND tm.`OccurDate` = ?', [ev, today])).toBeGreaterThanOrEqual(2);
    });
});
