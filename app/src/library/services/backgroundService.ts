import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * THE COACH REGISTER AND CRIMINAL-RECORD CERTIFICATES (registar trenera, posebna uvjerenja; api/src/modules/core/background/;
 * PLAN §4.12, §4.13, §5.8; task 21):
 *   * useCoachesService -- the coach register: the board's list (`list`) with THE FOUR WARNINGS (noCheck, level1Alone,
 *     notInRegister, licence: they never block), one coach (`get` / `save`), MY profile (`mine`) and a PROPOSAL of changes
 *     to it (`propose`; the board `decide`s), a group's warnings for the board (`groupWarnings`; CanSee 0 for the rest);
 *   * useBackgroundService -- who needs a check and where each stands (`list`), one person (`person`), the president's list
 *     of volunteers / drivers (`options`, `personAdd`, `personEnd`), A CHECK -- ONLY DATES AND "CLEAR" -- (`checkAdd`,
 *     `checkChange`, `checkDelete`), A BAN (`banCreate`, `banStep`, `banLift`; the president only), and MY own record with
 *     who looked at it (`mine`).
 * EVERY WRITE OF A CHECK OR A BAN NEEDS THE STEP-UP: pass the proof from POST /user/reauth as the last argument (46901
 * without it). EVERY STAFF READ IS A LOGGED LOOK (the API's procs write the sensitive-data log themselves): a screen reads
 * criminal-record data WHEN SOMEBODY OPENS IT -- never on a socket event, a timer or a focus refresh. The API decides who
 * sees what: the president; the secretary only with the club's switch (117891 "not found" otherwise).
 */
export const COACH_WARNING_KINDS = ['noCheck', 'level1Alone', 'notInRegister', 'licence'] as const;
export type CoachWarningKind = (typeof COACH_WARNING_KINDS)[number];
export const BACKGROUND_STATUSES = ['valid', 'due', 'expired', 'pending', 'missing'] as const;
export type BackgroundStatus = (typeof BACKGROUND_STATUSES)[number];
export const BAN_LIFT_REASONS = ['case_closed', 'acquitted', 'mistake', 'other'] as const;
export const BACKGROUND_PERSON_KINDS = ['volunteer', 'driver', 'board', 'other'] as const;
export type BackgroundPersonKind = (typeof BACKGROUND_PERSON_KINDS)[number];

export interface CoachProfileFields {
    Level?: number | null;
    InRegister?: 0 | 1 | null;
    RegisterNumber?: string | null;
    Pedagogical?: 0 | 1;
    MentorName?: string | null;
    MentorLevel?: number | null;
    LicenceNumber?: string | null;
    LicenceValidUntil?: string | null;
    TrainingHours?: number | null;
    TrainingFrom?: string | null;
    HasContract?: 0 | 1;
    ContractFrom?: string | null;
    BirthDate?: string | null;
}
export const COACH_PROFILE_KEYS = ['Level', 'InRegister', 'RegisterNumber', 'Pedagogical', 'MentorName', 'MentorLevel', 'LicenceNumber',
    'LicenceValidUntil', 'TrainingHours', 'TrainingFrom', 'HasContract', 'ContractFrom', 'BirthDate'] as const;

export interface CoachProfile {
    CoachProfileID: number; Level: number | null; InRegister: number | null; RegisterNumber: string; Pedagogical: number; MentorName: string;
    MentorLevel: number | null; LicenceNumber: string; LicenceValidUntil: string | null; TrainingHours: number | null; TrainingFrom: string | null;
    HasContract: number; ContractFrom: string | null; BirthDate: string | null; Under18?: number; LicenceDaysLeft?: number | null;
    UpdatedAt?: string | null; UpdatedByName?: string;
}
export interface CoachWarning { Kind: CoachWarningKind; UserID?: number; Name?: string; Surname?: string; GroupID: number | null; GroupName?: string | null; DaysLeft: number | null; Unknown: number }
export interface CoachProposal {
    ProposalID: number; UserID?: number; Name?: string; Surname?: string; Changes: CoachProfileFields; Status?: 'open' | 'accepted' | 'refused' | 'withdrawn';
    CreatedAt: string; DecidedAt?: string | null; DecidedByName?: string; Reason?: string;
}
export interface CoachListRow extends Partial<CoachProfile> {
    UserID: number; Name: string; Surname: string; Roles: string; Groups: string; Warnings: number; OpenProposalID: number | null;
}
export interface CoachesList {
    my: { CanWrite: number; Role: string };
    coaches: CoachListRow[];
    groups: Array<{ GroupID: number; Name: string; Minors: number; Under16: number; Coaches: string }>;
    warnings: CoachWarning[];
    proposals: CoachProposal[];
    counts: { Coaches: number; Warnings: number; Proposals: number };
}
export interface CoachPage {
    coach: { UserID: number; Name: string; Surname: string; Roles: string; IsCoach: number } | null;
    profile: CoachProfile | null;
    groups: Array<{ GroupID: number; Name: string; Minors: number; Under16: number; Role: string; Kind: string }>;
    warnings: CoachWarning[];
    proposals: CoachProposal[];
    my: { Self: number; IsBoard: number; CanWrite: number; CanPropose: number };
    result?: { ProposalID: number; Status: string };
}

export interface BackgroundPersonRow {
    UserID: number; Name: string; Surname: string; Roles: string; Why: 'coach' | 'team_manager' | 'added' | 'volunteer' | 'former'; Groups: string;
    AddedKind: BackgroundPersonKind | null; BgPersonID: number | null; Status: BackgroundStatus; Icon: 'ok' | 'warn' | 'bad';
    IssuedOn: string | null; NextCheckOn: string | null; DaysLeft: number | null; ConsentOn: string | null; RequestedOn: string | null;
    BanID: number | null; BanKind: 'pending' | 'conviction' | null;
}
export interface BackgroundCheckRow {
    BackgroundCheckID: number; ConsentOn: string | null; RequestedOn: string | null; IssuedOn: string | null; Clear: number; NextCheckOn: string | null;
    IntervalMonths: number; EnteredRole: string; EnteredByName: string; EnteredAt: string; ChangedAt: string | null; ChangedByName: string;
}
export type BanStepState = 'open' | 'done' | 'na';
export interface BanRow {
    BanID: number; UserID?: number | null; PersonName?: string; Kind: 'pending' | 'conviction'; FromDate: string; RemovedOn: string | null; RemovedGroups: number;
    ConvictionOn: string | null; RemovedBy: string | null; ContractBy: string | null; ContractStep: BanStepState | null; ContractDoneOn: string | null;
    OfficeBy: string | null; OfficeStep: BanStepState | null; OfficeDoneOn: string | null; CreatedByName: string; CreatedAt: string;
    LiftedAt: string | null; LiftedByName?: string; LiftReason: string | null; Active: number;
}
export interface BackgroundMy { Role: 'president' | 'secretary'; IsPresident: number; CanWrite: number; CanBan: number; Months: number; SecretarySees?: number }
export interface BackgroundList {
    my: BackgroundMy;
    counts: { Total: number; Valid: number; Due: number; Expired: number; Pending: number; Missing: number; Banned: number; StepsOpen: number };
    people: BackgroundPersonRow[];
    bans: BanRow[];
}
export interface BackgroundPerson {
    person: { UserID: number; Name: string; Surname: string; Roles: string; Why: string; Groups: string; AddedKind: string | null; BgPersonID: number | null } | null;
    status: { Status: BackgroundStatus; Icon: 'ok' | 'warn' | 'bad'; IssuedOn: string | null; NextCheckOn: string | null; DaysLeft: number | null; BanID: number | null; BanKind: string | null } | null;
    checks: BackgroundCheckRow[];
    bans: BanRow[];
    my: BackgroundMy;
    result?: Record<string, unknown>;
    ban?: Partial<BanRow> & { Created?: number };
    removed?: Array<{ GroupID: number; Name: string }>;
}
export interface BackgroundCheckInput { UserID?: number; ConsentOn?: string; RequestedOn?: string; IssuedOn?: string; Clear?: 0 | 1; NextCheckOn?: string }
export interface BackgroundOption { UserID: number; Name: string; Surname: string; Roles: string; Guardian: number; Helper: number; Member: number; OnList: number }
export interface BackgroundMine {
    checks: Array<{ BackgroundCheckID: number; ClubID: number; ClubName: string; ConsentOn: string | null; RequestedOn: string | null; IssuedOn: string | null; Clear: number; NextCheckOn: string | null; EnteredByName: string; EnteredAt: string }>;
    bans: Array<Omit<BanRow, 'Active' | 'RemovedGroups' | 'CreatedByName' | 'CreatedAt' | 'RemovedBy'> & { ClubID: number; ClubName: string }>;
    lists: Array<{ BgPersonID: number; ClubID: number; ClubName: string; Kind: BackgroundPersonKind; AddedAt: string }>;
    looks: Array<{ LogID: number; ClubID: number; ClubName: string; At: string; ByName: string; ByRole: string; Action: string; Context: string; App: string }>;
}

/** The step-up's header (the proof from POST /user/reauth). */
const proofHeader = (proof?: string): Record<string, string> | undefined => (proof ? { 'X-Reauth-Proof': proof } : undefined);

export const useCoachesService = () => {
    const api = useApiClient();
    const list = (clubID: number): Promise<ApiResponse<CoachesList>> => api.get<CoachesList>(`/api/v1/clubs/${clubID}/coaches`);
    const get = (clubID: number, userID: number): Promise<ApiResponse<CoachPage>> => api.get<CoachPage>(`/api/v1/clubs/${clubID}/coaches/${userID}`);
    const save = (clubID: number, userID: number, changes: CoachProfileFields): Promise<ApiResponse<CoachPage>> =>
        api.put<CoachPage>(`/api/v1/clubs/${clubID}/coaches/${userID}`, changes);
    const mine = (clubID: number): Promise<ApiResponse<CoachPage>> => api.get<CoachPage>(`/api/v1/clubs/${clubID}/coach-profile`);
    const propose = (clubID: number, changes: CoachProfileFields): Promise<ApiResponse<{ proposal: { ProposalID: number; Status: string } }>> =>
        api.post(`/api/v1/clubs/${clubID}/coach-profile/proposals`, changes);
    const decide = (proposalID: number, accept: boolean, reason = ''): Promise<ApiResponse<CoachPage>> =>
        api.post<CoachPage>(`/api/v1/coach-proposals/${proposalID}/decide`, { Accept: accept ? 1 : 0, ...(reason ? { Reason: reason } : {}) });
    const groupWarnings = (groupID: number): Promise<ApiResponse<{ my: { CanSee: number }; warnings: CoachWarning[] }>> =>
        api.get(`/api/v1/coaches/groups/${groupID}/warnings`);
    return { list, get, save, mine, propose, decide, groupWarnings };
};

export const useBackgroundService = () => {
    const api = useApiClient();
    const list = (clubID: number): Promise<ApiResponse<BackgroundList>> => api.get<BackgroundList>(`/api/v1/clubs/${clubID}/background`);
    const person = (clubID: number, userID: number): Promise<ApiResponse<BackgroundPerson>> =>
        api.get<BackgroundPerson>(`/api/v1/clubs/${clubID}/background/people/${userID}`);
    const options = (clubID: number, search = ''): Promise<ApiResponse<{ people: BackgroundOption[] }>> =>
        api.get(`/api/v1/clubs/${clubID}/background/options${search ? `?Search=${encodeURIComponent(search)}` : ''}`);
    const personAdd = (clubID: number, userID: number, kind: BackgroundPersonKind): Promise<ApiResponse<{ added: { BgPersonID: number } }>> =>
        api.post(`/api/v1/clubs/${clubID}/background/people`, { UserID: userID, Kind: kind });
    const personEnd = (bgPersonID: number): Promise<ApiResponse<{ ended: { BgPersonID: number } }>> => api.delete(`/api/v1/background/people/${bgPersonID}`);
    const checkAdd = (clubID: number, input: BackgroundCheckInput, proof?: string): Promise<ApiResponse<BackgroundPerson>> =>
        api.post<BackgroundPerson>(`/api/v1/clubs/${clubID}/background/checks`, input, proofHeader(proof));
    const checkChange = (clubID: number, checkID: number, input: BackgroundCheckInput, proof?: string): Promise<ApiResponse<BackgroundPerson>> =>
        api.put<BackgroundPerson>(`/api/v1/clubs/${clubID}/background/checks/${checkID}`, input, proofHeader(proof));
    const checkDelete = (checkID: number, proof?: string): Promise<ApiResponse<BackgroundPerson>> =>
        api.delete<BackgroundPerson>(`/api/v1/background/checks/${checkID}`, proofHeader(proof));
    const banCreate = (clubID: number, input: { UserID: number; Kind: 'pending' | 'conviction'; FromDate?: string; ConvictionOn?: string }, proof?: string): Promise<ApiResponse<BackgroundPerson>> =>
        api.post<BackgroundPerson>(`/api/v1/clubs/${clubID}/background/bans`, input, proofHeader(proof));
    const banStep = (banID: number, input: { Step: 'contract' | 'office'; State: BanStepState; DoneOn?: string }, proof?: string): Promise<ApiResponse<BackgroundPerson>> =>
        api.put<BackgroundPerson>(`/api/v1/background/bans/${banID}/step`, input, proofHeader(proof));
    const banLift = (banID: number, reason: (typeof BAN_LIFT_REASONS)[number], proof?: string): Promise<ApiResponse<BackgroundPerson>> =>
        api.post<BackgroundPerson>(`/api/v1/background/bans/${banID}/lift`, { Reason: reason }, proofHeader(proof));
    const mine = (): Promise<ApiResponse<BackgroundMine>> => api.get<BackgroundMine>(`/api/v1/background/mine`);
    return { list, person, options, personAdd, personEnd, checkAdd, checkChange, checkDelete, banCreate, banStep, banLift, mine };
};
