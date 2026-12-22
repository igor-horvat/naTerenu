/**
 * THE LADDER IN THE APP (Rang-lista; task 73; PLAN §4.20; docs/LAYOUT-ONE-HAND.md: one question per screen, asking on the page). Pure:
 * the screens (screens/LadderScreen -- "Moje" ☰ › Rang-lista, and a ladder's page for the board --, screens/ChallengeScreen -- one
 * challenge --, screens/KlubLadderScreen -- "Klub" ☰ › Rang-liste) read the API and draw what this says (utils/__tests__/ladderView.test.ts).
 *
 * THE RULES OFFERED HERE ARE THE API'S: `inRange`, `challengePlaces`, `challengeRefusal`, `timesRefusal`, `waitsFor`, `ladderRefusal`
 * are copies of api/src/modules/core/ladder/ladderRules.ts, and `scoreCheck` with its helpers of
 * api/src/modules/core/matchResults/matchResultRules.ts (the procs' twins); the test imports both files and runs them on the same random
 * input. The API decides again on every call. Days are Zagreb's ('YYYY-MM-DD'), times its wall clock ('YYYY-MM-DD HH:MM').
 *
 * A CHALLENGE HAS NO CHAT (PLAN §4.9 rule 1): its times and answers are fields, so nothing here opens a conversation. For a child the
 * guardians act (`MySides`, `my.Can*`); a helper sees no ladder at all (the API's 118109).
 */
import type {
    ChallengeDetail, ChallengeStatus, ClubLaddersAnswer, LadderDetail, LadderJoinScope, LadderLiveChallenge, LadderMoveReason, LadderMoveRow,
    LadderMyPlayer, LadderPlayerDetail, LadderPlayerRow, LadderResultRow, LadderSaveInput, LadderStatus, LadderUnanswered, MatchResultInput,
} from '@library/services/ladderService';
import type { ToneKind } from './tone';

type Tr = (key: string, vars?: Record<string, unknown>) => string;
type Lang = 'hr' | 'en';

// ── the API's rules, copied (ladder/ladderRules.ts) ─────────────────────────────────────────────────────────────────────────

export interface LadderRules {
    RangeUp: number; AnswerDays: number; PlayDays: number; Unanswered: LadderUnanswered; SafeDays: number; DropPlaces: number; DropDays: number;
}
export const DEFAULT_LADDER_RULES: Readonly<LadderRules> = Object.freeze({
    RangeUp: 3, AnswerDays: 7, PlayDays: 14, Unanswered: 'loss', SafeDays: 7, DropPlaces: 0, DropDays: 30,
});
export const LADDER_RANGES = Object.freeze({
    nameMin: 2, nameMax: 60, rangeMin: 1, rangeMax: 10, answerMin: 1, answerMax: 30, playMin: 1, playMax: 60,
    safeMax: 60, dropPlacesMax: 10, dropDaysMin: 7, dropDaysMax: 365, groupsMax: 20,
});
export const CONFIRM_HOURS = 48;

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
    challengerPos: number | null;
    challengedPos: number | null;
    rangeUp: number;
    challengerBusy: boolean;
    challengedBusy: boolean;
    safeUntil: string | null;
    today: string;
}
/** LadderChallengeCreate's checks after who and the club, in its order (118110, 118112, 118113, 118114, 118115). */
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

export type WaitsFor = 'answer' | 'pick' | 'play' | 'confirm' | 'board' | 'nothing';
export function waitsFor(c: { Status: string; PickedTime: number | null; Times: number; ResultStatus: string | null }): WaitsFor {
    if (c.Status === 'open') return 'answer';
    if (c.Status !== 'accepted') return 'nothing';
    if (c.ResultStatus === 'pending') return 'confirm';
    if (c.ResultStatus === 'disputed') return 'board';
    if (c.Times > 0 && !c.PickedTime) return 'pick';
    return 'play';
}

// ── the API's rules, copied (matchResults/matchResultRules.ts) ─────────────────────────────────────────────────────────────

export type ResultKind = 'sets' | 'walkover' | 'retired';
export const RESULT_KINDS: readonly ResultKind[] = ['sets', 'walkover', 'retired'];
export type SetScore = [number, number];
export type Side = 1 | 2;
export interface ScoreInput { kind: string; sets?: readonly (readonly number[])[] | null; winnerSide?: number | null; retiredSide?: number | null }
export interface ScoreOk { ok: true; winnerSide: Side; text: string; sets: SetScore[] }
export interface ScoreBad { ok: false; code: number }
export const SCORE_REFUSAL = 118119;
export const SCORE_MAX = 30;
const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

