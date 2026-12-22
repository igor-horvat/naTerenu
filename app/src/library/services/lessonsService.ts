import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * PRIVATE LESSONS WITH A COACH (Privatni sati; api/src/modules/core/lessons/; PLAN §4.19; task 72):
 *   * the members' side: `options()` -- the clubs with the feature on, my own record and my children (never a helper's), the coaches who
 *     give lessons, their types and packs on offer, my usable packs; `free(clubID, …)` -- Kada?: a coach's free times for one type;
 *     `book(…)` -- Rezerviraj (a single lesson, from my pack, or buying a pack with it); `mine(from, to)` -- Raspored; `get(id)` -- the
 *     lesson's page; `cancel(id, …)`.
 *   * the coach's side: `me(clubID, from, to)` -- my free times, my types, the month's count, whether I may teach minors (and why not);
 *     `slotsOpen`, `slotRemove`, `typeSave`; `mark(id, memberID, outcome)` -- Održan / Nije došao (the medical icons: `medical(id)`, a
 *     LOGGED look: read it only when the page opens).
 *   * the board's (the console): `club`, `list`, `hours` (+ `hoursCsvPath`), `coachSet` (Daje privatne sate: the president, the secretary),
 *     `settingsSave` (the president, the treasurer), `packCancel`.
 * TIMES are ZAGREB'S WALL CLOCK ('YYYY-MM-DD HH:MM:SS': show them as they are). THE API DECIDES who may book, for whom and when; a screen
 * offers what arrived and shows the API's code. No type here carries a phone, an e-mail or an OIB of anybody but the club's own contact.
 */
export type LessonStatus = 'booked' | 'cancelled';
export type LessonOutcome = '' | 'held' | 'no_show';
export type LessonBillAt = 'booking' | 'held';
export type LessonLateCancel = 'none' | 'half' | 'all';
export type MinorsWhy = '' | 'ban' | 'missing' | 'expired';

export interface LessonClubOption { ClubID: number; ClubName: string; Status: string; BillAt: LessonBillAt; CancelHours: number; LateCancel: LessonLateCancel }
export interface LessonMemberOption { ClubID: number; MemberID: number; Name: string; Surname: string; Level: 'own' | 'full'; Minor: number }
export interface LessonCoachOption { ClubID: number; CoachUserID: number; Name: string }
export interface LessonTypeRow { TypeID: number; ClubID?: number; CoachUserID: number | null; CoachName?: string; Name: string; Minutes: number; MaxPlayers: number; PriceCents: number; Active?: number }
export interface LessonOfferRow { OfferID: number; TypeID: number; Lessons: number; PriceCents: number; ValidWeeks: number; Active?: number }
export interface LessonPackRow { PackID: number; MemberID: number; TypeID: number; Name: string; Lessons: number; Used: number; Left: number; ValidUntil: string }
export interface LessonOptionsAnswer {
    clubs: LessonClubOption[]; members: LessonMemberOption[]; coaches: LessonCoachOption[]; types: LessonTypeRow[]; offers: LessonOfferRow[]; packs: LessonPackRow[];
}
export interface LessonFreeSlot { SlotID: number; StartLocal: string; EndLocal: string; PlaceID: number | null; PlaceName: string; LessonID: number | null; SeatsLeft: number }

export interface MyLessonRow {
    LessonID: number; ClubID: number; ClubName: string; Role: 'player' | 'coach'; MemberID: number | null; ForName: string; TypeName: string; CoachName: string;
    PlaceName: string; StartLocal: string; EndLocal: string; Status: LessonStatus; Players: number; PackLeft: number | null;
    /** the player's person and my level for them (Raspored's Za koga); 0 / '' on a coach's row */
    PersonID: number; Level: 'own' | 'full' | '';
}

export interface LessonPlayerRow {
    LessonPlayerID: number; MemberID: number; ForName: string; Status: LessonStatus; Mine: number; Minor: number; Outcome: LessonOutcome | null;
    PackID: number | null; PackName: string | null; PackLeft: number | null; PriceCents: number | null; BillCents: number | null; CancelLate?: number;
}
export interface LessonCharge {
    MemberID: number; ChargeID: number; For: 'lesson' | 'noShow'; PlanName: string; AmountCents: number; PaidCents: number; Status: string; DueDate: string; Reference: string | null;
}
export interface LessonDetail {
    lesson: {
        LessonID: number; ClubID: number; CoachUserID: number | null; CoachName: string; TypeName: string; Minutes: number; MaxPlayers: number; PlaceID: number | null;
        PlaceName: string; StartLocal: string; EndLocal: string; Status: LessonStatus; CancelReason: string; CancelledByName: string; Started: number; Over: number; Seats: number;
    };
    my: { Staff: number; IsCoach: number; CanCancel: number; CancelUntil: string; CanCancelAny: number; CanMark: number; CancelHours: number; LateCancel: LessonLateCancel };
    players: LessonPlayerRow[];
    club: { ClubID: number; ClubName: string; ContactPhone: string | null; ContactEmail: string | null };
    charges: LessonCharge[];
}
export interface LessonMedicalAnswer {
    my: { CanSee: number; Role?: string };
    members: Array<{ MemberID: number; Status: string; Icon: string; FitUntil: string | null; DueBy: string | null; DaysLeft: number | null; Unconfirmed: number }>;
}

