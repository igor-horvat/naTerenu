/**
 * A TEAM'S MATCH IN THE APP (Utakmica; task 79; PLAN §4.24; docs/LAYOUT-ONE-HAND.md: one question per screen, asking on the page). Pure:
 * screens/TeamMatchScreen (Termin › Utakmica: the facts, Sastav, Postava, Pošalji poziv, Zapisnik uživo, Rezultat rukom, Podijeli
 * izvještaj) and screens/KlubMatchesScreen ("Klub" ☰ › Utakmice: the next and the last matches, a team's season) draw what this says
 * (utils/__tests__/teamMatchView.test.ts).
 *
 * THE RULES BY SPORT ARE THE API'S: `TEAM_MATCH_SPORTS`, `PLAIN_LIST`, `sportRulesOf`, the periods and `minuteAt`, `medicalBlocks`,
 * `squadRefusal`, `lineupRefusal`, `lineupComplete`, `liveTaps`, `scoreOf` and `publicName` are COPIES of
 * api/src/modules/core/teamMatches/teamMatchRules.ts (the app's bundle reaches nothing outside the app), and the test imports that file
 * and holds every copy to it -- the sports field by field, the rest on random input. THE API DECIDES who may do what (`my.*`, the procs'
 * codes); this file only offers what it allows. A child's goal the API sends `Hidden` (under the club's age limit) is said without a name.
 */
import type {
    ClubTeamMatchRow, TeamMatchCandidate, TeamMatchDetail, TeamMatchEventRow, TeamMatchLineupLine, TeamMatchLineupShow, TeamMatchPlayer, TeamMatchRow,
    TeamMatchSide, TeamMatchTapInput, TeamMatchTapKind, TeamMatchVenue, TeamRecord, TeamStatRow,
} from '@library/services/teamMatchesService';
import type { ToneKind } from './tone';

type Tr = (key: string, vars?: Record<string, unknown>) => string;
type Lang = 'hr' | 'en';

// ── the API's rules, copied (teamMatches/teamMatchRules.ts) ───────────────────────────────────────────────────────────────────

export type TapKind = 'goal' | 'point' | 'yellow' | 'red' | 'suspension' | 'foul' | 'sub';
export type ScoreKind = 'goals' | 'points' | 'sets';
export type ClockKind = 'running' | 'stopped' | 'none';
export type PeriodWord = 'half' | 'quarter' | 'set' | 'period';
export interface TeamMatchSport {
    code: string; lineup: boolean; onFieldMin: number; onFieldMax: number; squadMax: number; numberMin: number; numberMax: number;
    positions: readonly string[]; goalkeeper: string; periods: number; periodMinutes: number; extraPeriods: number; extraMinutes: number;
    periodWord: PeriodWord; score: ScoreKind; taps: readonly TapKind[]; clock: ClockKind; medicalBlock: boolean;
}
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
export const PLAIN_LIST: TeamMatchSport = {
    code: '', lineup: false, onFieldMin: 1, onFieldMax: 30, squadMax: 40, numberMin: 0, numberMax: 99,
    positions: [], goalkeeper: '', periods: 2, periodMinutes: 30, extraPeriods: 2, extraMinutes: 10,
    periodWord: 'period', score: 'goals', taps: ['goal', 'yellow', 'red', 'sub'], clock: 'running', medicalBlock: true,
};
export const sportRulesOf = (code: string | null | undefined): TeamMatchSport =>
    TEAM_MATCH_SPORTS.find((s) => s.code === String(code ?? '')) ?? PLAIN_LIST;
export const PERIOD_LIMITS = { countMin: 1, countMax: 4, minutesMin: 5, minutesMax: 60 } as const;
export const STATS_MIN_AGE_DEFAULT = 12;
export const STATS_MIN_AGE_MAX = 18;
const code = (n: number): number => 118000 + n;

