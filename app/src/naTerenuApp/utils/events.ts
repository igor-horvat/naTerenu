import type { EventKind, EventScope, ReplyLevel } from '@library/services/eventsService';
import { dateLocale } from './dateLocale';

/**
 * The calendar's words and colours in the app (task 16). Keys are spelled out so the code scan sees them
 * (bin/CheckI18nKeys.sh). The API decides everything; these only name and draw.
 */
export const EVENT_KIND_KEY: Record<EventKind, string> = {
    training: 'app:events.kind.training', match: 'app:events.kind.match', tournament: 'app:events.kind.tournament',
    camp: 'app:events.kind.camp', meeting: 'app:events.kind.meeting', other: 'app:events.kind.other',
};
export const EVENT_KIND_ICON: Record<EventKind, string> = { training: '⚽', match: '🏆', tournament: '🏅', camp: '⛺', meeting: '🗣️', other: '📌' };
export const EVENT_SCOPE_KEY: Record<EventScope, string> = { one: 'app:events.scope.one', following: 'app:events.scope.following', all: 'app:events.scope.all' };
export const REPLY_LEVEL_KEY: Record<ReplyLevel, string> = {
    own: 'app:events.by.own', full: 'app:events.by.full', helper: 'app:events.by.helper', staff: 'app:events.by.staff',
};
/** Monday first; the API's bit order. */
export const WEEKDAY_SHORT_KEY = ['app:events.wd.0', 'app:events.wd.1', 'app:events.wd.2', 'app:events.wd.3', 'app:events.wd.4', 'app:events.wd.5', 'app:events.wd.6'];
/**
 * Quick reasons for "Ne dolazim" (Zašto ne dolazi?: a tap sends at once, utils/rsvpView.ts `NO_REASON_IDS` in the same order) and for
 * a cancellation (Otkaži termin › Zašto?: a tap goes on to the question). Since task 49 they are Choice buttons; Drugi razlog is typed.
 */
export const NO_REASON_KEYS = ['app:events.reason.ill', 'app:events.reason.school', 'app:events.reason.away'];
export const CANCEL_REASON_KEYS = ['app:events.cancelReason.rain', 'app:events.cancelReason.field', 'app:events.cancelReason.coach'];

/** One colour per person, the same everywhere (Raspored, Početna): by the person's place among my people. */
const PALETTE = ['#1565c0', '#2e7d32', '#ad1457', '#ef6c00', '#6a1b9a', '#00838f', '#5d4037', '#c62828'];
export const personColor = (personID: number, order: number[]): string => {
    const i = order.indexOf(personID);
    return PALETTE[(i >= 0 ? i : Math.abs(personID)) % PALETTE.length];
};

/** "pon, 16. 11." in the app's language. */
export const dayTitle = (day: string): string =>
    new Date(`${day}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'numeric' });
/** "ponedjeljak, 16. studenoga" (a day's heading). */
export const dayHeading = (day: string): string =>
    new Date(`${day}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
/** A deadline (an instant) as the phone shows time: "pon 16. 11. 15:00". */
export const instantText = (utc: string): string => {
    const d = new Date(utc);
    return `${d.toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'numeric' })} ${d.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' })}`;
};
