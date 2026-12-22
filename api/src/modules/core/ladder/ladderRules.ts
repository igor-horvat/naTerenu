/**
 * THE LADDER'S RULES (PLAN §4.20; task 73), PURE: the procs of mysql/proc/Ladder/ are their twins (ladder.spec.ts reads the SQL for the
 * defaults and the order of the refusals, ladder.db.spec.ts runs the procs against these functions on random ladders), and the app's
 * utils/ladderView.ts imports this file for what it shows before it asks.
 *
 * A LADDER is an ORDER of players, place 1 on top. THE ONE MOVE RULE: a challenger who wins takes the challenged's place and everyone
 * between moves down one; the challenged winning moves nobody. Every other move (joining at the bottom, leaving, the board's move by
 * hand, the drop for inactivity) is the same operation -- `placeSet(order, player, to)`: the player to a place, the players between
 * shifted by one -- so no place is ever lost or doubled (the proc LadderPlaceSet is the one writer of the places, under a unique key).
 */

export interface LadderRules {
    /** how many places up a player may challenge */
    RangeUp: number;
    /** days the challenged has to answer (the last day inclusive, Zagreb's) */
    AnswerDays: number;
    /** days to play once accepted */
    PlayDays: number;
    /** what an unanswered -- or declined -- challenge counts as: 'loss' (the challenger takes the place) or 'nothing' */
    Unanswered: 'loss' | 'nothing';
    /** days a player who defended is safe from the same challenger */
    SafeDays: number;
    /** the drop for inactivity: places (0 = off) */
    DropPlaces: number;
    /** ... after this many days without a match */
    DropDays: number;
}

/** THE DEFAULTS (the task's): the proc's table defaults (334_Ladders.sql) and LadderSave's are the same, ladder.spec.ts reads them. */
export const DEFAULT_LADDER_RULES: Readonly<LadderRules> = Object.freeze({
    RangeUp: 3, AnswerDays: 7, PlayDays: 14, Unanswered: 'loss', SafeDays: 7, DropPlaces: 0, DropDays: 30,
});

/** The limits LadderSave holds (118104). */
export const LADDER_RANGES = Object.freeze({
    nameMin: 2, nameMax: 60, rangeMin: 1, rangeMax: 10, answerMin: 1, answerMax: 30, playMin: 1, playMax: 60,
    safeMax: 60, dropPlacesMax: 10, dropDaysMin: 7, dropDaysMax: 365, groupsMax: 20,
});

/** The hours the other side has to confirm a result (no answer = confirmed). */
export const CONFIRM_HOURS = 48;
/** A deadline is "near": the answer's last day; the play's two days before. */
export const PLAY_REMIND_DAYS = 2;

export interface LadderInput extends LadderRules { Name: string; JoinScope: string; GroupIDs: readonly number[] }

