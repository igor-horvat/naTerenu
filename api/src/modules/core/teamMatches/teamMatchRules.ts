/**
 * A TEAM'S MATCHES: THE RULES BY SPORT, PURE (PLAN §4.24; task 79). The squad, the lineup, the taps of the match as it is played,
 * the score, the minutes and the season's numbers, the age limit for goals per child, the public names, the fixtures' CSV.
 * KEPT APART FROM THE RACKET CLUBS' RESULTS (MatchResults, TournamentMatches: tasks 73, 74): a team match is an EVENT of the
 * calendar (kind 'match', task 16) of a group of a TEAM sport, keyed like its RSVP and its attendance sheet by (EventID, OccurDate).
 *
 * THE TWINS: the procs check the same values (TeamMatchSportFill carries TEAM_MATCH_SPORTS between its MATCH-SPORTS-BEGIN / END
 * markers; teamMatches.spec.ts holds the two together), TeamMatchScoreFill works the score out as `scoreOf` does
 * (teamMatches.db.spec.ts on random taps), and the app's utils/teamMatchView.ts copies the rules its pages need (the app's bundle
 * reaches nothing outside the app; its utils/__tests__/teamMatchView.test.ts imports this file and holds every copy to it).
 *
 *   THE SIX SPORTS WITH A LINEUP (Sports.Code = foldText of the Croatian name): positions, how many start, the bench, the shirt
 *   numbers, the periods, what the scorer taps. ANY OTHER TEAM SPORT (one our admin adds with the kind 'team') gets THE PLAIN LIST:
 *   who starts and who is on the bench, numbers, no positions. A racket or an individual sport has no team match at all.
 *   THE MEDICAL BLOCK (Zakon o sportu čl. 15: a valid certificate to compete): every sport below blocks a player whose certificate
 *   is expired or missing on the match's day (task 20's MedicalStatusFill; 'expiring' is still valid). The field stays per sport so
 *   a sport added later can only warn.
 *   THE MINUTE of a tap is the phone's clock since its period's start, capped at the period's length, plus the periods before it
 *   (football's 46th minute is the second half's first). Exact where the clock runs (football, the plain list), AN ESTIMATE where
 *   it stops (futsal, handball, basketball, water polo: shown with "≈"), none for volleyball (sets, no clock).
 */

export type TapKind = 'goal' | 'point' | 'yellow' | 'red' | 'suspension' | 'foul' | 'sub';
export type ControlKind = 'period_start' | 'period_end' | 'end' | 'undo';
export type TeamMatchEventKind = TapKind | ControlKind;
export const TAP_KINDS: readonly TapKind[] = ['goal', 'point', 'yellow', 'red', 'suspension', 'foul', 'sub'];
export const CONTROL_KINDS: readonly ControlKind[] = ['period_start', 'period_end', 'end', 'undo'];
export const EVENT_KINDS: readonly TeamMatchEventKind[] = [...TAP_KINDS, ...CONTROL_KINDS];

export type ScoreKind = 'goals' | 'points' | 'sets';
export type ClockKind = 'running' | 'stopped' | 'none';
export type PeriodWord = 'half' | 'quarter' | 'set' | 'period';

export interface TeamMatchSport {
    /** Sports.Code; '' = the plain list (any other team sport). */
    code: string;
    /** Positions and a goalkeeper (false: a plain list of who starts). */
    lineup: boolean;
    onFieldMin: number;
    onFieldMax: number;
    /** The squad at most: the starters and the bench. */
    squadMax: number;
    numberMin: number;
    numberMax: number;
    /** The position codes, in the order the app offers them (texts: app `match.position.<code>`). */
    positions: readonly string[];
    /** The position a lineup must have exactly one starter in ('' = none). */
    goalkeeper: string;
    /** The usual periods and their minutes (a youth match sets its own: PERIOD_LIMITS). */
    periods: number;
    periodMinutes: number;
    /** Extra periods after the regular ones (extra time, overtime) and their minutes. */
    extraPeriods: number;
    extraMinutes: number;
    periodWord: PeriodWord;
    score: ScoreKind;
    /** What the scorer taps for us (goal / point by the other side is always there). */
    taps: readonly TapKind[];
    clock: ClockKind;
    /** A valid medical certificate on the match's day or no place in the squad. */
    medicalBlock: boolean;
}