export function setWinner(a: number, b: number): 0 | 1 | 2 {
    const w = Math.max(a, b);
    const l = Math.min(a, b);
    const done = (w === 6 && l <= 4) || (w === 7 && (l === 5 || l === 6));
    if (!done) return 0;
    return a > b ? 1 : 2;
}
export function superTieBreakWinner(a: number, b: number): 0 | 1 | 2 {
    const w = Math.max(a, b);
    const l = Math.min(a, b);
    const done = w >= 10 && w - l >= 2 && (w === 10 || w - l === 2);
    if (!done) return 0;
    return a > b ? 1 : 2;
}
export const isSuperTieBreak = (a: number, b: number): boolean => Math.max(a, b) > 7;
export function scoreText(kind: ResultKind, sets: readonly SetScore[]): string {
    if (kind === 'walkover') return 'w.o.';
    const line = sets.map(([a, b]) => `${String(a)}:${String(b)}`).join(' ');
    return kind === 'retired' ? `${line}${line ? ' ' : ''}pred.` : line;
}
/** THE RULE: is this a result, who won, and the line shown (118119 otherwise). */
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
            if (won[1] === 2 || won[2] === 2) return bad;
            const [a, b] = sets[i];
            const w = i === 2 && isSuperTieBreak(a, b) ? superTieBreakWinner(a, b) : setWinner(a, b);
            if (w === 0) return bad;
            won[w]++;
        }
        if (won[1] !== 2 && won[2] !== 2) return bad;
        return { ok: true, winnerSide: won[1] === 2 ? 1 : 2, text: scoreText(kind, sets), sets };
    }
    if (input.retiredSide !== 1 && input.retiredSide !== 2) return bad;
    const won = [0, 0, 0];
    for (let i = 0; i < sets.length; i++) {
        if (won[1] === 2 || won[2] === 2) return bad;
        const [a, b] = sets[i];
        const stb = i === 2 && isSuperTieBreak(a, b);
        const w = stb ? superTieBreakWinner(a, b) : setWinner(a, b);
        const last = i === sets.length - 1;
        if (w === 0) {
            if (!last) return bad;
            if (!stb && (a > 7 || b > 7)) return bad;
            continue;
        }
        won[w]++;
    }
    if (won[1] === 2 || won[2] === 2) return bad;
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

// ── words ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** "28. 12." / "28/12": a day short, as the rows show it. */
export const shortDay = (day: string | null | undefined, lang: Lang): string => {
    if (!day) return '';
    const d = Number(day.slice(8, 10));
    const m = Number(day.slice(5, 7));
    return lang === 'en' ? `${String(d)}/${String(m)}` : `${String(d)}. ${String(m)}.`;
};
/** "28. 12. 18:00" */
export const shortTime = (local: string | null | undefined, lang: Lang): string => (local ? `${shortDay(local.slice(0, 10), lang)} ${local.slice(11, 16)}` : '');
export const placeWord = (pos: number | null | undefined, t: Tr): string => (pos ? t('ladder.place', { n: pos }) : t('ladder.offLadder'));

export const STATUS_KEY: Record<ChallengeStatus, string> = {
    open: 'ladder.status.open', accepted: 'ladder.status.accepted', declined: 'ladder.status.declined', expired: 'ladder.status.expired',
    played: 'ladder.status.played', lapsed: 'ladder.status.lapsed', withdrawn: 'ladder.status.withdrawn', void: 'ladder.status.void',
};
export const MOVE_KEY: Record<LadderMoveReason, string> = {
    join: 'ladder.move.join', challenge: 'ladder.move.challenge', no_answer: 'ladder.move.no_answer', declined: 'ladder.move.declined',
    hand: 'ladder.move.hand', inactive: 'ladder.move.inactive', leave: 'ladder.move.leave', erase: 'ladder.move.erase',
};

// ── a challenge's row: what it waits for, in my words ──────────────────────────────────────────────────────────────────────

/** Which side is mine: 1 the challenger's, 2 the challenged's, 0 none (staff); a guardian of both children takes the challenger's. */
export const mySide = (sides: number): 0 | 1 | 2 => ((sides & 1) > 0 ? 1 : (sides & 2) > 0 ? 2 : 0);

