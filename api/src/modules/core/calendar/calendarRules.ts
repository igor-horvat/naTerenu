/**
 * THE CALENDAR'S RULES AS PURE FUNCTIONS (PLAN §4.7, §5.6; task 16): the twins of the procs in mysql/proc/Events/.
 * THE PROCS DECIDE; these say the same thing in TypeScript so jest can hold them to it without a database
 * (calendar.spec.ts reads the SQL; calendar.db.spec.ts runs both on random series against the local database).
 *
 *   expandOccurrences   <-> EventOccurrencesFill   THE ONE PLACE a series becomes occurrences
 *   splitSeries         <-> EventUpdate / EventCancel, scope 'following'
 *   findClashes         <-> EventClashesFill       the same place, overlapping times: a WARNING, never a refusal
 *   replyDecision       <-> EventReplySet          who may answer for whom, and until when
 *   mayWriteEvent       <-> EventWriteCheck        who writes the events of which groups
 *   rsvpReminderTimes   <-> EventRsvpRemindersFeed when the two reminders go
 *
 * TIMES: an event keeps ZAGREB'S WALL CLOCK ('YYYY-MM-DD HH:MM:SS', no zone): "every Monday at 17:00" stays at 17:00
 * when the clocks change. The UTC instant of an occurrence is worked out per day (localToUtc = MySQL's
 * CONVERT_TZ(local, 'Europe/Zagreb', 'UTC'), including its answer for the hour that does not exist in spring -- the
 * moment the clocks jump -- and for the hour that happens twice in autumn -- the first of the two).
 */

