import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { AnnouncementRow } from './clubAnnouncementsService';
import type { ConsentState } from './consentsService';
import type { MyEventRow } from './eventsService';
import type { MyFeesMember } from './feesService';
import type { PollRow } from './glasService';
import type { MedicalIcon, MedicalStatus } from './medicalService';

/**
 * HOME, THE CHILD'S PAGE AND DANAS (api/src/modules/core/home/; PLAN §2.3, §4.16; task 25): ONE CALL EACH, every part read by
 * the API through ITS OWN PROC and so its own access check (the API's homeRules.ts only shapes what those procs gave):
 *   * `mine()` -- Početna in "Moje" mode: my people, the memberships, the next occurrences (14 days, with the RSVP state), open
 *     fees, unread announcements (important first), open polls, the WARNINGS (a medical certificate running out / expired /
 *     missing; consents nobody answered). EVERY ROW CARRIES `PersonIDs`: the people it concerns -- the app filters by the pick
 *     ("Svi · Luka · Ema · Ja") with `forPick`. A HELPER (pratnja) gets what a helper may see: the events and the announcements of
 *     the child's groups; never its fees (unless the named payer), polls, medical data or consents.
 *   * `child(personID)` -- the child's page: per club the schedule, the attendance numbers and, for a guardian (full), the fees, the
 *     medical dates and the consents; the other adults (names and relations only). A helper's: `fees`, `medical`, `consents` and
 *     `adults` are null. A child not mine: 117301 (a 403).
 *   * `today(clubID, withEvents)` -- Danas in "Klub" mode / the console's Pregled: the parts my roles get (a part a role does not
 *     get is ABSENT: the secretary's `debtors` has `OverdueCents` null; a coach has `groups` only).
 * Medical data here is my own and my children's (full) only: not a logged look -- Početna may read it again on a socket event.
 */
export type Level = 'own' | 'full' | 'helper';
type Tagged = { PersonIDs: number[] };

export interface HomePerson { Key: 'me' | number; PersonID: number; Name: string; Surname: string; Level: Level }
export interface HomeMembership extends Tagged {
    MemberID: number; PersonID: number; ClubID: number; ClubName: string; ClubStatus: string; Name: string; Surname: string; Level: Level; Groups: string;
}
export interface HomeMedicalWarning extends Tagged {
    Kind: 'medical'; MemberID: number; PersonID: number; ClubID: number; ClubName: string; Name: string; Surname: string;
    Status: MedicalStatus; Icon: MedicalIcon; FitUntil: string | null; DueBy: string | null; DaysLeft: number | null; Unconfirmed: number;
}
export interface HomeConsentWarning extends Tagged {
    Kind: 'consent'; MemberID: number; PersonID: number; ClubID: number; ClubName: string; Name: string; Surname: string; Missing: string[]; Count: number;
}
export type HomeWarning = HomeMedicalWarning | HomeConsentWarning;
/** Task 70: a court booked for today, still to end (mine or my people's); Početna's tile opens its page. */
export interface HomeBooking extends Tagged {
    BookingID: number; ClubID: number; ClubName: string; Court: string; StartLocal: string; EndLocal: string; ForName: string; Level: Level | '';
}
/** Task 74: a tournament match of mine or my people's today (Meč danas); Početna's tile opens the match's page. */
export interface HomeTournamentMatch extends Tagged {
    MatchID: number; TournamentID: number; TournamentName: string; TournamentEventID: number; EventName: string; ClubID: number; ClubName: string;
    Stage: string; GroupNo: number; Round: number; StartLocal: string; NotBefore: number; Court: string; Name1: string; Name2: string; MySides: number;
}
export interface HomeAnswer {
    today: string;
    people: HomePerson[];
    memberships: HomeMembership[];
    events: Array<MyEventRow & Tagged>;
    fees: Array<MyFeesMember & Tagged & { PersonID: number }>;
    announcements: Array<AnnouncementRow & Tagged>;
    polls: Array<PollRow & Tagged>;
    warnings: HomeWarning[];
    /** Task 70 (an answer cached before it has none). */
    bookings?: HomeBooking[];
    /** Task 74 (an answer cached before it has none). */
    tournamentMatches?: HomeTournamentMatch[];
    counts: { events: number; fees: number; announcements: number; important: number; polls: number; warnings: number };
}

export interface ChildClub {
    MemberID: number; ClubID: number; ClubName: string; ClubStatus: string; Groups: string;
    events: MyEventRow[];
    /** MemberAttendanceGet's season / totals / kinds; null when the API refused (a club in setup). */
    attendance: { season: Record<string, unknown> | null; totals: Array<Record<string, unknown>>; kinds: Array<Record<string, unknown>> } | null;
    /** A guardian's only (null for a helper). */
    fees: MyFeesMember | null;
    medical: (Omit<HomeMedicalWarning, 'Kind' | 'PersonIDs'>) | null;
    consents: { CanSign: number; States: ConsentState[]; Missing: string[] } | null;
}
export interface ChildOverview {
    today: string;
    level: Level;
    person: { PersonID: number; Name: string; Surname: string; BirthDate: string | null };
    clubs: ChildClub[];
    /** The child's other adults (names, relation, level; never a contact); null for a helper. */
    adults: Array<{ Name: string; Surname: string; Relation: string; Level: string }> | null;
    memberIDs: number[];
}

export interface TodayAnswer {
    my: { ClubID: number; ClubName: string; ClubStatus: string; Today: string; IsPresident: number; IsTreasurer: number; IsSecretary: number; IsCoach: number; IsManager: number };
    groups?: Array<{ GroupID: number; Name: string; Members: number }>;
    signups?: { Open: number };
    requests?: { Open: number };
    proposals?: { Open: number };
    /** The secretary: `OverdueCents` / `OwesLong` null (the count only). */
    debtors?: { Count: number; OverdueCents: number | null; OwesLong: number | null };
    money?: { Accounts: number; LastImport: string | null; LastImportDays: number | null; LinesWaiting: number; EntriesSuggested: number };
    lastRun?: { RunID: number; Period: string; Status: string; Lines: number; IssuedOn: string | null } | null;
    /** Counts per kind I see (open only): never a name. */
    obligations?: Array<{ Kind: string; Source: 'data' | 'calendar'; Sensitive: '' | 'medical' | 'background'; Open: number; Overdue: number; DueSoon: number; NextDue: string | null }>;
    /** With `withEvents` (the console): the club's occurrences of today. */
    events?: Array<Record<string, unknown>>;
}

/** The rows of a Home part for the pick: everything for 'all', mine for 'me', one person's for a child. */
export function forPick<T extends Tagged>(rows: readonly T[], pick: 'all' | 'me' | number, myPersonID: number | null): T[] {
    if (pick === 'all') return [...rows];
    const id = pick === 'me' ? myPersonID : pick;
    return id == null ? [] : rows.filter((r) => r.PersonIDs.includes(id));
}

export const useHomeService = () => {
    const api = useApiClient();
    const mine = (): Promise<ApiResponse<HomeAnswer>> => api.get<HomeAnswer>('/api/v1/home/mine');
    const child = (personID: number): Promise<ApiResponse<ChildOverview>> => api.get<ChildOverview>(`/api/v1/persons/${personID}/overview`);
    const today = (clubID: number, withEvents = false): Promise<ApiResponse<TodayAnswer>> =>
        api.get<TodayAnswer>(`/api/v1/clubs/${clubID}/today${withEvents ? '?Events=1' : ''}`);
    return { mine, child, today };
};
