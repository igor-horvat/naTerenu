/**
 * A MATCH'S RESULT AS TENNIS WRITES IT (PLAN §4.20 step 4, §6 `MatchResult`; task 73) -- KEPT APART FROM THE LADDER: task 74's
 * tournaments read the same form. PURE: the proc `MatchScoreCheck` (mysql/proc/MatchResults/) is its twin, held to it on random
 * scores by ladder.db.spec.ts; the app's ladderView imports this file for the result's pages.
 *
 * Two sides, 1 and 2 (the context names them: on a ladder 1 the challenger, 2 the challenged); every set is written from side 1's
 * view, [games of side 1, games of side 2]:
 *   - 'sets'      best of three: each set 6:0-6:4, 7:5 or 7:6 (a tie-break); the third a set or a SUPER TIE-BREAK (to 10, two
 *                 clear: 10:8, 11:9, 12:10 ...); two sets for one side end the match, 1:1 needs the third
 *   - 'walkover'  no sets: the side that came wins (`winnerSide`)
 *   - 'retired'   the sets so far (the last one may be unfinished, none finished after the match was won), `retiredSide` gave up:
 *                 the other side wins
 * The line shown: "6:4 3:6 10:8", "w.o.", "6:4 2:1 pred.".
 */
export type ResultKind = 'sets' | 'walkover' | 'retired';
export const RESULT_KINDS: readonly ResultKind[] = ['sets', 'walkover', 'retired'];
export type SetScore = [number, number];
export type Side = 1 | 2;

export interface ScoreInput {
    kind: string;
    sets?: readonly (readonly number[])[] | null;
    /** a walkover's winner */
    winnerSide?: number | null;
    /** who gave up ('retired') */
    retiredSide?: number | null;
}
export interface ScoreOk { ok: true; winnerSide: Side; text: string; sets: SetScore[] }
export interface ScoreBad { ok: false; code: number }
/** The code of a result that is not a tennis score (the proc's MatchScoreCheck answers the same). */
export const SCORE_REFUSAL = 118119;
/** The most games or points a set's number may carry (a super tie-break may run long). */
export const SCORE_MAX = 30;

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/** A finished normal set's winner (1 or 2), or 0 when it is not a finished set. */
export function setWinner(a: number, b: number): 0 | 1 | 2 {
    const w = Math.max(a, b);
    const l = Math.min(a, b);
    const done = (w === 6 && l <= 4) || (w === 7 && (l === 5 || l === 6));
    if (!done) return 0;
    return a > b ? 1 : 2;
}

/** A finished super tie-break's winner: to 10, two clear (10:8, 11:9, 12:10 ...), or 0. */
export function superTieBreakWinner(a: number, b: number): 0 | 1 | 2 {
    const w = Math.max(a, b);
    const l = Math.min(a, b);
    const done = w >= 10 && w - l >= 2 && (w === 10 || w - l === 2);
    if (!done) return 0;
    return a > b ? 1 : 2;
}

/** Is the third set a super tie-break (written as points: more than 7 for one side)? */
export const isSuperTieBreak = (a: number, b: number): boolean => Math.max(a, b) > 7;

/** The line shown for a result. */
export function scoreText(kind: ResultKind, sets: readonly SetScore[]): string {
    if (kind === 'walkover') return 'w.o.';
    const line = sets.map(([a, b]) => `${String(a)}:${String(b)}`).join(' ');
    return kind === 'retired' ? `${line}${line ? ' ' : ''}pred.` : line;
}

/**
 * THE RULE: is this a result, who won, and the line shown. In the proc's order: the kind, the sets' shape (numbers 0..30), then
 * per kind. Anything else is 118119.
 */
export function scoreCheck(input: ScoreInput): ScoreOk | ScoreBad {
    const bad: ScoreBad = { ok: false, code: SCORE_REFUSAL };
    const kind = input.kind as ResultKind;
    if (!RESULT_KINDS.includes(kind)) return bad;
    const raw = input.sets ?? [];
    if (!Array.isArray(raw) || raw.length > 3) return bad;
    const sets: SetScore[] = [];
    for (const s of raw) {
        if (!Array.isArray(s) || s.length !== 2 || !isInt(s[0]) || !isInt(s[1]) || s[0] < 0 || s[1] < 0 || s[0] > SCORE_MAX || s[1] > SCORE_MAX) return bad;
        sets.push([s[0], s[1]]);
    }
    if (kind === 'walkover') {
        if (sets.length > 0 || (input.winnerSide !== 1 && input.winnerSide !== 2)) return bad;
        return { ok: true, winnerSide: input.winnerSide, text: scoreText(kind, sets), sets };
    }
    if (kind === 'sets') {
        if (sets.length < 2) return bad;
        const won = [0, 0, 0];
        for (let i = 0; i < sets.length; i++) {
            if (won[1] === 2 || won[2] === 2) return bad;                  // a set after the match was won
            const [a, b] = sets[i];
            const w = i === 2 && isSuperTieBreak(a, b) ? superTieBreakWinner(a, b) : setWinner(a, b);
            if (w === 0) return bad;
            won[w]++;
        }
        if (won[1] !== 2 && won[2] !== 2) return bad;                      // 1:1 needs the third
        return { ok: true, winnerSide: won[1] === 2 ? 1 : 2, text: scoreText(kind, sets), sets };
    }
    // retired: the sets so far; every set but the last must be finished, and no side may have won the match already
    if (input.retiredSide !== 1 && input.retiredSide !== 2) return bad;
    const won = [0, 0, 0];
    for (let i = 0; i < sets.length; i++) {
        if (won[1] === 2 || won[2] === 2) return bad;
        const [a, b] = sets[i];
        const stb = i === 2 && isSuperTieBreak(a, b);
        const w = stb ? superTieBreakWinner(a, b) : setWinner(a, b);
        const last = i === sets.length - 1;
        if (w === 0) {
            if (!last) return bad;                                         // an unfinished set before the last
            if (!stb && (a > 7 || b > 7)) return bad;                      // a set's games run to 7 at most
            continue;
        }
        won[w]++;
    }
    if (won[1] === 2 || won[2] === 2) return bad;                          // the match was over: not a retirement
    const winnerSide: Side = input.retiredSide === 1 ? 2 : 1;
    return { ok: true, winnerSide, text: scoreText(kind, sets), sets };
}

/** "6:4 3:6 10:8" / "6-4, 3-6, 10-8" -> [[6,4],[3,6],[10,8]] (null when it does not read). */
export function parseSets(text: string): SetScore[] | null {
    const parts = text.trim().split(/[\s,;]+/).filter(Boolean);
    if (parts.length === 0 || parts.length > 3) return null;
    const out: SetScore[] = [];
    for (const p of parts) {
        const m = /^(\d{1,2})\s*[:\-/]\s*(\d{1,2})$/.exec(p);
        if (!m) return null;
        out.push([Number(m[1]), Number(m[2])]);
    }
    return out;
}

/** The sets from the other side's view (side 2's own reading of the line). */
export const flipSets = (sets: readonly SetScore[]): SetScore[] => sets.map(([a, b]) => [b, a]);