/** THE ONE LIST (the proc's twin between MATCH-SPORTS-BEGIN / END in TeamMatchSportFill). */
export const TEAM_MATCH_SPORTS: readonly TeamMatchSport[] = [
    {
        code: 'nogomet', lineup: true, onFieldMin: 5, onFieldMax: 11, squadMax: 23, numberMin: 1, numberMax: 99,
        positions: ['GK', 'DF', 'MF', 'FW'], goalkeeper: 'GK', periods: 2, periodMinutes: 45, extraPeriods: 2, extraMinutes: 15,
        periodWord: 'half', score: 'goals', taps: ['goal', 'yellow', 'red', 'sub'], clock: 'running', medicalBlock: true,
    },
    {
        code: 'futsal', lineup: true, onFieldMin: 5, onFieldMax: 5, squadMax: 14, numberMin: 1, numberMax: 99,
        positions: ['GK', 'FX', 'WG', 'PV'], goalkeeper: 'GK', periods: 2, periodMinutes: 20, extraPeriods: 2, extraMinutes: 5,
        periodWord: 'half', score: 'goals', taps: ['goal', 'yellow', 'red', 'sub'], clock: 'stopped', medicalBlock: true,
    },
    {
        code: 'rukomet', lineup: true, onFieldMin: 7, onFieldMax: 7, squadMax: 16, numberMin: 1, numberMax: 99,
        positions: ['GK', 'LW', 'LB', 'CB', 'RB', 'RW', 'PV'], goalkeeper: 'GK', periods: 2, periodMinutes: 30, extraPeriods: 2, extraMinutes: 5,
        periodWord: 'half', score: 'goals', taps: ['goal', 'yellow', 'suspension', 'red', 'sub'], clock: 'stopped', medicalBlock: true,
    },
    {
        code: 'kosarka', lineup: true, onFieldMin: 5, onFieldMax: 5, squadMax: 12, numberMin: 0, numberMax: 99,
        positions: ['PG', 'SG', 'SF', 'PF', 'C'], goalkeeper: '', periods: 4, periodMinutes: 10, extraPeriods: 4, extraMinutes: 5,
        periodWord: 'quarter', score: 'points', taps: ['goal', 'foul', 'sub'], clock: 'stopped', medicalBlock: true,
    },
    {
        code: 'odbojka', lineup: true, onFieldMin: 6, onFieldMax: 6, squadMax: 14, numberMin: 1, numberMax: 99,
        positions: ['S', 'OH', 'MB', 'OP', 'L'], goalkeeper: '', periods: 5, periodMinutes: 0, extraPeriods: 0, extraMinutes: 0,
        periodWord: 'set', score: 'sets', taps: ['point', 'yellow', 'red', 'sub'], clock: 'none', medicalBlock: true,
    },
    {
        code: 'vaterpolo', lineup: true, onFieldMin: 7, onFieldMax: 7, squadMax: 15, numberMin: 1, numberMax: 15,
        positions: ['GK', 'CF', 'CB', 'WG', 'PT'], goalkeeper: 'GK', periods: 4, periodMinutes: 8, extraPeriods: 0, extraMinutes: 0,
        periodWord: 'quarter', score: 'goals', taps: ['goal', 'suspension', 'red', 'sub'], clock: 'stopped', medicalBlock: true,
    },
];

/** Any other team sport: a plain list of who starts and who is on the bench. */
export const PLAIN_LIST: TeamMatchSport = {
    code: '', lineup: false, onFieldMin: 1, onFieldMax: 30, squadMax: 40, numberMin: 0, numberMax: 99,
    positions: [], goalkeeper: '', periods: 2, periodMinutes: 30, extraPeriods: 2, extraMinutes: 10,
    periodWord: 'period', score: 'goals', taps: ['goal', 'yellow', 'red', 'sub'], clock: 'running', medicalBlock: true,
};

/** A sport's rules by its code: one of the six, else the plain list (the kind is checked elsewhere: only 'team' has matches). */
export const sportRulesOf = (code: string | null | undefined): TeamMatchSport =>
    TEAM_MATCH_SPORTS.find((s) => s.code === String(code ?? '')) ?? PLAIN_LIST;

/** The periods a match may set (a youth match plays shorter or fewer), and the volleyball sets: best of 3 or of 5. */
export const PERIOD_LIMITS = { countMin: 1, countMax: 4, minutesMin: 5, minutesMax: 60 } as const;
export const SET_CHOICES = [3, 5] as const;

export const LIMITS = {
    competitionMax: 80, squadMax: 40, eventsMax: 200, minuteMax: 300, pointsMax: 3, scoreMax: 999,
    csvRowsMax: 200, csvBytesMax: 100_000, opponentMax: 120, placeMax: 120,
} as const;

/** THE AGE LIMIT for goals per child and rankings (PLAN §9 question 31: under 12 by default; a club may only make it stricter). */
export const STATS_MIN_AGE_DEFAULT = 12;
export const STATS_MIN_AGE_MAX = 18;

/** The codes the procs answer for the same values (errorCode.service.ts). */
export const CODES = {
    none: 191, notMatch: 192, notPicker: 193, notYes: 194, medical: 195, squadFull: 196, notInSquad: 197, number: 198, position: 199,
    startersFull: 200, incomplete: 201, otherScorer: 202, notYet: 203, cancelled: 204, tapKind: 205, undo: 206, period: 207,
    finished: 208, nobodyToCall: 209, csvRow: 210, csvDuplicate: 211, notAllowed: 212, noGroup: 213, sub: 214, ageLimit: 215, tooMany: 216,
} as const;
/** The full error code of CODES' short one (118000 + n). */
export const code = (n: number): number => 118000 + n;

/** When the players see the lineup: at once, from the meet time, from the start, or when the coach shows it (manual). */
export const LINEUP_SHOW = ['manual', 'now', 'meet', 'start'] as const;
export type LineupShow = (typeof LINEUP_SHOW)[number];
export const VENUES = ['home', 'away', 'neutral'] as const;
export type Venue = (typeof VENUES)[number];

// ===================================================================================================================================
// THE PERIODS AND THE MINUTE
// ===================================================================================================================================

/** The length of period p (1-based) of a match that plays `periods` of `minutes` (an extra one the sport's extra minutes). */
export function periodLength(sport: TeamMatchSport, periods: number, minutes: number, p: number): number {
    if (sport.clock === 'none') return 0;
    return p <= periods ? minutes : sport.extraMinutes;
}
/** The minutes before period p starts. */
export function periodOffset(sport: TeamMatchSport, periods: number, minutes: number, p: number): number {
    let off = 0;
    for (let i = 1; i < p; i++) off += periodLength(sport, periods, minutes, i);
    return off;
}
/** The most periods a match may have: the regular ones and the sport's extra ones. */
export const periodsMax = (sport: TeamMatchSport, periods: number): number => periods + sport.extraPeriods;