/** What a live challenge waits for, said to me: whose move it is and until when (the row's value and its tone). */
export function waitsWords(c: Pick<LadderLiveChallenge, 'Status' | 'PickedTime' | 'Times' | 'ResultStatus' | 'EnteredSide' | 'AnswerBy' | 'PlayBy' | 'MySides'>, t: Tr, lang: Lang): { word: string; tone: ToneKind | null; mine: boolean } {
    const w = waitsFor({ Status: c.Status, PickedTime: c.PickedTime ? Number(c.PickedTime) : null, Times: Number(c.Times), ResultStatus: c.ResultStatus });
    const sides = Number(c.MySides);
    const side = mySide(sides);
    if (w === 'answer') {
        const mine = (sides & 2) > 0;
        return { word: t(mine ? 'ladder.waits.answerMine' : 'ladder.waits.answer', { day: shortDay(c.AnswerBy, lang) }), tone: mine ? 'warn' : null, mine };
    }
    if (w === 'pick') {
        const mine = (sides & 1) > 0;
        return { word: t(mine ? 'ladder.waits.pickMine' : 'ladder.waits.pick'), tone: mine ? 'warn' : null, mine };
    }
    if (w === 'play') return { word: t('ladder.waits.play', { day: shortDay(c.PlayBy, lang) }), tone: null, mine: side > 0 };
    if (w === 'confirm') {
        const entered = Number(c.EnteredSide);
        const mine = (entered === 1 && (sides & 2) > 0) || (entered === 2 && (sides & 1) > 0);
        return { word: t(mine ? 'ladder.waits.confirmMine' : 'ladder.waits.confirm'), tone: mine ? 'warn' : null, mine };
    }
    if (w === 'board') return { word: t('ladder.waits.board'), tone: 'bad', mine: false };
    return { word: t(STATUS_KEY[c.Status]), tone: null, mine: false };
}

/** A live challenge as a row: "Boris Lobić → Tea Kovač", the places then, what it waits for. */
export function challengeRow(c: LadderLiveChallenge, t: Tr, lang: Lang): { title: string; line: string; value: string; tone: ToneKind | null } {
    const w = waitsWords(c, t, lang);
    const places = c.ChallengerPos && c.ChallengedPos ? `${String(c.ChallengerPos)}. → ${String(c.ChallengedPos)}.` : '';
    return { title: `${c.ChallengerName} → ${c.ChallengedName}`, line: places, value: w.word, tone: w.tone };
}

// ── a ladder's page ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** My players on it now (a place): my own record, my children (full). */
export const activeMine = (d: Pick<LadderDetail, 'mine'>): LadderMyPlayer[] => d.mine.filter((p) => p.Position !== null && Number(p.Position) > 0);

/** The page's answer: my place on top ("3. mjesto od 6"), or the ladder's size when I am not on it. */
export function ladderAnswer(d: LadderDetail, forID: number, t: Tr): { word: string; line: string; tone: ToneKind | null } {
    const me = activeMine(d).find((p) => Number(p.LadderPlayerID) === forID) ?? activeMine(d)[0];
    const total = Number(d.ladder.Players);
    if (me) {
        const several = activeMine(d).length > 1;
        return { word: t('ladder.myPlace', { n: me.Position }), line: several ? t('ladder.ofTotalFor', { total, name: me.Name }) : t('ladder.ofTotal', { total }), tone: null };
    }
    return { word: t('ladder.players', { n: total }), line: d.ladder.Status === 'closed' ? t('ladder.closedLine') : t('ladder.notOnLine'), tone: d.ladder.Status === 'closed' ? 'warn' : null };
}

export interface TargetRow { player: LadderPlayerRow; code: number | null; safeUntil: string | null }
/**
 * KOGA MOŽETE IZAZVATI: the players within my range up, each with what the API would answer (`challengeRefusal`, copied): free to
 * challenge (null), busy in a challenge (118114), safe from me after a defence (118115, with the day). Nothing when I am not on it.
 */
export function challengeTargets(d: LadderDetail, forID: number): TargetRow[] {
    const me = activeMine(d).find((p) => Number(p.LadderPlayerID) === forID);
    if (!me || me.Position === null) return [];
    const myRow = d.players.find((p) => Number(p.LadderPlayerID) === forID);
    const out: TargetRow[] = [];
    for (const place of challengePlaces(Number(me.Position), Number(d.ladder.RangeUp))) {
        const row = d.players.find((p) => Number(p.Position) === place);
        if (!row || Number(row.LadderPlayerID) === forID) continue;
        const safe = d.safe.find((s) => Number(s.ChallengerID) === forID && Number(s.ChallengedID) === Number(row.LadderPlayerID))?.SafeUntil ?? null;
        const code = challengeRefusal({
            ladderOpen: d.ladder.Status === 'open', challengerPos: Number(me.Position), challengedPos: Number(row.Position), rangeUp: Number(d.ladder.RangeUp),
            challengerBusy: Number(myRow?.Busy ?? me.Busy ?? 0) === 1, challengedBusy: Number(row.Busy) === 1, safeUntil: safe, today: d.ladder.Today,
        });
        out.push({ player: row, code, safeUntil: safe });
    }
    return out;
}
/** Why a target cannot be challenged now, in words ('' = it can). */
export function targetLine(r: TargetRow, t: Tr, lang: Lang): string {
    if (r.code === null) return '';
    if (r.code === 118114) return t('ladder.targetBusy');
    if (r.code === 118115) return t('ladder.targetSafe', { day: shortDay(r.safeUntil, lang) });
    if (r.code === 118110) return t('ladder.closedLine');
    return t('ladder.targetNo');
}

