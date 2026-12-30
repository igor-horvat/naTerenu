import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { ErrorCodeService } from '../../../common/errors/errorCode.service';
import { flipSets, parseSets, scoreCheck, scoreText } from '../matchResults/matchResultRules';
import { ChallengeAnswerDto, DisputeDecideDto, LadderSaveDto, MatchResultDto, setsShapeOk } from './dto';
import {
    DEFAULT_LADDER_RULES, LADDER_RANGES, addDays, answerBy, challengePlaces, challengeRefusal, confirmsByTimeout, dropBy, dropDue, expiryOutcome,
    inRange, ladderRefusal, lapses, moveOnResult, placeSet, placesWhole, playBy, safeUntil, timesRefusal, waitsFor,
} from './ladderRules';
import { LADDER_PROCS } from './ladder.service';
import { ladderAsOf, utcText } from './ladderStepRules';

/**
 * TASK 73 WITHOUT A DATABASE (PLAN §4.20): the ladder's pure rules (ladderRules.ts) and the result's form (matchResultRules.ts, kept
 * apart for task 74), the DTOs, and the procs' shape: every writer asks who, then ClubWriteCheck, then the feature; what reaches a
 * parent asks ClubSendCheck; LadderPlaceSet is the one writer of the places; no proc of the ladder makes a conversation; the transform
 * is the tables. ladder.db.spec.ts runs the procs against these functions.
 */
const API_ROOT = join(__dirname, '../../../..');
const read = (rel: string): string => readFileSync(join(API_ROOT, rel), 'utf8');
const proc = (name: string): string => read(`mysql/proc/Ladder/${name}.sql`);
const LADDER_FILES = readdirSync(join(API_ROOT, 'mysql/proc/Ladder')).map((f) => f.replace(/\.sql$/, ''));
const codes = (o: object): string[] => validateSync(o).flatMap(function walk(e): string[] {
    return [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(walk)];
});
const TABLES = ['334_Ladders', '335_LadderGroups', '336_LadderPlayers', '337_MatchResults', '338_LadderChallenges', '339_LadderMoves'];

/** A seeded random (the same run every time; LADDER_SEED=n another). */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

describe('the result as tennis writes it (matchResultRules.ts; PLAN §4.20 step 4)', () => {
    it('THE TASK\'S SCORES: 6:4 3:6 10:8 (a super tie-break), 6:4 6:3, a walkover, retired', () => {
        expect(scoreCheck({ kind: 'sets', sets: [[6, 4], [3, 6], [10, 8]] })).toEqual({ ok: true, winnerSide: 1, text: '6:4 3:6 10:8', sets: [[6, 4], [3, 6], [10, 8]] });
        expect(scoreCheck({ kind: 'sets', sets: [[6, 4], [6, 3]] })).toMatchObject({ ok: true, winnerSide: 1, text: '6:4 6:3' });
        expect(scoreCheck({ kind: 'sets', sets: [[4, 6], [7, 6], [6, 7]] })).toMatchObject({ ok: true, winnerSide: 2, text: '4:6 7:6 6:7' });
        expect(scoreCheck({ kind: 'sets', sets: [[6, 2], [2, 6], [12, 14]] })).toMatchObject({ ok: true, winnerSide: 2 });
        expect(scoreCheck({ kind: 'walkover', winnerSide: 2 })).toMatchObject({ ok: true, winnerSide: 2, text: 'w.o.' });
        expect(scoreCheck({ kind: 'retired', sets: [[6, 4], [2, 1]], retiredSide: 2 })).toMatchObject({ ok: true, winnerSide: 1, text: '6:4 2:1 pred.' });
        expect(scoreCheck({ kind: 'retired', sets: [[3, 6], [6, 3], [4, 7]], retiredSide: 1 })).toMatchObject({ ok: true, winnerSide: 2 });
    });

    it('NOT A RESULT (118119): a set that is not finished, one set, 1:1, a set after the match, a tie-break not two clear, a walkover with sets', () => {
        for (const sets of [[[6, 5], [6, 3]], [[6, 4]], [[6, 4], [4, 6]], [[6, 4], [6, 3], [6, 1]], [[6, 4], [3, 6], [10, 9]], [[6, 4], [3, 6], [11, 8]],
            [[8, 6], [6, 3]], [[6, 4], [6, 6]], [[6, 4], [31, 3]], [[6, -1], [6, 3]], [[6.5, 4], [6, 3]]]) {
            expect({ sets, r: scoreCheck({ kind: 'sets', sets }) }).toEqual({ sets, r: { ok: false, code: 118119 } });
        }
        expect(scoreCheck({ kind: 'walkover', sets: [[6, 0]], winnerSide: 1 })).toEqual({ ok: false, code: 118119 });
        expect(scoreCheck({ kind: 'walkover', winnerSide: 0 })).toEqual({ ok: false, code: 118119 });
        expect(scoreCheck({ kind: 'retired', sets: [[6, 4], [6, 3]], retiredSide: 2 })).toEqual({ ok: false, code: 118119 });   // already won
        expect(scoreCheck({ kind: 'retired', sets: [[5, 4], [2, 1]], retiredSide: 2 })).toEqual({ ok: false, code: 118119 });   // unfinished not last
        expect(scoreCheck({ kind: 'retired', sets: [[6, 4]] })).toEqual({ ok: false, code: 118119 });                          // who retired?
        expect(scoreCheck({ kind: 'doubles', sets: [[6, 4], [6, 3]] })).toEqual({ ok: false, code: 118119 });
    });

    it('the line read back and from the other side', () => {
        expect(parseSets('6:4 3:6 10:8')).toEqual([[6, 4], [3, 6], [10, 8]]);
        expect(parseSets('6-4, 6-3')).toEqual([[6, 4], [6, 3]]);
        expect(parseSets('6:4 x')).toBeNull();
        expect(flipSets([[6, 4], [3, 6]])).toEqual([[4, 6], [6, 3]]);
        expect(scoreText('retired', [])).toBe('pred.');
    });
});

