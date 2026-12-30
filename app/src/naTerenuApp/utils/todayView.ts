/**
 * Danas' and Termini's rules (task 50, docs/LAYOUT-ONE-HAND.md §2 "Danas and Termini", §6 questions 9 and 10): the answer (how
 * many occurrences today and the next one), which tiles in which order (at most five), what moves to a row under Više, the
 * lines of Što čeka upravu, and the week's rows. Pure: the screen (screens/KlubTodayScreen) reads what it always read --
 * GET /clubs/:id/events (Mine 1) and, on Danas, GET /clubs/:id/today -- and draws what this says
 * (utils/__tests__/todayView.test.ts).
 *
 * Nothing here decides WHO sees a part: the API sent each part only to whom may see it -- an occurrence's sheet by
 * `AttCanWrite` / `AttMarked` (the chip's rule until task 50), its counts only with `CanSeeReplies`, ＋ Novi termin by
 * `my.CanWriteAny`, the today answer's parts by role (a part a role may not see is ABSENT: the coach's groups, the president's
 * and the secretary's sign-ups, the board's debtors -- the secretary's without an amount --, the president's and the
 * treasurer's money, the board's obligations) -- and Blagajna's tile goes to the roles navigation/appTabs.ts' KLUB_MENU gives
 * Blagajna (`treasuryFor`). These rules only place what arrived.
 *
 *   tiles, in this order, each only when it has something   Evidencija (one per occurrence with a sheet I may take or that
 *                                                           has marks), Sljedeći termin (the next one to come without such
 *                                                           a tile), Upisi (sign-ups waiting), Dužnici (the president's and
 *                                                           the treasurer's, while anyone owes), Blagajna (Brzi unos),
 *                                                           Obveze (anything open)
 *   at most five (R1)                                       the rest a row each under Više, opening what its tile did
 *   Što čeka upravu (Više › its page)                       every other line of the old cards: the parents' requests and
 *                                                           the coaches' proposals (the console ↗), the statement, its
 *                                                           lines, the last charge run (text), the obligations' line, and
 *                                                           the counts whose tile did not show because it was 0 (Upisi
 *                                                           za odobrenje: 0, Dužnika: 0 …), so no line of before is lost
 *   the secretary's debtor count                            a line to read on Danas (no target, as before)
 */
import { KLUB_MENU, menuFor } from '../navigation/appTabs';
import type { ClubRole } from '@library/services/clubsService';

/** At most this many tiles (~/_mycode/_docs/ONE-HAND-DESIGN.md R1). */
export const MAX_TODAY_TILES = 5;

/** What these rules need of an occurrence (a row of GET /clubs/:id/events: ClubEventRow). */
export interface TodayEventLike {
    EventID: number;
    OccurDate: string;
    /** 'YYYY-MM-DD HH:MM', Zagreb's wall clock. */
    StartLocal: string;
    StartUtc: string;
    EndUtc: string;
    Cancelled: number;
    RsvpOn: number;
    /** null unless CanSeeReplies. */
    Listed: number | null;
    Yes: number | null;
    No: number | null;
    AttMarked: number | null;
    AttCanWrite: number;
}

/** What GET /clubs/:id/today sent (homeService's TodayAnswer): a part the role may not see is absent. */
export interface TodayPartsLike {
    groups?: ReadonlyArray<{ GroupID: number; Name: string; Members: number }>;
    signups?: { Open: number };
    requests?: { Open: number };
    proposals?: { Open: number };
    debtors?: { Count: number; OverdueCents: number | null };
    money?: { Accounts: number; LastImport: string | null; LastImportDays: number | null; LinesWaiting: number };
    lastRun?: { Period: string; Status: string } | null;
    obligations?: ReadonlyArray<{ Open: number; Overdue: number; DueSoon: number }>;
}