/** A player's row on the ladder: "3. Tea Kovač", played / won, "u izazovu". */
export function playerRow(p: LadderPlayerRow, t: Tr): { title: string; line: string; value: string } {
    const played = Number(p.Played);
    return {
        title: `${String(p.Position)}. ${p.Name}`,
        line: played > 0 ? t('ladder.playedWon', { played, won: Number(p.Won) }) : t('ladder.noMatches'),
        value: Number(p.Busy) === 1 ? t('ladder.busyWord') : Number(p.Mine) === 1 ? t('ladder.mineWord') : '',
    };
}

/** A closed challenge as a row of the ladder's results. */
export function resultRow(r: LadderResultRow, t: Tr, lang: Lang): { title: string; line: string; value: string } {
    const winner = r.Outcome === 'challenger' ? r.ChallengerName : r.Outcome === 'challenged' ? r.ChallengedName : '';
    const line = [shortDay(r.ClosedDay, lang), Number(r.Moved) === 1 ? t('ladder.movedWord') : ''].filter(Boolean).join(' · ');
    return {
        title: `${r.ChallengerName} → ${r.ChallengedName}`,
        line: winner ? `${t('ladder.winner', { name: winner })}${line ? ` · ${line}` : ''}` : line,
        value: r.ScoreText || t(STATUS_KEY[r.Status]),
    };
}

/** One of a player's results: "Pobjeda · Tea Kovač", the score, the day. */
export function playerResultRow(r: LadderPlayerDetail['results'][number], t: Tr, lang: Lang): { title: string; line: string; value: string } {
    const played = r.Status === 'played';
    return {
        title: played ? t(Number(r.Won) === 1 ? 'ladder.wonAgainst' : 'ladder.lostAgainst', { name: r.OpponentName }) : `${t(STATUS_KEY[r.Status])} · ${r.OpponentName}`,
        line: [shortDay(r.ClosedDay, lang), Number(r.Moved) === 1 ? t('ladder.movedWord') : ''].filter(Boolean).join(' · '),
        value: r.ScoreText,
    };
}

/** A logged move: "5. → 3.", why, who and when ("Pomaci"). A staff-only note shows only where the API sent it. */
export function moveRow(m: LadderMoveRow, t: Tr, lang: Lang): { title: string; line: string; value: string } {
    const from = m.FromPos ? `${String(m.FromPos)}.` : '—';
    const to = m.ToPos ? `${String(m.ToPos)}.` : '—';
    const by = m.ByName ? m.ByName : '';
    return {
        title: m.Name ? `${m.Name}: ${from} → ${to}` : `${from} → ${to}`,
        line: [t(MOVE_KEY[m.Reason]), m.Note ? `«${m.Note}»` : '', by, shortDay(m.At?.slice(0, 10), lang)].filter(Boolean).join(' · '),
        value: '',
    };
}

/** The rules in one line for the ladder's facts: "do 3 mjesta gore · odgovor 7 dana · igra 14 dana". */
export function rulesFacts(r: LadderRules, t: Tr): Array<readonly [string, string]> {
    return [
        [t('ladder.rule.range'), t('ladder.rule.rangeValue', { n: r.RangeUp })],
        [t('ladder.rule.answer'), t('ladder.rule.days', { n: r.AnswerDays })],
        [t('ladder.rule.play'), t('ladder.rule.days', { n: r.PlayDays })],
        [t('ladder.rule.unanswered'), t(r.Unanswered === 'loss' ? 'ladder.rule.loss' : 'ladder.rule.nothing')],
        [t('ladder.rule.safe'), Number(r.SafeDays) > 0 ? t('ladder.rule.days', { n: r.SafeDays }) : t('ladder.rule.off')],
        [t('ladder.rule.drop'), Number(r.DropPlaces) > 0 ? t('ladder.rule.dropValue', { places: r.DropPlaces, days: r.DropDays }) : t('ladder.rule.off')],
    ];
}

/** Pridruži se: whom I may put on it (my record, my children as a full guardian), never a helper -- the API sends no other. */
export const joinChoices = (d: Pick<LadderDetail, 'joinable' | 'ladder'>): LadderDetail['joinable'] =>
    d.ladder.Status === 'open' ? d.joinable.filter((m) => m.Level === 'own' || m.Level === 'full') : [];