export function periodLength(sport: TeamMatchSport, periods: number, minutes: number, p: number): number {
    if (sport.clock === 'none') return 0;
    return p <= periods ? minutes : sport.extraMinutes;
}
export function periodOffset(sport: TeamMatchSport, periods: number, minutes: number, p: number): number {
    let off = 0;
    for (let i = 1; i < p; i++) off += periodLength(sport, periods, minutes, i);
    return off;
}
export const periodsMax = (sport: TeamMatchSport, periods: number): number => periods + sport.extraPeriods;
export function minuteAt(sport: TeamMatchSport, periods: number, minutes: number, period: number, periodStartMs: number | null, tapMs: number): number | null {
    if (sport.clock === 'none') return null;
    const len = periodLength(sport, periods, minutes, period);
    const off = periodOffset(sport, periods, minutes, period);
    if (periodStartMs === null) return off + 1;
    const into = Math.max(0, Math.floor((tapMs - periodStartMs) / 60_000)) + 1;
    return off + Math.min(len, into);
}
export const medicalBlocks = (sport: TeamMatchSport, status: string | null | undefined): boolean =>
    sport.medicalBlock && (status === 'expired' || status === 'missing' || !status);

export interface SquadCandidate { MemberID: number; Answer: 'yes' | 'no' | null; Medical?: string | null }
export function squadRefusal(sport: TeamMatchSport, rsvpOn: boolean, candidates: readonly SquadCandidate[], picked: readonly number[]): number {
    const byID = new Map(candidates.map((c) => [c.MemberID, c]));
    const ids = [...new Set(picked)];
    for (const id of ids) {
        const c = byID.get(id);
        if (!c || (rsvpOn && c.Answer !== 'yes')) return code(194);
    }
    if (ids.length > sport.squadMax) return code(196);
    for (const id of ids) if (medicalBlocks(sport, byID.get(id)?.Medical ?? null)) return code(195);
    return 0;
}
export interface LineupLine { MemberID: number; Starter: number; Position: string; ShirtNo: number | null; Captain?: number }
export function lineupRefusal(sport: TeamMatchSport, squad: readonly number[], lines: readonly LineupLine[], show: TeamMatchLineupShow): number {
    const inSquad = new Set(squad);
    for (const l of lines) if (!inSquad.has(l.MemberID)) return code(197);
    for (const l of lines) {
        const p = String(l.Position ?? '');
        if (p !== '' && !sport.positions.includes(p)) return code(199);
    }
    const seen = new Set<number>();
    for (const l of lines) {
        if (l.ShirtNo === null || l.ShirtNo === undefined) continue;
        if (!Number.isInteger(l.ShirtNo) || l.ShirtNo < sport.numberMin || l.ShirtNo > sport.numberMax || seen.has(l.ShirtNo)) return code(198);
        seen.add(l.ShirtNo);
    }
    const starters = lines.filter((l) => Number(l.Starter) === 1);
    if (starters.length > sport.onFieldMax) return code(200);
    if (show !== 'manual' && !lineupComplete(sport, lines)) return code(201);
    return 0;
}
export function lineupComplete(sport: TeamMatchSport, lines: readonly LineupLine[]): boolean {
    const starters = lines.filter((l) => Number(l.Starter) === 1);
    if (starters.length < sport.onFieldMin || starters.length > sport.onFieldMax) return false;
    if (sport.goalkeeper && starters.filter((l) => l.Position === sport.goalkeeper).length !== 1) return false;
    return true;
}
export interface StoredTap {
    ClientID: string; Kind: TeamMatchTapKind; Side?: TeamMatchSide; Period?: number; Minute?: number | null; MemberID?: number | null;
    InMemberID?: number | null; Points?: number; OwnGoal?: number; UndoesClientID?: string | null; TappedAt?: string; Undone?: number;
}
export const liveTaps = <T extends StoredTap>(taps: readonly T[]): T[] => taps.filter((t) => t.Kind !== 'undo' && Number(t.Undone ?? 0) !== 1);
export interface Score { our: number; their: number; text: string }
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
export function publicName(p: { Name: string; Surname: string; ShirtNo: number | null; Consent: number | null }, noNumber: string): string {
    if (Number(p.Consent) === 1) return `${p.Name} ${p.Surname}`.trim();
    return p.ShirtNo === null || p.ShirtNo === undefined ? noNumber : `#${p.ShirtNo}`;
}

// ── the match's page ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const shortDay = (day: string | null | undefined, lang: Lang): string => {
    if (!day) return '';
    const d = Number(day.slice(8, 10));
    const m = Number(day.slice(5, 7));
    return lang === 'en' ? `${String(d)}/${String(m)}` : `${String(d)}. ${String(m)}.`;
};
/** "12. 1. 18:00" */
export const shortTime = (local: string | null | undefined, lang: Lang): string => (local ? `${shortDay(local.slice(0, 10), lang)} ${local.slice(11, 16)}` : '');