describe('the ladder\'s rules (ladderRules.ts; PLAN §4.20)', () => {
    it('THE ONE MOVE RULE: the 5th beats the 3rd -- the 5th is 3rd, the 3rd and 4th down one; the challenged winning moves nobody', () => {
        const order = [11, 12, 13, 14, 15, 16];
        const r = moveOnResult(order, 15, 13, 'challenger');
        expect(r.order).toEqual([11, 12, 15, 13, 14, 16]);
        expect(r.changes).toEqual([{ id: 15, from: 5, to: 3 }, { id: 13, from: 3, to: 4 }, { id: 14, from: 4, to: 5 }]);
        expect(moveOnResult(order, 15, 13, 'challenged')).toEqual({ order, changes: [] });
        expect(moveOnResult(order, 13, 15, 'challenger')).toEqual({ order, changes: [] });        // never down by a win
    });

    it('placeSet on random ladders: every place 1..N once, nobody lost or doubled, the changes exactly the places that moved', () => {
        const rand = rng(Number(process.env['LADDER_SEED'] ?? 73));
        for (let run = 0; run < 3000; run++) {
            const n = 1 + Math.floor(rand() * 12);
            const order = Array.from({ length: n }, (_, i) => 100 + i);
            const id = rand() < 0.15 ? 999 : order[Math.floor(rand() * n)];
            const to = rand() < 0.15 ? null : Math.floor(rand() * (n + 4)) - 1;
            const r = placeSet(order, id, to);
            const expected = new Set(to === null ? order.filter((x) => x !== id) : [...order, id]);
            expect(new Set(r.order)).toEqual(expected);
            expect(r.order.length).toBe(expected.size);
            expect(placesWhole(r.order.map((_, i) => i + 1))).toBe(true);
            for (const c of r.changes) {
                expect(c.from).toBe(order.indexOf(c.id) < 0 ? null : order.indexOf(c.id) + 1);
                expect(c.to).toBe(r.order.indexOf(c.id) < 0 ? null : r.order.indexOf(c.id) + 1);
            }
            const moved = new Set(r.changes.map((c) => c.id));
            for (const x of new Set([...order, ...r.order])) {
                if (!moved.has(x)) expect(order.indexOf(x)).toBe(r.order.indexOf(x));
            }
            if (r.changes.length) expect(r.changes[0].id).toBe(id);
        }
        expect(placesWhole([1, 2, null, 3])).toBe(true);
        expect(placesWhole([1, 3])).toBe(false);
        expect(placesWhole([1, 1, 2])).toBe(false);
    });

    it('THE RANGE: up to RangeUp places above, never down, never oneself', () => {
        expect(inRange(5, 3, 3)).toBe(true);
        expect(inRange(5, 2, 3)).toBe(true);
        expect(inRange(5, 1, 3)).toBe(false);
        expect(inRange(3, 5, 3)).toBe(false);
        expect(inRange(3, 3, 3)).toBe(false);
        expect(challengePlaces(5, 3)).toEqual([4, 3, 2]);
        expect(challengePlaces(2, 3)).toEqual([1]);
        expect(challengePlaces(1, 3)).toEqual([]);
    });

    it('a challenge\'s refusals in the proc\'s order; the deadlines in Zagreb\'s days; the safe days', () => {
        const ok = { ladderOpen: true, challengerPos: 5, challengedPos: 3, rangeUp: 3, challengerBusy: false, challengedBusy: false, safeUntil: null, today: '2027-01-10' };
        expect(challengeRefusal(ok)).toBeNull();
        expect(challengeRefusal({ ...ok, ladderOpen: false, challengerPos: null })).toBe(118110);
        expect(challengeRefusal({ ...ok, challengedPos: null, challengerBusy: true })).toBe(118112);
        expect(challengeRefusal({ ...ok, challengedPos: 1, challengerBusy: true })).toBe(118113);
        expect(challengeRefusal({ ...ok, challengedBusy: true, safeUntil: '2027-01-12' })).toBe(118114);
        expect(challengeRefusal({ ...ok, safeUntil: '2027-01-10' })).toBe(118115);
        expect(challengeRefusal({ ...ok, safeUntil: '2027-01-09' })).toBeNull();
        expect(answerBy('2027-01-10', DEFAULT_LADDER_RULES)).toBe('2027-01-17');
        expect(playBy('2027-01-28', DEFAULT_LADDER_RULES)).toBe('2027-02-11');
        expect(safeUntil('2027-12-28', DEFAULT_LADDER_RULES)).toBe('2028-01-04');
        expect(safeUntil('2027-12-28', { SafeDays: 0 })).toBeNull();
        expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    });

    it('the times: one to three, in the future, by the last day to play, no two the same (118118)', () => {
        const now = '2027-01-10 12:00';
        expect(timesRefusal(['2027-01-12 18:00'], now, '2027-01-24')).toBeNull();
        expect(timesRefusal(['2027-01-12 18:00', '2027-01-13 09:00', '2027-01-24 20:00'], now, '2027-01-24')).toBeNull();
        expect(timesRefusal([], now, '2027-01-24')).toBe(118118);
        expect(timesRefusal(['2027-01-12 18:00', '2027-01-13 09:00', '2027-01-14 09:00', '2027-01-15 09:00'], now, '2027-01-24')).toBe(118118);
        expect(timesRefusal(['2027-01-10 11:00'], now, '2027-01-24')).toBe(118118);
        expect(timesRefusal(['2027-01-25 10:00'], now, '2027-01-24')).toBe(118118);
        expect(timesRefusal(['2027-01-12 18:00', '2027-01-12 18:00'], now, '2027-01-24')).toBe(118118);
    });

    it('what a challenge waits for; the deadlines the daily step keeps; the drop for inactivity', () => {
        expect(waitsFor({ Status: 'open', PickedTime: null, Times: 0, ResultStatus: null })).toBe('answer');
        expect(waitsFor({ Status: 'accepted', PickedTime: null, Times: 3, ResultStatus: null })).toBe('pick');
        expect(waitsFor({ Status: 'accepted', PickedTime: 2, Times: 3, ResultStatus: null })).toBe('play');
        expect(waitsFor({ Status: 'accepted', PickedTime: 1, Times: 1, ResultStatus: 'pending' })).toBe('confirm');
        expect(waitsFor({ Status: 'accepted', PickedTime: 1, Times: 1, ResultStatus: 'disputed' })).toBe('board');
        expect(waitsFor({ Status: 'played', PickedTime: 1, Times: 1, ResultStatus: 'confirmed' })).toBe('nothing');
        expect(expiryOutcome('2027-01-17', '2027-01-17', DEFAULT_LADDER_RULES)).toBe('keep');
        expect(expiryOutcome('2027-01-17', '2027-01-18', DEFAULT_LADDER_RULES)).toBe('loss');
        expect(expiryOutcome('2027-01-17', '2027-01-18', { Unanswered: 'nothing' })).toBe('nothing');
        expect(lapses('2027-01-24', '2027-01-25', false)).toBe(true);
        expect(lapses('2027-01-24', '2027-01-24', false)).toBe(false);
        expect(lapses('2027-01-24', '2027-01-25', true)).toBe(false);
        expect(confirmsByTimeout('2027-01-12 10:00:00', '2027-01-12 10:00:00')).toBe(true);
        expect(confirmsByTimeout('2027-01-12 10:00:01', '2027-01-12 10:00:00')).toBe(false);
        const p = { lastPlayedDay: '2027-01-01', joinedDay: '2026-12-01', lastDropDay: null, busy: false };
        expect(dropDue(p, '2027-02-01', DEFAULT_LADDER_RULES)).toBe(false);                               // off by default
        const on = { ...DEFAULT_LADDER_RULES, DropPlaces: 2, DropDays: 30 };
        expect(dropDue(p, '2027-01-31', on)).toBe(false);
        expect(dropDue(p, '2027-02-01', on)).toBe(true);
        expect(dropDue({ ...p, busy: true }, '2027-02-01', on)).toBe(false);
        expect(dropDue({ ...p, lastDropDay: '2027-01-20' }, '2027-02-01', on)).toBe(false);
        expect(dropBy([1, 2, 3, 4], 2, 2).order).toEqual([1, 3, 4, 2]);
        expect(dropBy([1, 2, 3, 4], 3, 2).order).toEqual([1, 2, 4, 3]);
    });

    it('a ladder\'s values (118104) and the DTOs', () => {
        const good = { Name: 'Muški singl', JoinScope: 'all', GroupIDs: [], ...DEFAULT_LADDER_RULES };
        expect(ladderRefusal(good)).toBeNull();
        expect(ladderRefusal({ ...good, Name: 'M' })).toBe(118104);
        expect(ladderRefusal({ ...good, JoinScope: 'groups' })).toBe(118104);
        expect(ladderRefusal({ ...good, JoinScope: 'groups', GroupIDs: [3] })).toBeNull();
        expect(ladderRefusal({ ...good, RangeUp: 11 })).toBe(118104);
        expect(ladderRefusal({ ...good, DropDays: 6 })).toBe(118104);
        expect(codes(plainToInstance(LadderSaveDto, { SectionID: 2, ...good }))).toEqual([]);
        expect(codes(plainToInstance(LadderSaveDto, { SectionID: 2, ...good, Unanswered: 'draw' }))).toContain('42226');
        expect(codes(plainToInstance(ChallengeAnswerDto, { Accept: 1, Times: ['2027-01-12 18:00', '2027-01-13T09:00'] }))).toEqual([]);
        expect(codes(plainToInstance(ChallengeAnswerDto, { Accept: 1, Times: ['sutra'] }))).toContain('42227');
        expect(codes(plainToInstance(ChallengeAnswerDto, { Accept: 'false' }))).toEqual([]);
        expect(codes(plainToInstance(MatchResultDto, { Kind: 'sets', Sets: [[6, 4], [6, 3]] }))).toEqual([]);
        expect(codes(plainToInstance(MatchResultDto, { Kind: 'sets', Sets: [[6, 4, 1]] }))).toContain('42228');
        expect(codes(plainToInstance(MatchResultDto, { Kind: 'tie' }))).toContain('42228');
        expect(setsShapeOk([[6, 4], [6, 3]])).toBe(true);
        expect(setsShapeOk([[6, 4], [6, 'x']])).toBe(false);
        expect(setsShapeOk([[6, 31]])).toBe(false);
        expect(codes(plainToInstance(DisputeDecideDto, { Decision: 'void', Kind: 'sets', Note: 'Nisu igrali.' }))).toEqual([]);
        expect(codes(plainToInstance(DisputeDecideDto, { Decision: 'maybe', Kind: 'sets', Note: 'x' }))).toContain('42229');
    });

    it('the daily step\'s instant: now for today, the step\'s hour in Zagreb for a test\'s day', () => {
        const now = new Date('2027-01-10T09:30:00Z');
        expect(ladderAsOf('2027-01-10', now)).toBe('2027-01-10 09:30:00');
        expect(ladderAsOf('2027-01-20', now)).toBe('2027-01-20 06:00:00');            // 07:00 CET
        expect(ladderAsOf('2027-07-20', now)).toBe('2027-07-20 05:00:00');            // 07:00 CEST
        expect(utcText(new Date('2027-01-10T23:59:59.900Z'))).toBe('2027-01-10 23:59:59');
    });
});