/**
 * THE MINUTE OF A TAP (the phone works it out; the API stores what it got): the periods before, then the whole minutes since the
 * period started plus one (a goal 30 s in is the 1st minute), capped at the period's length. Volleyball has none (null). A tap
 * before its period started counts as the period's first minute.
 */
export function minuteAt(sport: TeamMatchSport, periods: number, minutes: number, period: number, periodStartMs: number | null, tapMs: number): number | null {
    if (sport.clock === 'none') return null;
    const len = periodLength(sport, periods, minutes, period);
    const off = periodOffset(sport, periods, minutes, period);
    if (periodStartMs === null) return off + 1;
    const into = Math.max(0, Math.floor((tapMs - periodStartMs) / 60_000)) + 1;
    return off + Math.min(len, into);
}

// ===================================================================================================================================
// THE SQUAD AND THE LINEUP
// ===================================================================================================================================

export type MedicalState = 'valid' | 'expiring' | 'expired' | 'missing';
/** Who may not be called: a certificate expired or missing on the match's day, where the sport blocks. */
export const medicalBlocks = (sport: TeamMatchSport, status: string | null | undefined): boolean =>
    sport.medicalBlock && (status === 'expired' || status === 'missing' || !status);

export interface SquadCandidate { MemberID: number; Answer: 'yes' | 'no' | null; Medical?: string | null }
/**
 * MatchSquadSet's checks in its order: everybody picked on the occurrence's list and, while the event asks RSVP, answered
 * "Dolazim" (118194); at most the sport's squad (118196); no blocked certificate (118195). 0 = fine.
 */
export function squadRefusal(sport: TeamMatchSport, rsvpOn: boolean, candidates: readonly SquadCandidate[], picked: readonly number[]): number {
    const byID = new Map(candidates.map((c) => [c.MemberID, c]));
    const ids = [...new Set(picked)];
    for (const id of ids) {
        const c = byID.get(id);
        if (!c || (rsvpOn && c.Answer !== 'yes')) return code(CODES.notYes);
    }
    if (ids.length > sport.squadMax) return code(CODES.squadFull);
    for (const id of ids) if (medicalBlocks(sport, byID.get(id)?.Medical ?? null)) return code(CODES.medical);
    return 0;
}

export interface LineupLine { MemberID: number; Starter: number; Position: string; ShirtNo: number | null; Captain?: number }
/**
 * MatchLineupSet's checks in its order: every line a player of the squad (118197), a position of the sport (118199; the plain list
 * none), a shirt number within the sport's range and nobody else's (118198), the starters not over the most (118200); a lineup the
 * players will see (`show` not 'manual') COMPLETE -- the starters within the sport's range and exactly one goalkeeper where it has
 * one (118201). 0 = fine.
 */
export function lineupRefusal(sport: TeamMatchSport, squad: readonly number[], lines: readonly LineupLine[], show: LineupShow): number {
    const inSquad = new Set(squad);
    for (const l of lines) if (!inSquad.has(l.MemberID)) return code(CODES.notInSquad);
    for (const l of lines) {
        const p = String(l.Position ?? '');
        if (p !== '' && !sport.positions.includes(p)) return code(CODES.position);
    }
    const seen = new Set<number>();
    for (const l of lines) {
        if (l.ShirtNo === null || l.ShirtNo === undefined) continue;
        if (!Number.isInteger(l.ShirtNo) || l.ShirtNo < sport.numberMin || l.ShirtNo > sport.numberMax || seen.has(l.ShirtNo)) return code(CODES.number);
        seen.add(l.ShirtNo);
    }
    const starters = lines.filter((l) => Number(l.Starter) === 1);
    if (starters.length > sport.onFieldMax) return code(CODES.startersFull);
    if (show !== 'manual' && !lineupComplete(sport, lines)) return code(CODES.incomplete);
    return 0;
}
/** The starters within the sport's range, and one goalkeeper among them where the sport has one. */
export function lineupComplete(sport: TeamMatchSport, lines: readonly LineupLine[]): boolean {
    const starters = lines.filter((l) => Number(l.Starter) === 1);
    if (starters.length < sport.onFieldMin || starters.length > sport.onFieldMax) return false;
    if (sport.goalkeeper && starters.filter((l) => l.Position === sport.goalkeeper).length !== 1) return false;
    return true;
}

// ===================================================================================================================================
// THE TAPS, THE SCORE
// ===================================================================================================================================

export interface MatchTap {
    ClientID: string;
    Kind: TeamMatchEventKind;
    Side?: 'us' | 'them';
    Period?: number;
    Minute?: number | null;
    MemberID?: number | null;
    InMemberID?: number | null;
    Points?: number;
    OwnGoal?: number;
    UndoesClientID?: string | null;
    TappedAt?: string;
}
export interface StoredTap extends MatchTap { Undone?: number }

/**
 * One tap's check, as MatchEventsSave makes it (in its order): a kind the sport taps or a control one (118205); its period 1 .. the
 * most (118207); a player of ours in the squad (118197; a goal of ours may name nobody: "ne znam" or the other team's own goal);
 * a substitution names two different players of the squad (118214); an undo names a tap of this match that is not an undo and not
 * undone yet (118206). 0 = fine.
 */
