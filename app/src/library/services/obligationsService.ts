import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * OBVEZE -- THE CLUB'S OBLIGATIONS (api/src/modules/core/obligations/; PLAN §4.16, §2.2; task 25): what the law still wants from
 * the club, FROM ITS DATA (certificates, the coach register, licences, criminal-record checks, the steps after a conviction,
 * members' data, the bank statement) and FROM THE CALENDAR OF THE LAW (the annual financial report, the volunteers' report, the
 * assembly's minutes, the registers after a change, the AED duty) -- reminders, raised by the API's daily step and by "Osvježite".
 *   * `list(clubID, status)` -- the board only, each kind to its roles (the API's codebook): THE PRESIDENT EVERY KIND; criminal-record
 *     lines (`Sensitive 'background'`) THE PRESIDENT ONLY. A look at a medical or criminal-record line IS LOGGED by the API: read it
 *     when somebody opens the screen or presses "Osvježite", never on a socket event or a timer.
 *   * `decide(id, status, reason, note)` -- done / dismissed (a reason or a note) / 'open' (take a decision back). A SENSITIVE line
 *     takes a reason from the list and NO NOTE (117993): the screen hides the note there.
 *   * `refresh(clubID)` -- today's fill for the club now (an active club only).
 * Where each kind is put right is `OBLIGATION_FIX` (a console path, an app screen); the law's text is the kind's `RegulationUrl`.
 */
export type ObligationKindCode =
    | 'medical_missing' | 'medical_expired' | 'coach_register' | 'coach_licence' | 'background_check' | 'ban_step' | 'member_data' | 'statement_old'
    | 'annual_report' | 'volunteers_report' | 'assembly_minutes' | 'registry_change' | 'rno_change' | 'aed_first_aid';
export const OBLIGATION_KIND_CODES: readonly ObligationKindCode[] = [
    'medical_missing', 'medical_expired', 'coach_register', 'coach_licence', 'background_check', 'ban_step', 'member_data', 'statement_old',
    'annual_report', 'volunteers_report', 'assembly_minutes', 'registry_change', 'rno_change', 'aed_first_aid',
];
export type ObligationStatus = 'open' | 'done' | 'dismissed' | 'resolved';
export type ObligationReason = '' | 'on_paper' | 'left_club' | 'not_needed' | 'other';
export const OBLIGATION_REASONS: readonly Exclude<ObligationReason, ''>[] = ['on_paper', 'left_club', 'not_needed', 'other'];
export const OBLIGATION_NOTE_MAX = 300;
export type ObligationsFilter = 'open' | 'closed' | 'all';

export interface ObligationKindRow {
    Code: ObligationKindCode; Source: 'data' | 'calendar'; Sensitive: '' | 'medical' | 'background'; Regulation: string; RegulationUrl: string;
    /** 0 = the day is an estimate (the AED duty): say so. */
    Confirmed: number; Note: string; SortOrder: number; Open: number; Overdue: number;
}
export interface ObligationRow {
    ObligationID: number; Kind: ObligationKindCode; Source: 'data' | 'calendar'; Sensitive: '' | 'medical' | 'background';
    MemberID: number | null; UserID: number | null; PersonID: number | null; SubjectName: string;
    /** Per kind: coach_register 'unknown' | 'no'; background_check 'missing' | 'expired' | 'due'; ban_step 'removed' | 'contract' | 'office';
     *  member_data 'oib' | 'birth' | 'oib,birth'; statement_old 'none' | 'old'; annual_report / volunteers_report the year;
     *  assembly_minutes the session's day; registry_change / rno_change the fields ('name,address,president'). */
    Detail: string;
    DueDate: string | null; Status: ObligationStatus; FirstSeenOn: string; ResolvedOn: string | null; Reason: ObligationReason; Note: string;
    DecidedByName: string; DecidedAt: string | null; Overdue: number;
}
export interface ObligationsList {
    my: { ClubID: number; ClubName: string; ClubStatus: string; Today: string; IsPresident: number; IsTreasurer: number; IsSecretary: number };
    kinds: ObligationKindRow[];
    obligations: ObligationRow[];
    counts: { Open: number; Overdue: number; DueSoon: number; Done: number; Dismissed: number; Resolved: number };
}

/**
 * WHERE A KIND IS PUT RIGHT: the console's path (`srv`) and the app's screen (`app`: a NavScreen of naTerenuApp with the row's id);
 * none = outside the app (a register, the Ministry) -- the kind's `RegulationUrl` then.
 */
export const OBLIGATION_FIX: Record<ObligationKindCode, { srv: (o: ObligationRow) => string | null; app: 'klubMember' | 'klubMedical' | 'decisions' | null }> = {
    medical_missing: { srv: (o) => (o.MemberID ? `/club/members/${o.MemberID}` : '/club/board'), app: 'klubMember' },
    medical_expired: { srv: (o) => (o.MemberID ? `/club/members/${o.MemberID}` : '/club/board'), app: 'klubMember' },
    coach_register: { srv: () => '/club/board/coaches', app: null },
    coach_licence: { srv: () => '/club/board/coaches', app: null },
    background_check: { srv: () => '/club/board/background', app: null },
    ban_step: { srv: () => '/club/board/background', app: null },
    member_data: { srv: (o) => (o.MemberID ? `/club/members/${o.MemberID}` : '/club/members'), app: 'klubMember' },
    statement_old: { srv: () => '/club/statements', app: null },
    annual_report: { srv: () => '/club/treasury/books', app: null },
    volunteers_report: { srv: () => null, app: null },
    assembly_minutes: { srv: () => '/club/polls/decisions', app: 'decisions' },
    registry_change: { srv: () => '/club/settings', app: null },
    rno_change: { srv: () => '/club/settings', app: null },
    aed_first_aid: { srv: () => null, app: null },
};

/** Overdue: open and its due day has passed (the API's `Overdue`; no due day = never overdue). */
export const isOverdue = (o: Pick<ObligationRow, 'Status' | 'DueDate'>, today: string): boolean => o.Status === 'open' && !!o.DueDate && o.DueDate < today;

export const useObligationsService = () => {
    const api = useApiClient();
    const list = (clubID: number, status: ObligationsFilter = 'open'): Promise<ApiResponse<ObligationsList>> =>
        api.get<ObligationsList>(`/api/v1/clubs/${clubID}/obligations?Status=${status}`);
    const decide = (obligationID: number, status: 'done' | 'dismissed' | 'open', reason: ObligationReason = '', note = ''): Promise<ApiResponse<{ obligation: Partial<ObligationRow> & { ClubID: number } }>> =>
        api.put(`/api/v1/obligations/${obligationID}`, { Status: status, ...(reason ? { Reason: reason } : {}), ...(note.trim() ? { Note: note.trim() } : {}) });
    const refresh = (clubID: number): Promise<ApiResponse<{ result: { Active: number; Opened: number; Resolved: number } }>> =>
        api.post(`/api/v1/clubs/${clubID}/obligations/refresh`, {});
    return { list, decide, refresh };
};

/**
 * WHAT A LINE SAYS, as an i18n key under each front end's `obligations.` (app: `app:obligations.*`, the console:
 * `srv:obligations.*`) with its values: `due` / `day` are 'YYYY-MM-DD' for the front end to format, `fields` keys under
 * `obligations.field.*` (name, address, president) for it to translate and join.
 */
export function obligationText(o: Pick<ObligationRow, 'Kind' | 'Detail' | 'SubjectName' | 'DueDate'>): { key: string; vars: { name: string; due: string; year: string; day: string }; fields: string[] } {
    const vars = { name: o.SubjectName, due: o.DueDate ?? '', year: o.Detail, day: o.Detail };
    const d = o.Detail;
    switch (o.Kind) {
        case 'coach_register': return { key: d === 'unknown' ? 'line.coach_register_unknown' : 'line.coach_register_no', vars, fields: [] };
        case 'background_check': return { key: d === 'expired' ? 'line.background_expired' : d === 'due' ? 'line.background_due' : 'line.background_missing', vars, fields: [] };
        case 'ban_step': return { key: d === 'contract' ? 'line.ban_contract' : d === 'office' ? 'line.ban_office' : 'line.ban_removed', vars, fields: [] };
        case 'member_data': return { key: d === 'oib' ? 'line.member_data_oib' : d === 'birth' ? 'line.member_data_birth' : 'line.member_data_both', vars, fields: [] };
        case 'statement_old': return { key: d === 'none' ? 'line.statement_none' : 'line.statement_old', vars, fields: [] };
        case 'registry_change':
        case 'rno_change':
            return { key: `line.${o.Kind}`, vars, fields: d.split(',').filter((f) => ['name', 'address', 'president'].includes(f)).map((f) => `field.${f}`) };
        default: return { key: `line.${o.Kind}`, vars, fields: [] };
    }
}