/** The gathering time: the start less the meet minutes ("17:15"), '' without one. */
export function meetTime(startLocal: string, meetMinutes: number | null | undefined): string {
    if (!meetMinutes || !startLocal) return '';
    const [h, m] = [Number(startLocal.slice(11, 13)), Number(startLocal.slice(14, 16))];
    const at = ((h * 60 + m - Number(meetMinutes)) % 1440 + 1440) % 1440;
    return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
}

/** Our team's name and the other's, in the venue's order ("NK Proba U11 – NK Gost" at home, the other way round away). */
export function sidesLine(m: Pick<TeamMatchRow, 'ClubName' | 'Groups' | 'Opponent' | 'Venue'>): string {
    const ours = [m.ClubName, m.Groups ?? ''].filter(Boolean).join(' ');
    const theirs = m.Opponent || '—';
    return m.Venue === 'away' ? `${theirs} – ${ours}` : `${ours} – ${theirs}`;
}
/** The score in the venue's order ("2:1"; volleyball the sets and their points under it), '' with none yet. */
export function scoreLine(m: Pick<TeamMatchRow, 'OurScore' | 'TheirScore' | 'Venue'>): string {
    if (m.OurScore === null || m.OurScore === undefined || m.TheirScore === null || m.TheirScore === undefined) return '';
    return m.Venue === 'away' ? `${String(m.TheirScore)}:${String(m.OurScore)}` : `${String(m.OurScore)}:${String(m.TheirScore)}`;
}
/** Won / drawn / lost by our score, null without one. */
export function outcomeOf(m: Pick<TeamMatchRow, 'OurScore' | 'TheirScore'>): 'won' | 'drawn' | 'lost' | null {
    if (m.OurScore === null || m.OurScore === undefined || m.TheirScore === null || m.TheirScore === undefined) return null;
    return m.OurScore > m.TheirScore ? 'won' : m.OurScore < m.TheirScore ? 'lost' : 'drawn';
}
const OUTCOME_TONE: Record<'won' | 'drawn' | 'lost', ToneKind> = { won: 'good', drawn: 'warn', lost: 'bad' };

/** The page's answer: the score (live or final), else the time; a cancelled match says so. */
export function matchAnswer(d: Pick<TeamMatchDetail, 'match'>, t: Tr, lang: Lang): { value: string; line: string; tone: ToneKind | null } {
    const m = d.match;
    if (Number(m.Cancelled) === 1) return { value: t('match.cancelled'), line: m.CancelReason ? t('match.cancelledWhy', { reason: m.CancelReason }) : sidesLine(m), tone: 'bad' };
    const score = scoreLine(m);
    if (m.Status === 'live') return { value: score || '0:0', line: t('match.liveLine', { sides: sidesLine(m) }), tone: 'notice' };
    if (m.Status === 'finished' || (score && m.ScoreSource === 'hand')) {
        const o = outcomeOf(m);
        return { value: score || '—', line: `${sidesLine(m)}${m.ScoreText ? ` · ${m.ScoreText}` : ''}`, tone: o ? OUTCOME_TONE[o] : null };
    }
    return { value: shortTime(m.StartLocal, lang), line: sidesLine(m), tone: null };
}

export const VENUE_KEY: Record<TeamMatchVenue, string> = { home: 'match.venue.home', away: 'match.venue.away', neutral: 'match.venue.neutral' };
const PERIOD_KEY: Record<PeriodWord, string> = { half: 'match.periodWord.half', quarter: 'match.periodWord.quarter', set: 'match.periodWord.set', period: 'match.periodWord.period' };

/** "2 × 45 min", volleyball "do 3 dobivena seta" (best of 5). */
export function periodsLine(m: Pick<TeamMatchRow, 'SportCode' | 'Periods' | 'PeriodMinutes'>, t: Tr): string {
    const s = sportRulesOf(m.SportCode);
    if (s.score === 'sets') return t('match.setsLine', { n: Math.ceil(Number(m.Periods) / 2) });
    return t('match.periodsLine', { n: m.Periods, minutes: m.PeriodMinutes, word: t(`${PERIOD_KEY[s.periodWord]}.many`) });
}

