/**
 * The arithmetic of components/DateStep and components/TimeStep (task 46 = weAndMe's task 51; docs/LAYOUT-ONE-HAND.md §2
 * "Choose, don't type"): a date chosen without typing, with quick picks (Danas, Sutra, Za tjedan dana …) and day, month and
 * year steppers, the weekday written under them; a time with hour and minute steppers, the minutes by 1 or by 5. Ported
 * for the event form and the coach's proposal (task 53, used) and the medical exam (task 59).
 *
 * Na Terenu's two more (docs/LAYOUT-ONE-HAND.md §2 "The event form": "‹ − 1 dan · + 1 dan ›, Danas / Sutra / the date in
 * words"; "two TimeSteps, ± 15 min"), at the end of this file:
 * - **a day at a time** (`stepDay`, `dayWordKey`, `dateInWords`): one stepper whose − and + move the date by a day, across
 *   the month's and the year's end (31 Jan + 1 → 1 Feb, 31 Dec + 1 → 1 Jan; days counted in UTC), held inside min / max;
 *   the value in words: "Danas", "Sutra", "Jučer", else the day and the month ("16. prosinca"), with the whole date under it;
 * - **a clock by 15 minutes** (`stepClock`): one stepper over the day's minutes, ± 15 min with the hour carrying (17:45 + →
 *   18:00), 00:00 to 23:45, a stored time off the grid (17:10) kept until − or + moves it (17:00, 17:15).
 *
 * - A date is the forms' own string, `YYYY-MM-DD`; a date whose year is not known (a birthday) is ISO 8601's
 *   `--MM-DD`. Days are counted in UTC, so a date never moves with the phone's time zone or a summer-time change.
 * - Each part steps inside its own range, with no carry: + on the 31st does not turn the month (the day's + is off), as
 *   a stepper's button that cannot move is off (utils/stepper.ts).
 * - A month or a year that is shorter keeps the day on its last day (31 Jan → Feb: the 28th, the 29th in a leap year;
 *   29 Feb → a year that is not leap: the 28th). The day chosen last (`wanted`) comes back where the month has it: 31
 *   Jan → Feb 28 → Mar 31.
 * - `min` and `max` (both `YYYY-MM-DD`, either optional) hold every press and every quick pick; a press that would leave
 *   them lands on them, and a button whose press would change nothing is off.
 * - The weekday and the month in the app's language (hr, en) through `Intl` (`dateLocale()`).
 * - A time is `HH:MM`; a stored minute off the 5-minute grid (07:13) is kept until − or + moves it (07:10, 07:15).
 *
 * Pure, tested in utils/__tests__/dateStep.test.ts.
 */
import { stepValue } from './stepper';

/** A date's parts; `y` null when the year is not known (`--MM-DD`). `m` is 1–12. */
export interface DateParts {
    y: number | null;
    m: number;
    d: number;
}

export type DatePart = 'day' | 'month' | 'year';

/** The years a DateStep offers when its form gives no `min` / `max`. */
export const YEAR_MIN = 1900;
export const YEAR_MAX = 2100;

