import type { AttendanceSheet, AttendanceStatus, SheetCoach, SheetMy, SheetPlayer } from '@library/services/attendanceService';

import type { OutboxSheet, OutboxSheets } from './attendanceOutbox';
import { pendingCount } from './attendanceOutbox';
import { STATUS_BUTTONS, STATUS_ICON, STATUS_KEY, WRITE_CODE_KEY, sheetKey } from './attendance';
import type { ToneKind } from './tone';

/**
 * THE ATTENDANCE SHEET'S AND DOLASCI'S RULES (task 51, docs/LAYOUT-ONE-HAND.md §2 "The attendance sheet and Dolasci", §6
 * question 11): what the sheet shows over the API's answer and this phone's outbox (the rows, the counts, each player's shown
 * status in its tone, "Svi prisutni" and its count, the banner's buttons, the facts, the coaches of the group and the
 * others), how the four status buttons are laid out (one row of four where four labels fit, else two rows of two), and
 * Dolasci's answer, its waiting sheets and its last 7 days. Pure: the screens (screens/AttendanceSheetScreen,
 * screens/KlubAttendanceScreen) read what they always read and draw what this says (utils/__tests__/sheetView.test.ts).
 *
 * Nothing here decides WHO may write or see: the API's `my.CanWrite` / `WriteCode` (the board once the day came, a coach of
 * its groups for 7 days, a team manager when the club allows), the medical icons' `my.CanSee` (grey where the role sees
 * none) and `ClubAttendanceStats` (the board every group, a coach their own) do. NOTHING HERE TOUCHES HOW A TAP IS KEPT,
 * SENT, RESENT OR REFUSED: that is utils/attendanceOutbox.ts, unchanged.
 */

// ── the sheet: the API's answer with this phone's outbox over it ──────────────────────────────────────────────────────────

/** A row as drawn: the API's, with what is still on its way from this phone laid over it. */
export interface ShownPlayer extends SheetPlayer { shown: AttendanceStatus | null; shownReason: string; unsent: boolean; suggested: boolean }
export interface ShownCoach extends SheetCoach { shown: 'present' | 'absent' | null; unsent: boolean }

/** The API's sheet with this phone's outbox over it: a waiting tap wins; "Svi prisutni" waiting fills the unmarked. (Task 17's, moved here unchanged.) */
export function overlay(sheet: AttendanceSheet | null, pend: OutboxSheet | undefined): { players: ShownPlayer[]; coaches: ShownCoach[] } {
    const marks = new Map((pend?.marks ?? []).map((m) => [m.key, m]));
    const players: ShownPlayer[] = (sheet?.players ?? []).map((p) => {
        const m = marks.get(`m:${String(p.MemberID)}`);
        if (m) return { ...p, shown: m.Status, shownReason: m.Reason ?? '', unsent: true, suggested: false };
        if (!p.Status && pend?.allPresentAt && p.OnList === 1) {
            const no = p.Rsvp === 'no';
            return { ...p, shown: no ? 'excused' : 'present', shownReason: no ? (p.RsvpReason ?? '') : '', unsent: true, suggested: false };
        }
        return { ...p, shown: p.Status, shownReason: p.Reason ?? '', unsent: false, suggested: !p.Status && p.Suggest === 'excused' };
    });
    // a guest tapped on this phone, not back from the API yet
    for (const m of pend?.marks ?? []) {
        if (!m.MemberID || players.some((p) => p.MemberID === m.MemberID)) continue;
        players.push({
            MemberID: m.MemberID, MemberNo: 0, Name: m.label ?? '', Surname: '', GroupID: null, GroupName: m.groupName ?? null, OnList: 0, Guest: 1, Rsvp: null,
            RsvpReason: null, Status: null, Reason: null, FromRsvp: null, MarkedAt: null, ByName: null, Suggest: null,
            shown: m.Status, shownReason: m.Reason ?? '', unsent: true, suggested: false,
        });
    }
    const coaches: ShownCoach[] = (sheet?.coaches ?? []).map((c) => {
        const m = c.UserID ? marks.get(`c:${String(c.UserID)}`) : undefined;
        return { ...c, shown: m ? (m.Status === 'present' ? 'present' : 'absent') : c.Status, unsent: !!m };
    });
    return { players, coaches };
}