export function tapRefusal(sport: TeamMatchSport, periods: number, squad: ReadonlySet<number>, known: ReadonlyMap<string, StoredTap>, t: MatchTap): number {
    const k = t.Kind;
    const control = (CONTROL_KINDS as readonly string[]).includes(k);
    const side = t.Side ?? 'us';
    if (!control) {
        if (!(sport.taps as readonly string[]).includes(k)) return code(CODES.tapKind);
        if (side === 'them' && k !== 'goal' && k !== 'point') return code(CODES.tapKind);
    }
    if (k === 'goal' && ![1, 2, 3].includes(Number(t.Points ?? 1))) return code(CODES.tapKind);
    if (k === 'goal' && sport.score !== 'points' && Number(t.Points ?? 1) !== 1) return code(CODES.tapKind);
    if (k !== 'undo' && k !== 'end') {
        const p = Number(t.Period ?? 0);
        if (!Number.isInteger(p) || p < 1 || p > periodsMax(sport, periods)) return code(CODES.period);
    }
    if (side === 'us' && ['goal', 'point', 'yellow', 'red', 'suspension', 'foul'].includes(k) && t.MemberID && !squad.has(Number(t.MemberID))) return code(CODES.notInSquad);
    if (['yellow', 'red', 'suspension', 'foul'].includes(k) && !t.MemberID) return code(CODES.notInSquad);
    if (k === 'sub') {
        if (!t.MemberID || !t.InMemberID || t.MemberID === t.InMemberID) return code(CODES.sub);
        if (!squad.has(Number(t.MemberID)) || !squad.has(Number(t.InMemberID))) return code(CODES.notInSquad);
    }
    if (k === 'undo') {
        const target = t.UndoesClientID ? known.get(t.UndoesClientID) : undefined;
        if (!target || target.Kind === 'undo' || Number(target.Undone ?? 0) === 1) return code(CODES.undo);
    }
    return 0;
}

/** The taps that count: not undos, not undone. */
export const liveTaps = <T extends StoredTap>(taps: readonly T[]): T[] => taps.filter((t) => t.Kind !== 'undo' && Number(t.Undone ?? 0) !== 1);

export interface Score { our: number; their: number; text: string }
/**
 * THE SCORE FROM THE TAPS (TeamMatchScoreFill's twin): goals and points -- the sum of the points of each side's goals (a goal is 1,
 * basketball's 1-3); sets -- each set's points, a set FINISHED (its period_end tapped) won by the side with more, `text` the sets'
 * points in order ("25:21 18:25 15:9", the one still played last). The undone taps never count.
 */
export function scoreOf(sport: TeamMatchSport, taps: readonly StoredTap[]): Score {
    const live = liveTaps(taps);
    if (sport.score !== 'sets') {
        let our = 0; let their = 0;
        for (const t of live) {
            if (t.Kind !== 'goal' && t.Kind !== 'point') continue;
            const pts = Math.max(1, Math.min(3, Number(t.Points ?? 1)));
            if ((t.Side ?? 'us') === 'us') our += pts; else their += pts;
        }
        return { our, their, text: '' };
    }
    const sets = new Map<number, { us: number; them: number; done: boolean }>();
    const setOf = (p: number) => { let s = sets.get(p); if (!s) { s = { us: 0, them: 0, done: false }; sets.set(p, s); } return s; };
    for (const t of live) {
        const p = Number(t.Period ?? 1);
        if (t.Kind === 'point' || t.Kind === 'goal') {
            const s = setOf(p);
            if ((t.Side ?? 'us') === 'us') s.us += 1; else s.them += 1;
        } else if (t.Kind === 'period_end') setOf(p).done = true;
    }
    let our = 0; let their = 0;
    const parts: string[] = [];
    for (const p of [...sets.keys()].sort((a, b) => a - b)) {
        const s = sets.get(p)!;
        if (s.us === 0 && s.them === 0 && !s.done) continue;
        parts.push(`${s.us}:${s.them}`);
        if (s.done && s.us > s.them) our += 1;
        if (s.done && s.them > s.us) their += 1;
    }
    return { our, their, text: parts.join(' ') };
}

// ===================================================================================================================================
// THE MINUTES AND THE SEASON
// ===================================================================================================================================

export interface StatMatch { TeamMatchID: number; SportCode: string; Periods: number; PeriodMinutes: number; Status: string; HasTaps: number; HasLineup: number }
export interface StatPlayer { TeamMatchID: number; MemberID: number; Starter: number }
export interface StatTap extends StoredTap { TeamMatchID: number }

export interface PlayerLine { MemberID: number; apps: number; starts: number; minutes: number | null; goals: number; points: number; yellow: number; red: number; suspensions: number; fouls: number }

/**
 * ONE MATCH'S NUMBERS PER PLAYER (pure). An APPEARANCE: a starter, or a player who came on; a match with no taps (a result typed by
 * hand) counts its starters, or -- with no lineup -- its whole squad. MINUTES (a sport with a clock and a match with taps): from the
 * minute a player came on (0 for a starter) to the minute they went off (a substitution, a red card) or the end of the periods that
 * were started. Goals: our goals naming the player (not an own goal of theirs); basketball's points their sum.
 */