export const CALENDAR_ZONE = 'Europe/Zagreb';
export const EVENT_KINDS = ['training', 'match', 'tournament', 'camp', 'meeting', 'other'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const EVENT_SCOPES = ['one', 'following', 'all'] as const;
export type EventScope = (typeof EVENT_SCOPES)[number];
export const REPLY_ANSWERS = ['yes', 'no'] as const;
export type ReplyAnswer = (typeof REPLY_ANSWERS)[number];
export type ReplyLevel = 'own' | 'full' | 'helper' | 'staff';

/** An occurrence lasts at most 14 days (a camp, a tournament): 117705 otherwise. */
export const MAX_EVENT_MINUTES = 14 * 24 * 60;
/** A series runs at most 366 days from its first day: 117706 otherwise. */
export const MAX_SERIES_DAYS = 366;
/** One occurrence may be moved at most 7 days from its own day: 117715 otherwise. */
export const MAX_MOVE_DAYS = 7;
/** A list (the app's week, the console's month) covers at most 100 days: 42132 otherwise. */
export const MAX_RANGE_DAYS = 100;
/** The RSVP deadline: hours before the start, 0 = until the start; at most 14 days. */
export const MAX_DEADLINE_HOURS = 14 * 24;
/** Okupljanje: at most 4 hours before the start. */
export const MAX_MEET_MINUTES = 240;
/** A clash is looked for this many days after a saved series' first day (and never past its end). */
export const CLASH_HORIZON_DAYS = 120;

/** The first reminder to adults who have not answered: 48 hours before the start (PLAN §4.7 step 2). */
export const RSVP_FIRST_REMINDER_HOURS = 48;
/**
 * The second reminder "at the deadline" goes in the deadline's LAST HOUR -- start - deadline - 60 minutes -- so it can
 * still be answered (after the deadline a parent cannot; the coach still can). With no deadline that is an hour before
 * the start.
 */
export const RSVP_LAST_REMINDER_LEAD_MIN = 60;
/** A 48-hour reminder within 2 hours of the deadline's is not made (one is enough). */
export const RSVP_REMINDER_MIN_GAP_MIN = 120;
/** The hourly step queues the reminders whose time falls in [now - 60 min, now + 75 min): a missed hour is caught up. */
export const RSVP_FEED_BACK_MIN = 60;
export const RSVP_FEED_AHEAD_MIN = 75;
/** The hourly step (a jobs-worker job with a one-hour interval, locked in the database). */
export const RSVP_REMINDERS_JOB = 'rsvp-reminders';
export const RSVP_REMINDERS_EVERY_SECONDS = 3600;

const pad2 = (n: number): string => String(n).padStart(2, '0');

// ------------------------------------------------------------------------------------------------------------------
// days and wall-clock times
// ------------------------------------------------------------------------------------------------------------------

/** 'YYYY-MM-DD HH:MM[:SS]' -> 'YYYY-MM-DD HH:MM:SS' (null when it is not one). */
export function normLocal(v: string): string | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(v ?? '').trim());
    if (!m) return null;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
    const d = new Date(t);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3] || +m[4] > 23 || +m[5] > 59) return null;
    return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] ?? '00'}`;
}

/** A wall-clock time read as if it were UTC: for arithmetic on the wall clock only. */
const naive = (local: string): number => Date.parse(`${local.replace(' ', 'T')}Z`);
const fromNaive = (t: number): string => new Date(t).toISOString().slice(0, 19).replace('T', ' ');

export const dayOf = (local: string): string => local.slice(0, 10);
export const timeOf = (local: string): string => local.slice(11, 19);
export function addDays(day: string, n: number): string {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}
/** Whole days from a to b (b - a). */
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
/** Wall-clock minutes from a to b. */
export const minutesBetween = (a: string, b: string): number => Math.round((naive(b) - naive(a)) / 60_000);
export const addMinutesLocal = (local: string, minutes: number): string => fromNaive(naive(local) + minutes * 60_000);
/** 0 = Monday ... 6 = Sunday (MySQL's WEEKDAY()). */
export const weekdayOf = (day: string): number => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
/** The days of a series: bit 0 = Monday ... bit 6 = Sunday. */
export const daysToMask = (days: number[]): number => days.reduce((m, d) => (Number.isInteger(d) && d >= 0 && d <= 6 ? m | (1 << d) : m), 0);
export const maskToDays = (mask: number): number[] => [0, 1, 2, 3, 4, 5, 6].filter((d) => (mask & (1 << d)) !== 0);

const zagrebParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CALENDAR_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
/** An instant as Zagreb's wall clock, 'YYYY-MM-DD HH:MM:SS'. */
export function utcToLocal(d: Date): string {
    const p = Object.fromEntries(zagrebParts.formatToParts(d).map((x) => [x.type, x.value]));
    return `${p['year']}-${p['month']}-${p['day']} ${pad2(Number(p['hour']) % 24)}:${p['minute']}:${p['second']}`;
}
/**
 * Zagreb's wall clock -> the instant (MySQL's CONVERT_TZ(local, 'Europe/Zagreb', 'UTC')): CET is UTC+1, CEST UTC+2;
 * a time that happens twice (the autumn night) is the FIRST of the two; a time that does not exist (the spring night,
 * 02:00-02:59) is the moment the clocks jump.
 */
export function localToUtc(local: string): Date {
    const t = naive(local);
    const hits = [2, 1].map((h) => new Date(t - h * 3_600_000)).filter((d) => utcToLocal(d) === local);
    if (hits.length > 0) return hits[0];
    const d = new Date(t - 3_600_000);
    d.setUTCMinutes(0, 0, 0);
    return d;
}
/** MySQL's DATETIME text of an instant (UTC). */
export const utcText = (d: Date): string => d.toISOString().slice(0, 19).replace('T', ' ');

// ------------------------------------------------------------------------------------------------------------------
// an event, its series, its occurrences
// ------------------------------------------------------------------------------------------------------------------

export interface SeriesInput {
    EventID?: number;
    StartLocal: string;
    EndLocal: string;
    /** 0 = one occurrence; else the weekdays (bit 0 Monday). */
    RepeatDays: number;
    RepeatUntil: string | null;
    PlaceID?: number | null;
    PlaceText?: string;
    Note?: string;
    CancelledAt?: string | null;
    CancelReason?: string;
}

export interface ExceptionInput {
    OccurDate: string;
    Cancelled: number;
    CancelReason?: string;
    StartLocal?: string | null;
    EndLocal?: string | null;
    PlaceSet?: number;
    PlaceID?: number | null;
    PlaceText?: string;
    Note?: string | null;
}

export interface Occurrence {
    EventID: number;
    /** The occurrence's ORIGINAL day: its key (replies, exceptions). */
    OccurDate: string;
    StartLocal: string;
    EndLocal: string;
    /** The instants, 'YYYY-MM-DD HH:MM:SS' UTC. */
    StartUtc: string;
    EndUtc: string;
    Cancelled: number;
    CancelReason: string;
    /** 1 when an exception moved it or changed its place or note. */
    Changed: number;
    PlaceID: number | null;
    PlaceText: string;
    Note: string;
}

/** What is wrong with an event's times and series (the proc answers the same codes), or null. */
export function checkEventTimes(e: Pick<SeriesInput, 'StartLocal' | 'EndLocal' | 'RepeatDays' | 'RepeatUntil'>): 117705 | 117706 | null {
    const s = normLocal(e.StartLocal);
    const en = normLocal(e.EndLocal);
    if (!s || !en) return 117705;
    const len = minutesBetween(s, en);
    if (len <= 0 || len > MAX_EVENT_MINUTES) return 117705;
    if (!e.RepeatDays) return null;
    if (!Number.isInteger(e.RepeatDays) || e.RepeatDays < 1 || e.RepeatDays > 127 || !e.RepeatUntil) return 117706;
    const span = daysBetween(dayOf(s), e.RepeatUntil);
    if (span < 0 || span > MAX_SERIES_DAYS) return 117706;
    return null;
}

/** The original days of a series in [from, to]: its first day for a single event; else every chosen weekday. */
export function seriesDays(e: Pick<SeriesInput, 'StartLocal' | 'RepeatDays' | 'RepeatUntil'>, from: string, to: string): string[] {
    const first = dayOf(e.StartLocal);
    if (!e.RepeatDays) return first >= from && first <= to ? [first] : [];
    const last = e.RepeatUntil ?? first;
    const out: string[] = [];
    for (let d = first > from ? first : from; d <= to && d <= last; d = addDays(d, 1)) {
        if ((e.RepeatDays & (1 << weekdayOf(d))) !== 0) out.push(d);
    }
    return out;
}

/**
 * THE OCCURRENCES of one event whose (possibly moved) start falls on a day in [from, to] -- EventOccurrencesFill's twin.
 * Each keeps the first occurrence's wall-clock time and length; an exception moves it (StartLocal / EndLocal), re-places
 * it, changes its note, or cancels it; a cancelled EVENT cancels them all with its reason. Sorted by the start.
 */
export function expandOccurrences(e: SeriesInput, exceptions: ExceptionInput[], from: string, to: string): Occurrence[] {
    const len = minutesBetween(e.StartLocal, e.EndLocal);
    const time = timeOf(e.StartLocal);
    const byDay = new Map(exceptions.map((x) => [x.OccurDate, x]));
    const out: Occurrence[] = [];
    for (const day of seriesDays(e, addDays(from, -MAX_MOVE_DAYS), addDays(to, MAX_MOVE_DAYS))) {
        const x = byDay.get(day);
        const start = x?.StartLocal ?? `${day} ${time}`;
        const end = x?.StartLocal ? (x.EndLocal ?? addMinutesLocal(x.StartLocal, len)) : addMinutesLocal(start, len);
        if (dayOf(start) < from || dayOf(start) > to) continue;
        const eventCancelled = !!e.CancelledAt;
        const placeSet = !!x?.PlaceSet;
        out.push({
            EventID: e.EventID ?? 0,
            OccurDate: day,
            StartLocal: start,
            EndLocal: end,
            StartUtc: utcText(localToUtc(start)),
            EndUtc: utcText(localToUtc(end)),
            Cancelled: eventCancelled || x?.Cancelled ? 1 : 0,
            CancelReason: eventCancelled ? (e.CancelReason ?? '') : x?.Cancelled ? (x.CancelReason ?? '') : '',
            Changed: x && (x.StartLocal || placeSet || (x.Note !== null && x.Note !== undefined)) ? 1 : 0,
            PlaceID: placeSet ? (x?.PlaceID ?? null) : (e.PlaceID ?? null),
            PlaceText: placeSet ? (x?.PlaceText ?? '') : (e.PlaceText ?? ''),
            Note: x?.Note ?? e.Note ?? '',
        });
    }
    return out.sort((a, b) => (a.StartUtc < b.StartUtc ? -1 : a.StartUtc > b.StartUtc ? 1 : a.EventID - b.EventID));
}

/**
 * "THIS AND THE FOLLOWING" (scope 'following', from the occurrence of `day`): the series ends the day before and a new
 * one starts on `day` at the same wall-clock time; the exceptions and replies of `day` and later move to the new one.
 * On the series' first day there is nothing before: the change is the whole event's (scope 'all') -- before = null.
 */
export function splitSeries<T extends SeriesInput>(e: T, day: string): { before: T | null; after: T } {
    const first = dayOf(e.StartLocal);
    if (!e.RepeatDays || day <= first) return { before: null, after: e };
    const len = minutesBetween(e.StartLocal, e.EndLocal);
    const start = `${day} ${timeOf(e.StartLocal)}`;
    return {
        before: { ...e, RepeatUntil: addDays(day, -1) },
        after: { ...e, EventID: 0, StartLocal: start, EndLocal: addMinutesLocal(start, len) },
    };
}

// ------------------------------------------------------------------------------------------------------------------
// the clash warning
// ------------------------------------------------------------------------------------------------------------------

/** Two time spans overlap (touching ends do not: 17:00-18:30 and 18:30-20:00 is no clash). */
export const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string): boolean => aStart < bEnd && bStart < aEnd;

/** A place compares by its id; a typed place by its text, folded (case, spaces). No place is never the same place. */
export const foldPlace = (s: string): string => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
export function samePlace(a: { PlaceID: number | null; PlaceText: string }, b: { PlaceID: number | null; PlaceText: string }): boolean {
    if (a.PlaceID && b.PlaceID) return a.PlaceID === b.PlaceID;
    if (a.PlaceID || b.PlaceID) return false;
    return foldPlace(a.PlaceText) !== '' && foldPlace(a.PlaceText) === foldPlace(b.PlaceText);
}

/** Every pair (mine, other) at the same place with overlapping times, neither cancelled, of different events. */
export function findClashes(mine: Occurrence[], others: Occurrence[]): Array<{ OccurDate: string; OtherEventID: number; OtherOccurDate: string }> {
    const out: Array<{ OccurDate: string; OtherEventID: number; OtherOccurDate: string }> = [];
    for (const m of mine) {
        if (m.Cancelled) continue;
        for (const o of others) {
            if (o.Cancelled || o.EventID === m.EventID) continue;
            if (samePlace(m, o) && overlaps(m.StartUtc, m.EndUtc, o.StartUtc, o.EndUtc)) {
                out.push({ OccurDate: m.OccurDate, OtherEventID: o.EventID, OtherOccurDate: o.OccurDate });
            }
        }
    }
    return out;
}

// ------------------------------------------------------------------------------------------------------------------
// who writes, who answers
// ------------------------------------------------------------------------------------------------------------------

export interface WriterRoles {
    president: boolean;
    secretary: boolean;
    /** The current season's groups of the caller's active coach role. */
    coachGroups: number[];
    /** The same for a team-manager role. */
    managerGroups: number[];
    /** Clubs.ManagersEditEvents. */
    managersEdit: boolean;
}

/**
 * EventWriteCheck's twin: the president and the secretary write any event of the club; a coach (a team manager while
 * the club allows it) only an event whose EVERY group is one of theirs -- old and new groups alike, so a coach of U11
 * cannot touch a joint U11 + U13 training (the secretary can). The treasurer writes none.
 */
export function mayWriteEvent(r: WriterRoles, groupIDs: number[]): boolean {
    if (r.president || r.secretary) return true;
    if (groupIDs.length === 0) return false;
    const mine = new Set([...r.coachGroups, ...(r.managersEdit ? r.managerGroups : [])]);
    return groupIDs.every((g) => mine.has(g));
}

/** A member is on an occurrence's list when a stay in one of its groups covers the day and they had not left by then. */
export function onList(stays: Array<{ GroupID: number; FromDate: string; ToDate: string | null }>, leftDate: string | null, groupIDs: number[], day: string): boolean {
    if (leftDate && leftDate <= day) return false;
    return stays.some((s) => groupIDs.includes(s.GroupID) && s.FromDate <= day && (s.ToDate === null || s.ToDate > day));
}

/** The RSVP deadline of an occurrence (UTC): the start less the event's hours (0 = the start). */
export const rsvpDeadline = (startUtc: string, hours: number): string =>
    utcText(new Date(Date.parse(`${startUtc.replace(' ', 'T')}Z`) - Math.max(0, hours) * 3_600_000));

export interface ReplyInput {
    /** The occurrence exists (a day of the series, the event not deleted). */
    exists: boolean;
    /** MemberAccessCheck's level for the caller, '' = none. */
    level: '' | 'own' | 'full' | 'helper';
    /** The caller may write this event (EventWriteCheck on its groups): answers for someone who phoned. */
    staff: boolean;
    /** The member is on the occurrence's list. */
    onList: boolean;
    cancelled: boolean;
    rsvpOn: boolean;
    answer: ReplyAnswer;
    reason: string;
    reasonNeeded: boolean;
    /** UTC 'YYYY-MM-DD HH:MM:SS'. */
    now: string;
    startUtc: string;
    endUtc: string;
    deadlineHours: number;
}

/**
 * EventReplySet's decision, in its order: 117712 (a 403) the member is not the caller's to answer for (asked FIRST, so
 * nobody learns anything about an event that is not theirs); 117707 no such occurrence; 117712 the member is not on its
 * list; 117708 cancelled; 117709 RSVP is off; 117713 "no" without the reason the event asks for; 117710 a parent (a
 * helper, the member) after the deadline; 117711 the coach after the end. 0 = may, and the row's ByLevel is the
 * caller's own level when they have one and the deadline has not passed, else 'staff'.
 */
export function replyDecision(r: ReplyInput): { code: number; byLevel: ReplyLevel | null } {
    if (r.level === '' && !r.staff) return { code: 117712, byLevel: null };
    if (!r.exists) return { code: 117707, byLevel: null };
    if (!r.onList) return { code: 117712, byLevel: null };
    if (r.cancelled) return { code: 117708, byLevel: null };
    if (!r.rsvpOn) return { code: 117709, byLevel: null };
    if (r.answer === 'no' && r.reasonNeeded && r.reason.trim().length < 2) return { code: 117713, byLevel: null };
    const deadline = rsvpDeadline(r.startUtc, r.deadlineHours);
    if (r.level !== '' && r.now < deadline) return { code: 0, byLevel: r.level };
    if (r.staff && r.now < r.endUtc) return { code: 0, byLevel: 'staff' };
    return { code: r.level !== '' && !r.staff ? 117710 : 117711, byLevel: null };
}

// ------------------------------------------------------------------------------------------------------------------
// the RSVP reminders
// ------------------------------------------------------------------------------------------------------------------

/**
 * When the two reminders to adults who have not answered go (EventRsvpRemindersFeed's twin), UTC: 'deadline' in the
 * deadline's last hour (start - deadline hours - 60 minutes); '48h' 48 hours before the start, unless that is not at
 * least 2 hours before the deadline's (then the deadline's alone).
 */
export function rsvpReminderTimes(startUtc: string, deadlineHours: number): Array<{ step: '48h' | 'deadline'; at: string }> {
    const start = Date.parse(`${startUtc.replace(' ', 'T')}Z`);
    const last = start - Math.max(0, deadlineHours) * 3_600_000 - RSVP_LAST_REMINDER_LEAD_MIN * 60_000;
    const first = start - RSVP_FIRST_REMINDER_HOURS * 3_600_000;
    const out: Array<{ step: '48h' | 'deadline'; at: string }> = [];
    if (first <= last - RSVP_REMINDER_MIN_GAP_MIN * 60_000) out.push({ step: '48h', at: utcText(new Date(first)) });
    out.push({ step: 'deadline', at: utcText(new Date(last)) });
    return out;
}

/** Is a reminder's time inside the hourly step's window for a run at `now` (UTC text)? */
export function inFeedWindow(at: string, now: string): boolean {
    const t = Date.parse(`${at.replace(' ', 'T')}Z`);
    const n = Date.parse(`${now.replace(' ', 'T')}Z`);
    return t >= n - RSVP_FEED_BACK_MIN * 60_000 && t < n + RSVP_FEED_AHEAD_MIN * 60_000;
}

// ------------------------------------------------------------------------------------------------------------------
// words (the mails; the alert texts are made in SQL the same way)
// ------------------------------------------------------------------------------------------------------------------

const WD_HR = ['pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'];
const WD_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "pet 14.11. 17:00" / "Fri 14 Nov 17:00" -- the SQL's EVENT_WHEN expression says the same. */
export function whenText(local: string, lang: 'hr' | 'en'): string {
    const day = dayOf(local);
    const wd = weekdayOf(day);
    const [, m, d] = day.split('-').map(Number);
    const hm = local.slice(11, 16);
    return lang === 'hr' ? `${WD_HR[wd]} ${d}.${m}. ${hm}` : `${WD_EN[wd]} ${d} ${MON_EN[m - 1]} ${hm}`;
}
