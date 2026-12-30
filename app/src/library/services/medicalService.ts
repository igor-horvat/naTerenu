import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * MEDICAL CERTIFICATES AND THE SENSITIVE-DATA LOG (liječničke svjedodžbe, evidencija uvida; api/src/modules/core/medical/;
 * PLAN §4.11, §5.8; task 20):
 *   * the ICONS: `group(groupID)` (a roster), `event(eventID, date)` (an occurrence's RSVP list and its attendance sheet) --
 *     `my.CanSee 0` = this role sees no medical data (the treasurer, a team manager, another group's coach): keep the icon grey;
 *   * ONE MEMBER: `member(memberID)` (staff, or the member's own adults: `my.View`), `add` / `change` an exam (dates and the
 *     consent tick only: there is nothing else to send), `confirm` a guardian's entry (staff), `remove` a mistake;
 *   * `mine()` -- my own record and my children's statuses (Početna's warnings);
 *   * the LIST (Uprava): `clubList(clubID, { GroupID, Status })` and `medicalExportPath` (each front end downloads it itself);
 *   * WHO LOOKED: `clubLog` (the president), `memberLog` ("who looked at mine": the member and their guardians), our admin's
 *     `adminCounts` (counts only).
 * EVERY STAFF READ IS A LOGGED LOOK (the API's procs write the log themselves): a screen reads medical data WHEN SOMEBODY OPENS
 * IT -- never on a socket event, a timer or a focus refresh. THE API DECIDES who sees what; a screen shows what arrived.
 */
export const MEDICAL_STATUSES = ['valid', 'expiring', 'expired', 'missing'] as const;
export type MedicalStatus = (typeof MEDICAL_STATUSES)[number];
export type MedicalIcon = 'ok' | 'warn' | 'bad';
export const MEDICAL_LIST_FILTERS = ['', 'expired', 'missing', 'expiring', 'valid', 'unconfirmed'] as const;
export type MedicalListFilter = (typeof MEDICAL_LIST_FILTERS)[number];
export const SENSITIVE_ACTIONS = ['list', 'view', 'create', 'change', 'delete', 'export'] as const;
export const SENSITIVE_CONTEXTS = ['roster', 'occurrence', 'list', 'member', 'check', 'export', 'person', 'ban', 'obligations', 'lesson', 'squad'] as const;
export type SensitiveAction = (typeof SENSITIVE_ACTIONS)[number];
export type SensitiveContext = (typeof SENSITIVE_CONTEXTS)[number];

export interface MedicalIconRow { MemberID: number; Status: MedicalStatus; Icon: MedicalIcon; FitUntil: string | null; DueBy: string | null; DaysLeft: number | null; Unconfirmed: number }
export interface MedicalIcons { my: { CanSee: number; Role: string }; members: MedicalIconRow[] }

export interface MedicalCheckRow {
    MedicalCheckID: number; ExamDate: string; FitUntil: string; IntervalMonths: number; Shortened: number;
    /** A minor at the exam: 1 the guardian's consent form was handed in, 0 not; null = an adult. */
    GuardianConsent: number | null;
    EnteredBy: 'staff' | 'guardian' | 'self'; EnteredRole: string; EnteredByName: string; EnteredAt: string; ChangedAt: string | null;
    ConfirmedByName: string; ConfirmedAt: string | null;
    /** 1 = I entered it (a parent may change / delete their own while it is not confirmed). */
    Mine: number;
}
export interface MemberMedical {
    member: { MemberID: number; ClubID: number; ClubName: string; Name: string; Surname: string; JoinedDate: string | null; LeftDate: string | null; IsMinor: number } | null;
    status: {
        Status: MedicalStatus; Icon: MedicalIcon; ExamDate: string | null; FitUntil: string | null; DueBy: string | null; DaysLeft: number | null;
        /** The interval NOW, in months: what a new exam's "fit until" is worked out with. */
        Months: number; Unconfirmed: number; ConsentMissing: number;
    } | null;
    checks: MedicalCheckRow[];
    my: { View: 'staff' | 'parent'; Role: string; CanWrite: number; WriteCode: number; CanConfirm: number };
    result?: { MedicalCheckID: number; Created?: number };
}
export interface MedicalCheckInput { ExamDate: string; FitUntil?: string; GuardianConsent?: 0 | 1 }
export interface MedicalMineRow {
    MemberID: number; ClubID: number; ClubName: string; PersonID: number; Name: string; Surname: string;
    Status: MedicalStatus; Icon: MedicalIcon; FitUntil: string | null; DueBy: string | null; DaysLeft: number | null; Unconfirmed: number;
}
export interface MedicalListRow {
    MemberID: number; MemberNo: number; Name: string; Surname: string; BirthDate: string | null; JoinedDate: string | null; Groups: string | null;
    Status: MedicalStatus; Icon: MedicalIcon; ExamDate: string | null; FitUntil: string | null; DueBy: string | null; DaysLeft: number | null;
    Months: number; Unconfirmed: number; ConsentMissing: number; EnteredBy: string | null;
}
export interface MedicalList {
    my: { Role: string; IsBoard: number; GroupID: number; Status: string };
    club: { ShortName?: string };
    groups: Array<{ GroupID: number; Name: string }>;
    counts: { Total: number; Valid: number; Expiring: number; Expired: number; Missing: number; InGrace: number; Unconfirmed: number; ConsentMissing: number };
    members: MedicalListRow[];
}
export interface SensitiveLogRow {
    LogID: number; At: string; ByUserID: number | null; ByName: string; ByRole: string; Kind: 'medical' | 'background'; Action: SensitiveAction;
    Context: SensitiveContext; GroupID: number | null; GroupName: string | null; EventID: number | null; EventTitle: string | null; EventKind: string | null;
    OccurDate: string | null; Subjects: number; App: string;
    /** A member (medical) or, from task 21, a person (criminal-record data: MemberID null, PersonID set). */
    Names: Array<{ MemberID: number | null; PersonID?: number | null; Name: string; Surname: string }>;
}
export interface ClubSensitiveLog {
    rows: SensitiveLogRow[];
    people: Array<{ ByUserID: number | null; ByName: string; ByRole: string; Looks: number; Changes: number; LastAt: string }>;
    counts: { Rows: number; Truncated: number };
}
export interface MemberSensitiveLog {
    member: { MemberID: number; Name: string; Surname: string; ClubName: string } | null;
    rows: Array<Omit<SensitiveLogRow, 'ByUserID' | 'GroupID' | 'EventID' | 'Subjects' | 'Names'>>;
}
export interface SensitiveAdminCounts {
    months: Array<{ Month: string; Kind: string; Action: string; Rows: number; Subjects: number }>;
    totals: { Rows: number; LastAt: string | null };
}

/** MySQL's DATE_ADD(day, INTERVAL n MONTH) (the API's medicalRules.ts addMonths): the month's last day when it is shorter. */
export function addMonthsDay(day: string, n: number): string {
    const [y, m, d] = day.slice(0, 10).split('-').map(Number);
    const total = y * 12 + (m - 1) + n;
    const ny = Math.floor(total / 12);
    const nm = total - ny * 12;
    const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
    return new Date(Date.UTC(ny, nm, Math.min(d, last))).toISOString().slice(0, 10);
}
/** "Fit until" as the API works it out: the exam day + the interval - 1 day (shown before saving; the API decides). */
export const fitUntilFor = (examDate: string, months: number): string =>
    new Date(Date.parse(`${addMonthsDay(examDate, months)}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** The Excel of the list (GET, with the session's token): every download is a logged 'export'. */
export const medicalExportPath = (clubID: number, groupID = 0, status = ''): string =>
    `/api/v1/clubs/${clubID}/medical/export?GroupID=${groupID}${status ? `&Status=${status}` : ''}`;

export const useMedicalService = () => {
    const api = useApiClient();
    const group = (groupID: number): Promise<ApiResponse<MedicalIcons>> => api.get<MedicalIcons>(`/api/v1/medical/groups/${groupID}`);
    const event = (eventID: number, date: string): Promise<ApiResponse<MedicalIcons>> => api.get<MedicalIcons>(`/api/v1/medical/events/${eventID}?Date=${date}`);
    const member = (memberID: number): Promise<ApiResponse<MemberMedical>> => api.get<MemberMedical>(`/api/v1/members/${memberID}/medical`);
    const add = (memberID: number, input: MedicalCheckInput): Promise<ApiResponse<MemberMedical>> => api.post<MemberMedical>(`/api/v1/members/${memberID}/medical`, input);
    const change = (memberID: number, checkID: number, input: MedicalCheckInput): Promise<ApiResponse<MemberMedical>> =>
        api.put<MemberMedical>(`/api/v1/members/${memberID}/medical/${checkID}`, input);
    const confirm = (checkID: number): Promise<ApiResponse<MemberMedical>> => api.post<MemberMedical>(`/api/v1/medical/checks/${checkID}/confirm`, {});
    const remove = (checkID: number): Promise<ApiResponse<MemberMedical>> => api.delete<MemberMedical>(`/api/v1/medical/checks/${checkID}`);
    const mine = (): Promise<ApiResponse<{ members: MedicalMineRow[] }>> => api.get(`/api/v1/medical/mine`);
    const clubList = (clubID: number, q: { GroupID?: number; Status?: string } = {}): Promise<ApiResponse<MedicalList>> =>
        api.get<MedicalList>(`/api/v1/clubs/${clubID}/medical?GroupID=${q.GroupID ?? 0}${q.Status ? `&Status=${q.Status}` : ''}`);
    const clubLog = (clubID: number, q: { From: string; To: string; MemberID?: number; Kind?: string }): Promise<ApiResponse<ClubSensitiveLog>> =>
        api.get<ClubSensitiveLog>(`/api/v1/clubs/${clubID}/sensitive-log?From=${q.From}&To=${q.To}${q.MemberID ? `&MemberID=${q.MemberID}` : ''}${q.Kind ? `&Kind=${q.Kind}` : ''}`);
    const memberLog = (memberID: number): Promise<ApiResponse<MemberSensitiveLog>> => api.get<MemberSensitiveLog>(`/api/v1/members/${memberID}/sensitive-log`);
    const adminCounts = (clubID: number): Promise<ApiResponse<SensitiveAdminCounts>> => api.get<SensitiveAdminCounts>(`/api/v1/medical/admin/clubs/${clubID}`);
    return { group, event, member, add, change, confirm, remove, mine, clubList, clubLog, memberLog, adminCounts };
};