export function matchLines(m: StatMatch, players: readonly StatPlayer[], taps: readonly StatTap[]): PlayerLine[] {
    const sport = sportRulesOf(m.SportCode);
    const live = liveTaps(taps.filter((t) => t.TeamMatchID === m.TeamMatchID));
    const squad = players.filter((p) => p.TeamMatchID === m.TeamMatchID);
    const started = new Set(live.filter((t) => t.Kind === 'period_start').map((t) => Number(t.Period ?? 0)));
    const length = [...started].reduce((n, p) => n + periodLength(sport, m.Periods, m.PeriodMinutes, p), 0);
    const clock = sport.clock !== 'none' && Number(m.HasTaps) === 1 && started.size > 0;
    const on = new Map<number, number>(); // member -> the minute they came on (while on)
    const mins = new Map<number, number>();
    const appeared = new Set<number>();
    const startersSet = new Set(squad.filter((p) => Number(p.Starter) === 1).map((p) => p.MemberID));
    if (Number(m.HasTaps) === 1) {
        for (const id of startersSet) { on.set(id, 0); appeared.add(id); }
    } else {
        const who = Number(m.HasLineup) === 1 && startersSet.size > 0 ? [...startersSet] : squad.map((p) => p.MemberID);
        for (const id of who) appeared.add(id);
    }
    const ordered = [...live].sort((a, b) => (Number(a.Minute ?? 0) - Number(b.Minute ?? 0)) || String(a.TappedAt ?? '').localeCompare(String(b.TappedAt ?? '')));
    const off = (id: number, at: number) => {
        const from = on.get(id);
        if (from === undefined) return;
        mins.set(id, (mins.get(id) ?? 0) + Math.max(0, Math.min(at, length) - from));
        on.delete(id);
    };
    for (const t of ordered) {
        const at = Math.min(Number(t.Minute ?? length), length);
        if (t.Kind === 'sub' && t.MemberID && t.InMemberID) {
            off(Number(t.MemberID), at);
            if (!on.has(Number(t.InMemberID))) on.set(Number(t.InMemberID), at);
            appeared.add(Number(t.InMemberID));
        }
        if (t.Kind === 'red' && t.MemberID) off(Number(t.MemberID), at);
    }
    for (const id of [...on.keys()]) off(id, length);
    const lines = new Map<number, PlayerLine>();
    const line = (id: number): PlayerLine => {
        let l = lines.get(id);
        if (!l) { l = { MemberID: id, apps: 0, starts: 0, minutes: null, goals: 0, points: 0, yellow: 0, red: 0, suspensions: 0, fouls: 0 }; lines.set(id, l); }
        return l;
    };
    for (const id of appeared) {
        const l = line(id);
        l.apps = 1;
        l.starts = startersSet.has(id) ? 1 : 0;
        l.minutes = clock ? (mins.get(id) ?? 0) : null;
    }
    for (const t of live) {
        if ((t.Side ?? 'us') !== 'us' || !t.MemberID) continue;
        const id = Number(t.MemberID);
        if (t.Kind === 'goal' && Number(t.OwnGoal ?? 0) !== 1) { line(id).goals += 1; line(id).points += Math.max(1, Math.min(3, Number(t.Points ?? 1))); }
        if (t.Kind === 'point') line(id).points += 1;
        if (t.Kind === 'yellow') line(id).yellow += 1;
        if (t.Kind === 'red') line(id).red += 1;
        if (t.Kind === 'suspension') line(id).suspensions += 1;
        if (t.Kind === 'foul') line(id).fouls += 1;
    }
    return [...lines.values()].sort((a, b) => a.MemberID - b.MemberID);
}

/** A SEASON'S NUMBERS PER PLAYER: the finished matches' lines added up (minutes null while no match of theirs had a clock). */
export function seasonLines(matches: readonly StatMatch[], players: readonly StatPlayer[], taps: readonly StatTap[]): PlayerLine[] {
    const total = new Map<number, PlayerLine>();
    for (const m of matches) {
        if (m.Status !== 'finished') continue;
        for (const l of matchLines(m, players, taps)) {
            const t = total.get(l.MemberID);
            if (!t) { total.set(l.MemberID, { ...l }); continue; }
            t.apps += l.apps; t.starts += l.starts; t.goals += l.goals; t.points += l.points;
            t.yellow += l.yellow; t.red += l.red; t.suspensions += l.suspensions; t.fouls += l.fouls;
            t.minutes = t.minutes === null && l.minutes === null ? null : (t.minutes ?? 0) + (l.minutes ?? 0);
        }
    }
    return [...total.values()].sort((a, b) => a.MemberID - b.MemberID);
}

// ===================================================================================================================================
// THE AGE LIMIT AND THE PUBLIC NAME
// ===================================================================================================================================

/** The whole years on a day ('YYYY-MM-DD'); null without a birth date. */
export function ageOn(birth: string | null | undefined, day: string): number | null {
    if (!birth || !/^\d{4}-\d{2}-\d{2}/.test(birth)) return null;
    const [by, bm, bd] = birth.slice(0, 10).split('-').map(Number);
    const [dy, dm, dd] = day.slice(0, 10).split('-').map(Number);
    let age = dy - by;
    if (dm < bm || (dm === bm && dd < bd)) age -= 1;
    return age;
}
/** UNDER THE CLUB'S LIMIT on the match's day: no goals of theirs shown to other families, no ranking. No birth date = under. */
export const isYoung = (birth: string | null | undefined, day: string, limit: number): boolean => {
    const a = ageOn(birth, day);
    return a === null || a < limit;
};
/** The limit a club may set: from our default up to 18 (only stricter). */
export const statsMinAgeOk = (n: number): boolean => Number.isInteger(n) && n >= STATS_MIN_AGE_DEFAULT && n <= STATS_MIN_AGE_MAX;

