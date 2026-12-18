import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * REMINDERS AND DEBTORS (podsjetnici i opomene, dužnici; api/src/modules/core/dunning/; PLAN §4.6; task 15):
 *   * `get(clubID, day?)` -- the club's steps (with our templates and defaults beside them), THE STOP (why nothing goes:
 *     the last statement too old, none yet, the club not active), and the PREVIEW of what the daily step would send on
 *     that day and why each other charge does not go (sent, paused, paid that day, nobody to send to); the pauses.
 *     The treasurer and the president only. Another day than today only in the code profile (`notes.DayAllowed`).
 *   * `stepsSave`, `sample` (one step's text and mail as the club has it), `sent` (what went out, per message);
 *   * `debtors(clubID, groupID)` -- EVERY CLUB ROLE ITS OWN SHAPE (`View`): `full` (amounts, since when, the last
 *     reminder, the pause and its reason), `owes` (the secretary: names only), `icon` (a coach: FeeState of my groups);
 *     the Excel is `debtorsExportPath` (each front end downloads it with its token);
 *   * a member's pause: `pauseSet`, `pauseEnd`.
 * AMOUNTS ARE INTEGER EURO CENTS. THE API DECIDES everything; this file only names the routes and the shapes.
 */
export const DUNNING_STEP_KEYS = ['before', 'after', 'warning', 'monthly'] as const;
export type DunningStepKey = (typeof DUNNING_STEP_KEYS)[number];
export const DUNNING_STOPS = ['', 'notActive', 'noStatement', 'statementOld'] as const;
export type DunningStop = (typeof DUNNING_STOPS)[number];
export const CANDIDATE_STATUSES = ['due', 'sent', 'stopped', 'paused', 'paidToday', 'noPayer'] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];
export const MESSAGE_STATES = ['queued', 'sending', 'sent', 'alerted', 'noEmail', 'failed', 'dropped'] as const;
export type MessageState = (typeof MESSAGE_STATES)[number];
/** The placeholders a club's text may carry. */
export const DUNNING_PLACEHOLDERS = ['club', 'member', 'amount', 'due'] as const;

export interface DunningStep {
    StepKey: DunningStepKey; Ord: number; Enabled: number; Days: number; Push: number; Email: number; WithSlip: number; WithCard: number;
    /** The club's text; null = our template (TemplateHr / TemplateEn). */
    TextHr: string | null; TextEn: string | null; Custom: number;
    TemplateHr: string; TemplateEn: string;
    Default: { Enabled: number; Days: number; Push: number; Email: number; WithSlip: number; WithCard: number } | null;
    /** [min, max] of Days. */
    Range: [number, number] | null;
}
export interface DunningState {
    Day: string; Stop: DunningStop; LastImportAt: string | null; ImportAgeDays: number | null; Accounts: number; MaxAgeDays: number;
    UpdatedByName: string | null; UpdatedAt: string | null;
}
export interface DunningPreviewRow {
    ChargeID: number; MemberID: number; MemberNo: number; Name: string; Surname: string; PlanName: string; Period: string; Kind: string; DueDate: string;
    OpenCents: number; Days: number; StepKey: DunningStepKey; Round: number; Push: number; Email: number; Status: CandidateStatus; PauseUntil: string | null;
    /** 'Ana Horvat, Ivan Horvat' (the payers with an account), null = nobody */
    Payers: string | null;
}
export interface DunningPauseRow {
    PauseID: number; MemberID: number; MemberNo: number; Name: string; Surname: string; FromDate: string; Until: string; Reason: string; ByName: string; CreatedAt: string;
}
export interface DunningAnswer {
    club: { ClubID: number; Status: string; ShortName: string };
    steps: DunningStep[];
    state: DunningState;
    counts: { Due: number; Sent: number; Paused: number; PaidToday: number; NoPayer: number; Stopped: number; Messages: number };
    preview: DunningPreviewRow[];
    pauses: DunningPauseRow[];
    notes: { Placeholders: string[]; TextMax: number; StatementMaxAgeDays: number; DayAllowed: number };
}
export interface DunningStepInput {
    StepKey: DunningStepKey; Enabled: number; Days: number; Push: number; Email: number; WithSlip: number; WithCard: number;
    TextHr: string | null; TextEn: string | null;
}
export interface DunningSample {
    Step: DunningStepKey; Lang: 'hr' | 'en'; Subject: string; Text: string; Alert: string; Html: string; Push: number; Email: number; WithSlip: number; WithCard: number;
}
export interface DunningMessageRow {
    RunDay: string; MemberID: number; MemberNo: number; Name: string; Surname: string; PayerUserID: number | null; PayerName: string; Via: string;
    StepKey: DunningStepKey; Charges: number; OpenCents: number; Push: number; Email: number; WithSlip: number; WithCard: number;
    /** 'sent' | 'alerted,dropped' ... */
    States: string; DropReasons: string | null; SentAt: string | null;
}
export type DebtorsView = 'full' | 'owes' | 'icon';
export interface DebtorRow {
    MemberID: number; Name: string; Surname: string; Groups: string;
    // full and owes
    MemberNo?: number; LeftDate?: string | null;
    // full
    GroupIDs?: string; BalanceCents?: number; OverdueCents?: number; OldestOverdue?: string; DaysOverdue?: number; OwesLongDays?: number; OverdueCharges?: number;
    LastReminderDay?: string | null; LastReminderStep?: DunningStepKey | null; Reminders?: number;
    PauseID?: number | null; PauseUntil?: string | null; PauseReason?: string | null;
    // full and icon
    FeeState?: 'ok' | 'warn' | 'bad';
    // owes
    Owes?: number;
}
export interface DebtorsAnswer {
    View: DebtorsView;
    groups: Array<{ GroupID: number; Name: string }>;
    debtors: DebtorRow[];
    totals?: { Debtors: number; OverdueCents: number; BalanceCents: number; OwesLong: number; Paused: number };
}

