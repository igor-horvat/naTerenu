/**
 * CLUB TOURNAMENTS IN THE APP (Turniri; task 74; PLAN §4.21; docs/LAYOUT-ONE-HAND.md: one question per screen, asking on the page). Pure:
 * the screens (screens/TournamentsScreen -- "Moje" ☰ › Turniri: the list, a tournament, an event with entering, the draw round by round,
 * the groups' tables --, screens/TournamentMatchScreen -- one match: the result in task 73's form, confirm, dispute --,
 * screens/KlubTournamentsScreen -- "Klub" ☰ › Turniri: the day's order of play per court, results from the court side) and Početna's
 * Meč danas tile read the API and draw what this says (utils/__tests__/tournamentView.test.ts).
 *
 * THE NAMES OF THE ROUNDS AND THE SIDES ARE THE API'S: `roundKey`, `roundsOf`, `groupLetter`, `entryLabel` are copies of
 * api/src/modules/core/tournaments/tournamentRules.ts and `sideText` of tournamentPdf.ts (the draw's PDF), and the test imports both and
 * compares. The result's walk is the ladder's (utils/ladderView.ts: task 73's form and its copy of the API's score check), with the first
 * side (Name1) in the challenger's place. The groups' tables come worked out from the API (TournamentEventGet + groupTables). THE API
 * DECIDES who may do what and when (`my.*`, the procs' codes); this file only offers what it allows.
 *
 * NAMES ARE THE CLUB MEMBERS' ONLY (PLAN §4.21 step 7): nothing here goes to the site. A helper sees no tournament (the API's 118128).
 */
import type {
    ClubTournamentsAnswer, TournamentDetail, TournamentEnterInput, TournamentEntryRow, TournamentEventDetail, TournamentEventKind,
    TournamentEventRow, TournamentEventStatus, TournamentFormat, TournamentListRow, TournamentMatchDetail, TournamentMatchRow,
    TournamentMyMatch, TournamentPartnerAsk, TournamentScheduleRow, TournamentStatus, TournamentTableRow, TournamentToConfirm, TournamentsMineAnswer,
} from '@library/services/tournamentsService';
import type { HomeTournamentMatch } from '@library/services/homeService';
import { formatEur } from '@library/services/feesService';
import type { ToneKind } from './tone';
import { shortDay, shortTime } from './ladderView';

type Tr = (key: string, vars?: Record<string, unknown>) => string;
type Lang = 'hr' | 'en';

// ── the API's names, copied (tournaments/tournamentRules.ts, tournamentPdf.ts) ──────────────────────────────────────────────

/** The knockout's rounds for a draw of `size` (a power of two): 8 -> 3. */
export const roundsOf = (size: number): number => Math.round(Math.log2(Math.max(2, size)));
/** The round's name key: 'final' | 'semi' | 'quarter' | 'round' (with its number). */
export function roundKey(round: number, rounds: number): { key: 'final' | 'semi' | 'quarter' | 'round'; n: number } {
    const left = rounds - round;
    if (left === 0) return { key: 'final', n: round };
    if (left === 1) return { key: 'semi', n: round };
    if (left === 2) return { key: 'quarter', n: round };
    return { key: 'round', n: round };
}
/** A group's letter: 1 -> A. */
export const groupLetter = (g: number): string => String.fromCharCode(64 + Math.max(1, Math.min(26, g)));
/** An entry's name as shown: "Ana Kovač", a pair "Ana Kovač / Iva Horvat". */
export const entryLabel = (name: string, partner?: string | null): string => (partner ? `${name} / ${partner}` : name);