// ── one challenge's page ────────────────────────────────────────────────────────────────────────────────────────────────

type ChallengeRowOf = ChallengeDetail['challenge'];
/** The proposed times, numbered as the API numbers them (1-3). */
export const proposedTimes = (c: Pick<ChallengeRowOf, 'Time1' | 'Time2' | 'Time3'>): Array<{ n: 1 | 2 | 3; local: string }> =>
    ([[1, c.Time1], [2, c.Time2], [3, c.Time3]] as const).filter((x): x is readonly [1 | 2 | 3, string] => !!x[1]).map(([n, local]) => ({ n, local }));
/** The time agreed: the one picked, or the only one proposed. */
export function agreedTime(c: Pick<ChallengeRowOf, 'Time1' | 'Time2' | 'Time3' | 'PickedTime'>): string | null {
    const times = proposedTimes(c);
    if (c.PickedTime) return times.find((x) => x.n === Number(c.PickedTime))?.local ?? null;
    return times.length === 1 ? times[0].local : null;
}

/** The page's answer: what it waits for (or how it ended) in my words. */
export function challengeAnswer(d: ChallengeDetail, t: Tr, lang: Lang): { word: string; tone: ToneKind | null; line: string } {
    const c = d.challenge;
    const line = `${c.LadderName} · ${c.ClubName}`;
    if (Number(c.Live) === 1) {
        const w = waitsWords({
            Status: c.Status, PickedTime: c.PickedTime, Times: proposedTimes(c).length, ResultStatus: d.result?.Status ?? null, EnteredSide: d.result?.EnteredSide ?? null,
            AnswerBy: c.AnswerBy, PlayBy: c.PlayBy, MySides: Number(d.my.Sides),
        }, t, lang);
        return { word: w.word, tone: w.tone, line };
    }
    if (c.Status === 'played' && c.Outcome) {
        const winner = c.Outcome === 'challenger' ? c.ChallengerName : c.ChallengedName;
        return { word: t('ladder.winner', { name: winner }), tone: 'good', line };
    }
    return { word: t(STATUS_KEY[c.Status]), tone: c.Status === 'void' ? 'warn' : null, line };
}

/** The facts: the two players (places then and now), the deadlines, the times, the court, the rule for no answer. */
export function challengeFacts(d: ChallengeDetail, t: Tr, lang: Lang): Array<readonly [string, string]> {
    const c = d.challenge;
    const nowOf = (then: number, now: number | null): string => (now && Number(now) !== Number(then) ? ` (${t('ladder.nowAt', { n: now })})` : '');
    const out: Array<readonly [string, string]> = [
        [t('ladder.challenger'), `${c.ChallengerName} · ${placeWord(c.ChallengerPos, t)}${nowOf(c.ChallengerPos, c.ChallengerNow)}`],
        [t('ladder.challenged'), `${c.ChallengedName} · ${placeWord(c.ChallengedPos, t)}${nowOf(c.ChallengedPos, c.ChallengedNow)}`],
    ];
    if (c.Status === 'open') {
        out.push([t('ladder.answerBy'), shortDay(c.AnswerBy, lang)]);
        out.push([t('ladder.rule.unanswered'), t(c.Unanswered === 'loss' ? 'ladder.unansweredLoss' : 'ladder.unansweredNothing')]);
    }
    if (c.Status === 'accepted' && c.PlayBy) out.push([t('ladder.playBy'), shortDay(c.PlayBy, lang)]);
    const agreed = agreedTime(c);
    if (agreed) out.push([t('ladder.agreedTime'), shortTime(agreed, lang)]);
    else if (proposedTimes(c).length > 0) out.push([t('ladder.proposed'), proposedTimes(c).map((x) => shortTime(x.local, lang)).join(' · ')]);
    if (d.booking) out.push([t('ladder.court'), `${d.booking.CourtName} · ${shortTime(d.booking.StartLocal, lang)}`]);
    if (d.result) {
        const how = d.result.Status === 'confirmed' && d.result.ConfirmedHow ? t(`ladder.confirmedHow.${d.result.ConfirmedHow}`) : t(`ladder.result.${d.result.Status}`);
        out.push([t('ladder.resultFact'), `${d.result.ScoreText} · ${how}`]);
        if (d.result.EnteredByName) out.push([t('ladder.enteredBy'), d.result.EnteredByName]);
        if (d.result.Status === 'disputed' && d.result.DisputeReason) out.push([t('ladder.disputeReason'), d.result.DisputeReason]);
        if (d.result.Decision) out.push([t('ladder.decisionFact'), `${t(`ladder.decision.${d.result.Decision}`)}${d.result.DecisionNote ? ` · «${d.result.DecisionNote}»` : ''}`]);
    }
    return out;
}

