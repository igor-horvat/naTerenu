import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * ATTENDANCE (evidencija dolazaka; api/src/modules/core/attendance/; PLAN §4.8; task 17):
 *   * one sheet: `sheet(eventID, date)` -- the roster with each player's RSVP (`Rsvp`, `RsvpReason`; `Suggest` 'excused' before a
 *     save), the mark (`Status`, `Reason`), guests, the coaches, the counts, the change log, and `my.CanWrite` / `WriteCode` (why not:
 *     cancelled, before its day, a team manager while the club says no, a coach after the 7 days) -- and `save(eventID, body)`: "Svi
 *     prisutni" (`AllPresentAt`) and / or the taps IN TAP ORDER, each with its `TappedAt` (the phone's instant, ISO with Z). SENT
 *     AGAIN IT CHANGES NOTHING (the API answers 'same' / 'stale'), which is what lets a phone that was offline send its queue later;
 *   * `guests(eventID, date, q)` -- a member of the club from another group, for "+ Gost";
 *   * the numbers: `clubStats(clubID, from, to, groupID)` (staff: per group, kind, player, coach, and the sheets) and
 *     `member(memberID)` (one player: this month, the season, the kinds, the recent rows -- staff, or the player's own adults);
 *   * `attendanceExportPath` -- the Excel per group and period (each front end downloads it itself).
 * THE PERCENT is the API's: (present + late) / (present + late + absent); excused never counts against, a guest apart.
 * THE API DECIDES who reads and writes; a screen shows what arrived.
 */
export const ATTENDANCE_STATUSES = ['present', 'absent', 'excused', 'late'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export type MarkResult = 'new' | 'changed' | 'same' | 'stale' | 'refused';

export interface SheetOccurrence {
    EventID: number; OccurDate: string; ClubID: number; ClubName: string; ClubStatus: string; Kind: string; Title: string; StartLocal: string; EndLocal: string;
    StartUtc: string; Cancelled: number; CancelReason: string; Place: string; RsvpOn: number; GroupNames: string;
}
export interface SheetMy {
    CanWrite: number;
    /** 0 = may write; else the API's code: 117722 cancelled, 117723 not yet, 117724 managers may not, 117725 a coach after 7 days, 117003 / 117004. */
    WriteCode: number;
    IsBoard: number; Until: string | null; Taken: number; FirstSavedAt: string | null; ManagersTakeAttendance: number;
}
export interface SheetPlayer {
    MemberID: number; MemberNo: number; Name: string; Surname: string; GroupID: number | null; GroupName: string | null;
    /** 1 = on the occurrence's list; 0 = a guest, or moved off the list since the sheet was taken. */
    OnList: number; Guest: number;
    Rsvp: 'yes' | 'no' | null; RsvpReason: string | null;
    Status: AttendanceStatus | null; Reason: string | null; FromRsvp: number | null; MarkedAt: string | null; ByName: string | null;
    /** Before a save: 'excused' when the RSVP was "Ne dolazim" ("Svi prisutni" saves it so). */
    Suggest: 'excused' | null;
    /** Task 78: how the status was last set -- a tap, "Svi prisutni", a scanned card -- and 'offline' for a card shown with no
     *  connection. An older API sends neither. */
    Via?: 'tap' | 'all' | 'scan' | null;
    ScanMark?: '' | 'offline' | null;
}
// The medical icon is NOT on the sheet (task 20): it is medicalService.event(eventID, date) -- a logged look, read once per opening.
export interface SheetCoach { UserID: number | null; Name: string; Role: 'coach' | 'team_manager'; OfGroup: number; Status: 'present' | 'absent' | null; MarkedAt: string | null }
export interface SheetCounts { Listed: number; Marked: number; Present: number; Late: number; Excused: number; Absent: number; Guests: number; CoachesPresent: number }
export interface SheetChange {
    ChangeID: number; Kind: 'member' | 'coach'; MemberID: number | null; CoachUserID: number | null; Who: string; OldStatus: AttendanceStatus; NewStatus: AttendanceStatus;
    OldReason: string; NewReason: string; ByName: string; AfterDays: number; TappedAt: string; ChangedAt: string;
    /** Task 78: 'changed' (the mark replaced the row) or 'lost' (an older tap that came later: the row stayed, both are here);
     *  how the mark was made; whose mark was on the row then and since when. An older API sends none. */
    Outcome?: 'changed' | 'lost'; Via?: 'tap' | 'all' | 'scan'; PrevByName?: string; PrevMarkedAt?: string | null;
}
export interface AttendanceSheet {
    occurrence: SheetOccurrence | null; my: SheetMy; players: SheetPlayer[]; coaches: SheetCoach[]; counts: SheetCounts; changes: SheetChange[];
}
/** One tap: a player or a coach. */
export interface AttendanceMark {
    MemberID?: number; CoachUserID?: number; Status: AttendanceStatus; Reason?: string; Guest?: 0 | 1;
    /** The phone's instant of the tap, ISO with Z. */
    TappedAt?: string;
    /** Task 78: 'scan' for a member's card read at check-in (else a tap), and 'offline' when that card was shown from the
     *  holder's phone with no connection. */
    Via?: 'tap' | 'scan';
    ScanMark?: '' | 'offline';
}
export interface AttendanceSaveBody { Date: string; AllPresentAt?: string; Marks: AttendanceMark[] }
export interface AttendanceSaveAnswer {
    results: Array<{ Idx: number; Result: MarkResult; Code: number }>;
    saved: { AllPresentNew: number; New: number; Changed: number };
    sheet: AttendanceSheet;
}
export interface GuestRow { MemberID: number; MemberNo: number; Name: string; Surname: string; GroupName: string }

export interface AttendanceCountsRow { Present: number; Late: number; Excused: number; Absent: number; Guest: number; Percent: number | null }
export interface StatsGroupRow extends AttendanceCountsRow { GroupID: number; Name: string; Sheets: number }
export interface StatsKindRow extends AttendanceCountsRow { Kind: string; Sheets: number }
export interface StatsPlayerRow extends AttendanceCountsRow { MemberID: number; MemberNo: number; Name: string; Surname: string; GroupName: string | null }
export interface StatsCoachRow { CoachUserID: number | null; CoachName: string; Sessions: number; Minutes: number }
export interface StatsSheetRow {
    EventID: number; OccurDate: string; StartLocal: string; Kind: string; Title: string; GroupNames: string; Present: number; Late: number; Excused: number;
    Absent: number; Guest: number; Coaches: number; Changes: number; TakenBy: string | null;
}
export interface AttendanceStats {
    my: { IsBoard: number; From: string; To: string; GroupID: number };
    totals: AttendanceCountsRow & { Sheets: number };
    groups: StatsGroupRow[]; kinds: StatsKindRow[]; players: StatsPlayerRow[]; coaches: StatsCoachRow[]; sheets: StatsSheetRow[];
}
export interface MemberAttendance {
    member: { MemberID: number; Name: string; Surname: string; ClubID: number; ClubName: string; View: 'staff' | 'parent' };
    season: { Name: string; From: string; To: string; MonthFrom: string };
    totals: Array<AttendanceCountsRow & { Scope: 'month' | 'season' }>;
    kinds: Array<AttendanceCountsRow & { Kind: string }>;
    recent: Array<{ EventID: number; OccurDate: string; StartLocal: string; Title: string; Kind: string; Status: AttendanceStatus; Reason: string; Guest: number; ByName?: string }>;
}

/** A tap's instant as the API wants it: now, ISO with Z. */
export const tapNow = (): string => new Date().toISOString();

/** The Excel of one group for a period (GET, with the session's token: each front end downloads it its own way). */
export const attendanceExportPath = (clubID: number, groupID: number, from: string, to: string): string =>
    `/api/v1/clubs/${clubID}/attendance/export?GroupID=${groupID}&From=${from}&To=${to}`;

export const useAttendanceService = () => {
    const api = useApiClient();
    const sheet = (eventID: number, date: string): Promise<ApiResponse<AttendanceSheet>> => api.get<AttendanceSheet>(`/api/v1/events/${eventID}/attendance?Date=${date}`);
    const save = (eventID: number, body: AttendanceSaveBody): Promise<ApiResponse<AttendanceSaveAnswer>> => api.put(`/api/v1/events/${eventID}/attendance`, body);
    const guests = (eventID: number, date: string, q: string): Promise<ApiResponse<{ guests: GuestRow[] }>> =>
        api.get(`/api/v1/events/${eventID}/attendance/guests?Date=${date}&Q=${encodeURIComponent(q)}`);
    const clubStats = (clubID: number, from: string, to: string, groupID = 0): Promise<ApiResponse<AttendanceStats>> =>
        api.get<AttendanceStats>(`/api/v1/clubs/${clubID}/attendance?From=${from}&To=${to}${groupID ? `&GroupID=${groupID}` : ''}`);
    const member = (memberID: number): Promise<ApiResponse<MemberAttendance>> => api.get<MemberAttendance>(`/api/v1/members/${memberID}/attendance`);
    return { sheet, save, guests, clubStats, member };
};