/**
 * A NAME ON ANYTHING PUBLIC (the report the coach shares; PLAN §4.24 step 6): only with the consent 'results_names' given now
 * (MemberConsentCheck, the one place: no row is no) -- for a child the task's rule, for an adult the same, since the club cannot tell
 * "never asked" from "no". Else the shirt number ("#9"), or "igrač" with none.
 */
export function publicName(p: { Name: string; Surname: string; ShirtNo: number | null; Consent: number | null }, noNumber: string): string {
    if (Number(p.Consent) === 1) return `${p.Name} ${p.Surname}`.trim();
    return p.ShirtNo === null || p.ShirtNo === undefined ? noNumber : `#${p.ShirtNo}`;
}

// ===================================================================================================================================
// THE FIXTURES' CSV
// ===================================================================================================================================

export interface FixtureRow { line: number; date: string; time: string; opponent: string; venue: Venue; place: string; competition: string; meetMinutes: number | null; minutes: number }
export interface FixtureError { line: number; field: string }

const FIX_HEADERS: Record<string, keyof Omit<FixtureRow, 'line'>> = {
    datum: 'date', date: 'date', dan: 'date',
    vrijeme: 'time', time: 'time', pocetak: 'time', sat: 'time',
    protivnik: 'opponent', opponent: 'opponent', suparnik: 'opponent',
    domacin: 'venue', venue: 'venue', 'domaci/gosti': 'venue', teren: 'venue', 'doma/gost': 'venue',
    mjesto: 'place', place: 'place', igraliste: 'place', dvorana: 'place', adresa: 'place',
    natjecanje: 'competition', competition: 'competition', liga: 'competition', kolo: 'competition',
    okupljanje: 'meetMinutes', meet: 'meetMinutes',
    trajanje: 'minutes', duration: 'minutes', minute: 'minutes',
};
const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();