interface SideLike { Name1: string; Name2: string; Seed1?: number | null; Seed2?: number | null; Label1?: string; Label2?: string; Status: string }
/** A side of a match: the name with its seed, the group's place ("A1") while not known, "slobodan prolaz" for a bye (the PDF's words in hr). */
export function sideText(m: SideLike, side: 1 | 2, t: Tr): string {
    const name = side === 1 ? m.Name1 : m.Name2;
    const seed = Number((side === 1 ? m.Seed1 : m.Seed2) ?? 0);
    const label = (side === 1 ? m.Label1 : m.Label2) ?? '';
    if (name) return seed > 0 ? `${name} (${String(seed)})` : name;
    if (m.Status === 'bye') return t('tournament.bye');
    return label ? t('tournament.waitingFor', { label }) : t('tournament.waiting');
}
/** The two sides as one line: "Ivan Horvat (1) – Boris Babić". */
export const sidesLine = (m: SideLike, t: Tr): string => `${sideText(m, 1, t)} – ${sideText(m, 2, t)}`;

// ── words ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const TOURNAMENT_STATUS_KEY: Record<TournamentStatus, string> = {
    draft: 'tournament.status.draft', published: 'tournament.status.published', finished: 'tournament.status.finished', cancelled: 'tournament.status.cancelled',
};
export const EVENT_STATUS_KEY: Record<TournamentEventStatus, string> = {
    open: 'tournament.eventStatus.open', closed: 'tournament.eventStatus.closed', drawn: 'tournament.eventStatus.drawn',
    finished: 'tournament.eventStatus.finished', cancelled: 'tournament.eventStatus.cancelled',
};
export const FORMAT_KEY: Record<TournamentFormat, string> = {
    knockout: 'tournament.format.knockout', roundrobin: 'tournament.format.roundrobin', groups_knockout: 'tournament.format.groups_knockout',
};
export const KIND_KEY: Record<TournamentEventKind, string> = { singles: 'tournament.kind.singles', doubles: 'tournament.kind.doubles' };

/** "Finale", "Polufinale", "Četvrtfinale", "1. kolo". */
export function roundName(round: number, rounds: number, t: Tr): string {
    const k = roundKey(round, rounds);
    return k.key === 'round' ? t('tournament.round.n', { n: k.n }) : t(`tournament.round.${k.key}`);
}
/** A match's place in the draw: "Grupa A · 2. kolo", "Polufinale" (`rounds` 0 = the knockout's size unknown: "2. kolo"). */
export function stageName(m: { Stage: string; GroupNo: number; Round: number }, rounds: number, t: Tr): string {
    if (m.Stage === 'group') return `${t('tournament.group', { g: groupLetter(Number(m.GroupNo)) })} · ${t('tournament.round.n', { n: Number(m.Round) })}`;
    return rounds > 0 ? roundName(Number(m.Round), rounds, t) : t('tournament.round.n', { n: Number(m.Round) });
}
/** "2. 1." or "2. 1. – 3. 1." */
export const dayRange = (start: string, end: string, lang: Lang): string => (start === end || !end ? shortDay(start, lang) : `${shortDay(start, lang)} – ${shortDay(end, lang)}`);
/** When a match is: "2. 1. 09:00 · Teren 1", "ne prije 10:00 · 2. 1.", or "još nije u rasporedu". */
export function whenWords(m: { StartLocal: string | null; NotBefore: number; Court: string }, t: Tr, lang: Lang): string {
    if (!m.StartLocal) return t('tournament.noTime');
    const when = Number(m.NotBefore) === 1
        ? `${t('tournament.notBefore', { time: m.StartLocal.slice(11, 16) })} · ${shortDay(m.StartLocal.slice(0, 10), lang)}`
        : shortTime(m.StartLocal, lang);
    return [when, m.Court].filter(Boolean).join(' · ');
}
export const feeWords = (cents: number, t: Tr, lang: Lang): string => (Number(cents) > 0 ? formatEur(Number(cents), lang) : t('tournament.noFee'));

// ── "Moje" ☰ › Turniri: the list ──────────────────────────────────────────────────────────────────────────────────────────

