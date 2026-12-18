/**
 * Zagreb's calendar day and hour (iZgrada's common/dailyJob/zagrebDay.ts): the daily steps run by
 * the day IN ZAGREB, never the server's own zone. Pure (jest: jobs.spec.ts).
 */

const zagrebParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** An instant as Zagreb's [year, month, day, hour, minute, second]. */
function clock(d: Date): [number, number, number, number, number, number] {
    const p = Object.fromEntries(zagrebParts.formatToParts(d).map((x) => [x.type, x.value]));
    return [Number(p['year']), Number(p['month']), Number(p['day']), Number(p['hour']) % 24, Number(p['minute']), Number(p['second'])];
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Today in Zagreb as 'YYYY-MM-DD'. */
export function zagrebToday(now: Date = new Date()): string {
    const c = clock(now);
    return `${String(c[0])}-${pad2(c[1])}-${pad2(c[2])}`;
}

/** The hour in Zagreb now (0-23). */
export function zagrebHour(now: Date = new Date()): number {
    return clock(now)[3];
}

/** A test's "as of" day: 'YYYY-MM-DD' of a real calendar day, else null. */
export function asOfDay(v: unknown): string | null {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
    const d = new Date(`${v}T12:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

/** The day after 'YYYY-MM-DD'. */
export function nextDay(day: string): string {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
}

/**
 * The instant of `hour`:00 on Zagreb's `day` (CET is UTC+1, CEST UTC+2). On the spring night that skips an hour the
 * hour that does not exist reads as the next one.
 */
export function zagrebAt(day: string, hour: number): Date {
    const [y, m, d] = day.split('-').map(Number);
    for (const offset of [1, 2]) {
        const t = new Date(Date.UTC(y, m - 1, d, hour - offset, 0, 0));
        const c = clock(t);
        if (c[0] === y && c[1] === m && c[2] === d && c[3] === hour) return t;
    }
    return new Date(Date.UTC(y, m - 1, d, hour - 1, 0, 0));
}