/** The match's facts, in this order: the opponent, home / away, the competition, the place, the gathering, the periods, who scores. */
export function matchFacts(d: Pick<TeamMatchDetail, 'match' | 'my'>, t: Tr, lang: Lang): Array<readonly [string, string]> {
    const m = d.match;
    const rows: Array<readonly [string, string]> = [
        [t('match.fact.opponent'), m.Opponent || '—'],
        [t('match.fact.venue'), t(VENUE_KEY[m.Venue] ?? VENUE_KEY.home)],
    ];
    if (m.Competition) rows.push([t('match.fact.competition'), m.Competition]);
    rows.push([t('match.fact.start'), shortTime(m.StartLocal, lang)]);
    if (m.Place) rows.push([t('match.fact.place'), m.Place]);
    const meet = meetTime(m.StartLocal, m.MeetMinutes);
    if (meet) rows.push([t('match.fact.meet'), meet]);
    rows.push([t('match.fact.periods'), periodsLine(m, t)]);
    if (Number(d.my.Staff) === 1 && m.ScorerName) rows.push([t('match.fact.scorer'), m.ScorerName]);
    return rows;
}

/** What the page offers the caller, in its order (the API's `my`; the procs decide again). */
export type MatchAction = 'details' | 'squad' | 'lineup' | 'call' | 'live' | 'result' | 'report';
export function matchActions(d: Pick<TeamMatchDetail, 'my' | 'match' | 'players'>): MatchAction[] {
    const { my, match: m } = d;
    if (Number(m.Cancelled) === 1) return [];
    const picker = Number(my.Picker) === 1;
    const out: MatchAction[] = [];
    const finished = m.Status === 'finished';
    if (picker && m.Status === 'planned') out.push('details');
    if (picker && !finished) out.push('squad');
    if (picker && !finished && d.players.length > 0) out.push('lineup');
    if (picker && !finished && d.players.length > 0) out.push('call');
    if (Number(my.Scorer) === 1 && Number(m.DayCome) === 1 && !finished) out.push('live');
    if (picker && Number(m.DayCome) === 1) out.push('result');
    if (picker && (finished || scoreLine(m) !== '')) out.push('report');
    return out;
}

/** Whom the members see in the squad: the names once the call went (the API sends nothing before), "#9 · GK" once the lineup is shown. */
export function playerRow(p: TeamMatchPlayer, sport: TeamMatchSport, t: Tr): { title: string; value: string; line: string } {
    const no = p.ShirtNo === null || p.ShirtNo === undefined ? '' : `#${String(p.ShirtNo)}`;
    const pos = p.Position ? t(`match.position.${p.Position}`) : '';
    const starter = sport.lineup || p.Starter ? (Number(p.Starter) === 1 ? t('match.starter') : t('match.bench')) : '';
    return {
        title: `${p.Name} ${p.Surname}`.trim(),
        value: no,
        line: [pos, Number(p.Captain) === 1 ? t('match.captain') : '', starter].filter(Boolean).join(' · '),
    };
}

/** The squad in the order the coach reads it: the starters by position, then the bench, each by number, then by surname. */
export function squadOrder(players: readonly TeamMatchPlayer[], sport: TeamMatchSport): TeamMatchPlayer[] {
    const pos = (p: TeamMatchPlayer) => (p.Position ? sport.positions.indexOf(p.Position) : 99);
    return [...players].sort((a, b) => (Number(b.Starter) - Number(a.Starter)) || (pos(a) - pos(b))
        || ((a.ShirtNo ?? 999) - (b.ShirtNo ?? 999)) || a.Surname.localeCompare(b.Surname, 'hr') || a.Name.localeCompare(b.Name, 'hr'));
}

// ── Sastav: the coach picks from those who answered ──────────────────────────────────────────────────────────────────────────────

