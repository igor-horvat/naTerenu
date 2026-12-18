import type { EventScope } from '@library/services/eventsService';

/**
 * Termin's rules (task 49; docs/LAYOUT-ONE-HAND.md §2 "Raspored and Termin", §3's Termin lines, Appendix A.5): which parts the
 * page shows, what moved under Više and to whom, and what the writer's three actions send (the cancel's and the restore's
 * scope, the delete's question). Pure: screens/EventScreen draws what this says (utils/__tests__/eventView.test.ts).
 *
 * Nothing here decides WHO may do something: the API's GET /events/:id sends `my.CanWrite` (PR and SE any event; a coach when
 * every group is theirs; a team manager with ManagersEditEvents; never the treasurer), `my.CanSeeReplies` (PR, SE, the coaches and
 * team managers of its groups: the list and its counts arrive only then, and only with a day), `my.CanAnswerStaff` and each of
 * my members' `CanAnswer`. These rules only place what arrived, exactly where it showed before task 49 had it:
 *
 *   before task 49                                    since task 49
 *   the header's "Uredi" (CanWrite)                   Više › Uredi termin (CanWrite)
 *   the RSVP list inline (counts with a day)          the Tko dolazi tile → its page (counts with a day)
 *   "📋 Evidencija dolazaka" in the list's card        the Evidencija dolazaka tile (the same people, the day came, not cancelled)
 *   "otvara se na dan termina" (also cancelled)       in Što je ovo? (not on a cancelled occurrence)
 *   Otkaži termin, the inline form (CanWrite)         Više › Otkaži termin → Zašto? → the question on the page
 *   Vrati termin, unasked (CanWrite, cancelled)       Više › Vrati termin → the question on the page
 *   Obriši termin, a 17 pt text (nobody answered)     Više › Obriši termin → the question on the page (names the series)
 */

export interface EventViewInput {
    /** Opened with a day (an occurrence); without one (an alert about the event) it is the event and my next occurrences. */
    hasDay: boolean;
    /** The event asks who comes. */
    rsvpOn: boolean;
    /** This occurrence (with a day) or the whole event (without one) is cancelled. */
    cancelled: boolean;
    /** The API's `my.CanWrite`. */
    canWrite: boolean;
    /** The API sent the staff's list and its counts (`my.CanSeeReplies`, with a day). */
    hasReplies: boolean;
    /** Yes + No of the counts; null without them. */
    answered: number | null;
    /** The occurrence's day is today or past (the sheet opens on the day). */
    dayCame: boolean;
    /** My members on this occurrence's list (`mine`). */
    mine: number;
    /** Without a day: my next occurrences of this event in Raspored's store. */
    upcoming: number;
}

/** A row under Više, for a writer only. */
export type EventMore = 'edit' | 'cancel' | 'restore' | 'delete';

export interface EventView {
    /** Dolazi li? -- my members on the list, each with Dolazim · Ne dolazim while I may answer. */
    mine: boolean;
    /** Sljedeći termini -- opened without a day. */
    upcoming: boolean;
    /** The Tko dolazi tile → its page (the staff's list). */
    whoComes: boolean;
    /** The Evidencija dolazaka tile → the sheet. */
    attendance: boolean;
    /** "Evidencija dolazaka otvara se na dan termina." in Što je ovo?. */
    attendanceLater: boolean;
    /** "Za ovaj termin ne prijavljuje se dolazak." in Što je ovo?. */
    noRsvp: boolean;
    /** The cancel's hint in Što je ovo? (a writer who may cancel). */
    cancelHint: boolean;
    /** Više's rows, in their order; empty for everyone but a writer. */
    more: EventMore[];
}

export function eventView(x: EventViewInput): EventView {
    const whoComes = x.hasDay && x.hasReplies;
    const more: EventMore[] = [];
    if (x.canWrite) {
        more.push('edit');
        more.push(x.cancelled ? 'restore' : 'cancel');
        // As before: with a day, the counts there, and nobody answered this day (the API refuses 117714 when another day has
        // answers; it deletes the whole event, a series too).
        if (whoComes && x.answered === 0) more.push('delete');
    }
    return {
        mine: x.hasDay && x.mine > 0,
        upcoming: !x.hasDay && x.upcoming > 0,
        whoComes,
        attendance: whoComes && !x.cancelled && x.dayCame,
        attendanceLater: whoComes && !x.cancelled && !x.dayCame,
        noRsvp: !x.rsvpOn,
        cancelHint: x.canWrite && !x.cancelled,
        more,
    };
}

/**
 * Otkaži termin's scope: a series opened with a day asks "Što otkazujete?" (Samo ovaj termin preselected, as before); a
 * single event, or a series opened without a day, cancels the whole event -- and the question now says so for a series.
 */
export const cancelAsksScope = (series: boolean, hasDay: boolean): boolean => series && hasDay;
export const cancelDefaultScope = (series: boolean, hasDay: boolean): EventScope => (cancelAsksScope(series, hasDay) ? 'one' : 'all');
/** Without a day a series is cancelled whole: the question says it. */
export const cancelsWholeSeries = (series: boolean, hasDay: boolean): boolean => series && !hasDay;

/** What POST /events/:id/cancel gets (as before task 49): a single event is 'all'; a day only for 'one' and 'following'. */
export function cancelCall(series: boolean, scope: EventScope, date: string | null): { scope: EventScope; date: string | null } {
    const s: EventScope = series ? scope : 'all';
    return { scope: s, date: s !== 'all' ? date : null };
}

/**
 * What POST /events/:id/restore gets (as before): the whole event when it is not a series or the series was cancelled whole,
 * else this occurrence.
 */
export function restoreCall(series: boolean, wholeCancelled: boolean, date: string | null): { scope: 'one' | 'all'; date: string | null } {
    const whole = !series || wholeCancelled || !date;
    return whole ? { scope: 'all', date: null } : { scope: 'one', date };
}

/** Restoring brings back the whole series (said on the question). */
export const restoresWholeSeries = (series: boolean, wholeCancelled: boolean, date: string | null): boolean =>
    series && restoreCall(series, wholeCancelled, date).scope === 'all';