export interface CoachSlotRow {
    SlotID: number; StartLocal: string; EndLocal: string; PlaceID: number | null; PlaceName: string; SeriesID: number | null;
    LessonID: number | null; TypeName: string | null; Players: number; MaxPlayers: number | null;
}
export interface CoachMeAnswer {
    me: { CoachUserID: number; GivesLessons: number; MinorsOk: number; MinorsWhy: MinorsWhy; ClubStatus: string };
    slots: CoachSlotRow[]; types: LessonTypeRow[]; offers: LessonOfferRow[]; places: Array<{ PlaceID: number; Name: string }>;
    month: { Month: string; Held: number; NoShow: number; Unmarked: number; Minutes: number };
}

export interface LessonSettings { BillAt: LessonBillAt; DueDays: number; CancelHours: number; LateCancel: LessonLateCancel; NoShowCents: number }
export interface ClubLessonsAnswer {
    my: { CanCoaches: number; CanSettings: number; CanTypes: number; SeesMinors: number };
    coaches: Array<{ CoachUserID: number; Name: string; GivesLessons: number; MinorsOk?: number | null; FreeSlots: number; Upcoming: number }>;
    types: LessonTypeRow[]; offers: LessonOfferRow[]; settings: LessonSettings;
    packs: Array<{
        PackID: number; MemberID: number; ForName: string; TypeName: string; Name: string; Lessons: number; Used: number; PriceCents: number; ValidUntil: string;
        Status: string; ChargeID: number | null; BoughtAt: string; BoughtByName: string; Expired: number;
    }>;
    places: Array<{ PlaceID: number; Name: string }>;
}
export interface ClubLessonListRow {
    LessonID: number; CoachUserID: number | null; CoachName: string; TypeName: string; Minutes: number; MaxPlayers: number; PlaceName: string;
    StartLocal: string; EndLocal: string; Status: LessonStatus; CancelReason: string;
}
export interface ClubLessonListPlayer {
    LessonID: number; LessonPlayerID: number; MemberID: number; ForName: string; Status: LessonStatus; Outcome: LessonOutcome | null; PackID: number | null;
    PriceCents: number; BillCents: number; CancelLate: number; Source: string;
}
export interface LessonHoursRow { CoachUserID: number | null; CoachName: string; Month: string; Held: number; Minutes: number; Players: number; NoShow: number; Unmarked: number; Cancelled: number }

export interface LessonBookInput { SlotID: number; TypeID: number; ForMemberID: number; PackID?: number; OfferID?: number }
export interface LessonBookAnswer {
    LessonID: number; LessonPlayerID: number; ClubID: number; PackID: number | null; PackLeft: number | null; PriceCents: number; BillCents: number;
    ChargeID: number | null; PackChargeID: number | null;
}
export interface LessonSlotsInput {
    CoachUserID: number; PlaceID?: number; StartLocal: string; EndLocal: string;
    /** 0 = one slot over the whole span */
    SlotMinutes?: number;
    /** 'YYYY-MM-DD': the same every week until then; none = once */
    RepeatUntil?: string;
}
export interface LessonTypeInput {
    CoachUserID?: number; Name: string; Minutes: number; MaxPlayers: number; PriceCents: number; Active?: number;
    Offers?: Array<{ OfferID?: number; Lessons: number; PriceCents: number; ValidWeeks: number }>;
}

export const lessonsHoursCsvPath = (clubID: number, month: string, coachUserID = 0): string =>
    `/api/v1/clubs/${clubID}/lessons/hours.csv?Month=${encodeURIComponent(month)}${coachUserID ? `&CoachUserID=${coachUserID}` : ''}`;