export type ChallengeAction = 'answer' | 'pick' | 'book' | 'enter' | 'confirm' | 'decide' | 'withdraw';
/** What the page offers, exactly what the API's `my.Can*` say, in this order (the first is the bottom button). */
export function challengeActions(my: ChallengeDetail['my']): ChallengeAction[] {
    const out: ChallengeAction[] = [];
    if (Number(my.CanAnswer) === 1) out.push('answer');
    if (Number(my.CanConfirm) === 1) out.push('confirm');
    if (Number(my.CanDecide) === 1) out.push('decide');
    if (Number(my.CanPick) === 1) out.push('pick');
    if (Number(my.CanBook) === 1) out.push('book');
    if (Number(my.CanEnter) === 1) out.push('enter');
    if (Number(my.CanWithdraw) === 1) out.push('withdraw');
    return out;
}

/**
 * REZERVIRAJ TEREN from an accepted challenge (task 70's booking): for my side's player, with the other side's as the player beside
 * them, on the agreed day and hour. The API lets the opponent be booked whatever the club's list switch says (BookingCreate's
 * challenge exception) and links the booking to the challenge afterwards (`booking`).
 */
export function challengeBookingPreset(d: ChallengeDetail): { clubID: number; forMemberID: number; playerMemberID: number; playerName: string; day: string | null; start: string | null } | null {
    const c = d.challenge;
    const side = mySide(Number(d.my.Sides));
    if (side === 0 || Number(d.my.CanBook) !== 1) return null;
    const mine = side === 1 ? c.ChallengerMemberID : c.ChallengedMemberID;
    const other = side === 1 ? c.ChallengedMemberID : c.ChallengerMemberID;
    if (!mine || !other) return null;
    const agreed = agreedTime(c);
    return {
        clubID: Number(c.ClubID), forMemberID: Number(mine), playerMemberID: Number(other), playerName: side === 1 ? c.ChallengedName : c.ChallengerName,
        day: agreed ? agreed.slice(0, 10) : null, start: agreed,
    };
}

// ── Prihvaćam: the proposed times ───────────────────────────────────────────────────────────────────────────────────────

