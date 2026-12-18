import { hhmm, localDayKey } from './messagesModel';
import { dateLocale } from '../../utils/dateLocale';

type T = (key: string, options?: Record<string, unknown>) => string;

const shifted = (now: Date, days: number): Date => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return d;
};

/** Today / Yesterday / Tomorrow, else "Tue 28 Oct" in the phone's language (and the year when it is not this one). */
export const dayLabel = (d: Date, t: T, now: Date = new Date()): string => {
    const key = localDayKey(d);
    if (key === localDayKey(now)) { return t('chat.today'); }
    if (key === localDayKey(shifted(now, -1))) { return t('chat.yesterday'); }
    if (key === localDayKey(shifted(now, 1))) { return t('chat.tomorrow'); }
    return d.toLocaleDateString(dateLocale(), {
        weekday: 'short', day: 'numeric', month: 'short',
        ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
    });
};

/** A reminder's or a poll's time: "Tomorrow 09:00". */
export const whenLabel = (d: Date, t: T, now: Date = new Date()): string => `${dayLabel(d, t, now)} ${hhmm(d)}`;

/** The list's time column: today's by the clock, older by the day. */
export const listTime = (d: Date | null, now: Date = new Date()): string => {
    if (!d) { return ''; }
    if (localDayKey(d) === localDayKey(now)) { return hhmm(d); }
    return d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });
};