export function tournamentsAnswer(a: Pick<TournamentsMineAnswer, 'tournaments'>, t: Tr): { word: string; line: string | null } {
    const n = a.tournaments.length;
    return { word: t('tournament.tournamentsN', { n }), line: n === 0 ? t('tournament.noTournaments') : null };
}

export function tournamentRow(r: TournamentListRow, t: Tr, lang: Lang): { title: string; line: string; value: string; tone: ToneKind | null } {
    const line = [r.ClubName, dayRange(r.StartDate, r.EndDate, lang), r.Sport].filter(Boolean).join(' · ');
    if (r.Status !== 'published') return { title: r.Name, line, value: t(TOURNAMENT_STATUS_KEY[r.Status]), tone: r.Status === 'cancelled' ? 'bad' : null };
    if (Number(r.MyEntries) > 0) return { title: r.Name, line, value: t('tournament.myEntries', { n: Number(r.MyEntries) }), tone: 'good' };
    if (Number(r.OpenEvents) > 0) return { title: r.Name, line, value: t('tournament.entriesOpen'), tone: null };
    return { title: r.Name, line, value: t('tournament.eventsN', { n: Number(r.Events) }), tone: null };
}
/** My match in the next 14 days (the list, Početna's tile on the day). */
export function myMatchRow(m: TournamentMyMatch, t: Tr, lang: Lang): { title: string; line: string; value: string } {
    return { title: `${m.Name1 || t('tournament.waiting')} – ${m.Name2 || t('tournament.waiting')}`, line: `${m.TournamentName} · ${m.EventName}`, value: whenWords(m, t, lang) };
}
export function partnerRow(p: TournamentPartnerAsk, t: Tr): { title: string; line: string; value: string } {
    return { title: t('tournament.partnerAsks', { name: p.Name }), line: `${p.TournamentName} · ${p.EventName}`, value: t('tournament.waitsForYou') };
}
export function toConfirmRow(c: TournamentToConfirm, t: Tr): { title: string; line: string; value: string } {
    return { title: `${c.Name1} – ${c.Name2}`, line: `${c.EventName} · ${c.ScoreText}`, value: t('tournament.toConfirm') };
}

// ── a tournament ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export function tournamentAnswer(d: TournamentDetail, t: Tr, lang: Lang): { word: string; line: string; tone: ToneKind | null } {
    const tr = d.tournament;
    const line = [tr.ClubName, tr.Sport, tr.Status === 'published' ? '' : t(TOURNAMENT_STATUS_KEY[tr.Status])].filter(Boolean).join(' · ');
    return { word: dayRange(tr.StartDate, tr.EndDate, lang), line, tone: tr.Status === 'cancelled' ? 'bad' : tr.Status === 'finished' ? 'good' : null };
}
export function eventRow(e: TournamentEventRow, t: Tr, lang: Lang): { title: string; line: string; value: string; tone: ToneKind | null } {
    const line = [t(KIND_KEY[e.Kind]), t(FORMAT_KEY[e.Format]), feeWords(e.FeeCents, t, lang)].join(' · ');
    if (e.Status === 'finished' && e.WinnerName) return { title: e.Name, line, value: t('tournament.winnerShort', { name: e.WinnerName }), tone: 'good' };
    if (Number(e.CanEnter) === 1) return { title: e.Name, line, value: t('tournament.entriesUntil', { day: shortDay(e.EntryDeadline, lang) }), tone: null };
    return { title: e.Name, line, value: t(EVENT_STATUS_KEY[e.Status]), tone: e.Status === 'cancelled' ? 'bad' : null };
}
/** My people's entries in a tournament, as rows: "Luka Horvat · Juniori do 12 · prijavljen". */
export function mineRows(d: TournamentDetail, t: Tr): Array<{ key: number; title: string; line: string; eventID: number; asks: boolean }> {
    const names = new Map(d.events.map((e) => [Number(e.TournamentEventID), e.Name]));
    return d.mine.filter((m) => m.Status !== 'withdrawn').map((m) => ({
        key: Number(m.EntryID), title: entryLabel(m.Name, m.PartnerName), eventID: Number(m.TournamentEventID),
        line: `${names.get(Number(m.TournamentEventID)) ?? ''} · ${t(`tournament.entryStatus.${m.Status}`)}`,
        asks: m.Status === 'partner' && Number(m.AsPartner) === 1,
    }));
}