/** The counts line ("Prisutni 12 · kasne 1 · ispričani 1 · odsutni 0 · bez oznake 0 · gosti 1"), as the shown rows say. */
export interface SheetCountsShown { present: number; late: number; excused: number; absent: number; unmarked: number; guests: number }
export function sheetCounts(players: readonly ShownPlayer[]): SheetCountsShown {
    const own = players.filter((p) => p.Guest === 0);
    return {
        present: own.filter((p) => p.shown === 'present').length,
        late: own.filter((p) => p.shown === 'late').length,
        excused: own.filter((p) => p.shown === 'excused').length,
        absent: own.filter((p) => p.shown === 'absent').length,
        // "Svi prisutni"'s count: the players on the list with no mark yet (shown or waiting)
        unmarked: players.filter((p) => p.OnList === 1 && !p.shown).length,
        guests: players.filter((p) => p.Guest === 1 && (p.shown === 'present' || p.shown === 'late')).length,
    };
}

/** "✓ Svi prisutni (n)", the page's bottom button: only for a writer, and only while anyone on the list is unmarked. */
export const allPresentShown = (canWrite: boolean, unmarked: number): boolean => canWrite && unmarked > 0;

/** A player's status as the row says it: the icon and the word's key, the reason, "nije poslano", in its tone (R10). */
export interface StatusShown {
    /** `attendance.status.*`, or the suggestion / the unmarked sentence. */
    key: string;
    icon: string | null;
    reason: string;
    unsent: boolean;
    /** The word's colour: absent bad, late warn, a mark good; no mark none (the words in textSecondary). */
    tone: ToneKind | null;
}
export function statusShown(p: Pick<ShownPlayer, 'shown' | 'shownReason' | 'unsent' | 'suggested'>): StatusShown {
    if (p.shown) {
        return {
            key: STATUS_KEY[p.shown], icon: STATUS_ICON[p.shown], reason: p.shownReason, unsent: p.unsent,
            tone: p.shown === 'absent' ? 'bad' : p.shown === 'late' ? 'warn' : 'good',
        };
    }
    return { key: p.suggested ? 'app:attendance.suggestExcused' : 'app:attendance.unmarked', icon: null, reason: '', unsent: p.unsent, tone: null };
}

/** The four buttons (✓ Tu · Kasni · Ispričan · ✗ Nema), each one tap, the chosen one filled in its look. */
export interface StatusButton { status: AttendanceStatus; chosen: boolean; look: 'primary' | 'secondary' | 'danger' }
export const statusButtons = (shown: AttendanceStatus | null): StatusButton[] =>
    STATUS_BUTTONS.map((s) => ({ status: s, chosen: shown === s, look: shown === s ? (s === 'absent' ? 'danger' : 'primary') : 'secondary' }));

// ── the four buttons: one row of four, or two rows of two ─────────────────────────────────────────────────────────────────

/**
 * A label's width in pt at a font size, from the system font's semibold glyphs (SF Pro on iOS and in the browser on a Mac,
 * Roboto on Android), rounded up: narrow letters 0.3 em, a space 0.28, m / w 0.88, M / W 0.95, other capitals 0.74, ✓ ✗
 * 0.86, the rest 0.6. Measured in Chrome on 2026-12-08 at 16 pt: "✓ Tu" 36.6, "Kasni" 41.5, "Ispričan" 60.7, "✗ Nema" 61,
 * "✓ Here" 54.4, "Late" 33.1, "Excused" 63.7, "✗ Away" 57.1 (the test holds the estimate with its margin above each).
 */
