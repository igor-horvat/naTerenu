/**
 * COURTS AND BOOKING, THE RULES (task 70; PLAN §4.18). Pure: no Nest, no database. The app's Rezerviraj teren offers only
 * the starts and lengths these rules allow: its utils/bookingView.ts is the app's copy, and bookingView.test.ts imports this
 * file and runs both on the same data (as attendanceOutbox.test.ts imports attendanceRules.ts).
 *
 * Every function here is the TWIN of a proc, and courts.db.spec.ts runs both on the same data:
 *   DEFAULT_RULES, RULE_RANGES / rulesProblem   CourtRulesRead's defaults, ClubCourtRulesSave's ranges
 *   hoursProblem                                ClubCourtPeriodSave's check of a period's hours
 *   courtHoursOn                                CourtHoursFill (which period holds on a day: the court's own first)
 *   expandBlocks                                CourtBlocksFill (a weekly block's occurrences)
 *   bookingRefusal                              BookingCreate's checks before the lock (the grid, the length, the past,
 *                                               the days ahead, the hours, an event, a block, a booking)
 *   cancelUntil / cancelOpen                    BookingCancel's window for a member
 * Times are ZAGREB'S WALL CLOCK, 'YYYY-MM-DD HH:MM' (as the calendar's); a day is 'YYYY-MM-DD'.
 */

export const SURFACES = ['clay', 'hard', 'grass', 'artificial', 'carpet', 'other'] as const;
export type Surface = typeof SURFACES[number] | '';

export interface CourtRules {
    SlotMinutes: number;
    MinMinutes: number;
    MaxMinutes: number;
    DaysAhead: number;
    MaxOpen: number;
    CancelHours: number;
    MembersSeeNames: number;
}

/** No CourtRules row = these (CourtRulesRead: RULES-DEFAULTS-BEGIN / END). */
export const DEFAULT_RULES: CourtRules = {
    SlotMinutes: 60, MinMinutes: 60, MaxMinutes: 120, DaysAhead: 7, MaxOpen: 2, CancelHours: 24, MembersSeeNames: 0,
};

/** ClubCourtRulesSave's ranges (RULE-RANGES-BEGIN / END). */
export const RULE_RANGES = {
    SlotMinutes: [30, 60] as const,
    MinMinutes: { min: 30, max: 240 },
    MaxMinutes: { max: 480 },
    DaysAhead: { min: 1, max: 90 },
    MaxOpen: { min: 1, max: 20 },
    CancelHours: { min: 0, max: 168 },
};

/** 118070 when a rule is out of range, else null. */
export function rulesProblem(r: CourtRules): number | null {
    const int = (n: unknown): boolean => Number.isInteger(n);
    const ok = int(r.SlotMinutes) && (RULE_RANGES.SlotMinutes as readonly number[]).includes(r.SlotMinutes)
        && int(r.MinMinutes) && r.MinMinutes >= RULE_RANGES.MinMinutes.min && r.MinMinutes <= RULE_RANGES.MinMinutes.max && r.MinMinutes % r.SlotMinutes === 0
        && int(r.MaxMinutes) && r.MaxMinutes >= r.MinMinutes && r.MaxMinutes <= RULE_RANGES.MaxMinutes.max && r.MaxMinutes % r.SlotMinutes === 0
        && int(r.DaysAhead) && r.DaysAhead >= RULE_RANGES.DaysAhead.min && r.DaysAhead <= RULE_RANGES.DaysAhead.max
        && int(r.MaxOpen) && r.MaxOpen >= RULE_RANGES.MaxOpen.min && r.MaxOpen <= RULE_RANGES.MaxOpen.max
        && int(r.CancelHours) && r.CancelHours >= RULE_RANGES.CancelHours.min && r.CancelHours <= RULE_RANGES.CancelHours.max
        && (r.MembersSeeNames === 0 || r.MembersSeeNames === 1);
    return ok ? null : 118070;
}

// ---- the wall clock --------------------------------------------------------------------------------------------------

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Minutes since 1970-01-01 00:00 of a wall-clock time (no zone: only differences and the order matter). */
export function minutesOf(local: string): number {
    const m = LOCAL_RE.exec(local);
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000;
}