// ── an event: its answer, facts, entries, entering ───────────────────────────────────────────────────────────────────────

export function eventAnswer(d: TournamentEventDetail, t: Tr, lang: Lang): { word: string; line: string; tone: ToneKind | null } {
    const e = d.event;
    const entered = d.entries.filter((x) => x.Status === 'entered').length;
    if (e.Status === 'cancelled') return { word: t('tournament.eventStatus.cancelled'), line: t('tournament.cancelledLine'), tone: 'bad' };
    if (e.Status === 'finished') {
        const w = d.entries.find((x) => Number(x.EntryID) === Number(e.WinnerEntryID));
        return { word: w ? entryLabel(w.Name, w.PartnerName) : t('tournament.eventStatus.finished'), line: t('tournament.winnerLine'), tone: 'good' };
    }
    if (e.Status === 'drawn') return { word: t('tournament.eventStatus.drawn'), line: t('tournament.drawnLine', { n: entered }), tone: null };
    if (Number(d.my.CanEnter) === 1) {
        return { word: t('tournament.entriesUntil', { day: shortDay(e.EntryDeadline, lang) }), line: t('tournament.enteredOf', { n: entered, max: Number(e.MaxEntries) }), tone: null };
    }
    return { word: t('tournament.eventStatus.closed'), line: t('tournament.closedLine', { n: entered }), tone: null };
}
export function eventFacts(d: TournamentEventDetail, t: Tr, lang: Lang): Array<readonly [string, string]> {
    const e = d.event;
    const format = e.Format === 'groups_knockout'
        ? `${t(FORMAT_KEY[e.Format])} · ${t('tournament.groupsAdvance', { groups: Number(e.GroupCount), n: Number(e.Advance) })}`
        : t(FORMAT_KEY[e.Format]);
    const who = [
        e.JoinScope === 'groups' ? t('tournament.whoGroups') : t('tournament.whoAll'),
        e.BornFrom ? t('tournament.bornFrom', { day: shortDay(e.BornFrom, lang), year: e.BornFrom.slice(0, 4) }) : '',
        e.BornTo ? t('tournament.bornTo', { day: shortDay(e.BornTo, lang), year: e.BornTo.slice(0, 4) }) : '',
    ].filter(Boolean).join(' · ');
    return [
        [t('tournament.fact.when'), dayRange(e.StartDate, e.EndDate, lang)],
        [t('tournament.fact.kind'), t(KIND_KEY[e.Kind])],
        [t('tournament.fact.format'), format],
        [t('tournament.fact.who'), who],
        [t('tournament.fact.field'), t('tournament.fieldMax', { n: Number(e.MaxEntries) })],
        [t('tournament.fact.deadline'), shortDay(e.EntryDeadline, lang)],
        [t('tournament.fact.fee'), Number(e.FeeCents) > 0 ? t('tournament.feeOnAccount', { fee: formatEur(Number(e.FeeCents), lang) }) : t('tournament.noFee')],
    ];
}
/** An entry's row: the name(s), the seed, and what it waits for when it is not simply in. */
export function entryRow(e: TournamentEntryRow, t: Tr): { title: string; line: string; value: string } {
    const title = entryLabel(e.Name, e.PartnerName);
    const line = e.Status === 'entered' ? (Number(e.Guest) === 1 || Number(e.PartnerGuest) === 1 ? t('tournament.guest') : '') : t(`tournament.entryStatus.${e.Status}`);
    return { title, line, value: e.Seed ? t('tournament.seedN', { n: Number(e.Seed) }) : '' };
}
/** The entries shown: the ones in, then my own that wait or left (the API sends the rest only to the board). */
export const shownEntries = (d: TournamentEventDetail): TournamentEntryRow[] =>
    d.entries.filter((e) => e.Status === 'entered' || Number(e.Mine) === 1);