export const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The days of a month; with no year February has 29 (a birthday on the 29th is one). */
export const daysInMonth = (y: number | null, m: number): number =>
    m === 2 ? (y === null || isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** `YYYY-MM-DD` or `--MM-DD` → its parts; null for anything else (a day the month has not, 2027-02-29, too). */
export function parseDate(s: string | null | undefined): DateParts | null {
    const m = /^(?:(\d{4})-|--)(\d{2})-(\d{2})$/.exec((s ?? '').trim());
    if (!m) return null;
    const y = m[1] === undefined ? null : Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return { y, m: mo, d };
}

/** The parts → `YYYY-MM-DD` (`--MM-DD` with no year). */
export const formatDate = ({ y, m, d }: DateParts): string => `${y === null ? '--' : `${pad(y, 4)}-`}${pad(m)}-${pad(d)}`;

/** A full date's days since 1970-01-01, in UTC. */
const dayNumber = ({ y, m, d }: DateParts) => Date.UTC(y ?? 2000, m - 1, d) / 86_400_000;

/** `iso` plus `n` days (negative: back), in UTC. */
export function addDays(iso: string, n: number): string {
    const p = parseDate(iso);
    if (!p || p.y === null) return iso;
    const t = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return formatDate({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
}

/** The same day `n` months on, kept on the month's last day when it has fewer (31 Jan + 1 → 28 / 29 Feb). */
export function addMonths(iso: string, n: number): string {
    const p = parseDate(iso);
    if (!p || p.y === null) return iso;
    const total = p.y * 12 + (p.m - 1) + n;
    const y = Math.floor(total / 12);
    const m = (total % 12) + 1;
    return formatDate({ y, m, d: Math.min(p.d, daysInMonth(y, m)) });
}

/** The phone's today as `YYYY-MM-DD` (its own clock and time zone, as the forms' "today"). */
export const todayIso = (now: Date = new Date()): string =>
    formatDate({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });

export interface DateBounds {
    /** The first date allowed, `YYYY-MM-DD`. */
    min?: string | null;
    /** The last date allowed. */
    max?: string | null;
}

/** −1, 0, 1: which of two full dates is first. */
const compare = (a: DateParts, b: DateParts) => Math.sign(dayNumber(a) - dayNumber(b));

/** A date held inside `min` / `max` (a date with no year is not held: it has no place on the line). */
export function clampDate(iso: string, { min, max }: DateBounds): string {
    const p = parseDate(iso);
    if (!p || p.y === null) return iso;
    const lo = parseDate(min);
    const hi = parseDate(max);
    if (lo && lo.y !== null && compare(p, lo) < 0) return formatDate(lo);
    if (hi && hi.y !== null && compare(p, hi) > 0) return formatDate(hi);
    return iso;
}

/** Whether a full date is inside `min` / `max`. */
export function inBounds(iso: string, bounds: DateBounds): boolean {
    const p = parseDate(iso);
    return !!p && p.y !== null && clampDate(iso, bounds) === iso;
}

/** The years a DateStep's year stepper offers: from `min` / `max`, else 1900–2100. */
export function yearRange({ min, max }: DateBounds): { min: number; max: number } {
    const lo = parseDate(min);
    const hi = parseDate(max);
    return { min: lo?.y ?? YEAR_MIN, max: hi?.y ?? YEAR_MAX };
}

export interface StepOptions extends DateBounds {
    /** The day chosen last (the day stepper's): a month or a year that has it brings it back. Default the date's own. */
    wanted?: number;
}

const firstOf = (y: number, m: number): DateParts => ({ y, m, d: 1 });
const lastOf = (y: number, m: number): DateParts => ({ y, m, d: daysInMonth(y, m) });

/**
 * The numbers a part's stepper may take, with the date's other parts as they are (components/DateStep hands each to a
 * components/Stepper): the day 1 to the month's last, the month 1–12, the year 1900–2100, each narrowed to what has a
 * day between `min` and `max` (in November 2026 with min 2026-11-29: the days 29–30; in 2026, the months 11–12).
 */
export function partRange(iso: string, part: DatePart, opts: DateBounds = {}): { min: number; max: number } {
    const p = parseDate(iso);
    const lo = parseDate(opts.min);
    const hi = parseDate(opts.max);
    if (!p) return { min: 1, max: 1 };
    if (part === 'year') return yearRange(opts);
    const full = p.y !== null;
    if (part === 'month') {
        let min = 1;
        let max = 12;
        if (full && lo && lo.y !== null) while (min < 12 && compare(lastOf(p.y!, min), lo) < 0) min++;
        if (full && hi && hi.y !== null) while (max > 1 && compare(firstOf(p.y!, max), hi) > 0) max--;
        return { min, max: Math.max(min, max) };
    }
    let min = 1;
    let max = daysInMonth(p.y, p.m);
    if (full && lo && lo.y === p.y && lo.m === p.m) min = lo.d;
    if (full && hi && hi.y === p.y && hi.m === p.m) max = hi.d;
    return { min, max: Math.max(min, max) };
}

/**
 * The date with one part set to `value`: a month or a year that is shorter keeps the day on its last day (the day chosen
 * last, `wanted`, where it has it), then held inside `min` / `max`. A date with no year has no year to set.
 */
export function withPart(iso: string, part: DatePart, value: number, opts: StepOptions = {}): string {
    const p = parseDate(iso);
    if (!p) return iso;
    const wanted = opts.wanted ?? p.d;
    let next: DateParts;
    if (part === 'day') next = { ...p, d: Math.min(Math.max(1, value), daysInMonth(p.y, p.m)) };
    else if (part === 'month') {
        const m = Math.min(12, Math.max(1, value));
        next = { ...p, m, d: Math.min(wanted, daysInMonth(p.y, m)) };
    } else {
        if (p.y === null) return iso;
        next = { ...p, y: value, d: Math.min(wanted, daysInMonth(value, p.m)) };
    }
    return clampDate(formatDate(next), opts);
}

/** The date with its year forgotten ("Year unknown"): `--MM-DD`. */
export function withoutYear(iso: string): string {
    const p = parseDate(iso);
    return p ? formatDate({ ...p, y: null }) : iso;
}

/** A `--MM-DD` with its year known again: 29 February in a year that is not leap is the 28th; held inside min / max. */
export function withYear(iso: string, y: number, bounds: DateBounds = {}): string {
    const p = parseDate(iso);
    if (!p) return iso;
    return clampDate(formatDate({ y, m: p.m, d: Math.min(p.d, daysInMonth(y, p.m)) }), bounds);
}

/** A part's number. */
export const partOf = (iso: string, part: DatePart): number | null => {
    const p = parseDate(iso);
    if (!p) return null;
    return part === 'day' ? p.d : part === 'month' ? p.m : p.y;
};

/**
 * The date after a press on one part's − (`dir` −1) or + (+1): the part moves by one inside `partRange` (no carry: + on
 * the 30th of November is off, it does not turn the month), then `withPart`. A press that cannot move it gives the same
 * date. What components/DateStep's steppers do, through utils/stepper.ts.
 */
export function stepDate(iso: string, part: DatePart, dir: -1 | 1, opts: StepOptions = {}): string {
    const now = partOf(iso, part);
    if (now === null) return iso;
    const next = stepValue(now, dir, partRange(iso, part, opts));
    return next === null || next === now ? iso : withPart(iso, part, next, opts);
}

/** Whether that part's button would change the date. */
export const canStepDate = (iso: string, part: DatePart, dir: -1 | 1, opts: StepOptions = {}): boolean =>
    stepDate(iso, part, dir, opts) !== iso;

/** The quick picks a form may offer, from the phone's today. */
export type QuickPickKind = 'today' | 'tomorrow' | 'inAWeek' | 'inAMonth';

/** Their words (the `dateStep` keys in HR and EN). */
export const QUICK_PICK_KEYS: Record<QuickPickKind, string> = {
    today: 'dateStep.today', tomorrow: 'dateStep.tomorrow', inAWeek: 'dateStep.inAWeek', inAMonth: 'dateStep.inAMonth',
};

/** A quick pick's date from `today` (`YYYY-MM-DD`). */
export function quickPickDate(kind: QuickPickKind, today: string): string {
    switch (kind) {
        case 'today': return today;
        case 'tomorrow': return addDays(today, 1);
        case 'inAWeek': return addDays(today, 7);
        case 'inAMonth': return addMonths(today, 1);
    }
}

/** The weekday of a full date in `locale`'s words ("Sunday", "nedjelja"); null with no year or no date. */
export function weekdayName(iso: string | null | undefined, locale: string): string | null {
    const p = parseDate(iso);
    if (!p || p.y === null) return null;
    return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d)));
}