/** One CSV line into cells (a `;` or `,` separator, double quotes as Excel writes them). */
export function csvCells(line: string, sep: string): string[] {
    const out: string[] = [];
    let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (q) {
            if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out.map((c) => c.trim());
}
const pad2 = (n: number): string => String(n).padStart(2, '0');
/** "13.12.2026", "13.12.2026.", "2026-12-13" -> '2026-12-13' (a real day), else null. */
export function fixtureDate(s: string): string | null {
    const t = s.trim().replace(/\.$/, '');
    let y = 0; let m = 0; let d = 0;
    let mm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
    if (mm) { y = Number(mm[1]); m = Number(mm[2]); d = Number(mm[3]); } else {
        mm = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(t);
        if (!mm) return null;
        d = Number(mm[1]); m = Number(mm[2]); y = Number(mm[3]);
    }
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (y < 2000 || y > 2100 || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return `${y}-${pad2(m)}-${pad2(d)}`;
}
/** "17:30", "17.30", "9:00" -> 'HH:MM', else null. */
export function fixtureTime(s: string): string | null {
    const mm = /^(\d{1,2})[:.](\d{2})$/.exec(s.trim());
    if (!mm) return null;
    const h = Number(mm[1]); const mi = Number(mm[2]);
    return h <= 23 && mi <= 59 ? `${pad2(h)}:${pad2(mi)}` : null;
}
/** D / domaći / doma / home = home, G / gosti / gost / away = away, N / neutralno = neutral. */
export function fixtureVenue(s: string): Venue | null {
    const t = fold(s);
    if (['d', 'domaci', 'doma', 'domacin', 'home', 'h', 'kod kuce'].includes(t)) return 'home';
    if (['g', 'gosti', 'gost', 'gostujemo', 'away', 'a', 'vani'].includes(t)) return 'away';
    if (['n', 'neutralno', 'neutralni', 'neutral'].includes(t)) return 'neutral';
    return null;
}

/**
 * A SEASON'S FIXTURES FROM A CSV (the console's Uvoz rasporeda): a header line (Croatian or English names; Datum, Vrijeme, Protivnik,
 * Domaćin, Mjesto, Natjecanje, Okupljanje -- minutes before or a time --, Trajanje in minutes, 90 by default), then a line per match.
 * Blank lines are skipped. Every wrong cell is named (the line, the column); nothing is made from a file with an error.
 */
export function parseFixturesCsv(text: string): { rows: FixtureRow[]; errors: FixtureError[] } {
    const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/);
    const rows: FixtureRow[] = [];
    const errors: FixtureError[] = [];
    const headerAt = lines.findIndex((l) => l.trim() !== '');
    if (headerAt < 0) return { rows, errors: [{ line: 1, field: 'header' }] };
    const head = lines[headerAt];
    const sep = (head.match(/;/g) ?? []).length >= (head.match(/,/g) ?? []).length ? ';' : ',';
    const cols = csvCells(head, sep).map((h) => FIX_HEADERS[fold(h)] ?? null);
    for (const need of ['date', 'time', 'opponent'] as const) if (!cols.includes(need)) errors.push({ line: headerAt + 1, field: need });
    if (errors.length) return { rows, errors };
    for (let i = headerAt + 1; i < lines.length; i++) {
        const raw = lines[i];
        if (raw.trim() === '' || /^[;,\s]*$/.test(raw)) continue;
        const cells = csvCells(raw, sep);
        const get = (k: keyof Omit<FixtureRow, 'line'>): string => { const at = cols.indexOf(k); return at >= 0 ? (cells[at] ?? '') : ''; };
        const line = i + 1;
        const date = fixtureDate(get('date'));
        const time = fixtureTime(get('time'));
        const opponent = get('opponent').slice(0, LIMITS.opponentMax);
        const venueText = get('venue');
        const venue = venueText === '' ? 'home' : fixtureVenue(venueText);
        const meetText = get('meetMinutes');
        let meetMinutes: number | null = null;
        let meetBad = false;
        if (meetText !== '') {
            const asTime = fixtureTime(meetText);
            if (/^\d{1,3}$/.test(meetText)) meetMinutes = Number(meetText);
            else if (asTime && time) {
                const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
                meetMinutes = toMin(time) - toMin(asTime);
            } else meetBad = true;
            if (meetMinutes !== null && (meetMinutes < 0 || meetMinutes > 600)) meetBad = true;
        }
        const minText = get('minutes');
        const minutes = minText === '' ? 90 : /^\d{1,3}$/.test(minText) ? Number(minText) : NaN;
        if (!date) errors.push({ line, field: 'date' });
        if (!time) errors.push({ line, field: 'time' });
        if (opponent.trim().length < 2) errors.push({ line, field: 'opponent' });
        if (!venue) errors.push({ line, field: 'venue' });
        if (meetBad) errors.push({ line, field: 'meetMinutes' });
        if (!Number.isFinite(minutes) || minutes < 15 || minutes > 300) errors.push({ line, field: 'minutes' });
        if (date && time && opponent.trim().length >= 2 && venue && !meetBad && Number.isFinite(minutes) && minutes >= 15 && minutes <= 300) {
            rows.push({ line, date, time, opponent: opponent.trim(), venue, place: get('place').slice(0, LIMITS.placeMax), competition: get('competition').slice(0, LIMITS.competitionMax), meetMinutes: meetMinutes === 0 ? null : meetMinutes, minutes });
        }
    }
    if (rows.length + errors.length === 0) errors.push({ line: headerAt + 2, field: 'empty' });
    if (rows.length > LIMITS.csvRowsMax) errors.push({ line: headerAt + 1 + LIMITS.csvRowsMax + 1, field: 'tooMany' });
    return { rows, errors };
}

/** A fixture's end on Zagreb's wall clock: the start + its minutes ('YYYY-MM-DD HH:MM'). */
export function fixtureEnd(date: string, time: string, minutes: number): string {
    const [y, m, d] = date.split('-').map(Number);
    const at = new Date(Date.UTC(y, m - 1, d, Number(time.slice(0, 2)), Number(time.slice(3, 5))) + minutes * 60_000);
    return `${at.getUTCFullYear()}-${pad2(at.getUTCMonth() + 1)}-${pad2(at.getUTCDate())} ${pad2(at.getUTCHours())}:${pad2(at.getUTCMinutes())}`;
}

// ===================================================================================================================================
// THE REPORT THE COACH SHARES (public: PLAN §4.24 step 6)
// ===================================================================================================================================

/** Young: under the club's age limit on the match's day (the proc works it out: no birth date leaves it). */
export interface ReportPlayer { MemberID: number; Name: string; Surname: string; ShirtNo: number | null; Young: number; Consent: number | null; Appeared: number }
export interface ReportInput {
    lang: 'hr' | 'en';
    day: string; clubName: string; teamName: string; opponent: string; venue: Venue; competition: string;
    our: number | null; their: number | null; scoreText: string; sport: TeamMatchSport; statsMinAge: number;
    players: readonly ReportPlayer[]; taps: readonly StoredTap[];
}
const WEEKDAY_HR = ['nedjelja', 'ponedjeljak', 'utorak', 'srijeda', 'četvrtak', 'petak', 'subota'];
const WEEKDAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * THE MATCH REPORT AS TEXT (Podijeli izvješće): the two teams in the venue's order, the score, the competition, the day; who played and
 * who scored with THE PUBLIC NAME (publicName); A PLAYER UNDER THE CLUB'S AGE LIMIT IS NEVER NAMED AS A SCORER (no goals per child in
 * public: the team's score only) -- the line says "Strijelci se ne objavljuju za mlađe od N godina" when all of them are.
 */
export function reportText(r: ReportInput): string {
    const hr = r.lang === 'hr';
    const us = `${r.clubName}${r.teamName ? ` ${r.teamName}` : ''}`.trim();
    const [first, second, a, b] = r.venue === 'away' ? [r.opponent, us, r.their, r.our] : [us, r.opponent, r.our, r.their];
    const score = a === null || b === null ? '' : ` ${a}:${b}`;
    const [y, m, d] = r.day.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const dayText = hr ? `${WEEKDAY_HR[wd]} ${d}.${m}.${y}.` : `${WEEKDAY_EN[wd]} ${d}/${m}/${y}`;
    const out: string[] = [`${first} – ${second}${score}${r.scoreText ? ` (${r.scoreText})` : ''}`];
    out.push([r.competition, dayText].filter(Boolean).join(', '));
    const noNo = hr ? 'igrač' : 'player';
    const played = r.players.filter((p) => Number(p.Appeared) === 1);
    if (played.length) out.push(`${hr ? 'Nastupili' : 'Played'}: ${played.map((p) => publicName(p, noNo)).join(', ')}`);
    const goals = liveTaps(r.taps).filter((t) => (t.Side ?? 'us') === 'us' && (t.Kind === 'goal') && t.MemberID && Number(t.OwnGoal ?? 0) !== 1);
    const byID = new Map(r.players.map((p) => [p.MemberID, p]));
    const shown: string[] = [];
    let hidden = 0;
    if (r.sport.score === 'points') {
        // basketball: each player's points added up ("Ivan Horvat 12"), the most first
        const sums = new Map<number, number>();
        for (const g of goals) sums.set(Number(g.MemberID), (sums.get(Number(g.MemberID)) ?? 0) + Math.max(1, Math.min(3, Number(g.Points ?? 1))));
        for (const [id, pts] of [...sums.entries()].sort((x, y2) => y2[1] - x[1] || x[0] - y2[0])) {
            const p = byID.get(id);
            if (!p || Number(p.Young) === 1) { hidden += 1; continue; }
            shown.push(`${publicName(p, noNo)} ${pts}`);
        }
    } else {
        for (const g of [...goals].sort((x, y2) => Number(x.Minute ?? 0) - Number(y2.Minute ?? 0))) {
            const p = byID.get(Number(g.MemberID));
            if (!p || Number(p.Young) === 1) { hidden += 1; continue; }
            const minute = g.Minute && r.sport.clock !== 'none' ? ` ${g.Minute}'` : '';
            shown.push(`${publicName(p, noNo)}${minute}`);
        }
    }
    const scorersWord = r.sport.score === 'points' ? (hr ? 'Poeni' : 'Points') : (hr ? 'Strijelci' : 'Scorers');
    if (shown.length) out.push(`${scorersWord}: ${shown.join(', ')}`);
    else if (hidden > 0) out.push(hr ? `Strijelci se ne objavljuju za mlađe od ${r.statsMinAge} godina.` : `Scorers are not published for players under ${r.statsMinAge}.`);
    return out.join('\n');
}

// ===================================================================================================================================
// THE COACH'S SEASON RECORD (ClubTeamMatchStats) AND ITS CSV
// ===================================================================================================================================

export interface StatMember { MemberID: number; Name: string; Surname: string; Young: number }
export interface StatRow extends PlayerLine { Name: string; Surname: string; Young: number }
export interface TeamRecord { played: number; won: number; drawn: number; lost: number; scored: number; conceded: number }
export interface StatResultMatch extends StatMatch { OurScore: number | null; TheirScore: number | null }

/** The team's record: the finished matches with a result, won / drawn / lost by the score (volleyball's sets). */
export function teamRecord(matches: readonly StatResultMatch[]): TeamRecord {
    const r: TeamRecord = { played: 0, won: 0, drawn: 0, lost: 0, scored: 0, conceded: 0 };
    for (const m of matches) {
        if (m.Status !== 'finished' || m.OurScore === null || m.TheirScore === null) continue;
        const our = Number(m.OurScore); const their = Number(m.TheirScore);
        r.played += 1; r.scored += our; r.conceded += their;
        if (our > their) r.won += 1; else if (our < their) r.lost += 1; else r.drawn += 1;
    }
    return r;
}

/**
 * THE SEASON PER PLAYER for the coach: seasonLines with the names, BY SURNAME (never a ranking: PLAN §9 question 31); `scorers` the one
 * ranking -- the players AT OR OVER the club's age limit with a goal (basketball: their points), the most first. Nobody under it is in it.
 */
export function seasonTable(matches: readonly StatMatch[], players: readonly StatPlayer[], taps: readonly StatTap[], members: readonly StatMember[]): { rows: StatRow[]; scorers: StatRow[] } {
    const byID = new Map(members.map((m) => [Number(m.MemberID), m]));
    const rows: StatRow[] = seasonLines(matches, players, taps).map((l) => {
        const m = byID.get(l.MemberID);
        return { ...l, Name: m?.Name ?? '', Surname: m?.Surname ?? '', Young: m ? Number(m.Young) : 1 };
    }).sort((a, b) => a.Surname.localeCompare(b.Surname, 'hr') || a.Name.localeCompare(b.Name, 'hr') || a.MemberID - b.MemberID);
    const scorers = rows.filter((r) => r.Young !== 1 && r.points > 0)
        .sort((a, b) => b.points - a.points || b.goals - a.goals || a.Surname.localeCompare(b.Surname, 'hr'));
    return { rows, scorers };
}

/** A CSV cell: `;`-separated, quoted when it must be, a formula's first character escaped (PLAN §5.12; lessonRules.ts' rule). */
const csvCell = (v: string): string => {
    const s = /^[=+\-@\t\r]/.test(v) && !/^-\d+(,\d+)?$/.test(v) ? `'${v}` : v;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const STATS_COLUMNS = {
    hr: ['Prezime', 'Ime', 'Nastupi', 'U početnoj postavi', 'Minute', 'Golovi', 'Poeni', 'Žuti kartoni', 'Crveni kartoni', 'Isključenja', 'Osobne pogreške'],
    en: ['Surname', 'Name', 'Appearances', 'Starts', 'Minutes', 'Goals', 'Points', 'Yellow cards', 'Red cards', 'Suspensions', 'Fouls'],
} as const;
/** The season's CSV (UTF-8 with a BOM, ';', CRLF): one line per player BY SURNAME; minutes empty where no match of theirs had a clock. */
export function seasonCsv(rows: readonly StatRow[], lang: 'hr' | 'en'): Buffer {
    const lines = [STATS_COLUMNS[lang].join(';'), ...rows.map((r) => [r.Surname, r.Name, String(r.apps), String(r.starts), r.minutes === null ? '' : String(r.minutes),
        String(r.goals), String(r.points), String(r.yellow), String(r.red), String(r.suspensions), String(r.fouls)].map(csvCell).join(';'))];
    return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

/** The CSV's file name: 'utakmice-u11-2026-2027.csv' (letters, digits and dashes). */
export const seasonCsvName = (group: string, season: string): string =>
    `utakmice-${fold(`${group}-${season}`).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}.csv`;