/** One tile of Danas, or (when it did not fit) the row under Više that does the same. */
export type TodayTile =
    | { kind: 'attendance'; eventID: number; date: string }
    | { kind: 'next'; eventID: number; date: string }
    | { kind: 'signups'; n: number }
    | { kind: 'debtors'; n: number }
    | { kind: 'treasury' }
    | { kind: 'obligations' };

/** A tile's key, for React, for its testID and for the tests. */
export const todayTileKey = (x: TodayTile): string =>
    x.kind === 'attendance' || x.kind === 'next' ? `${x.kind}-${String(x.eventID)}-${x.date}` : x.kind;

/** One line of Što čeka upravu (the board's page under Više), in the old cards' order. */
export type WaitingLine =
    | { kind: 'signups'; n: number }
    | { kind: 'requests'; n: number }
    | { kind: 'proposals'; n: number }
    | { kind: 'debtors'; n: number }
    | { kind: 'statement'; state: 'noAccount' | 'none' | 'days'; days: number; late: boolean }
    | { kind: 'lines'; n: number }
    | { kind: 'run' }
    | { kind: 'obligations' };

// ── the occurrences ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** The day an occurrence starts on now ('YYYY-MM-DD'; a moved one is listed on its new day, as before). */
export const startDay = (e: { StartLocal: string }): string => e.StartLocal.slice(0, 10);

/** The rows Danas and Termini list: not over yet, and all of today's (a held training stays on its day), as before. */
export function shownRows<T extends TodayEventLike>(rows: readonly T[], today: string, nowMs: number): T[] {
    return rows.filter((e) => Date.parse(e.EndUtc) > nowMs || startDay(e) === today);
}

/** The days with something, in order, each with its rows in the API's order. */
export function daysOf<T extends TodayEventLike>(rows: readonly T[]): Array<{ day: string; rows: T[] }> {
    const days = [...new Set(rows.map(startDay))].sort();
    return days.map((day) => ({ day, rows: rows.filter((e) => startDay(e) === day) }));
}

/** The attendance chip's rule until task 50 (now the Evidencija tile's): not cancelled, and a sheet I may take or that has marks. */
export const sheetShown = (e: TodayEventLike): boolean =>
    Number(e.Cancelled) === 0 && (Number(e.AttCanWrite) === 1 || Number(e.AttMarked ?? 0) > 0);

/**
 * TASK 78, DANAS WITH NO SIGNAL (PLAN §4.23 step 6): the sheets Danas reads ahead into the phone (hooks/useOfflineDay): today's
 * occurrences, not cancelled, whose sheet I MAY WRITE (`AttCanWrite`), at most OFFLINE_SHEETS_MAX, in the API's order. A sheet I
 * may only read is not taken along (nothing to tick offline).
 */
export const OFFLINE_SHEETS_MAX = 6;
export const offlineSheets = (rows: readonly TodayEventLike[], today: string): Array<{ eventID: number; date: string }> =>
    rows.filter((e) => Number(e.Cancelled) === 0 && Number(e.AttCanWrite) === 1 && startDay(e) === today && e.OccurDate === today)
        .slice(0, OFFLINE_SHEETS_MAX).map((e) => ({ eventID: e.EventID, date: e.OccurDate }));

/** The key Danas' and Termini's answer is kept under on the phone (stores/useTodayCacheStore): the club, the range, the group. */
export const todayCacheKey = (clubID: number, from: string, to: string, groupID: number): string => `${String(clubID)}|${from}|${to}|${String(groupID)}`;

/** "Bez veze: prikazano kako je bilo u 16:42": the kept answer's time on the phone's clock (HH:MM, or D.M. HH:MM another day). */
export function keptAt(atMs: number, nowMs: number): { key: 'app:klubToday.offlineKept' | 'app:klubToday.offlineKeptDay'; at: string } {
    const a = new Date(atMs);
    const n = new Date(nowMs);
    const hm = `${String(a.getHours()).padStart(2, '0')}:${String(a.getMinutes()).padStart(2, '0')}`;
    const sameDay = a.getFullYear() === n.getFullYear() && a.getMonth() === n.getMonth() && a.getDate() === n.getDate();
    return sameDay ? { key: 'app:klubToday.offlineKept', at: hm } : { key: 'app:klubToday.offlineKeptDay', at: `${String(a.getDate())}. ${String(a.getMonth() + 1)}. ${hm}` };
}