export function labelWidth(label: string, fontPt: number): number {
    let em = 0;
    for (const ch of label) {
        if (/[iIljtfr.,:;'!|]/.test(ch)) em += 0.3;
        else if (ch === ' ') em += 0.28;
        else if (ch === 'm' || ch === 'w') em += 0.88;
        else if (ch === 'M' || ch === 'W') em += 0.95;
        else if (ch === '✓' || ch === '✗') em += 0.86;
        else if (ch !== ch.toLowerCase()) em += 0.74;
        else em += 0.6;
    }
    return em * fontPt;
}

/** The label's room a button keeps: BottomButton's padding (spacing.md on each side) and its hairline border. */
export const STATUS_BUTTON_PAD = 2 * 12 + 2;
/** The estimate's margin (a glyph a little wider than the table). */
export const LABEL_MARGIN = 1.05;
/** The buttons' words at Srednja (BottomButton's FONTS.body). */
export const STATUS_FONT = 16;

/**
 * How many status buttons stand in one row (docs/LAYOUT-ONE-HAND.md §6, 11): 4 when the four labels fit side by side,
 * each with its padding, `gap` apart, in `width` (the player's card inside its padding); else 2 -- two rows of two (✓ Tu ·
 * Kasni, then Ispričan · ✗ Nema). From the width and the Size step's factor alone; before the list is measured (width 0):
 * 2, the narrow phone's.
 */
export function statusColumns(width: number, fontScale: number, gap: number, labels: readonly string[]): 2 | 4 {
    if (!(width > 0) || labels.length === 0) return 2;
    const widest = Math.max(...labels.map((l) => labelWidth(l, STATUS_FONT * fontScale)));
    const need = widest * LABEL_MARGIN + STATUS_BUTTON_PAD;
    return 4 * need + 3 * gap <= width ? 4 : 2;
}

/** The buttons in rows: [[present, late, excused, absent]] or [[present, late], [excused, absent]]. */
export const statusRows = <T>(buttons: readonly T[], columns: 2 | 4): T[][] =>
    columns === 4 ? [buttons.slice()] : [buttons.slice(0, 2), buttons.slice(2, 4)];

// ── the banner, the facts, the coaches, the change log ──────────────────────────────────────────────────────────────────

/** The unsent banner: what it says and which button it offers (Pošalji sada while taps wait, Odbaci -- asking -- on a refusal). */
export interface BannerView { shown: boolean; line: 'sending' | 'unsent' | null; failed: boolean; sendNow: boolean; discard: boolean }
export function bannerView(pend: OutboxSheet | undefined, sending: boolean): BannerView {
    const waiting = pendingCount(pend);
    const failed = !!pend?.failed;
    return {
        shown: waiting > 0 || failed,
        line: waiting > 0 ? (sending ? 'sending' : 'unsent') : null,
        failed,
        sendNow: waiting > 0 && !sending && !failed,
        discard: failed,
    };
}

/** 'YYYY-MM-DD…' -> 'dd.mm.'; 'YYYY-MM-DD HH:MM…' -> 'dd.mm. HH:MM'. */
export const dayDot = (day: string): string => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
export const dayTime = (at: string): string => `${dayDot(at)} ${at.slice(11, 16)}`;

/**
 * The sheet's facts under the answer: "Otkazano: …" (the occurrence), WHY IT IS READ ONLY (the API's `WriteCode`, as the
 * app says it), or for a coach who may write "until when" (the board has no limit). Each only when it has something.
 */
export interface SheetFacts { cancelled: string | null; readOnlyKey: string | null; until: string | null }
export function sheetFacts(sheet: { occurrence: { Cancelled: number; CancelReason: string } | null; my: Pick<SheetMy, 'CanWrite' | 'WriteCode' | 'IsBoard' | 'Until'> } | null): SheetFacts {
    if (!sheet) return { cancelled: null, readOnlyKey: null, until: null };
    const can = sheet.my.CanWrite === 1;
    return {
        cancelled: sheet.occurrence?.Cancelled === 1 ? (sheet.occurrence.CancelReason || '—') : null,
        readOnlyKey: can ? null : (WRITE_CODE_KEY[sheet.my.WriteCode] ?? 'app:attendance.why.other'),
        until: can && !sheet.my.IsBoard && sheet.my.Until ? dayDot(sheet.my.Until) : null,
    };
}

/** The coaches: the group's (and anyone present or tapped) on the sheet; the club's others behind "Ostali treneri kluba". */
export function coachGroups<C extends Pick<ShownCoach, 'OfGroup' | 'Status' | 'unsent'>>(coaches: readonly C[]): { ofGroup: C[]; others: C[] } {
    const ofGroup = coaches.filter((c) => c.OfGroup === 1 || c.Status === 'present' || c.unsent);
    return { ofGroup, others: coaches.filter((c) => !ofGroup.includes(c)) };
}

/** Više › Promjene evidencije: shown once the sheet was saved (its first-saved line) or has changes. */
export const changesRowShown = (my: Pick<SheetMy, 'FirstSavedAt'>, changes: number): boolean => !!my.FirstSavedAt || changes > 0;

/** The guest's search: from two characters (as before). */
export const GUEST_MIN = 2;
export const guestQueryReady = (q: string): boolean => q.trim().length >= GUEST_MIN;

/** Što je ovo? on the sheet: today's foot, then the guest's and the coaches' hints. */
export const SHEET_WHAT_IS = ['attendance.foot', 'attendance.guestHint', 'attendance.coachesHint'] as const;

// ── Dolasci (☰ › Dolasci) ────────────────────────────────────────────────────────────────────────────────────────────────

/** The sheets with taps still on this phone, or refused: Nije poslano's rows (each → its sheet, where Odbaci asks). */
export const waitingSheets = (sheets: OutboxSheets): OutboxSheet[] => Object.values(sheets).filter((s) => pendingCount(s) > 0 || !!s.failed);

/** The answer: "Nije poslano: n" while any sheet waits, else "Zadnjih 7 dana: n termina". */
export type DolasciAnswer = { kind: 'unsent'; n: number } | { kind: 'recent'; n: number };
export const dolasciAnswer = (waiting: number, recent: number): DolasciAnswer =>
    waiting > 0 ? { kind: 'unsent', n: waiting } : { kind: 'recent', n: recent };

/** Croatian's "1 termin" / "21 termin" against "2 termina" / "5 termina" (and "11 termina"). */
export const recentKey = (n: number): 'app:attendance.answerRecentOne' | 'app:attendance.answerRecentMany' =>
    n % 10 === 1 && n % 100 !== 11 ? 'app:attendance.answerRecentOne' : 'app:attendance.answerRecentMany';

/** What an occurrence of the last 7 days needs. */
export interface RecentEventLike { EventID: number; OccurDate: string; StartLocal: string; StartUtc: string; Cancelled: number; AttMarked?: number | null; AttCanWrite?: number | null; Listed?: number | null }

/** The last 7 days as before: held (not cancelled), begun or within two hours of it, the newest first. */
export function recentRows<E extends RecentEventLike>(events: readonly E[], today: string, nowMs: number): E[] {
    return events.filter((e) => e.StartLocal.slice(0, 10) <= today && e.Cancelled === 0 && Date.parse(e.StartUtc) <= nowMs + 2 * 3600_000).slice().reverse();
}

/** A recent row's value: "Evidentirano: n od m" (good) or "Evidencija još nije vođena" (warn), and "samo pregled" / "nije poslano". */
export interface RecentValue { marked: number | null; of: number; tone: ToneKind; readOnly: boolean; unsent: boolean }
export function recentValue(e: RecentEventLike, outbox: OutboxSheets): RecentValue {
    const marked = e.AttMarked ?? 0;
    return {
        marked: marked > 0 ? marked : null, of: e.Listed ?? 0, tone: marked > 0 ? 'good' : 'warn',
        readOnly: !e.AttCanWrite, unsent: pendingCount(outbox[sheetKey(e.EventID, e.OccurDate)]) > 0,
    };
}

// ── Dolasci › Brojke dolazaka ────────────────────────────────────────────────────────────────────────────────────────────

export type Period = 'month' | 'season';

/** 'YYYY-MM-DD' plus n days (a calendar day, no time zone). */
export const shiftDay = (day: string, n: number): string => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};

/** The numbers' first day: this month's 1st, or the season's start (at most a year back), as before. */
export const periodFrom = (period: Period, today: string, seasonFrom: string | null): string =>
    period === 'month' ? `${today.slice(0, 8)}01` : (seasonFrom && seasonFrom > shiftDay(today, -365) ? seasonFrom : shiftDay(today, -365));

/** Grupa: the row only when the numbers hold more than one group (the chips' rule). */
export const groupRowShown = (groups: number): boolean => groups > 1;

/** A line's numbers: came (present and late) of counted (all but the excused), the percent, the excused and guest counts. */
export interface StatsNumbers { came: number; of: number; percent: number | null; excused: number; guest: number }
export const statsNumbers = (r: { Present: number; Late: number; Excused: number; Absent: number; Guest: number; Percent: number | null }): StatsNumbers =>
    ({ came: r.Present + r.Late, of: r.Present + r.Late + r.Absent, percent: r.Percent, excused: r.Excused, guest: r.Guest });

/** A coach's hours, one decimal (as before). */
export const coachHours = (minutes: number): number => Math.round(minutes / 6) / 10;
