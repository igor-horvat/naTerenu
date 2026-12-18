/**
 * How close the end of this version is (busLine 2026-10-26).
 *
 * The date is `min_required_version_expire_app`: on the console's Release & config
 * page ("Minimum warns until"), the day the floor is meant to be raised. The API sends
 * it as a calendar day, 'YYYY-MM-DD' (GET /check/version `expireDate`), and it is
 * counted here in LOCAL days. Read as an instant ('2026-11-30' is UTC midnight to
 * `new Date`) it would be the day before for everyone west of Greenwich.
 *
 * Read by Home's update card (screens/HomeScreen/UpdateAvailableCard), kept in
 * useVersionCheckStore.
 */

/** From least to most urgent. A card closed at one tier comes back at the next. */
export type UpdateDeadlineTier = 'month' | 'week' | 'tomorrow' | 'today';

/** Furthest ahead a deadline is shown: "next month". */
export const UPDATE_DEADLINE_DAYS = 30;

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 'YYYY-MM-DD' as local midnight of that day, or null when it is not a real day. */
function localMidnight(ymd: string): Date | null {
    const m = DAY_RE.exec(ymd);
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const date = new Date(y, mo - 1, d);
    // new Date(2026, 1, 30) is 2 March: refuse the day rather than move it.
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
    return date;
}

/** True for a real day written 'YYYY-MM-DD', the only form the API sends. */
export const isCalendarDay = (value: unknown): value is string =>
    typeof value === 'string' && localMidnight(value) !== null;

export interface UpdateDeadline {
    tier: UpdateDeadlineTier;
    /** Local calendar days from today: 0 = today. */
    days: number;
    /** Local midnight of the expire day, for formatting. */
    date: Date;
}

/**
 * The deadline to show, or null: no date, not a day, already past, or more than
 * UPDATE_DEADLINE_DAYS away (the default row, 2099-12-31, is the last of these).
 */
export function updateDeadline(ymd: string | null | undefined, now: Date = new Date()): UpdateDeadline | null {
    const date = ymd ? localMidnight(ymd) : null;
    if (!date) return null;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // Rounded: a day that crosses a daylight-saving change is 23 or 25 hours long.
    const days = Math.round((date.getTime() - today.getTime()) / 86_400_000);
    if (days < 0 || days > UPDATE_DEADLINE_DAYS) return null;
    const tier: UpdateDeadlineTier = days === 0 ? 'today' : days === 1 ? 'tomorrow' : days <= 7 ? 'week' : 'month';
    return { tier, days, date };
}
