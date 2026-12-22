import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * THE CALENDAR AND RSVP (termini, "Dolazim / Ne dolazim"; api/src/modules/core/calendar/; PLAN §4.7; task 16):
 *   * the club's side: `clubList(clubID, from, to, { Mine, GroupID, PlaceID })` -- every occurrence in a window of at
 *     most 100 days (any club role reads all; `CanWrite` and the counts `Listed / Yes / No` per row as the API decides),
 *     `create`, `update` (scope one | following | all), `cancel` (one tap, a reason), `restore`, `remove` (only while
 *     nobody answered), `groupNext` (the roster's RSVP icon);
 *   * both sides: `get(eventID, date)` -- the event, the occurrence, `mine` (my members on its list with CanAnswer) and,
 *     for the board and the coaches of its groups, `replies` (who answered what, who has not) -- and `reply`;
 *   * the parents' side: `mine(from, to)` -- "Raspored": all my people in all clubs, one row per occurrence and member.
 * TIMES: `StartLocal` / `EndLocal` are ZAGREB'S WALL CLOCK ('YYYY-MM-DD HH:MM': show them as they are), `StartUtc` /
 * `EndUtc` / `DeadlineUtc` instants (ISO, 'Z'). THE API DECIDES who may write, see and answer; a screen shows what arrived.
 */
export const EVENT_KINDS = ['training', 'match', 'tournament', 'camp', 'meeting', 'other'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const EVENT_SCOPES = ['one', 'following', 'all'] as const;
export type EventScope = (typeof EVENT_SCOPES)[number];
export type RsvpAnswer = 'yes' | 'no';
export type ReplyLevel = 'own' | 'full' | 'helper' | 'staff';
/** Monday = 0 ... Sunday = 6 (the API's RepeatDays bits). */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export interface ClubEventRow {
    EventID: number; OccurDate: string; Kind: EventKind; Title: string; StartLocal: string; EndLocal: string; StartUtc: string; EndUtc: string;
    MeetMinutes: number | null; PlaceID: number | null; Place: string; Opponent: string; Note: string; Cancelled: number; CancelReason: string; Changed: number;
    Series: number; RsvpOn: number; RsvpDeadlineHours: number; RsvpReasonNeeded: number;
    /** '3,7' */
    GroupIDs: string; GroupNames: string;
    CanWrite: number; CanSeeReplies: number;
    /** null unless CanSeeReplies */
    Listed: number | null; Yes: number | null; No: number | null;
    /** Task 17: the players the attendance sheet has marked (null unless CanSeeReplies), and whether I may take / change it now. */
    AttMarked: number | null; AttCanWrite: number;
}
export interface ClubEventsAnswer {
    my: { IsBoard: number; CanWriteAny: number; ManagersEditEvents: number; ClubStatus: string };
    events: ClubEventRow[];
    groups: Array<{ GroupID: number; Name: string; Mine: number; CanWrite: number }>;
    places: Array<{ PlaceID: number; Name: string; Kind: string; Address: string }>;
}
export interface MyEventRow {
    EventID: number; OccurDate: string; ClubID: number; ClubName: string; Kind: EventKind; Title: string; StartLocal: string; EndLocal: string;
    StartUtc: string; EndUtc: string; MeetMinutes: number | null; Place: string; Opponent: string; Note: string; Cancelled: number; CancelReason: string;
    Changed: number; RsvpOn: number; RsvpReasonNeeded: number; DeadlineUtc: string; GroupNames: string;
    MemberID: number; PersonID: number; MemberName: string; MemberSurname: string; Level: 'own' | 'full' | 'helper';
    Answer: RsvpAnswer | null; Reason: string | null; ByLevel: ReplyLevel | null; ByName: string | null; AnsweredAt: string | null; CanAnswer: number;
}
export interface EventSeries {
    EventID: number; ClubID: number; ClubName: string; ClubStatus: string; Kind: EventKind; Title: string; PlaceID: number | null; PlaceText: string; Place: string;
    StartLocal: string; EndLocal: string; MeetMinutes: number | null; RepeatDays: number; RepeatUntil: string | null; RsvpOn: number; RsvpDeadlineHours: number;
    RsvpReasonNeeded: number; Note: string; Opponent: string; CancelledAt: string | null; CancelReason: string; SplitFromEventID: number | null;
}
export interface EventOccurrence {
    EventID: number; OccurDate: string; StartLocal: string; EndLocal: string; StartUtc: string; EndUtc: string; Cancelled: number; CancelReason: string;
    Changed: number; PlaceID: number | null; PlaceText: string; Place: string; Note: string; DeadlineUtc: string; Started: number; Ended: number;
}
export interface EventReplyRow {
    MemberID: number; MemberNo: number; Name: string; Surname: string; GroupName: string; Answer: RsvpAnswer | null; Reason: string | null;
    ByLevel: ReplyLevel | null; ByName: string | null; AnsweredAt: string | null;
    /** 0 = nobody can answer for this member in the app (no account, no guardian): phone them. */
    Reachable: number;
}
export interface EventMineRow {
    MemberID: number; Name: string; Surname: string; Level: 'own' | 'full' | 'helper'; Answer: RsvpAnswer | null; Reason: string | null;
    ByLevel: ReplyLevel | null; ByName: string | null; AnsweredAt: string | null; CanAnswer: number;
}
export interface EventDetail {
    event: EventSeries;
    groups: Array<{ GroupID: number; Name: string }>;
    occurrence: EventOccurrence | null;
    my: { Staff: number; IsBoard: number; CanWrite: number; CanSeeReplies: number; CanAnswerStaff: number };
    mine: EventMineRow[];
    replies?: EventReplyRow[];
    counts?: { Listed: number; Yes: number; No: number; Pending: number };
}
export interface EventClash {
    OccurDate: string; StartLocal: string; EndLocal: string; Place: string; OtherEventID: number; OtherOccurDate: string; OtherStart: string; OtherEnd: string;
    OtherKind: EventKind; OtherTitle: string; OtherGroups: string;
}
/** What the form sends: Zagreb's wall clock 'YYYY-MM-DD HH:MM'. */
export interface EventInput {
    Kind: EventKind; Title?: string; GroupIDs: number[]; PlaceID?: number | null; PlaceText?: string; StartLocal: string; EndLocal: string;
    MeetMinutes?: number | null; RepeatDays?: number; RepeatUntil?: string | null; RsvpOn?: number; RsvpDeadlineHours?: number; RsvpReasonNeeded?: number;
    Note?: string; Opponent?: string;
}
/** Task 70: a booking on a court the event now takes (`bookingsService` BookingClash; the board may cancel it with a reason). */
export interface EventBookingClash {
    BookingID: number; PlaceID: number; Court: string; StartLocal: string; EndLocal: string; ForName: string; BookedByName: string; Source: 'member' | 'staff';
}
export interface EventWriteAnswer {
    EventID: number; ClubID: number; Scope?: EventScope; clashes?: EventClash[]; bookingClashes?: EventBookingClash[]; Told?: number; Mailed?: number;
}

// ---- helpers (words are each front end's; these only compute)

/** The days of a series as the API's bit mask (Monday = bit 0). */
export const daysToMask = (days: number[]): number => days.reduce((m, d) => (d >= 0 && d <= 6 ? m | (1 << d) : m), 0);
export const maskToDays = (mask: number): number[] => WEEKDAYS.filter((d) => (mask & (1 << d)) !== 0);
/** 'YYYY-MM-DD' of a local Date. */
export const isoDay = (d: Date): string => `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (day: string, n: number): string => {
    const d = new Date(`${day}T12:00:00`);
    d.setDate(d.getDate() + n);
    return isoDay(d);
};
/** 0 = Monday ... 6 = Sunday. */
export const weekdayOf = (day: string): number => (new Date(`${day}T12:00:00`).getDay() + 6) % 7;
/** The Monday of the week a day is in. */
export const mondayOf = (day: string): string => addDays(day, -weekdayOf(day));
/** 'HH:MM' of a wall-clock 'YYYY-MM-DD HH:MM'. */
export const hhmm = (local: string): string => String(local ?? '').slice(11, 16);
/** "17:00–18:30" (the end's day too when it is another: a camp). */
export const timeRange = (start: string, end: string): string =>
    start.slice(0, 10) === end.slice(0, 10) ? `${hhmm(start)}–${hhmm(end)}` : `${hhmm(start)}–${end.slice(8, 10)}.${end.slice(5, 7)}. ${hhmm(end)}`;
/** The meeting time (okupljanje) on the wall clock, '' when none. */
export const meetTime = (start: string, minutes: number | null | undefined): string => {
    if (!minutes) return '';
    const [h, m] = hhmm(start).split(':').map(Number);
    const t = h * 60 + m - minutes;
    const v = ((t % 1440) + 1440) % 1440;
    return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};
/** Has an instant (an ISO 'Z' string from the API) passed? */
export const isPast = (utc: string | null | undefined, now = Date.now()): boolean => !!utc && Date.parse(utc) <= now;

export const useEventsService = () => {
    const api = useApiClient();
    const q = (o: Record<string, string | number | undefined>): string => {
        const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== 0).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
        return p.length > 0 ? `?${p.join('&')}` : '';
    };

    const clubList = (clubID: number, from: string, to: string, opts: { Mine?: number; GroupID?: number; PlaceID?: number } = {}): Promise<ApiResponse<ClubEventsAnswer>> =>
        api.get<ClubEventsAnswer>(`/api/v1/clubs/${clubID}/events${q({ From: from, To: to, ...opts })}`);
    const create = (clubID: number, data: EventInput): Promise<ApiResponse<EventWriteAnswer>> => api.post(`/api/v1/clubs/${clubID}/events`, data);
    const update = (eventID: number, scope: EventScope, date: string | null, data: EventInput): Promise<ApiResponse<EventWriteAnswer>> =>
        api.put(`/api/v1/events/${eventID}`, { ...data, Scope: scope, ...(date ? { Date: date } : {}) });
    const cancel = (eventID: number, scope: EventScope, date: string | null, reason: string): Promise<ApiResponse<EventWriteAnswer>> =>
        api.post(`/api/v1/events/${eventID}/cancel`, { Scope: scope, ...(date ? { Date: date } : {}), Reason: reason });
    const restore = (eventID: number, scope: 'one' | 'all', date: string | null): Promise<ApiResponse<EventWriteAnswer>> =>
        api.post(`/api/v1/events/${eventID}/restore`, { Scope: scope, ...(date ? { Date: date } : {}) });
    const remove = (eventID: number): Promise<ApiResponse<{ EventID: number; ClubID: number }>> => api.delete(`/api/v1/events/${eventID}`);
    const get = (eventID: number, date?: string | null): Promise<ApiResponse<EventDetail>> => api.get<EventDetail>(`/api/v1/events/${eventID}${q({ Date: date ?? '' })}`);
    const reply = (eventID: number, date: string, memberID: number, answer: RsvpAnswer, reason = ''): Promise<ApiResponse<{ Answer: RsvpAnswer; ByLevel: ReplyLevel; ByName: string }>> =>
        api.put(`/api/v1/events/${eventID}/replies`, { Date: date, MemberID: memberID, Answer: answer, ...(reason ? { Reason: reason } : {}) });
    const mine = (from: string, to: string): Promise<ApiResponse<{ events: MyEventRow[] }>> => api.get(`/api/v1/events/mine${q({ From: from, To: to })}`);
    const groupNext = (groupID: number): Promise<ApiResponse<{ next: { EventID: number; OccurDate: string; Title: string; Kind: EventKind; StartLocal: string } | null; replies: Array<{ MemberID: number; Answer: RsvpAnswer | null }> }>> =>
        api.get(`/api/v1/events/groups/${groupID}/next`);

    return { clubList, create, update, cancel, restore, remove, get, reply, mine, groupNext };
};