/** Whom I may enter: my people the event takes who are not in yet (Za koga?). */
export const enterWhom = (d: TournamentEventDetail): TournamentEventDetail['eligible'] =>
    Number(d.my.CanEnter) === 1 ? d.eligible.filter((x) => Number(x.Mine) === 1 && Number(x.Entered) === 0) : [];
/** A doubles partner: anybody the API offers me (my family; adults while the club shows its members' list), not in yet, not the player. */
export const partnerChoices = (d: TournamentEventDetail, memberID: number): TournamentEventDetail['eligible'] =>
    d.eligible.filter((x) => Number(x.MemberID) !== memberID && Number(x.Entered) === 0);
export const enterBody = (memberID: number, partnerID = 0): TournamentEnterInput => (partnerID > 0 ? { MemberID: memberID, PartnerMemberID: partnerID } : { MemberID: memberID });
/** The question's body before Prijavi: the fee on whose account, the partner's confirmation. */
export function enterAskBody(d: TournamentEventDetail, who: string, partner: string | null, t: Tr, lang: Lang): string {
    const fee = Number(d.event.FeeCents) > 0 ? t('tournament.enterFee', { fee: formatEur(Number(d.event.FeeCents), lang) }) : t('tournament.enterNoFee');
    const pair = partner ? t('tournament.enterPartner', { name: partner }) : '';
    return [t('tournament.enterWho', { name: who, event: d.event.Name }), pair, fee].filter(Boolean).join(' ');
}
/** Povuci prijavu: the player's adult while the entries are open (the API refuses later: 118140 after the draw). */
export const withdrawShown = (d: TournamentEventDetail, e: TournamentEntryRow): boolean =>
    Number(e.Mine) === 1 && d.event.Status === 'open' && (e.Status === 'entered' || e.Status === 'partner');

// ── the draw round by round (a list, never a wide bracket) ───────────────────────────────────────────────────────────────