/** The answers so far (✓ coming · ✗ not · ? no answer): only with RSVP on, counts sent (CanSeeReplies) and not cancelled. */
export function rsvpCounts(e: TodayEventLike): { yes: number; no: number; pending: number } | null {
    if (!Number(e.RsvpOn) || e.Listed === null || Number(e.Cancelled) === 1) return null;
    const yes = Number(e.Yes ?? 0);
    const no = Number(e.No ?? 0);
    return { yes, no, pending: Math.max(0, Number(e.Listed) - yes - no) };
}

/** The Evidencija tile's value: marked of listed ("12 od 14"), or nothing marked yet; "nije poslano" while taps wait here. */
export function sheetValue(e: TodayEventLike, unsent: number): { marked: number; of: number | null; unsent: boolean } {
    return { marked: Number(e.AttMarked ?? 0), of: e.Listed === null ? null : Number(e.Listed), unsent: unsent > 0 };
}

// ── the answer ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface TodayAnswerView {
    /** Today's occurrences that are not cancelled. */
    today: number;
    /** The next one not over yet and not cancelled (today first, then the week), or none. */
    next: { eventID: number; date: string; isToday: boolean } | null;
}

export function todayAnswer(rows: readonly TodayEventLike[], today: string, nowMs: number): TodayAnswerView {
    const live = rows.filter((e) => Number(e.Cancelled) === 0);
    const next = [...live].filter((e) => Date.parse(e.EndUtc) > nowMs).sort((a, b) => Date.parse(a.StartUtc) - Date.parse(b.StartUtc))[0];
    return {
        today: live.filter((e) => startDay(e) === today).length,
        next: next ? { eventID: next.EventID, date: next.OccurDate, isToday: startDay(next) === today } : null,
    };
}

/** Croatian's "1 termin" / "21 termin" against "2 termina" / "5 termina" (and "11 termina"): the answer's two keys. */
export const answerKey = (n: number): 'app:klubToday.answerOne' | 'app:klubToday.answerMany' =>
    n % 10 === 1 && n % 100 !== 11 ? 'app:klubToday.answerOne' : 'app:klubToday.answerMany';

// ── the tiles ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Blagajna's tile: exactly the roles KLUB_MENU shows Blagajna to (the president, the treasurer). */
export const treasuryFor = (roles: readonly ClubRole[]): boolean =>
    menuFor(KLUB_MENU, roles).some((m) => m.screen?.screen === 'klubTreasury');

/** Open obligations, per the API's counts per kind. */
export function obligationCounts(parts: TodayPartsLike | null): { open: number; overdue: number; soon: number } | null {
    if (!parts?.obligations) return null;
    const sum = (k: 'Open' | 'Overdue' | 'DueSoon') => parts.obligations!.reduce((n, o) => n + Number(o[k] ?? 0), 0);
    return { open: sum('Open'), overdue: sum('Overdue'), soon: sum('DueSoon') };
}

export interface TodayTilesInput {
    /** The rows shown (`shownRows`). */
    rows: readonly TodayEventLike[];
    nowMs: number;
    /** GET /clubs/:id/today's answer, null while unread (or failed): then the occurrences' tiles only. */
    parts: TodayPartsLike | null;
    /** `treasuryFor(my roles)`. */
    treasury: boolean;
}

export interface TodayTilesView {
    /** The tiles, top to bottom, at most MAX_TODAY_TILES. */
    tiles: TodayTile[];
    /** The tiles that did not fit: rows under Više, in the same order. */
    more: TodayTile[];
}