export const useLessonsService = () => {
    const api = useApiClient();
    const q = (o: Record<string, string | number | undefined>): string => {
        const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== 0).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
        return p.length > 0 ? `?${p.join('&')}` : '';
    };

    const options = (): Promise<ApiResponse<LessonOptionsAnswer>> => api.get<LessonOptionsAnswer>('/api/v1/lessons/options');
    const mine = (from: string, to: string): Promise<ApiResponse<{ lessons: MyLessonRow[] }>> => api.get(`/api/v1/lessons/mine${q({ From: from, To: to })}`);
    const free = (clubID: number, coachUserID: number, typeID: number, forMemberID: number, from: string, to: string): Promise<ApiResponse<{ slots: LessonFreeSlot[] }>> =>
        api.get(`/api/v1/clubs/${clubID}/lessons/free${q({ CoachUserID: coachUserID, TypeID: typeID, ForMemberID: forMemberID, From: from, To: to })}`);
    const book = (data: LessonBookInput): Promise<ApiResponse<LessonBookAnswer>> => api.post('/api/v1/lessons', data);
    const get = (lessonID: number): Promise<ApiResponse<LessonDetail>> => api.get<LessonDetail>(`/api/v1/lessons/${lessonID}`);
    /** `memberID` 0 = the whole lesson (the coach, the board) or my only player in it; `waive` (staff, a late cancel): nothing owed. */
    const cancel = (lessonID: number, memberID = 0, reason = '', waive = false): Promise<ApiResponse<{ LessonID: number; ClubID: number; Status: LessonStatus; Cancelled: number; Late: number }>> =>
        api.post(`/api/v1/lessons/${lessonID}/cancel`, { ...(memberID ? { MemberID: memberID } : {}), ...(reason ? { Reason: reason } : {}), ...(waive ? { Waive: 1 } : {}) });
    const mark = (lessonID: number, memberID: number, outcome: LessonOutcome): Promise<ApiResponse<{ LessonPlayerID: number; MemberID: number; Outcome: LessonOutcome; BillCents: number }>> =>
        api.post(`/api/v1/lessons/${lessonID}/mark`, { MemberID: memberID, Outcome: outcome });
    const medical = (lessonID: number): Promise<ApiResponse<LessonMedicalAnswer>> => api.get<LessonMedicalAnswer>(`/api/v1/lessons/${lessonID}/medical`);

    const me = (clubID: number, from: string, to: string): Promise<ApiResponse<CoachMeAnswer>> => api.get<CoachMeAnswer>(`/api/v1/clubs/${clubID}/lessons/me${q({ From: from, To: to })}`);
    const slotsOpen = (clubID: number, data: LessonSlotsInput): Promise<ApiResponse<{ Created: number; SeriesID: number | null; FirstSlotID: number | null }>> =>
        api.post(`/api/v1/clubs/${clubID}/lessons/slots`, data);
    /** `series` 1 = this one and the free ones after it in its series. */
    const slotRemove = (slotID: number, series = false): Promise<ApiResponse<{ Removed: number }>> => api.post(`/api/v1/lesson-slots/${slotID}/remove`, series ? { Series: 1 } : {});
    const typeSave = (clubID: number, typeID: number, data: LessonTypeInput): Promise<ApiResponse<{ TypeID: number }>> =>
        typeID > 0 ? api.put(`/api/v1/clubs/${clubID}/lesson-types/${typeID}`, data) : api.post(`/api/v1/clubs/${clubID}/lesson-types`, data);

    const club = (clubID: number): Promise<ApiResponse<ClubLessonsAnswer>> => api.get<ClubLessonsAnswer>(`/api/v1/clubs/${clubID}/lessons`);
    const list = (clubID: number, from: string, to: string, coachUserID = 0): Promise<ApiResponse<{ lessons: ClubLessonListRow[]; players: ClubLessonListPlayer[] }>> =>
        api.get(`/api/v1/clubs/${clubID}/lessons/list${q({ From: from, To: to, CoachUserID: coachUserID })}`);
    const hours = (clubID: number, month: string, coachUserID = 0): Promise<ApiResponse<{ hours: LessonHoursRow[] }>> =>
        api.get(`/api/v1/clubs/${clubID}/lessons/hours${q({ Month: month, CoachUserID: coachUserID })}`);
    const coachSet = (clubID: number, coachUserID: number, gives: boolean): Promise<ApiResponse<{ CoachUserID: number; GivesLessons: number }>> =>
        api.put(`/api/v1/clubs/${clubID}/lesson-coaches`, { CoachUserID: coachUserID, Gives: gives ? 1 : 0 });
    const settingsSave = (clubID: number, data: LessonSettings): Promise<ApiResponse<{ settings: LessonSettings }>> => api.put(`/api/v1/clubs/${clubID}/lesson-settings`, data);
    const packCancel = (packID: number, reason: string): Promise<ApiResponse<{ PackID: number; Status: string }>> => api.post(`/api/v1/lesson-packs/${packID}/cancel`, { Reason: reason });

    return { options, mine, free, book, get, cancel, mark, medical, me, slotsOpen, slotRemove, typeSave, club, list, hours, coachSet, settingsSave, packCancel };
};