/** A month's name in `locale`'s words, as it stands alone ("November", "studeni"). */
export const monthName = (m: number, locale: string): string =>
    new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, m - 1, 1)));

// ── TimeStep ────────────────────────────────────────────────────────────────

/** A time's parts, `h` 0–23, `min` 0–59. */
export interface TimeParts {
    h: number;
    min: number;
}

export type TimePart = 'hour' | 'minute';

/** `HH:MM` (or `H:MM`) → its parts; null for anything that is not a time of day. */
export function parseTime(s: string | null | undefined): TimeParts | null {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((s ?? '').trim());
    return m ? { h: Number(m[1]), min: Number(m[2]) } : null;
}

export const formatTime = ({ h, min }: TimeParts): string => `${pad(h)}:${pad(min)}`;

/** The minutes a TimeStep's minute stepper takes: 0 to the hour's last grid line (59 by 1, 55 by 5, 45 by 15). */
export const minuteRange = (minuteStep: 1 | 5 | 15): { min: number; max: number; step: number } => ({ min: 0, max: 60 - minuteStep, step: minuteStep });

/** The hours: 0–23. */
export const HOUR_RANGE = { min: 0, max: 23 } as const;

/**
 * The time after a press on the hour's or the minute's − / +: the hour 0–23, the minute by `minuteStep` (1 or 5) on its
 * grid (`minuteRange`); a stored minute off the grid (07:13) goes to the grid line on its side first, and one past the
 * last line (07:57 by 5) only back to it. No carry (the minute's + at :55 is off), as the date's parts. A press that
 * cannot move it gives the same time. What components/TimeStep's steppers do, through utils/stepper.ts.
 */
export function stepTime(hhmm: string, part: TimePart, dir: -1 | 1, minuteStep: 1 | 5 | 15 = 1): string {
    const t = parseTime(hhmm);
    if (!t) return hhmm;
    const next = part === 'hour' ? stepValue(t.h, dir, HOUR_RANGE) : stepValue(t.min, dir, minuteRange(minuteStep));
    if (next === null) return hhmm;
    return formatTime(part === 'hour' ? { ...t, h: next } : { ...t, min: next });
}