describe('the procs say the same (mysql/proc/Ladder/, MatchResults/)', () => {
    it('THE DEFAULTS are the TS ones, in the table', () => {
        const t = read('mysql/tables/334_Ladders.sql');
        const d = DEFAULT_LADDER_RULES;
        expect(t).toMatch(new RegExp(`\`RangeUp\`[^\\n]*DEFAULT '${String(d.RangeUp)}'`));
        expect(t).toMatch(new RegExp(`\`AnswerDays\`[^\\n]*DEFAULT '${String(d.AnswerDays)}'`));
        expect(t).toMatch(new RegExp(`\`PlayDays\`[^\\n]*DEFAULT '${String(d.PlayDays)}'`));
        expect(t).toMatch(new RegExp(`\`Unanswered\`\\s+enum\\('loss','nothing'\\)[^\\n]*DEFAULT '${d.Unanswered}'`));
        expect(t).toMatch(new RegExp(`\`SafeDays\`[^\\n]*DEFAULT '${String(d.SafeDays)}'`));
        expect(t).toMatch(new RegExp(`\`DropPlaces\`[^\\n]*DEFAULT '${String(d.DropPlaces)}'`));
        expect(t).toMatch(new RegExp(`\`DropDays\`[^\\n]*DEFAULT '${String(d.DropDays)}'`));
        expect(t).toMatch(/`Format`\s+enum\('singles'\)/);                        // singles only in this task
        const s = proc('LadderSave');
        const R = LADDER_RANGES;
        for (const v of [R.rangeMax, R.answerMax, R.playMax, R.safeMax, R.dropPlacesMax, R.dropDaysMin, R.dropDaysMax, R.groupsMax]) expect(s).toContain(String(v));
        expect(read('mysql/proc/Ladder/LadderResultEnter.sql')).toContain('UTC_TIMESTAMP() + INTERVAL 48 HOUR');
        expect(proc('LadderDeadlinesRun')).toContain('c.`PlayBy` <= myday + INTERVAL 2 DAY');
    });

    it('EVERY WRITER asks who, then ClubWriteCheck before its transaction, then the feature; what reaches a parent asks ClubSendCheck', () => {
        const writers = ['LadderSave', 'LadderJoin', 'LadderLeave', 'LadderChallengeCreate', 'LadderChallengeAnswer', 'LadderChallengePick',
            'LadderChallengeWithdraw', 'LadderChallengeBookingSet', 'LadderResultEnter', 'LadderResultConfirm', 'LadderResultDispute', 'LadderDisputeDecide',
            'LadderHandMove'];
        for (const name of writers) {
            const sql = proc(name);
            const who = Math.min(...[sql.indexOf('SELECT 118109 AS exit_code'), sql.indexOf('SELECT 118116 AS exit_code'), sql.indexOf('SELECT 117002 AS exit_code')].filter((i) => i > 0));
            const write = sql.search(/CALL `Club(?:Feature)?WriteCheck`\((myclub|_ClubID), (?:'\w+', )?mycode\);/);
            const tx = sql.indexOf('START TRANSACTION');
            expect({ name, ok: who > 0 && write > who && (tx < 0 || write < tx) }).toEqual({ name, ok: true });
        }
        for (const name of ['LadderSave', 'LadderJoin', 'LadderChallengeCreate', 'LadderChallengeAnswer', 'LadderResultEnter']) {
            const sql = proc(name);
            const write = sql.search(/CALL `Club(?:Feature)?WriteCheck`/);
            expect({ name, feature: sql.indexOf("'ladder', mycode);") > write }).toEqual({ name, feature: true });
        }
        for (const name of ['LadderJoin', 'LadderChallengeCreate', 'LadderChallengeAnswer', 'LadderResultEnter']) {
            expect({ name, send: proc(name).includes("CALL `ClubSendCheck`(myclub, 'parents', mycode);") }).toEqual({ name, send: true });
        }
        // a refusal after START TRANSACTION rolls back first
        for (const name of LADDER_FILES) {
            const sql = proc(name);
            const tx = sql.indexOf('START TRANSACTION');
            if (tx < 0) continue;
            const after = sql.slice(tx);
            for (const m of after.matchAll(/SELECT (11\d{4}) AS exit_code; LEAVE MyProc;/g)) {
                const before = after.slice(Math.max(0, (m.index ?? 0) - 40), m.index);
                expect({ name, code: m[1], rollback: /ROLLBACK;\s*$/.test(before) }).toEqual({ name, code: m[1], rollback: true });
            }
        }
        // never a helper: the player's own or a FULL guardian (MemberAccessCheck), for every side
        expect(proc('LadderSidesOf')).toMatch(/mylevel IN \('own', 'full'\) AND mymemberclub = myclub/);
        expect(proc('LadderJoin')).toMatch(/mylevel NOT IN \('own', 'full'\)/);
        expect(proc('LadderAccessGet')).toContain("g.`Level` = 'full'");
        // every proc listed for the service but the internal ones
        for (const name of LADDER_FILES) {
            const internal = /-- INTERNAL/.test(proc(name));
            expect({ name, listed: (LADDER_PROCS as readonly string[]).includes(name) }).toEqual({ name, listed: !internal });
        }
    });

    it('ONE WRITER OF THE PLACES (LadderPlaceSet), ONE MOVE RULE (LadderResultFinish), NO CONVERSATION from a challenge', () => {
        const all = [...LADDER_FILES.map((n) => [n, proc(n)] as const), ['AdminUserErase', read('mysql/proc/Users/AdminUserErase.sql')] as const];
        for (const [name, sql] of all) {
            const writes = /UPDATE `LadderPlayers` SET `Position`|INSERT INTO `LadderMoves`/.test(sql);
            expect({ name, writes }).toEqual({ name, writes: name === 'LadderPlaceSet' });
        }
        // the erase takes a player off through it (Position NULL after the call is a no-op kept for a player already off)
        expect(read('mysql/proc/Users/AdminUserErase.sql')).toContain("CALL `LadderPlaceSet`(myladderid, myladderplayer, NULL, 'erase', NULL, NULL, '', '');");
        for (const name of ['LadderResultConfirm', 'LadderResultEnter', 'LadderDisputeDecide', 'LadderDeadlinesRun']) {
            expect({ name, finish: proc(name).includes('CALL `LadderResultFinish`(') }).toEqual({ name, finish: true });
        }
        expect(proc('LadderResultFinish')).toMatch(/IF mywinner = 1 AND myposa IS NOT NULL AND myposb IS NOT NULL AND myposa > myposb THEN\s+CALL `LadderPlaceSet`\(myladder, mychallenger, myposb, 'challenge'/);
        for (const name of LADDER_FILES) {
            expect({ name, chat: /Conversation|Messages|ConversationForMemberEnsure/.test(proc(name).replace(/--[^\n]*/g, '')) }).toEqual({ name, chat: false });
        }
        // the score in one place: MatchScoreCheck (kept apart, in MatchResults/)
        for (const name of ['LadderResultEnter', 'LadderDisputeDecide']) expect(proc(name)).toContain('CALL `MatchScoreCheck`(');
        // the court: the opponent of an accepted challenge is a player of a booking whatever the members' list
        expect(read('mysql/proc/Courts/BookingCreate.sql')).toMatch(/c\.`Status` = 'accepted'[\s\S]*?pa\.`MemberID` = myfor AND pb\.`MemberID` = t\.`MemberID`/);
    });

    it('the codes: in the registry and in the app\'s; not yours, no such ladder or challenge a 403', () => {
        const reg = new ErrorCodeService();
        const hr = JSON.parse(read('../app/src/assets/i18n/HR.json')) as { errorcode: Record<string, string> };
        const en = JSON.parse(read('../app/src/assets/i18n/EN.json')) as { errorcode: Record<string, string> };
        for (const c of [...Array.from({ length: 22 }, (_, i) => 118104 + i), 42225, 42226, 42227, 42228, 42229]) {
            expect({ c, has: reg.giveMeMessage(String(c)).length > 0, hr: !!hr.errorcode[String(c)], en: !!en.errorcode[String(c)] }).toEqual({ c, has: true, hr: true, en: true });
        }
        for (const c of [118106, 118109, 118116]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [118113, 118114, 118115, 118117]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
    });

    it('the transform v24 -> v25 is the tables: every new table word for word, the alerts\' types, the version', () => {
        const tr = read('mysql/transform/ver24_to_ver25.sql');
        const create = (sql: string, t: string): string => new RegExp(`CREATE TABLE IF NOT EXISTS \`${t}\` \\([\\s\\S]*?\\) ENGINE=InnoDB[^;]*;`).exec(sql)?.[0] ?? `missing ${t}`;
        // task 74's v26 widened MatchResults' Context to ('ladder','tournament'): the table as it was at v25 is that, narrowed back
        const asAtV25 = (t: string, sql: string): string => (t === 'MatchResults' ? sql.replace("enum('ladder','tournament')", "enum('ladder')") : sql);
        for (const f of TABLES) {
            const t = f.replace(/^\d+_/, '');
            expect({ t, same: create(tr, t) === asAtV25(t, create(read(`mysql/tables/${f}.sql`), t)) }).toEqual({ t, same: true });
        }
        const enumOf = (s: string): string => /`Type`\s+(?:ENUM|enum)\(([^)]*)\)/.exec(s)?.[1] ?? '';
        expect(enumOf(read('mysql/tables/29_Notifications.sql')).startsWith(enumOf(tr))).toBe(true);
        for (const t of ['ladder_challenged', 'ladder_answered', 'ladder_deadline', 'ladder_result', 'ladder_disputed', 'ladder_decided', 'ladder_moved']) {
            expect(enumOf(tr)).toContain(`'${t}'`);
            expect(read('src/modules/core/clubs/clubsNotify.service.ts')).toContain(`${t}:`);
        }
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 25 FROM DUAL WHERE NOT EXISTS/);
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(25);
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(24\),\s*\(25\)/);
        for (const f of [...TABLES.map((x) => `mysql/tables/${x}.sql`), 'mysql/transform/ver24_to_ver25.sql', 'mysql/proc/MatchResults/MatchScoreCheck.sql',
            ...LADDER_FILES.map((x) => `mysql/proc/Ladder/${x}.sql`)]) {
            expect({ f, fourByte: /[\u{10000}-\u{10FFFF}]/u.test(read(f)), caseStatement: /END CASE/.test(read(f)) }).toEqual({ f, fourByte: false, caseStatement: false });
        }
    });

    it('the erase and the export know every new table with a person; the data-rights page names them', () => {
        const erase = read('mysql/proc/Users/AdminUserErase.sql');
        const exp = read('mysql/proc/Users/UserDataExportGet.sql');
        for (const t of ['Ladders', 'LadderPlayers', 'LadderChallenges', 'MatchResults', 'LadderMoves']) {
            expect({ t, erase: erase.includes(`\`${t}\``) }).toEqual({ t, erase: true });
            expect({ t, exp: exp.includes(`\`${t}\``) }).toEqual({ t, exp: true });
        }
        for (const s of ['ladderPlaces', 'ladderChallenges', 'ladderResults', 'ladderMoves', 'laddersYouKept']) expect(exp).toContain(`'${s}' AS _set`);
        const rights = read('docs/DATA-rights.md');
        for (const t of TABLES.map((f) => f.replace(/^\d+_/, ''))) expect({ t, named: rights.includes(`| \`${t}\` |`) }).toEqual({ t, named: true });
    });
});