/** The wall clock back from minutes: 'YYYY-MM-DD HH:MM'. */
export function localOf(minutes: number): string {
    const d = new Date(minutes * 60000);
    const p = (n: number): string => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export const dayOfLocal = (local: string): string => local.slice(0, 10);
export const addMinutes = (local: string, n: number): string => localOf(minutesOf(local) + n);

/** 'YYYY-MM-DD' + n days. */
export function addDays(day: string, n: number): string {
    const m = DAY_RE.exec(day);
    if (!m) return day;
    return localOf(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 60000 + n * 1440).slice(0, 10);
}

/** 0 = Monday ... 6 = Sunday (MySQL's WEEKDAY, the calendar's bit 0). */
export function weekdayOf(day: string): number {
    const m = DAY_RE.exec(day.slice(0, 10));
    if (!m) return NaN;
    return (new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() + 6) % 7;
}

/** 'HH:MM' -> minutes from midnight ('24:00' = 1440). */
export function clockMinutes(hhmm: string | null | undefined): number {
    const m = /^(\d{2}):(\d{2})/.exec(String(hhmm ?? ''));
    return m ? +m[1] * 60 + +m[2] : NaN;
}

// ---- hours in periods ----------------------------------------------------------------------------------------------

export interface PeriodRow { PeriodID: number; PlaceID: number | null; Name: string; FromDate: string; ToDate: string }
export interface HoursRow { PeriodID: number; Weekday: number; OpensAt: string; ClosesAt: string }
export interface DayHours { PeriodID: number | null; PeriodName: string; OpensAt: string | null; ClosesAt: string | null }

/** 118069 when a period's hours are wrong (ClubCourtPeriodSave): a weekday twice or outside 0-6, not on the half hour, closing not after opening, after 24:00. */
export function hoursProblem(hours: readonly { Weekday: number; OpensAt: string; ClosesAt: string }[]): number | null {
    if (hours.length > 7) return 118069;
    const seen = new Set<number>();
    for (const h of hours) {
        if (!Number.isInteger(h.Weekday) || h.Weekday < 0 || h.Weekday > 6 || seen.has(h.Weekday)) return 118069;
        seen.add(h.Weekday);
        if (!/^([01]\d|2[0-3]):(00|30)$/.test(h.OpensAt) || !/^(([01]\d|2[0-3]):(00|30)|24:00)$/.test(h.ClosesAt)) return 118069;
        if (clockMinutes(h.ClosesAt) <= clockMinutes(h.OpensAt)) return 118069;
    }
    return null;
}

/**
 * A court's hours on a day (CourtHoursFill): of the periods covering the day, the COURT'S OWN first, else the club's (PlaceID
 * null); of several, the one that started latest, then the newer row. No period, or no hours for that weekday in it = closed.
 */
export function courtHoursOn(periods: readonly PeriodRow[], hours: readonly HoursRow[], placeID: number, day: string): DayHours {
    const covering = periods
        .filter((p) => (p.PlaceID === null || Number(p.PlaceID) === placeID) && p.FromDate <= day && day <= p.ToDate)
        .sort((a, b) => (Number(b.PlaceID !== null) - Number(a.PlaceID !== null)) || (b.FromDate < a.FromDate ? -1 : b.FromDate > a.FromDate ? 1 : 0)
            || (Number(b.PeriodID) - Number(a.PeriodID)));
    const p = covering[0];
    if (!p) return { PeriodID: null, PeriodName: '', OpensAt: null, ClosesAt: null };
    const h = hours.find((x) => Number(x.PeriodID) === Number(p.PeriodID) && Number(x.Weekday) === weekdayOf(day));
    return { PeriodID: Number(p.PeriodID), PeriodName: p.Name, OpensAt: h ? h.OpensAt.slice(0, 5) : null, ClosesAt: h ? h.ClosesAt.slice(0, 5) : null };
}

// ---- blocks ------------------------------------------------------------------------------------------------------------

export interface BlockRow { BlockID: number; PlaceID: number | null; Reason: string; StartLocal: string; EndLocal: string; RepeatDays: number; RepeatUntil: string | null }
export interface Span { PlaceID: number | null; StartLocal: string; EndLocal: string }

/**
 * The board's blocks as occurrences overlapping the days from..to (CourtBlocksFill): a one-off once, a weekly one on its days
 * (bit 0 Monday) until RepeatUntil with the first one's length. A block of every court keeps PlaceID null.
 */
export function expandBlocks(blocks: readonly BlockRow[], from: string, to: string): (Span & { BlockID: number; Reason: string })[] {
    const out: (Span & { BlockID: number; Reason: string })[] = [];
    const lo = minutesOf(`${from} 00:00`);
    const hi = minutesOf(`${addDays(to, 1)} 00:00`);
    for (const b of blocks) {
        const len = minutesOf(b.EndLocal) - minutesOf(b.StartLocal);
        const first = dayOfLocal(b.StartLocal);
        const clock = b.StartLocal.slice(11, 16);
        const last = Number(b.RepeatDays) === 0 ? first : String(b.RepeatUntil ?? first);
        for (let d = Number(b.RepeatDays) === 0 ? first : (first > addDays(from, -1) ? first : addDays(from, -1)); d <= last && d <= to; d = addDays(d, 1)) {
            if (Number(b.RepeatDays) !== 0 && (Number(b.RepeatDays) & (1 << weekdayOf(d))) === 0) continue;
            const s = minutesOf(`${d} ${clock}`);
            const e = s + len;
            if (s < hi && e > lo) out.push({ BlockID: Number(b.BlockID), PlaceID: b.PlaceID === null ? null : Number(b.PlaceID), Reason: b.Reason, StartLocal: localOf(s), EndLocal: localOf(e) });
            if (Number(b.RepeatDays) === 0) break;
        }
    }
    return out;
}

// ---- a booking -----------------------------------------------------------------------------------------------------

export interface BusySpan { PlaceID: number; StartLocal: string; EndLocal: string; Kind: 'booking' | 'event' | 'block' | string }

export interface BookingAsk {
    start: string;                  // wall clock
    end: string;
    rules: CourtRules;
    staff: boolean;                 // the club's staff: not held to DaysAhead, MaxOpen, MaxMinutes
    now: string;                    // Zagreb's wall clock now
    hours: { OpensAt: string | null; ClosesAt: string | null };
    busy: readonly BusySpan[];      // what takes THIS court that day (CourtBusyFill)
    openCount?: number;             // the member's bookings still to come (members only)
}

export const overlaps = (a: { StartLocal: string; EndLocal: string }, s: string, e: string): boolean =>
    minutesOf(a.StartLocal) < minutesOf(e) && minutesOf(a.EndLocal) > minutesOf(s);

/**
 * WHY A BOOKING IS REFUSED, in BookingCreate's order (null = it goes ahead): 118053 the grid, 118054 the length, 118055 the
 * past, 118056 too far ahead, 118057 the hours, 118059 an event, 118060 a block, 118058 a booking, 118061 the open bookings.
 * (The proc counts the bookings under the court's lock; here the busy list stands for it.)
 */
export function bookingRefusal(a: BookingAsk): number | null {
    const s = minutesOf(a.start);
    const e = minutesOf(a.end);
    const len = e - s;
    const r = a.rules;
    const startClock = clockMinutes(a.start.slice(11, 16));
    const nextMidnight = minutesOf(`${addDays(dayOfLocal(a.start), 1)} 00:00`);
    if (!Number.isFinite(s) || !Number.isFinite(e) || len <= 0 || startClock % r.SlotMinutes !== 0 || len % r.SlotMinutes !== 0
        || !(dayOfLocal(a.end) === dayOfLocal(a.start) || e === nextMidnight)) return 118053;
    if (len < r.MinMinutes || (!a.staff && len > r.MaxMinutes)) return 118054;
    if (s <= minutesOf(a.now)) return 118055;
    if (!a.staff && dayOfLocal(a.start) > addDays(dayOfLocal(a.now), r.DaysAhead)) return 118056;
    const opens = clockMinutes(a.hours.OpensAt);
    const closes = clockMinutes(a.hours.ClosesAt);
    const endClock = e === nextMidnight ? 1440 : clockMinutes(a.end.slice(11, 16));
    if (!Number.isFinite(opens) || !Number.isFinite(closes) || startClock < opens || endClock > closes) return 118057;
    if (a.busy.some((b) => b.Kind === 'event' && overlaps(b, a.start, a.end))) return 118059;
    if (a.busy.some((b) => b.Kind === 'block' && overlaps(b, a.start, a.end))) return 118060;
    if (a.busy.some((b) => b.Kind === 'booking' && overlaps(b, a.start, a.end))) return 118058;
    // task 72: a coach's private-lesson time on the court (its slot holds the court, booked or not)
    if (a.busy.some((b) => b.Kind === 'lesson' && overlaps(b, a.start, a.end))) return 118083;
    if (!a.staff && (a.openCount ?? 0) >= r.MaxOpen) return 118061;
    return null;
}

/**
 * THE FREE STARTS of one court on a day for a length (the app's Rezerviraj teren): every slot from the opening on the slot's
 * grid where bookingRefusal says nothing about the times (the open-bookings limit is the member's, not the slot's).
 */
export function freeStarts(day: string, length: number, a: Omit<BookingAsk, 'start' | 'end' | 'openCount'>): string[] {
    const opens = clockMinutes(a.hours.OpensAt);
    const closes = clockMinutes(a.hours.ClosesAt);
    if (!Number.isFinite(opens) || !Number.isFinite(closes)) return [];
    const out: string[] = [];
    const first = Math.ceil(opens / a.rules.SlotMinutes) * a.rules.SlotMinutes;
    for (let t = first; t + length <= closes; t += a.rules.SlotMinutes) {
        const start = localOf(minutesOf(`${day} 00:00`) + t);
        const end = localOf(minutesOf(`${day} 00:00`) + t + length);
        if (bookingRefusal({ ...a, start, end, openCount: 0 }) === null) out.push(start);
    }
    return out;
}

/** The lengths a member may pick: MinMinutes..MaxMinutes by the slot (staff: up to 4 hours, or the max if longer). */
export function lengthChoices(r: CourtRules, staff: boolean): number[] {
    const top = staff ? Math.max(r.MaxMinutes, 240) : r.MaxMinutes;
    const out: number[] = [];
    for (let n = r.MinMinutes; n <= top; n += r.SlotMinutes) out.push(n);
    return out;
}

/** Until when a member may cancel: the start minus CancelHours (BookingCancel, BookingGet's CancelUntil). */
export const cancelUntil = (start: string, cancelHours: number): string => addMinutes(start, -cancelHours * 60);

/** May a member (not staff) still cancel at `now`? */
export const cancelOpen = (start: string, cancelHours: number, now: string): boolean => minutesOf(cancelUntil(start, cancelHours)) > minutesOf(now);