export const canStepTime = (hhmm: string, part: TimePart, dir: -1 | 1, minuteStep: 1 | 5 | 15 = 1): boolean =>
    stepTime(hhmm, part, dir, minuteStep) !== hhmm;

// ── Na Terenu: a day at a time (DateStep `byDay`), task 46 ───────────────────────

/** A full date's day number (days since 1970-01-01, UTC); null for anything else (no year, not a date). */
export function dayNumberOf(iso: string | null | undefined): number | null {
    const p = parseDate(iso);
    return p && p.y !== null ? dayNumber(p) : null;
}

/** A day number back to `YYYY-MM-DD`. */
export function isoOfDay(n: number): string {
    const t = new Date(n * 86_400_000);
    return formatDate({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
}

/** The day numbers a day stepper may take: `min` / `max`, else 1900-01-01 to 2100-12-31. */
export function dayRange({ min, max }: DateBounds): { min: number; max: number } {
    return {
        min: dayNumberOf(min) ?? dayNumber({ y: YEAR_MIN, m: 1, d: 1 }),
        max: dayNumberOf(max) ?? dayNumber({ y: YEAR_MAX, m: 12, d: 31 }),
    };
}

/**
 * The date after a press on a day stepper's − (`dir` −1) or + (+1): a day earlier or later, across the month's and the
 * year's end, held inside `min` / `max` (one outside them comes back to its end, never the other way). A press that cannot
 * move it gives the same date; a value that is no full date is left as it is.
 */
export function stepDay(iso: string, dir: -1 | 1, bounds: DateBounds = {}): string {
    const n = dayNumberOf(iso);
    if (n === null) return iso;
    const next = stepValue(n, dir, dayRange(bounds));
    return next === null || next === n ? iso : isoOfDay(next);
}

export const canStepDay = (iso: string, dir: -1 | 1, bounds: DateBounds = {}): boolean => stepDay(iso, dir, bounds) !== iso;

/** "Danas", "Sutra", "Jučer" (their `dateStep` keys) for a date next to `today`; null for any other day. */
export function dayWordKey(iso: string | null | undefined, today: string): string | null {
    const n = dayNumberOf(iso);
    const t = dayNumberOf(today);
    if (n === null || t === null) return null;
    return n === t ? 'dateStep.today' : n === t + 1 ? 'dateStep.tomorrow' : n === t - 1 ? 'dateStep.yesterday' : null;
}

/** The day and the month in `locale`'s words ("16. prosinca", "December 16"); null for no full date. */
export function dayMonthInWords(iso: string | null | undefined, locale: string): string | null {
    const p = parseDate(iso);
    if (!p || p.y === null) return null;
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d)));
}

/** The whole date in `locale`'s words ("srijeda, 16. prosinca 2026.", "Wednesday, December 16, 2026"); null for no full date. */
export function dateInWords(iso: string | null | undefined, locale: string): string | null {
    const p = parseDate(iso);
    if (!p || p.y === null) return null;
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
        .format(new Date(Date.UTC(p.y, p.m - 1, p.d)));
}

// ── Na Terenu: a clock by 15 minutes (TimeStep `minuteStep` 15), task 46 ─────────

/** The step of the event form's times (§2: "± 15 min"). */
export const CLOCK_STEP = 15;

/** `HH:MM` → minutes since midnight; null for anything that is not a time of day. */
export function minutesOf(hhmm: string | null | undefined): number | null {
    const t = parseTime(hhmm);
    return t ? t.h * 60 + t.min : null;
}

/** Minutes since midnight → `HH:MM`. */
export const clockOf = (minutes: number): string => formatTime({ h: Math.floor(minutes / 60), min: minutes % 60 });

/** The minutes a clock stepper takes: 00:00 to the day's last grid line (23:45 by 15). */
export const clockRange = (step: number = CLOCK_STEP): { min: number; max: number; step: number } => ({ min: 0, max: 24 * 60 - step, step });

/**
 * The time after a press on a clock stepper's − or +: `step` minutes earlier or later with the hour carrying (17:45 + →
 * 18:00), between 00:00 and the day's last grid line (no carry into another day). A stored time off the grid (17:10) goes to
 * the grid line on its side first (17:00, 17:15), one past the last line (23:50) only back to it. A press that cannot move it
 * gives the same time; a value that is no time is left as it is.
 */
export function stepClock(hhmm: string, dir: -1 | 1, step: number = CLOCK_STEP): string {
    const m = minutesOf(hhmm);
    if (m === null) return hhmm;
    const next = stepValue(m, dir, clockRange(step));
    return next === null || next === m ? hhmm : clockOf(next);
}

export const canStepClock = (hhmm: string, dir: -1 | 1, step: number = CLOCK_STEP): boolean => stepClock(hhmm, dir, step) !== hhmm;