/** A candidate's row on the pick: why one cannot be picked (no "Dolazim", the certificate), in words. */
export function candidateRow(
    c: TeamMatchCandidate, medical: string | null | undefined, sport: TeamMatchSport, rsvpOn: boolean, t: Tr,
): { title: string; line: string; blocked: boolean; tone: ToneKind | null } {
    const answer = c.Answer === 'yes' ? t('match.answer.yes') : c.Answer === 'no' ? t('match.answer.no') : t('match.answer.none');
    const notYes = rsvpOn && c.Answer !== 'yes';
    const med = medicalBlocks(sport, medical) && medical !== undefined;
    const parts = [answer, c.GroupName];
    if (med) parts.push(t(medical === 'expired' ? 'match.medicalExpired' : 'match.medicalMissing'));
    return { title: `${c.Name} ${c.Surname}`.trim(), line: parts.filter(Boolean).join(' · '), blocked: notYes || med, tone: med ? 'bad' : notYes ? null : 'good' };
}
/** The pick's start: who is in the squad now. */
export const pickedOf = (candidates: readonly TeamMatchCandidate[]): number[] => candidates.filter((c) => Number(c.InSquad) === 1).map((c) => c.MemberID);
export const togglePick = (picked: readonly number[], id: number): number[] => (picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
/**
 * Why Spremi sastav is off: the API's own check (squadRefusal) in words, over the medical statuses the coach's look read (a status not
 * read yet blocks nothing here: the API checks again and answers 118195).
 */
export function squadReason(
    sport: TeamMatchSport, rsvpOn: boolean, candidates: readonly TeamMatchCandidate[], medical: ReadonlyMap<number, string>, picked: readonly number[], t: Tr,
): string | null {
    if (picked.length === 0) return t('match.squadEmpty');
    const c = squadRefusal(sport, rsvpOn, candidates.map((x) => ({ MemberID: x.MemberID, Answer: x.Answer, Medical: medical.has(x.MemberID) ? medical.get(x.MemberID) : 'valid' })), picked);
    return c ? t(`errorcode.${String(c)}`) : null;
}
export const squadCountLine = (picked: number, sport: TeamMatchSport, t: Tr): string => t('match.squadCount', { n: picked, max: sport.squadMax });

// ── Postava: positions, numbers, the bench ───────────────────────────────────────────────────────────────────────────────────────

/** The lineup being made: every squad player with what the API had. */
export function lineupDraft(players: readonly TeamMatchPlayer[]): LineupLine[] {
    return players.map((p) => ({ MemberID: p.MemberID, Starter: Number(p.Starter) === 1 ? 1 : 0, Position: p.Position ?? '', ShirtNo: p.ShirtNo ?? null, Captain: Number(p.Captain) === 1 ? 1 : 0 }));
}
export const setLine = (lines: readonly LineupLine[], memberID: number, patch: Partial<LineupLine>): LineupLine[] =>
    lines.map((l) => (l.MemberID === memberID ? { ...l, ...patch } : patch.Captain === 1 ? { ...l, Captain: 0 } : l));
/** The positions a player may take ('' = none: the plain list has only that). */
export const positionChoices = (sport: TeamMatchSport): string[] => ['', ...sport.positions];
/** "Na terenu 9 od 11" */
export function startersLine(sport: TeamMatchSport, lines: readonly LineupLine[], t: Tr): string {
    const n = lines.filter((l) => Number(l.Starter) === 1).length;
    return sport.onFieldMin === sport.onFieldMax ? t('match.startersFixed', { n, max: sport.onFieldMax }) : t('match.startersRange', { n, min: sport.onFieldMin, max: sport.onFieldMax });
}
/** Why Spremi postavu is off (the API's lineupRefusal in words). */
export function lineupReason(sport: TeamMatchSport, squad: readonly number[], lines: readonly LineupLine[], show: TeamMatchLineupShow, t: Tr): string | null {
    const c = lineupRefusal(sport, squad, lines, show);
    return c ? t(`errorcode.${String(c)}`) : null;
}
export const lineupBody = (lines: readonly LineupLine[]): TeamMatchLineupLine[] =>
    lines.map((l) => ({ MemberID: l.MemberID, Starter: l.Starter, Position: l.Position, ShirtNo: l.ShirtNo, Captain: l.Captain ?? 0 }));
export const LINEUP_SHOW_KEY: Record<TeamMatchLineupShow, string> = {
    manual: 'match.show.manual', now: 'match.show.now', meet: 'match.show.meet', start: 'match.show.start',
};
/** A lineup line in words: "GK · #1 · u postavi". */
export function lineupLineWords(l: LineupLine, sport: TeamMatchSport, t: Tr): string {
    return [
        l.Position ? t(`match.position.${l.Position}`) : '',
        l.ShirtNo === null || l.ShirtNo === undefined ? '' : `#${String(l.ShirtNo)}`,
        Number(l.Captain) === 1 ? t('match.captain') : '',
        sport.lineup || Number(l.Starter) === 1 ? (Number(l.Starter) === 1 ? t('match.starter') : t('match.bench')) : '',
    ].filter(Boolean).join(' · ');
}

// ── Zapisnik uživo: the taps ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** The period being played: the last `period_start` that counts, and whether its `period_end` came; 0 = not started. */
export function periodNow(taps: readonly StoredTap[]): { period: number; running: boolean; startedAt: string | null; ended: boolean } {
    const live = liveTaps(taps);
    if (live.some((t) => t.Kind === 'end')) return { period: Math.max(0, ...live.map((t) => Number(t.Period ?? 0))), running: false, startedAt: null, ended: true };
    let period = 0; let running = false; let startedAt: string | null = null;
    for (const t of live) {
        if (t.Kind === 'period_start') { period = Number(t.Period ?? 0); running = true; startedAt = t.TappedAt ?? null; }
        if (t.Kind === 'period_end' && Number(t.Period ?? 0) === period) running = false;
    }
    return { period, running, startedAt, ended: false };
}

/** The buttons of the live page, our side first: the sport's taps (basketball +1 +2 +3), then the other team's score. */
export interface TapButton { kind: TapKind; side: TeamMatchSide; points: number; key: string; needsPlayer: boolean }
export function tapButtons(sport: TeamMatchSport): TapButton[] {
    const out: TapButton[] = [];
    for (const k of sport.taps) {
        if (k === 'goal' && sport.score === 'points') for (const p of [1, 2, 3]) out.push({ kind: 'goal', side: 'us', points: p, key: `goal${String(p)}`, needsPlayer: false });
        else out.push({ kind: k, side: 'us', points: 1, key: k, needsPlayer: k !== 'goal' && k !== 'point' });
    }
    const scoreKind: TapKind = sport.score === 'sets' ? 'point' : 'goal';
    if (sport.score === 'points') for (const p of [1, 2, 3]) out.push({ kind: 'goal', side: 'them', points: p, key: `them${String(p)}`, needsPlayer: false });
    else out.push({ kind: scoreKind, side: 'them', points: 1, key: 'them', needsPlayer: false });
    return out;
}
export function tapLabel(b: TapButton, sport: TeamMatchSport, t: Tr): string {
    if (b.side === 'them') return sport.score === 'points' ? t('match.tap.themPoints', { n: b.points }) : t(`match.tap.them.${b.kind}`);
    return b.kind === 'goal' && sport.score === 'points' ? t('match.tap.points', { n: b.points }) : t(`match.tap.${b.kind}`);
}

/** One tap as the phone makes it: the minute from the phone's clock since its period started (the API stores what it got). */
export function makeTap(
    sport: TeamMatchSport, m: Pick<TeamMatchRow, 'Periods' | 'PeriodMinutes'>, taps: readonly StoredTap[], clientID: string, nowMs: number,
    what: { kind: TeamMatchTapKind; side?: TeamMatchSide; points?: number; memberID?: number | null; inMemberID?: number | null; undoes?: string | null; period?: number },
): TeamMatchTapInput {
    const now = periodNow(taps);
    const period = what.period ?? Math.max(1, now.period);
    const startMs = now.startedAt && now.period === period ? Date.parse(now.startedAt) : null;
    const control = what.kind === 'period_start' || what.kind === 'period_end' || what.kind === 'end' || what.kind === 'undo';
    return {
        ClientID: clientID, Kind: what.kind, Side: what.side ?? 'us', Period: what.kind === 'undo' || what.kind === 'end' ? 0 : period,
        Minute: control ? null : minuteAt(sport, Number(m.Periods), Number(m.PeriodMinutes), period, Number.isFinite(startMs) ? startMs : null, nowMs),
        MemberID: what.memberID ?? null, InMemberID: what.inMemberID ?? null, Points: what.points ?? 1, OwnGoal: 0,
        UndoesClientID: what.undoes ?? null, TappedAt: new Date(nowMs).toISOString(),
    };
}
/** The next period's number and whether one more may start (the regular ones, then the sport's extra ones). */
export function nextPeriod(sport: TeamMatchSport, m: Pick<TeamMatchRow, 'Periods'>, taps: readonly StoredTap[]): number | null {
    const now = periodNow(taps);
    if (now.ended || now.running) return null;
    const next = now.period + 1;
    return next <= periodsMax(sport, Number(m.Periods)) ? next : null;
}
/** The last tap that counts and may be undone (not a control one but `end`), newest first. */
export function lastUndoable(taps: readonly StoredTap[]): StoredTap | null {
    const live = liveTaps(taps);
    for (let i = live.length - 1; i >= 0; i--) if (live[i].Kind !== 'undo') return live[i];
    return null;
}
/** The server's taps and those still on the phone, as one list (a phone tap the server already has is not twice). */
export function mergedTaps(server: readonly TeamMatchEventRow[], pending: readonly TeamMatchTapInput[]): StoredTap[] {
    const known = new Set(server.map((x) => x.ClientID));
    const all: StoredTap[] = server.map((x) => ({ ...x }));
    for (const p of pending) if (!known.has(p.ClientID)) all.push({ ...p });
    const undone = new Set(all.filter((x) => x.Kind === 'undo' && x.UndoesClientID).map((x) => x.UndoesClientID as string));
    return all.map((x) => (undone.has(x.ClientID) ? { ...x, Undone: 1 } : x));
}

/** "1. poluvrijeme", "3. četvrtina", "2. set", "1. produžetak" */
export function periodName(sport: TeamMatchSport, periods: number, p: number, t: Tr): string {
    if (p > periods && sport.extraPeriods > 0) return t('match.extraPeriod', { n: p - periods });
    return t(`${PERIOD_KEY[sport.periodWord]}.one`, { n: p });
}
/** A tap in words, for the log: "7' Gol · Luka Proba", "Gol protivnika", "Izmjena: Ivo za Luku"; a hidden child's goal without a name. */
export function tapWords(tap: StoredTap & { Hidden?: number }, names: ReadonlyMap<number, string>, sport: TeamMatchSport, periods: number, t: Tr): string {
    const who = (id: number | null | undefined) => (id ? names.get(Number(id)) ?? `#${String(id)}` : '');
    const minute = tap.Minute === null || tap.Minute === undefined ? '' : `${sport.clock === 'stopped' ? '≈' : ''}${String(tap.Minute)}' `;
    switch (tap.Kind) {
        case 'period_start': return t('match.log.periodStart', { period: periodName(sport, periods, Number(tap.Period), t) });
        case 'period_end': return t('match.log.periodEnd', { period: periodName(sport, periods, Number(tap.Period), t) });
        case 'end': return t('match.log.end');
        case 'undo': return t('match.log.undo');
        case 'sub': return `${minute}${t('match.log.sub', { out: who(tap.MemberID), in: who(tap.InMemberID) })}`;
        case 'goal': case 'point': {
            if ((tap.Side ?? 'us') === 'them') return `${minute}${t(sport.score === 'points' ? 'match.log.themPoints' : `match.log.them.${tap.Kind}`, { n: tap.Points ?? 1 })}`;
            const base = sport.score === 'points' ? t('match.log.points', { n: tap.Points ?? 1 }) : t(`match.log.${tap.Kind}`);
            const name = Number(tap.Hidden) === 1 ? t('match.log.hidden') : who(tap.MemberID);
            return `${minute}${base}${name ? ` · ${name}` : ''}`;
        }
        default: return `${minute}${t(`match.log.${tap.Kind}`)} · ${who(tap.MemberID)}`;
    }
}
/** The log newest first: the taps that count (an undone one and the undo itself are left out). */
export const logTaps = (taps: readonly StoredTap[]): StoredTap[] => liveTaps(taps).slice().reverse();

/** Who scores: a scorer taps; while another holds the scorer's place, Preuzmi zapisnik first. */
export function scorerState(d: Pick<TeamMatchDetail, 'my' | 'match'>): 'tap' | 'takeOver' | 'none' {
    const { my, match: m } = d;
    if (Number(my.Scorer) !== 1 || Number(m.DayCome) !== 1 || Number(m.Cancelled) === 1 || m.Status === 'finished') return 'none';
    if (m.ScorerName && Number(my.IsScorer) !== 1 && m.Status === 'live') return 'takeOver';
    return 'tap';
}

// ── Rezultat rukom ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const RESULT_MAX = 999;
/** The typed result's body, in OUR order (the page asks in the venue's order and turns it round for an away match). */
export function resultBody(date: string, venue: TeamMatchVenue, home: number, away: number, text: string): { Date: string; Our: number; Their: number; Text: string } {
    return venue === 'away' ? { Date: date, Our: away, Their: home, Text: text.trim() } : { Date: date, Our: home, Their: away, Text: text.trim() };
}
export const resultTextOk = (s: string): boolean => /^[0-9: ]*$/.test(s) && s.length <= 60;

// ── "Klub" › Utakmice ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function clubMatchRow(m: ClubTeamMatchRow, t: Tr, lang: Lang): { title: string; value: string; line: string; tone: ToneKind | null } {
    const score = scoreLine({ OurScore: m.OurScore, TheirScore: m.TheirScore, Venue: m.Venue });
    const o = outcomeOf({ OurScore: m.OurScore, TheirScore: m.TheirScore });
    const state = Number(m.Cancelled) === 1 ? t('match.cancelled') : m.Status === 'live' ? t('match.status.live')
        : m.Status === 'finished' ? t('match.status.finished') : Number(m.Called) === 1 ? t('match.calledCount', { n: m.Squad }) : t('match.status.planned');
    return {
        title: `${m.Groups} – ${m.Opponent || m.Title}`,
        value: Number(m.Cancelled) === 1 ? '' : score,
        line: [shortTime(m.StartLocal, lang), t(VENUE_KEY[m.Venue] ?? VENUE_KEY.home), m.Competition, state].filter(Boolean).join(' · '),
        tone: Number(m.Cancelled) === 1 ? 'bad' : o ? OUTCOME_TONE[o] : null,
    };
}
/** The next matches first (soonest first), then the played ones (newest first). */
export function clubMatchesSplit(rows: readonly ClubTeamMatchRow[], today: string): { next: ClubTeamMatchRow[]; last: ClubTeamMatchRow[] } {
    const next = rows.filter((r) => r.StartLocal.slice(0, 10) >= today && r.Status !== 'finished').sort((a, b) => a.StartLocal.localeCompare(b.StartLocal));
    const last = rows.filter((r) => !next.includes(r)).sort((a, b) => b.StartLocal.localeCompare(a.StartLocal));
    return { next, last };
}
/** "Odigrano 6 · 4 pobjede · 1 neriješeno · 1 poraz · gol-razlika 14:6" */
export const recordLine = (r: TeamRecord, t: Tr): string =>
    t('match.recordLine', { played: r.played, won: r.won, drawn: r.drawn, lost: r.lost, scored: r.scored, conceded: r.conceded });