export const debtorsExportPath = (clubID: number, groupID = 0): string => `/api/v1/clubs/${clubID}/debtors/export${groupID ? `?GroupID=${groupID}` : ''}`;

export const useDunningService = () => {
    const api = useApiClient();
    const q = (o: Record<string, string | number | undefined>): string => {
        const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== 0).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
        return p.length > 0 ? `?${p.join('&')}` : '';
    };

    const get = (clubID: number, day = ''): Promise<ApiResponse<DunningAnswer>> => api.get<DunningAnswer>(`/api/v1/clubs/${clubID}/dunning${q({ Day: day })}`);
    const stepsSave = (clubID: number, steps: DunningStepInput[]): Promise<ApiResponse<{ steps: DunningStep[] }>> =>
        api.put(`/api/v1/clubs/${clubID}/dunning/steps`, { Steps: steps });
    const sample = (clubID: number, step: DunningStepKey, lang: 'hr' | 'en'): Promise<ApiResponse<DunningSample>> =>
        api.get<DunningSample>(`/api/v1/clubs/${clubID}/dunning/sample${q({ Step: step, Lang: lang })}`);
    const sent = (clubID: number, query: { From?: string; To?: string; MemberID?: number } = {}): Promise<ApiResponse<{ messages: DunningMessageRow[] }>> =>
        api.get(`/api/v1/clubs/${clubID}/dunning/sent${q({ ...query })}`);
    const debtors = (clubID: number, groupID = 0): Promise<ApiResponse<DebtorsAnswer>> => api.get<DebtorsAnswer>(`/api/v1/clubs/${clubID}/debtors${q({ GroupID: groupID })}`);
    const pauseSet = (memberID: number, until: string, reason: string): Promise<ApiResponse<{ PauseID: number; ClubID: number; MemberID: number; FromDate: string; Until: string }>> =>
        api.post(`/api/v1/fees/members/${memberID}/dunning-pause`, { Until: until, Reason: reason });
    const pauseEnd = (pauseID: number): Promise<ApiResponse<{ PauseID: number; EndedAt: string }>> => api.post(`/api/v1/dunning-pauses/${pauseID}/end`, {});

    return { get, stepsSave, sample, sent, debtors, pauseSet, pauseEnd };
};