export interface DrawSection { key: string; title: string; matches: TournamentMatchRow[] }
/** The groups (each with its matches by round), then the knockout's rounds: Grupa A, Grupa B, 1. kolo … Finale. */
export function drawSections(d: Pick<TournamentEventDetail, 'matches' | 'rounds'>, t: Tr): DrawSection[] {
    const out: DrawSection[] = [];
    const groups = [...new Set(d.matches.filter((m) => m.Stage === 'group').map((m) => Number(m.GroupNo)))].sort((a, b) => a - b);
    for (const g of groups) {
        out.push({ key: `g${String(g)}`, title: t('tournament.group', { g: groupLetter(g) }),
            matches: d.matches.filter((m) => m.Stage === 'group' && Number(m.GroupNo) === g).sort((a, b) => a.Round - b.Round || a.Slot - b.Slot) });
    }
    const ko = d.matches.filter((m) => m.Stage === 'knockout');
    const rounds = d.rounds > 0 ? d.rounds : Math.max(0, ...ko.map((m) => Number(m.Round)));
    for (let r = 1; r <= rounds; r++) {
        const ms = ko.filter((m) => Number(m.Round) === r).sort((a, b) => a.Slot - b.Slot);
        if (ms.length > 0) out.push({ key: `r${String(r)}`, title: roundName(r, rounds, t), matches: ms });
    }
    return out;
}
/** A match's row in the draw: the sides, when or how it ended, and its state in words. */
export function matchRow(m: TournamentMatchRow, t: Tr, lang: Lang): { title: string; line: string; value: string; tone: ToneKind | null } {
    if (m.Status === 'bye') return { title: sideText(m, Number(m.Entry1ID) > 0 ? 1 : 2, t), line: t('tournament.byeLine'), value: '', tone: null };
    const title = sidesLine(m, t);
    if (m.Status === 'played') {
        const w = Number(m.WinnerSide) === 2 ? sideText(m, 2, t) : sideText(m, 1, t);
        return { title, line: t('tournament.winnerShort', { name: w }), value: m.ScoreText, tone: 'good' };
    }
    if (m.ResultStatus === 'pending') return { title, line: t('tournament.resultPending'), value: m.ScoreText, tone: 'warn' };
    if (m.ResultStatus === 'disputed') return { title, line: t('tournament.resultDisputed'), value: m.ScoreText, tone: 'bad' };
    if (m.Status === 'void') return { title, line: t('tournament.matchVoid'), value: '', tone: null };
    return { title, line: m.Status === 'waiting' ? t('tournament.waitingSides') : whenWords(m, t, lang), value: '', tone: null };
}
/** A matchrow opens its page only when there is somebody to play (not a bye, not void). */
export const matchOpens = (m: Pick<TournamentMatchRow, 'Status'>): boolean => m.Status !== 'bye' && m.Status !== 'void';
/** A group's table row: "1. Tea Kovač" + "2 pobjede · setovi 4:1 · gemovi 24:10". */
export function tableRow(r: TournamentTableRow, t: Tr): { title: string; line: string; value: string } {
    return {
        title: `${String(r.place)}. ${r.Name}`,
        line: `${t('tournament.tableSets', { w: r.setsWon, l: r.setsLost })} · ${t('tournament.tableGames', { w: r.gamesWon, l: r.gamesLost })}`,
        value: t('tournament.tableWins', { n: r.wins, p: r.played }),
    };
}

// ── a match: what I may do, in my words ───────────────────────────────────────────────────────────────────────────────────

export type MatchAction = 'enter' | 'confirm' | 'dispute';
/**
 * What the match's page offers, as the procs allow it: a side's adult enters the result of a ready match with none yet, and the OTHER
 * side confirms or disputes one waiting; a player who is also staff acts as a player. The referee (the board, a coach) enters from the
 * court side while there is no confirmed result (a waiting or disputed one is replaced); the board also confirms a waiting or disputed one.
 */
export function matchActions(d: TournamentMatchDetail): MatchAction[] {
    const r = d.result;
    const sides = Number(d.my.Sides);
    const ready = d.match.Status === 'ready';
    if (sides > 0) {
        if (ready && !r) return ['enter'];
        if (ready && r && r.Status === 'pending' && (sides & (Number(r.EnteredSide) === 1 ? 2 : 1)) > 0) return ['confirm', 'dispute'];
        return [];
    }
    const out: MatchAction[] = [];
    const open = !r || r.Status === 'pending' || r.Status === 'disputed';
    if (Number(d.my.Board) === 1 && ready && r && open) out.push('confirm');
    if (Number(d.my.Referee) === 1 && ready && open) out.push('enter');
    return out;
}
/** The result's walk names the first side as the "challenger" (the sets are written from its side). */
export const resultNames = (d: TournamentMatchDetail, t: Tr): { challenger: string; challenged: string } =>
    ({ challenger: sideText(d.match, 1, t), challenged: sideText(d.match, 2, t) });