/** A player's season line: appearances, minutes (where the clock gave them), goals or points, the cards; the goals of a child under the limit never. */
export function statRow(r: TeamStatRow, sport: TeamMatchSport, t: Tr): { title: string; value: string; line: string } {
    const parts = [t('match.stat.starts', { n: r.starts })];
    if (r.minutes !== null && r.minutes !== undefined) parts.push(t('match.stat.minutes', { n: r.minutes }));
    if (Number(r.Young) !== 1) parts.push(sport.score === 'points' ? t('match.stat.points', { n: r.points }) : t('match.stat.goals', { n: r.goals }));
    if (r.yellow) parts.push(t('match.stat.yellow', { n: r.yellow }));
    if (r.red) parts.push(t('match.stat.red', { n: r.red }));
    if (r.suspensions) parts.push(t('match.stat.suspensions', { n: r.suspensions }));
    if (r.fouls) parts.push(t('match.stat.fouls', { n: r.fouls }));
    return { title: `${r.Surname} ${r.Name}`.trim(), value: t('match.stat.apps', { n: r.apps }), line: parts.join(' · ') };
}
/** The scorers' list is for those at or over the age limit (the API sends only them); its line says the rule. */
export const scorersNote = (limit: number, t: Tr): string => t('match.scorersNote', { n: limit || STATS_MIN_AGE_DEFAULT });

/** Termin's Utakmica tile: a match of a club whose feature `matches` is on (a racket club's or a club without a team sport: none). */
export const matchRowShown = (kind: string, clubID: number, features: readonly { ClubID?: number; Feature: string; IsOn: number }[]): boolean =>
    kind === 'match' && features.some((f) => Number(f.ClubID) === Number(clubID) && f.Feature === 'matches' && Number(f.IsOn) === 1);

/** The match's "Što je ovo?" (PLAN §4.24). */
export const MATCH_WHAT_IS = ['match.whatIs.lead', 'match.whatIs.squad', 'match.whatIs.live', 'match.whatIs.privacy'] as const;
export const MATCHES_WHAT_IS = ['match.whatIs.list', 'match.whatIs.season', 'match.whatIs.privacy'] as const;

/** A Zagreb day moved by `n` days ('YYYY-MM-DD', over the month's and the year's end). */
export function addDays(day: string, n: number): string {
    const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + n));
    return d.toISOString().slice(0, 10);
}