/** LadderSave's checks of the values (118104), in its order. */
export function ladderRefusal(l: LadderInput): number | null {
    const R = LADDER_RANGES;
    const name = (l.Name ?? '').trim();
    if (name.length < R.nameMin || name.length > R.nameMax) return 118104;
    if (l.JoinScope !== 'all' && l.JoinScope !== 'groups') return 118104;
    if (l.JoinScope === 'groups' && (l.GroupIDs.length === 0 || l.GroupIDs.length > R.groupsMax)) return 118104;
    const within = (n: number, lo: number, hi: number): boolean => Number.isInteger(n) && n >= lo && n <= hi;
    if (!within(l.RangeUp, R.rangeMin, R.rangeMax) || !within(l.AnswerDays, R.answerMin, R.answerMax) || !within(l.PlayDays, R.playMin, R.playMax)) return 118104;
    if (l.Unanswered !== 'loss' && l.Unanswered !== 'nothing') return 118104;
    if (!within(l.SafeDays, 0, R.safeMax) || !within(l.DropPlaces, 0, R.dropPlacesMax) || !within(l.DropDays, R.dropDaysMin, R.dropDaysMax)) return 118104;
    return null;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// THE ORDER
// ---------------------------------------------------------------------------------------------------------------------------------

/** One player's place change: from (null = not on the ladder) to (null = off it). */
export interface PlaceChange { id: number; from: number | null; to: number | null }

/**
 * THE ONE MOVE (LadderPlaceSet's twin): `order` is the player ids from place 1 down; `to` a place (clamped to 1..N; a player not on
 * the ladder joins at the bottom whatever `to` says), or null = off the ladder. Answers the new order and every change (the moved
 * player first, then the shifted ones from the top), as the proc logs them.
 */
export function placeSet(order: readonly number[], id: number, to: number | null): { order: number[]; changes: PlaceChange[] } {
    const before = [...order];
    const idx = before.indexOf(id);
    let after: number[];
    if (to === null) {
        if (idx < 0) return { order: before, changes: [] };
        after = before.filter((x) => x !== id);
    } else if (idx < 0) {
        after = [...before, id];
    } else {
        const rest = before.filter((x) => x !== id);
        const place = Math.min(Math.max(1, Math.trunc(to)), before.length);
        rest.splice(place - 1, 0, id);
        after = rest;
    }
    const pos = (list: readonly number[], x: number): number | null => { const i = list.indexOf(x); return i < 0 ? null : i + 1; };
    const changes: PlaceChange[] = [];
    const main = { id, from: pos(before, id), to: pos(after, id) };
    if (main.from !== main.to) changes.push(main);
    for (const x of before) {
        if (x === id) continue;
        const f = pos(before, x); const t = pos(after, x);
        if (f !== t) changes.push({ id: x, from: f, to: t });
    }
    return { order: after, changes };
}

/** A confirmed match: the challenger who won takes the challenged's place (when above them now); the challenged winning moves nobody. */
export function moveOnResult(order: readonly number[], challenger: number, challenged: number, winner: 'challenger' | 'challenged'): { order: number[]; changes: PlaceChange[] } {
    const a = order.indexOf(challenger); const b = order.indexOf(challenged);
    if (winner !== 'challenger' || a < 0 || b < 0 || a <= b) return { order: [...order], changes: [] };
    return placeSet(order, challenger, b + 1);
}

/** The drop for inactivity: `places` down, to the bottom at most. */
export const dropBy = (order: readonly number[], id: number, places: number): { order: number[]; changes: PlaceChange[] } => {
    const i = order.indexOf(id);
    if (i < 0 || places <= 0) return { order: [...order], changes: [] };
    return placeSet(order, id, Math.min(i + 1 + places, order.length));
};

/** Every place 1..N exactly once (what the unique key and LadderPlaceSet keep). */
export const placesWhole = (positions: readonly (number | null)[]): boolean => {
    const p = positions.filter((x): x is number => x !== null).sort((x, y) => x - y);
    return p.every((x, i) => x === i + 1);
};

// ---------------------------------------------------------------------------------------------------------------------------------
// A CHALLENGE
// ---------------------------------------------------------------------------------------------------------------------------------

/** May the player at `from` challenge the one at `to`: up, at most `rangeUp` places. */
export const inRange = (from: number, to: number, rangeUp: number): boolean => to < from && from - to <= rangeUp;

/** The places a player at `from` may challenge (from the nearest up). */
export const challengePlaces = (from: number, rangeUp: number): number[] => {
    const out: number[] = [];
    for (let p = from - 1; p >= Math.max(1, from - rangeUp); p--) out.push(p);
    return out;
};

export interface ChallengeAsk {
    ladderOpen: boolean;
    challengerPos: number | null;       // null: not (actively) on the ladder
    challengedPos: number | null;
    rangeUp: number;
    challengerBusy: boolean;            // in a live challenge
    challengedBusy: boolean;
    /** the last day the challenged is safe from this challenger (they defended), or null */
    safeUntil: string | null;
    today: string;
}

/**
 * LadderChallengeCreate's checks after who and the club, in its order: the ladder open (118110), both on it (118112), the range
 * (118113), one live challenge each (118114), the safe days (118115).
 */
export function challengeRefusal(c: ChallengeAsk): number | null {
    if (!c.ladderOpen) return 118110;
    if (c.challengerPos === null || c.challengedPos === null) return 118112;
    if (!inRange(c.challengerPos, c.challengedPos, c.rangeUp)) return 118113;
    if (c.challengerBusy || c.challengedBusy) return 118114;
    if (c.safeUntil !== null && c.today <= c.safeUntil) return 118115;
    return null;
}

/** 'YYYY-MM-DD' + n days. */
export function addDays(day: string, n: number): string {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

/** The challenged's last day to answer: the day it was made + AnswerDays. */
export const answerBy = (madeDay: string, rules: Pick<LadderRules, 'AnswerDays'>): string => addDays(madeDay, rules.AnswerDays);
/** The last day to play: the day it was accepted + PlayDays. */
export const playBy = (acceptedDay: string, rules: Pick<LadderRules, 'PlayDays'>): string => addDays(acceptedDay, rules.PlayDays);
/** The last day a defender is safe from the same challenger: the day it ended + SafeDays (0 = not at all). */
export const safeUntil = (endedDay: string, rules: Pick<LadderRules, 'SafeDays'>): string | null => (rules.SafeDays > 0 ? addDays(endedDay, rules.SafeDays) : null);

/** The proposed times (LadderChallengeAnswer, 118118): 1-3, each later than now and on or before the last day to play, no two the same. */
export function timesRefusal(times: readonly string[], nowLocal: string, lastDay: string): number | null {
    if (times.length < 1 || times.length > 3) return 118118;
    const seen = new Set<string>();
    for (const t of times) {
        if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(t)) return 118118;
        const v = t.slice(0, 16);
        if (v <= nowLocal.slice(0, 16) || v.slice(0, 10) > lastDay || seen.has(v)) return 118118;
        seen.add(v);
    }
    return null;
}

export type ChallengeStatus = 'open' | 'accepted' | 'declined' | 'expired' | 'played' | 'lapsed' | 'withdrawn' | 'void';
export type ResultStatus = 'pending' | 'confirmed' | 'disputed' | 'replaced' | 'void';
/** What a challenge waits for (the app's line; the same states as the procs). */
export type WaitsFor = 'answer' | 'pick' | 'play' | 'confirm' | 'board' | 'nothing';

export function waitsFor(c: { Status: string; PickedTime: number | null; Times: number; ResultStatus: string | null }): WaitsFor {
    if (c.Status === 'open') return 'answer';
    if (c.Status !== 'accepted') return 'nothing';
    if (c.ResultStatus === 'pending') return 'confirm';
    if (c.ResultStatus === 'disputed') return 'board';
    if (c.Times > 0 && !c.PickedTime) return 'pick';
    return 'play';
}

/** An open challenge on the step's day: expired when its last day passed; counted as the rule says. */
export function expiryOutcome(answerByDay: string, day: string, rules: Pick<LadderRules, 'Unanswered'>): 'keep' | 'loss' | 'nothing' {
    if (answerByDay >= day) return 'keep';
    return rules.Unanswered === 'loss' ? 'loss' : 'nothing';
}

/** An accepted challenge with no result on the step's day: lapsed when its last day passed. */
export const lapses = (playByDay: string | null, day: string, hasResult: boolean): boolean => !hasResult && playByDay !== null && playByDay < day;

/** A pending result is confirmed by the step once its 48 hours are over (ConfirmBy <= the step's instant). */
export const confirmsByTimeout = (confirmByUtc: string, asOfUtc: string): boolean => confirmByUtc.slice(0, 19) <= asOfUtc.slice(0, 19);

/**
 * The drop for inactivity on the step's day: a player not in a live challenge whose last match (or joining) and last drop are both
 * more than DropDays ago drops DropPlaces places. Off with DropPlaces 0.
 */
export function dropDue(p: { lastPlayedDay: string | null; joinedDay: string; lastDropDay: string | null; busy: boolean }, day: string, rules: Pick<LadderRules, 'DropPlaces' | 'DropDays'>): boolean {
    if (rules.DropPlaces <= 0 || p.busy) return false;
    const since = [p.lastPlayedDay ?? p.joinedDay, p.lastDropDay ?? p.joinedDay].sort().reverse()[0];
    return addDays(since, rules.DropDays) < day;
}