/** ConfirmBy (ISO UTC) as the phone's day and time, "3. 1. 18:00". */
export function confirmByWords(iso: string | null, lang: Lang): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return shortTime(`${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`, lang);
}
export function matchAnswer(d: TournamentMatchDetail, t: Tr, lang: Lang): { word: string; line: string; tone: ToneKind | null } {
    const m = d.match;
    const r = d.result;
    if (m.Status === 'played' && r) {
        const w = Number(r.WinnerSide) === 2 ? sideText(m, 2, t) : sideText(m, 1, t);
        return { word: r.ScoreText, line: t('tournament.winnerShort', { name: w }), tone: 'good' };
    }
    if (m.Status === 'bye') return { word: t('tournament.byeLine'), line: '', tone: null };
    if (m.Status === 'void') return { word: t('tournament.matchVoid'), line: '', tone: null };
    if (r && r.Status === 'pending') return { word: t('tournament.resultPending'), line: t('tournament.pendingLine', { score: r.ScoreText, until: confirmByWords(r.ConfirmBy, lang) }), tone: 'warn' };
    if (r && r.Status === 'disputed') return { word: t('tournament.resultDisputed'), line: t('tournament.disputedLine', { score: r.ScoreText }), tone: 'bad' };
    if (m.Status === 'waiting') return { word: t('tournament.waitingSides'), line: '', tone: null };
    return { word: whenWords(m, t, lang), line: t('tournament.readyLine'), tone: null };
}
export function matchFacts(d: TournamentMatchDetail, t: Tr, lang: Lang): Array<readonly [string, string]> {
    const m = d.match;
    const r = d.result;
    const rows: Array<readonly [string, string]> = [
        [t('tournament.fact.event'), `${m.TournamentName} · ${m.EventName}`],
        [t('tournament.fact.stage'), stageName(m, Number(m.Rounds), t)],
        [t('tournament.fact.side1'), sideText(m, 1, t)],
        [t('tournament.fact.side2'), sideText(m, 2, t)],
        [t('tournament.fact.time'), whenWords(m, t, lang)],
    ];
    if (r) {
        rows.push([t('tournament.fact.result'), r.ScoreText]);
        rows.push([t('tournament.fact.enteredBy'), r.EnteredByName]);
        if (r.Status === 'confirmed' && r.ConfirmedHow) rows.push([t('tournament.fact.confirmed'), t(`tournament.confirmedHow.${r.ConfirmedHow}`)]);
        if (r.Status === 'disputed' && r.DisputeReason) rows.push([t('tournament.fact.dispute'), `${r.DisputedByName}: ${r.DisputeReason}`]);
    }
    return rows;
}
/** The line under the result's summary: a side's result waits 48 hours for the other side; the referee's holds at once. */
export const resultSaveLine = (d: TournamentMatchDetail, t: Tr): string =>
    (Number(d.my.Sides) > 0 ? t('tournament.confirmLine') : t('tournament.refereeLine'));

// ── "Klub" ☰ › Turniri: the day's order of play per court ────────────────────────────────────────────────────────────────