/** Danas' tiles, in order, and where the rest go. */
export function todayTiles(x: TodayTilesInput): TodayTilesView {
    const all: TodayTile[] = [];
    const sheets = x.rows.filter(sheetShown);
    for (const e of sheets) all.push({ kind: 'attendance', eventID: e.EventID, date: e.OccurDate });
    const next = [...x.rows]
        .filter((e) => Number(e.Cancelled) === 0 && Date.parse(e.StartUtc) > x.nowMs && !sheets.includes(e))
        .sort((a, b) => Date.parse(a.StartUtc) - Date.parse(b.StartUtc))[0];
    if (next) all.push({ kind: 'next', eventID: next.EventID, date: next.OccurDate });
    const p = x.parts;
    if (p?.signups && Number(p.signups.Open) > 0) all.push({ kind: 'signups', n: Number(p.signups.Open) });
    // The debtors' line was a target only with the money's part (the president, the treasurer); the secretary's is a line to read.
    if (p?.debtors && p.money && Number(p.debtors.Count) > 0) all.push({ kind: 'debtors', n: Number(p.debtors.Count) });
    if (x.treasury) all.push({ kind: 'treasury' });
    const ob = obligationCounts(p);
    if (ob && ob.open > 0) all.push({ kind: 'obligations' });
    return { tiles: all.slice(0, MAX_TODAY_TILES), more: all.slice(MAX_TODAY_TILES) };
}

/** Termini's tiles: the Evidencija tiles alone (the chip's job on its rows until task 50); the role's counts are Danas'. */
export const listTiles = (rows: readonly TodayEventLike[]): TodayTile[] =>
    rows.filter(sheetShown).map((e) => ({ kind: 'attendance' as const, eventID: e.EventID, date: e.OccurDate }));

/** The secretary's debtor count: a line to read on Danas (no amount was sent, and the line was no target for her). */
export const debtorsFact = (parts: TodayPartsLike | null): number | null =>
    parts?.debtors && !parts.money ? Number(parts.debtors.Count) : null;

/** Moje grupe (a coach, a team manager): each group a row → the roster. */
export const myGroups = (parts: TodayPartsLike | null) => parts?.groups ?? [];

// ── Što čeka upravu ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** A statement older than this many days is said in its tone (as the old card's red line). */
export const STATEMENT_LATE_DAYS = 10;

/** Its lines, in the old cards' order, each for whom the old card showed it; a count that is a tile is not repeated here. */
export function waitingLines(parts: TodayPartsLike | null, tiles: readonly TodayTile[]): WaitingLine[] {
    if (!parts) return [];
    const isTile = (kind: TodayTile['kind']) => tiles.some((t) => t.kind === kind);
    const out: WaitingLine[] = [];
    if (parts.signups && !isTile('signups')) out.push({ kind: 'signups', n: Number(parts.signups.Open) });
    if (parts.requests && Number(parts.requests.Open) > 0) out.push({ kind: 'requests', n: Number(parts.requests.Open) });
    if (parts.proposals && Number(parts.proposals.Open) > 0) out.push({ kind: 'proposals', n: Number(parts.proposals.Open) });
    if (parts.debtors && parts.money && !isTile('debtors')) out.push({ kind: 'debtors', n: Number(parts.debtors.Count) });
    if (parts.money) {
        const m = parts.money;
        const state = Number(m.Accounts) === 0 ? 'noAccount' : m.LastImport === null ? 'none' : 'days';
        const days = Number(m.LastImportDays ?? 0);
        out.push({ kind: 'statement', state, days, late: days > STATEMENT_LATE_DAYS || (Number(m.Accounts) > 0 && !m.LastImport) });
        if (Number(m.LinesWaiting) > 0) out.push({ kind: 'lines', n: Number(m.LinesWaiting) });
        if (parts.lastRun) out.push({ kind: 'run' });
    }
    if (parts.obligations) out.push({ kind: 'obligations' });
    return out;
}