/** The phone's wall clock now ('YYYY-MM-DD HH:MM'). */
export function localNow(d: Date = new Date()): string {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${String(d.getFullYear())}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
/** The last day a time may be on: today + the ladder's days to play (LadderChallengeAnswer's PlayBy). */
export const timesLastDay = (c: Pick<ChallengeRowOf, 'Today' | 'PlayDays'>): string => addDays(c.Today, Number(c.PlayDays));
/** The first time offered: tomorrow at 18:00; a next one the day after the last, at the same hour. */
export function nextTime(times: readonly string[], today: string, lastDay: string): string {
    const last = times[times.length - 1];
    const day = last ? addDays(last.slice(0, 10), 1) : addDays(today, 1);
    return `${day > lastDay ? lastDay : day} ${last ? last.slice(11, 16) : '18:00'}`;
}
export const MAX_TIMES = 3;
/** Why Pošalji is off (the API's own check, `timesRefusal`), or null. */
export function timesReason(times: readonly string[], nowLocal: string, lastDay: string, t: Tr): string | null {
    if (times.length === 0) return t('ladder.timesNone');
    return timesRefusal(times, nowLocal, lastDay) === null ? null : t('ladder.timesBad');
}

// ── Upiši rezultat ──────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ResultDraft { kind: ResultKind | null; line: string; winnerSide: 0 | 1 | 2; retiredSide: 0 | 1 | 2 }
export const emptyResult = (): ResultDraft => ({ kind: null, line: '', winnerSide: 0, retiredSide: 0 });
export type ResultStep = 'kind' | 'score' | 'side' | 'summary';
/** One question a page: Kako je završilo? → the sets (from the challenger's side) → who won a walkover / who gave up → the summary. */
export function resultSteps(kind: ResultKind | null): ResultStep[] {
    if (kind === 'walkover') return ['kind', 'side', 'summary'];
    if (kind === 'retired') return ['kind', 'score', 'side', 'summary'];
    return ['kind', 'score', 'summary'];
}
const draftSets = (dr: ResultDraft): SetScore[] | null => (dr.kind === 'walkover' ? [] : dr.kind === 'retired' && dr.line.trim() === '' ? [] : parseSets(dr.line));
/** The API's own check of the draft (`scoreCheck`, copied). */
export function resultCheck(dr: ResultDraft): ScoreOk | ScoreBad {
    const sets = draftSets(dr);
    if (!dr.kind || sets === null) return { ok: false, code: SCORE_REFUSAL };
    return scoreCheck({ kind: dr.kind, sets, winnerSide: dr.winnerSide || null, retiredSide: dr.retiredSide || null });
}
/** What Spremi sends (null while it is not a result). */
export function resultBody(dr: ResultDraft): MatchResultInput | null {
    const c = resultCheck(dr);
    if (!c.ok || !dr.kind) return null;
    if (dr.kind === 'walkover') return { Kind: 'walkover', WinnerSide: dr.winnerSide };
    if (dr.kind === 'retired') return { Kind: 'retired', Sets: c.sets, RetiredSide: dr.retiredSide };
    return { Kind: 'sets', Sets: c.sets };
}
/** Why a step's Dalje is off, or null. */
export function resultStepReason(dr: ResultDraft, step: ResultStep, t: Tr): string | null {
    if (step === 'kind') return dr.kind ? null : t('ladder.resultPickKind');
    if (step === 'side') {
        const s = dr.kind === 'walkover' ? dr.winnerSide : dr.retiredSide;
        return s ? null : t('ladder.resultPickSide');
    }
    if (step === 'score') {
        if (dr.kind === 'retired') return draftSets(dr) === null ? t('ladder.resultBad') : null;
        return resultCheck(dr).ok ? null : t('ladder.resultBad');
    }
    return resultCheck(dr).ok ? null : t('ladder.resultBad');
}
/** The summary's line: the score and the winner's name. */
export function resultSummary(dr: ResultDraft, names: { challenger: string; challenged: string }, t: Tr): string {
    const c = resultCheck(dr);
    if (!c.ok) return t('ladder.resultBad');
    return `${c.text} · ${t('ladder.winner', { name: c.winnerSide === 1 ? names.challenger : names.challenged })}`;
}

export const DISPUTE_MIN = 3;
export const disputeReasonOk = (s: string): boolean => s.trim().length >= DISPUTE_MIN && s.trim().length <= 300;
export const MOVE_REASON_MIN = 3;
export const moveReasonOk = (s: string): boolean => s.trim().length >= MOVE_REASON_MIN && s.trim().length <= 300;

// ── "Klub" › Rang-liste ─────────────────────────────────────────────────────────────────────────────────────────────────

export function clubLadderRow(l: ClubLaddersAnswer['ladders'][number], t: Tr): { title: string; line: string; value: string; tone: ToneKind | null } {
    const disputes = Number(l.Disputes);
    return {
        title: l.Name,
        line: [l.Sport, t('ladder.players', { n: Number(l.Players) }), l.Status === 'closed' ? t('ladder.closedWord') : ''].filter(Boolean).join(' · '),
        value: disputes > 0 ? t('ladder.disputesN', { n: disputes }) : Number(l.Live) > 0 ? t('ladder.liveN', { n: Number(l.Live) }) : '',
        tone: disputes > 0 ? 'bad' : null,
    };
}
export function clubLaddersAnswer(a: ClubLaddersAnswer, t: Tr): { word: string; line: string; tone: ToneKind | null } {
    const n = a.disputes.length;
    if (n > 0) return { word: t('ladder.disputesN', { n }), line: t('ladder.disputesLine'), tone: 'bad' };
    return { word: t('ladder.laddersN', { n: a.ladders.length }), line: a.ladders.length === 0 ? t('ladder.noLadders') : t('ladder.noDisputes'), tone: null };
}

export interface LadderDraft extends LadderRules { LadderID: number; SectionID: number; Name: string; JoinScope: LadderJoinScope; GroupIDs: number[]; Status: LadderStatus }
export const emptyLadder = (sections: ClubLaddersAnswer['sections']): LadderDraft => ({
    ...DEFAULT_LADDER_RULES, LadderID: 0, SectionID: sections.length === 1 ? Number(sections[0].SectionID) : 0, Name: '', JoinScope: 'all', GroupIDs: [], Status: 'open',
});
export const ladderDraftOf = (l: ClubLaddersAnswer['ladders'][number]): LadderDraft => ({
    LadderID: Number(l.LadderID), SectionID: Number(l.SectionID), Name: l.Name, JoinScope: l.JoinScope, Status: l.Status,
    GroupIDs: String(l.GroupIDs ?? '').split(',').map(Number).filter((n) => n > 0),
    RangeUp: Number(l.RangeUp), AnswerDays: Number(l.AnswerDays), PlayDays: Number(l.PlayDays), Unanswered: l.Unanswered, SafeDays: Number(l.SafeDays),
    DropPlaces: Number(l.DropPlaces), DropDays: Number(l.DropDays),
});
export type LadderFormStep = 'name' | 'sport' | 'scope' | 'groups' | 'summary';
/** The form's walk: Naziv → Koji sport? (with more than one racket section) → Tko se može pridružiti? → (Koje grupe?) → the summary. */
export function ladderFormSteps(sections: number, scope: LadderJoinScope): LadderFormStep[] {
    return ['name', ...(sections > 1 ? ['sport' as const] : []), 'scope', ...(scope === 'groups' ? ['groups' as const] : []), 'summary'];
}
/** The groups offered for "Odabrane grupe": the section's own, and the ones with no section. */
export const ladderGroups = (a: Pick<ClubLaddersAnswer, 'groups'>, sectionID: number): ClubLaddersAnswer['groups'] =>
    a.groups.filter((g) => g.SectionID === null || Number(g.SectionID) === 0 || Number(g.SectionID) === sectionID);
export const toggleGroup = (ids: readonly number[], id: number): number[] => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
/** What Spremi sends. */
export const ladderBody = (d: LadderDraft): LadderSaveInput => ({
    ...(d.LadderID ? { LadderID: d.LadderID } : {}), SectionID: d.SectionID, Name: d.Name.trim(), JoinScope: d.JoinScope,
    GroupIDs: d.JoinScope === 'groups' ? d.GroupIDs : [], Status: d.Status,
    RangeUp: d.RangeUp, AnswerDays: d.AnswerDays, PlayDays: d.PlayDays, Unanswered: d.Unanswered, SafeDays: d.SafeDays, DropPlaces: d.DropPlaces, DropDays: d.DropDays,
});
/** Why a step (or Spremi) is off: the API's own check (`ladderRefusal`, copied), said where it belongs. */
export function ladderStepReason(d: LadderDraft, step: LadderFormStep, t: Tr): string | null {
    const name = d.Name.trim();
    if (step === 'name') return name.length < LADDER_RANGES.nameMin || name.length > LADDER_RANGES.nameMax ? t('ladder.form.nameShort') : null;
    if (step === 'sport') return d.SectionID > 0 ? null : t('ladder.form.pickSport');
    if (step === 'groups') return d.GroupIDs.length > 0 ? null : t('ladder.form.pickGroups');
    if (step === 'scope') return null;
    if (d.SectionID <= 0) return t('ladder.form.pickSport');
    return ladderRefusal(d) === null ? null : t('ladder.form.bad');
}
/** The summary's rule rows and their Steppers (the API's ranges). */
export const RULE_STEPPERS = [
    { key: 'RangeUp', label: 'ladder.rule.range', min: LADDER_RANGES.rangeMin, max: LADDER_RANGES.rangeMax },
    { key: 'AnswerDays', label: 'ladder.rule.answer', min: LADDER_RANGES.answerMin, max: LADDER_RANGES.answerMax },
    { key: 'PlayDays', label: 'ladder.rule.play', min: LADDER_RANGES.playMin, max: LADDER_RANGES.playMax },
    { key: 'SafeDays', label: 'ladder.rule.safe', min: 0, max: LADDER_RANGES.safeMax },
    { key: 'DropPlaces', label: 'ladder.rule.dropPlaces', min: 0, max: LADDER_RANGES.dropPlacesMax },
    { key: 'DropDays', label: 'ladder.rule.dropDays', min: LADDER_RANGES.dropDaysMin, max: LADDER_RANGES.dropDaysMax },
] as const;
export type RuleKey = (typeof RULE_STEPPERS)[number]['key'];
export function ruleValue(d: LadderDraft, key: RuleKey, t: Tr): string {
    const n = Number(d[key]);
    if (key === 'RangeUp') return t('ladder.rule.rangeValue', { n });
    if (key === 'DropPlaces') return n > 0 ? t('ladder.rule.placesValue', { n }) : t('ladder.rule.off');
    if (key === 'SafeDays' && n === 0) return t('ladder.rule.off');
    return t('ladder.rule.days', { n });
}

/** Pomakni ručno: the places a player may be put on (every place but theirs). */
export const movePlaces = (count: number, from: number): number[] => Array.from({ length: count }, (_, i) => i + 1).filter((p) => p !== from);

/** Što je ovo? on the ladder's page and the challenge's (the texts in order; utils/whatIsView.ts). */
export const LADDER_WHAT_IS = ['ladder.whatIs.lead', 'ladder.whatIs.rule', 'ladder.whatIs.result', 'ladder.whatIs.noChat'] as const;
export const KLUB_LADDER_WHAT_IS = ['ladder.whatIs.klubLead', 'ladder.whatIs.rule', 'ladder.whatIs.hand'] as const;