export function clubTournamentsAnswer(a: ClubTournamentsAnswer, t: Tr): { word: string; line: string | null } {
    const n = a.tournaments.length;
    return { word: t('tournament.tournamentsN', { n }), line: n === 0 ? t('tournament.klubNone') : t('tournament.klubLine') };
}
export function clubTournamentRow(r: ClubTournamentsAnswer['tournaments'][number], t: Tr, lang: Lang): { title: string; line: string; value: string; tone: ToneKind | null } {
    const line = [dayRange(r.StartDate, r.EndDate, lang), r.Sport, t('tournament.entriesN', { n: Number(r.Entries) })].join(' · ');
    if (Number(r.Disputes) > 0) return { title: r.Name, line, value: t('tournament.disputesN', { n: Number(r.Disputes) }), tone: 'bad' };
    if (Number(r.Today) === 1 && r.Status === 'published') return { title: r.Name, line, value: t('tournament.today'), tone: 'good' };
    return { title: r.Name, line, value: t(TOURNAMENT_STATUS_KEY[r.Status]), tone: r.Status === 'cancelled' ? 'bad' : null };
}
/** The tournament's days, first to last ('YYYY-MM-DD'). */
export function tournamentDays(start: string, end: string): string[] {
    const out: string[] = [];
    const d = new Date(`${start}T12:00:00Z`);
    const last = new Date(`${(end || start)}T12:00:00Z`);
    for (let i = 0; i < 31 && d.getTime() <= last.getTime(); i++) {
        out.push(d.toISOString().slice(0, 10));
        d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
}
/** The day shown first: today while it is a tournament day, else the next one to come, else the first. */
export function firstDay(days: readonly string[], today: string): string {
    if (days.includes(today)) return today;
    return days.find((d) => d > today) ?? days[0] ?? today;
}
export interface CourtPlay { court: string; rows: TournamentScheduleRow[] }
/** One day's order of play per court (a court's name order; matches with a time only last), each by its time. */
export function orderOfPlay(schedule: readonly TournamentScheduleRow[], day: string): CourtPlay[] {
    const rows = schedule.filter((s) => s.Day === day);
    const courts = [...new Set(rows.map((s) => s.Court))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'hr')));
    return courts.map((court) => ({ court, rows: rows.filter((s) => s.Court === court).sort((a, b) => (a.StartLocal < b.StartLocal ? -1 : a.StartLocal > b.StartLocal ? 1 : a.MatchID - b.MatchID)) }));
}
/** The events' knockout rounds by event (TournamentGet's DrawSize). */
export const roundsByEvent = (events: readonly Pick<TournamentEventRow, 'TournamentEventID' | 'DrawSize'>[]): Map<number, number> =>
    new Map(events.map((e) => [Number(e.TournamentEventID), Number(e.DrawSize) > 0 ? roundsOf(Number(e.DrawSize)) : 0]));
/** A match on the order of play: "09:00 · Ivan Horvat (1) – Boris Babić", the event and the round, the score or its state. */
export function scheduleRow(s: TournamentScheduleRow, rounds: number, t: Tr): { title: string; line: string; value: string; tone: ToneKind | null } {
    const time = Number(s.NotBefore) === 1 ? t('tournament.notBefore', { time: s.StartLocal.slice(11, 16) }) : s.StartLocal.slice(11, 16);
    const title = `${time} · ${sidesLine(s, t)}`;
    const line = `${s.EventName} · ${stageName(s, rounds, t)}`;
    if (s.Status === 'played') return { title, line, value: s.ScoreText, tone: 'good' };
    if (s.ResultStatus === 'pending') return { title, line, value: t('tournament.resultPending'), tone: 'warn' };
    if (s.ResultStatus === 'disputed') return { title, line, value: t('tournament.resultDisputed'), tone: 'bad' };
    if (s.Status === 'waiting') return { title, line, value: t('tournament.waitingSides'), tone: null };
    return { title, line, value: t('tournament.toPlay'), tone: null };
}

// ── Početna: Meč danas ────────────────────────────────────────────────────────────────────────────────────────────────────

/** The tile's value: the hour, or "ne prije 10:00". */
export const matchTileValue = (m: Pick<HomeTournamentMatch, 'StartLocal' | 'NotBefore'>, t: Tr): string =>
    (Number(m.NotBefore) === 1 ? t('tournament.notBefore', { time: m.StartLocal.slice(11, 16) }) : m.StartLocal.slice(11, 16));
/** The tile's context: the sides, the court, the event. */
export const matchTileContext = (m: Pick<HomeTournamentMatch, 'Name1' | 'Name2' | 'Court' | 'EventName'>): string =>
    [`${m.Name1} – ${m.Name2}`, m.Court, m.EventName].filter(Boolean).join(' · ');

export const TOURNAMENTS_WHAT_IS = ['tournament.whatIs.lead', 'tournament.whatIs.enter', 'tournament.whatIs.result', 'tournament.whatIs.names'] as const;
export const KLUB_TOURNAMENTS_WHAT_IS = ['tournament.whatIs.klubLead', 'tournament.whatIs.referee', 'tournament.whatIs.console'] as const;
