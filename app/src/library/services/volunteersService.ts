import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * VOLUNTEERS (api/src/modules/core/volunteers/; PLAN §4.28; task 83; Zakon o volonterstvu NN 58/07, 22/13, 84/21 and Pravilnik
 * NN 109/2021):
 *   * the member's and the parent's (the app's Moje › Volontiranje): `mine` (my clubs' open actions, the people I may sign up -- me,
 *     my own record, a child I am a full guardian of -- with their sign-ups, hours and confirmations, and the actions I LEAD),
 *     `action` (one action; its leader also gets the volunteers and their hours), `signUp`, `withdraw`, `hoursAnswer` ("Točno" /
 *     "Nije točno" with a reason), `confirmationAsk` ("Trebam potvrdu"), `consent` (the legal representative's written consent for a
 *     minor of 15-17: a new MemberConsents row, never an edit); the leader's `hoursAdd` / `hoursUpdate` / `hoursDelete` and `decide`;
 *   * the board's (the console's Volonteri): `overview`, `options`, `actionCreate` / `actionUpdate` / `actionStatus` / `actionGet`,
 *     `putOn`, `volunteerAdd` / `volunteerSave` / `volunteerGet`, the contract (`contractPdfPath`, `contractFilePath`, the upload is
 *     the console's multipart), `hoursPaper`, `costAdd` / `costLink` (Blagajna's isplatnica: a cost paid back, never a reward),
 *     `confirmationIssue` / `confirmationCreate` / `confirmationPdfPath`, the yearly report (`report`, `reportCsvPath`).
 * THE API DECIDES who may do what (the age rule, the check for work with children, the leader); a screen offers what arrived and
 * shows the API's code. No type here carries a phone, an e-mail, an OIB or an address. Days are 'YYYY-MM-DD', times 'HH:MM'.
 */
export type VolunteerService = 'administrative' | 'intellectual' | 'social' | 'physical' | 'other';
export type VolunteerRegion = '' | 'eu' | 'europe' | 'africa' | 'asia' | 'other';
export type VolunteerActionStatus = 'open' | 'closed' | 'cancelled';
export type VolunteerSignupStatus = 'signed' | 'accepted' | 'declined' | 'withdrawn' | 'removed' | 'cancelled';
export type VolunteerHoursStatus = 'entered' | 'confirmed' | 'disputed';
export type VolunteerConfirmationStatus = 'asked' | 'issued';
export type VolunteerKind = 'member' | 'adult' | 'outside';
export type VolunteerCostKind = 'travel' | 'lodging' | 'food' | 'training' | 'other';
/** why a written contract is needed (Zakon o volonterstvu čl. 26(3)); the API's order */
export type VolunteerContractReason = 'long' | 'children' | 'abroad' | 'risk' | 'foreign' | 'asked';

export const VOLUNTEER_SERVICES: readonly VolunteerService[] = ['administrative', 'intellectual', 'social', 'physical', 'other'];
export const VOLUNTEER_REGIONS: readonly Exclude<VolunteerRegion, ''>[] = ['eu', 'europe', 'africa', 'asia', 'other'];
export const VOLUNTEER_COST_KINDS: readonly VolunteerCostKind[] = ['travel', 'lodging', 'food', 'training', 'other'];
/** the API's limits (dto/volunteers.dto.ts, volunteerRules.ts) */
export const VOLUNTEER_LIMITS = { titleMin: 3, titleMax: 120, textMax: 1000, placeMax: 200, reasonMax: 300, reasonMin: 3, contractBytes: 10 * 1024 * 1024 } as const;

/** the facts every action carries */
export interface VolunteerActionFacts {
    ActionID: number;
    ClubID: number;
    ClubName: string;
    Title: string;
    What: string;
    Expected: string;
    Place: string;
    StartsOn: string;
    StartTime: string | null;
    EndsOn: string;
    EndTime: string | null;
    Needed: number;
    Accepted: number;
    LeaderName: string;
    LongTerm: number;
    WithChildren: number;
    Abroad: number;
    AbroadRegion: VolunteerRegion;
    MinorsAccompanied: number;
    HigherRisk: number;
    Educational: number;
    Service: VolunteerService;
    Status: VolunteerActionStatus;
    /** 1 = I lead it */
    Leader: number;
    CancelReason?: string;
}

/** a person I may sign up: me (MemberID 0 = as an account the club knows), my own record, a child of mine */
export interface VolunteerPerson {
    ClubID: number;
    ClubName: string;
    ClubStatus: string;
    MemberID: number;
    Level: 'own' | 'full';
    VolunteerID: number;
    Name: string;
    Surname: string;
    BirthKnown: number;
    Age: number | null;
    /** a minor's: the legal representative's written consent (the app's, or the board's note of a signed paper) */
    Consent: number;
    ForeignCitizen: number;
    /** the consent's text, for a minor whose full guardian I am */
    consent: { Purpose: string; Version: string; Title: string; Body: string } | null;
}

export interface VolunteerMySignup {
    SignupID: number;
    ActionID: number;
    VolunteerID: number;
    Status: VolunteerSignupStatus;
    DecideNote: string;
    ClubID: number;
    Title: string;
    StartsOn: string;
    EndsOn: string;
    ActionStatus: VolunteerActionStatus;
    Reasons: VolunteerContractReason[];
    ContractSigned: string | null;
    Minutes: number;
}

export interface VolunteerMyHours {
    HoursID: number;
    VolunteerID: number;
    ActionID: number;
    Title: string;
    Day: string;
    FromTime: string;
    ToTime: string;
    Minutes: number;
    Status: VolunteerHoursStatus;
    ConfirmedHow: string;
    DisputeReason: string;
    EnteredByName: string;
    Level: 'own' | 'full';
}

export interface VolunteerMyConfirmation {
    ConfirmationID: number;
    VolunteerID: number;
    Status: VolunteerConfirmationStatus;
    FromDay: string | null;
    ToDay: string | null;
    Minutes: number;
    AskedOn: string | null;
    IssuedOn: string | null;
}

export interface VolunteerLeading {
    ActionID: number;
    ClubID: number;
    ClubName: string;
    Title: string;
    StartsOn: string;
    EndsOn: string;
    Status: VolunteerActionStatus;
    Accepted: number;
    HoursOpen: number;
}

export interface VolunteeringMine {
    people: VolunteerPerson[];
    actions: VolunteerActionFacts[];
    signups: VolunteerMySignup[];
    hours: VolunteerMyHours[];
    confirmations: VolunteerMyConfirmation[];
    leading: VolunteerLeading[];
    /** 1 = the consent's text is a draft for the lawyer */
    Draft: number;
    /** the consent's answer: how many rows were added */
    Written?: number;
}

export interface VolunteerActionPerson {
    MemberID: number;
    Level: 'own' | 'full';
    VolunteerID: number;
    Name: string;
    Surname: string;
    BirthKnown: number;
    Age: number | null;
    Consent: number;
    ForeignCitizen: number;
    SignupID: number;
    Status: '' | VolunteerSignupStatus;
    DecideNote: string;
    ContractSigned: string | null;
    WantsContract: number;
    Minutes: number;
}

/** the leader's: the volunteers on the action, names only */
export interface VolunteerLedRow {
    SignupID: number;
    VolunteerID: number;
    Status: VolunteerSignupStatus;
    Name: string;
    Surname: string;
    Under15: number;
    Minutes: number;
}

export interface VolunteerLedHours {
    HoursID: number;
    SignupID: number;
    VolunteerID: number;
    Day: string;
    FromTime: string;
    ToTime: string;
    Minutes: number;
    Status: VolunteerHoursStatus;
    ConfirmedHow: string;
    DisputeReason: string;
}

export interface VolunteerActionMine {
    action: VolunteerActionFacts | null;
    people: VolunteerActionPerson[];
    volunteers: VolunteerLedRow[];
    hours: VolunteerLedHours[];
}

export interface VolunteerSignUpInput {
    MemberID: number;
    BirthDate?: string;
    Sex?: '' | 'm' | 'f';
    ForeignCitizen?: 0 | 1;
    WantsContract?: 0 | 1;
}

export interface VolunteerHoursInput {
    Day: string;
    FromTime: string;
    ToTime: string;
}

// ---------------------------------------------------------------------------------------------------------------- the board's
export interface VolunteerBoardMy {
    Board: number;
    Money: number;
    Year?: number;
    Leader?: number;
    Today: string;
}

export interface VolunteerBoardAction {
    ActionID: number;
    Title: string;
    Place: string;
    StartsOn: string;
    StartTime: string | null;
    EndsOn: string;
    EndTime: string | null;
    Needed: number;
    LeaderUserID: number | null;
    LeaderName: string;
    LongTerm: number;
    WithChildren: number;
    Abroad: number;
    AbroadRegion: VolunteerRegion;
    HigherRisk: number;
    Educational: number;
    Service: VolunteerService;
    Status: VolunteerActionStatus;
    Ended: number;
    Signed: number;
    Accepted: number;
    ContractsMissing: number;
}

export interface VolunteerBoardRow {
    VolunteerID: number;
    Kind: VolunteerKind;
    MemberID: number | null;
    Name: string;
    Surname: string;
    Age: number | null;
    Sex: '' | 'm' | 'f' | null;
    ForeignCitizen: number | null;
    HasAccount: number;
    Actions: number;
    MinutesYear: number;
    MinutesWaiting: number;
}

export interface VolunteerRequestRow {
    ConfirmationID: number;
    VolunteerID: number;
    Name: string;
    Surname: string;
    FromDay: string | null;
    ToDay: string | null;
    AskedByName: string;
    AskedAt: string;
}

export interface VolunteersOverview {
    my: VolunteerBoardMy;
    actions: VolunteerBoardAction[];
    volunteers: VolunteerBoardRow[];
    requests: VolunteerRequestRow[];
}

export interface VolunteerOptions {
    people: { UserID: number; Name: string; Surname: string; Roles: string; Guardian: number; Helper: number; Member: number; VolunteerID: number }[];
    members: { MemberID: number; Name: string; Surname: string; MemberNo: number; Age: number | null; VolunteerID: number }[];
}

export interface VolunteerActionInput {
    Title: string;
    What?: string;
    Expected?: string;
    Place?: string;
    StartsOn: string;
    StartTime?: string;
    EndsOn: string;
    EndTime?: string;
    Needed?: number;
    LeaderUserID?: number;
    LongTerm?: 0 | 1;
    WithChildren?: 0 | 1;
    Abroad?: 0 | 1;
    AbroadRegion?: VolunteerRegion;
    MinorsAccompanied?: 0 | 1;
    HigherRisk?: 0 | 1;
    Educational?: 0 | 1;
    EduBasis?: string;
    Service?: VolunteerService;
}

export interface VolunteerBoardSignup {
    SignupID: number;
    VolunteerID: number;
    Kind: VolunteerKind;
    Name: string;
    Surname: string;
    Status: VolunteerSignupStatus;
    Reasons: VolunteerContractReason[];
    ContractSigned: string | null;
    ContractName: string | null;
    WantsContract: number;
    SignedByName: string;
    SignedAt: string | null;
    DecidedByName: string;
    DecidedAt: string | null;
    DecideNote: string;
    Age: number | null;
    /** VolunteerAgeCheck's code on this action (0 = the age rule allows it) */
    AgeCode: number | null;
    /** work with children: a clear, current criminal-record check (1), or not needed / missing */
    ChildWorkOk: number | null;
    HasAccount: number;
    MinutesConfirmed: number;
    MinutesWaiting: number;
}

export interface VolunteerBoardHours {
    HoursID: number;
    SignupID: number;
    VolunteerID?: number;
    ActionID?: number;
    Title?: string;
    Day: string;
    From: string;
    To: string;
    Minutes: number;
    Status: VolunteerHoursStatus;
    ConfirmedHow: string;
    DisputeReason: string;
    EnteredByName: string;
    ConfirmedByName: string;
    ConfirmedAt?: string | null;
}

export interface VolunteerBoardCost {
    CostID: number;
    VolunteerID?: number;
    ActionID?: number | null;
    Kind: VolunteerCostKind;
    EntryID: number;
    Day: string;
    AmountCents: number;
    DocumentNo: string;
    CashDocKind?: string | null;
    CashDocYear?: number | null;
    CashDocNo?: number | null;
    Stornoed: number;
    AddedByName?: string;
}

export interface VolunteerActionDetail {
    my: VolunteerBoardMy;
    action: (VolunteerActionFacts & { EduBasis: string; LeaderUserID: number | null; CreatedByName: string; CreatedAt: string; Ended: number }) | null;
    signups: VolunteerBoardSignup[];
    hours: VolunteerBoardHours[];
    costs: VolunteerBoardCost[];
}

export interface VolunteerDetail {
    my: VolunteerBoardMy;
    volunteer: {
        VolunteerID: number; ClubID: number; Kind: VolunteerKind; MemberID: number | null; MemberNo: number | null; Name: string; Surname: string;
        BirthDate: string | null; BirthFromRecord: number | null; Age: number | null; Sex: '' | 'm' | 'f' | null; ForeignCitizen: number | null;
        PaperConsentOn: string | null; PaperConsentByName: string | null; AppConsent: number | null; HasAccount: number; AddedByName: string; AddedAt: string;
    } | null;
    signups: {
        SignupID: number; ActionID: number; Title: string; StartsOn: string; EndsOn: string; ActionStatus: VolunteerActionStatus; LongTerm: number;
        WithChildren: number; Status: VolunteerSignupStatus; Reasons: VolunteerContractReason[]; ContractSigned: string | null; ContractName: string | null;
        AgeCode: number | null; ChildWorkOk: number | null; MinutesConfirmed: number;
    }[];
    hours: VolunteerBoardHours[];
    weeks: { Monday: string; Minutes: number }[];
    costs: VolunteerBoardCost[];
    unlinked: { EntryID: number; Day: string; AmountCents: number; Description: string; DocumentNo: string; AccountID: number }[];
    confirmations: {
        ConfirmationID: number; Status: VolunteerConfirmationStatus; FromDay: string | null; ToDay: string | null; Minutes: number;
        AskedByName: string | null; AskedAt: string | null; IssuedByName: string | null; IssuedAt: string | null;
    }[];
}

export interface VolunteerAddInput {
    MemberID?: number;
    UserID?: number;
    Name?: string;
    Surname?: string;
    BirthDate?: string;
    Sex?: '' | 'm' | 'f';
    ForeignCitizen?: 0 | 1;
}

export interface VolunteerSaveInput {
    Name?: string;
    Surname?: string;
    BirthDate?: string;
    Sex?: '' | 'm' | 'f';
    ForeignCitizen?: 0 | 1;
    /** the day the legal representative signed the consent on paper (the board's note) */
    PaperConsentOn?: string;
    ClearPaper?: 0 | 1;
}

export interface VolunteerCostInput {
    Kind: VolunteerCostKind;
    AmountCents: number;
    Day: string;
    DocumentNo: string;
    ActionID?: number;
    Description?: string;
}

export interface VolunteerReportLine {
    Key: string;
    Label: string;
    Value: string;
}

export interface VolunteerReport {
    club: {
        LegalName: string; ShortName: string; Oib: string; Address: string; PostalCode: string; City: string; ContactEmail: string; ContactPhone: string;
        Website: string; LegalForm: string; Year: number; DueOn: string; PresidentName: string; SecretaryName: string; ObligationStatus: string | null;
        ObligationID: number | null;
    };
    numbers: Record<string, unknown>;
    lines: VolunteerReportLine[];
    people: unknown[];
    /** hours entered and not yet confirmed in the year (they are not counted) */
    pending: { Entries?: number; Minutes?: number; People?: number; Disputed?: number };
    /** Blagajna's `volunteer` expenses of the year no volunteer is named on */
    unlinked: { Entries?: number; Cents?: number };
}

export const volunteerContractPdfPath = (signupID: number): string => `/api/v1/volunteer-signups/${signupID}/contract/pdf`;
export const volunteerContractFilePath = (signupID: number): string => `/api/v1/volunteer-signups/${signupID}/contract/file`;
export const volunteerContractUploadPath = (signupID: number): string => `/api/v1/volunteer-signups/${signupID}/contract`;
export const volunteerConfirmationPdfPath = (confirmationID: number): string => `/api/v1/volunteer-confirmations/${confirmationID}/pdf`;
export const volunteerReportCsvPath = (clubID: number, year: number, lang: 'hr' | 'en'): string =>
    `/api/v1/clubs/${clubID}/volunteers/report/csv?Year=${year}&Lang=${lang}`;

type HoursAnswer = { hours: { HoursID: number; ActionID?: number; ClubID?: number; Status?: VolunteerHoursStatus }; week?: { Minutes: number } };

export const useVolunteersService = () => {
    const api = useApiClient();

    // The member's and the parent's (Moje › Volontiranje)
    const mine = (lang: 'hr' | 'en'): Promise<ApiResponse<VolunteeringMine>> => api.get<VolunteeringMine>(`/api/v1/volunteering/mine?Lang=${lang}`);
    const action = (actionID: number): Promise<ApiResponse<VolunteerActionMine>> => api.get<VolunteerActionMine>(`/api/v1/volunteering/actions/${actionID}`);
    const signUp = (actionID: number, input: VolunteerSignUpInput): Promise<ApiResponse<{ signup: { SignupID: number; VolunteerID: number; Status: VolunteerSignupStatus; ClubID: number } }>> =>
        api.post(`/api/v1/volunteering/actions/${actionID}/sign-up`, input);
    const withdraw = (signupID: number): Promise<ApiResponse<{ signup: { SignupID: number; Status: VolunteerSignupStatus; ClubID: number } }>> =>
        api.post(`/api/v1/volunteering/signups/${signupID}/withdraw`, {});
    const hoursAnswer = (hoursID: number, answer: 'confirm' | 'dispute', reason = ''): Promise<ApiResponse<{ hours: { HoursID: number; Status: VolunteerHoursStatus } }>> =>
        api.post(`/api/v1/volunteering/hours/${hoursID}`, { Answer: answer, Reason: reason });
    const confirmationAsk = (volunteerID: number, fromDay?: string, toDay?: string): Promise<ApiResponse<{ confirmation: { ConfirmationID: number } }>> =>
        api.post(`/api/v1/volunteering/volunteers/${volunteerID}/confirmation`, { ...(fromDay ? { FromDay: fromDay } : {}), ...(toDay ? { ToDay: toDay } : {}) });
    const consent = (memberID: number, given: boolean, lang: 'hr' | 'en', appName = 'naterenu'): Promise<ApiResponse<VolunteeringMine>> =>
        api.put(`/api/v1/volunteering/consent/${memberID}?Lang=${lang}`, { Given: given ? 1 : 0, AppName: appName, Locale: lang });

    // The leader's (in the app) and the board's
    const decide = (signupID: number, decision: 'accept' | 'decline' | 'remove', note = ''): Promise<ApiResponse<{ signup: { SignupID: number; Status: VolunteerSignupStatus; ActionID: number; ClubID: number } }>> =>
        api.post(`/api/v1/volunteer-signups/${signupID}/decide`, { Decision: decision, Note: note });
    const hoursAdd = (signupID: number, input: VolunteerHoursInput): Promise<ApiResponse<HoursAnswer>> => api.post(`/api/v1/volunteer-signups/${signupID}/hours`, input);
    const hoursUpdate = (hoursID: number, input: VolunteerHoursInput): Promise<ApiResponse<HoursAnswer>> => api.put(`/api/v1/volunteer-hours/${hoursID}`, input);
    const hoursDelete = (hoursID: number): Promise<ApiResponse<{ hours: { HoursID: number; ActionID: number; ClubID: number } }>> => api.delete(`/api/v1/volunteer-hours/${hoursID}`);

    // The board's (the console's Volonteri)
    const overview = (clubID: number, year?: number): Promise<ApiResponse<VolunteersOverview>> =>
        api.get<VolunteersOverview>(`/api/v1/clubs/${clubID}/volunteers${year ? `?Year=${year}` : ''}`);
    const options = (clubID: number, search = ''): Promise<ApiResponse<VolunteerOptions>> =>
        api.get<VolunteerOptions>(`/api/v1/clubs/${clubID}/volunteers/options${search.trim().length >= 2 ? `?Search=${encodeURIComponent(search.trim())}` : ''}`);
    const report = (clubID: number, year: number, lang: 'hr' | 'en'): Promise<ApiResponse<VolunteerReport>> =>
        api.get<VolunteerReport>(`/api/v1/clubs/${clubID}/volunteers/report?Year=${year}&Lang=${lang}`);
    const actionCreate = (clubID: number, input: VolunteerActionInput): Promise<ApiResponse<{ action: { ActionID: number; ClubID: number } }>> =>
        api.post(`/api/v1/clubs/${clubID}/volunteers/actions`, input);
    const actionUpdate = (clubID: number, actionID: number, input: VolunteerActionInput): Promise<ApiResponse<{ action: { ActionID: number; ClubID: number } }>> =>
        api.put(`/api/v1/clubs/${clubID}/volunteer-actions/${actionID}`, input);
    const actionStatus = (actionID: number, status: VolunteerActionStatus, reason = ''): Promise<ApiResponse<{ action: { ActionID: number; ClubID: number; Status: VolunteerActionStatus } }>> =>
        api.post(`/api/v1/volunteer-actions/${actionID}/status`, { Status: status, Reason: reason });
    const actionGet = (actionID: number): Promise<ApiResponse<VolunteerActionDetail>> => api.get<VolunteerActionDetail>(`/api/v1/volunteer-actions/${actionID}`);
    const putOn = (actionID: number, volunteerID: number): Promise<ApiResponse<{ signup: { SignupID: number; Status: VolunteerSignupStatus; ActionID: number; ClubID: number } }>> =>
        api.post(`/api/v1/volunteer-actions/${actionID}/volunteers`, { VolunteerID: volunteerID });
    const volunteerAdd = (clubID: number, input: VolunteerAddInput): Promise<ApiResponse<{ volunteer: { VolunteerID: number; ClubID: number } }>> =>
        api.post(`/api/v1/clubs/${clubID}/volunteers`, input);
    const volunteerSave = (volunteerID: number, input: VolunteerSaveInput): Promise<ApiResponse<{ volunteer: { VolunteerID: number; ClubID: number } }>> =>
        api.put(`/api/v1/volunteers/${volunteerID}`, input);
    const volunteerGet = (volunteerID: number): Promise<ApiResponse<VolunteerDetail>> => api.get<VolunteerDetail>(`/api/v1/volunteers/${volunteerID}`);
    const hoursPaper = (hoursID: number): Promise<ApiResponse<{ hours: { HoursID: number; Status: VolunteerHoursStatus } }>> =>
        api.post(`/api/v1/volunteer-hours/${hoursID}/paper`, {});
    const costAdd = (volunteerID: number, input: VolunteerCostInput): Promise<ApiResponse<{ cost: { CostID: number; EntryID: number; ClubID: number; CashDocKind: string; CashDocYear: number; CashDocNo: number; EntryDate: string } }>> =>
        api.post(`/api/v1/volunteers/${volunteerID}/costs`, input);
    const costLink = (volunteerID: number, entryID: number, kind: VolunteerCostKind, actionID?: number, documentNo?: string): Promise<ApiResponse<{ cost: { CostID: number; EntryID: number; ClubID: number } }>> =>
        api.post(`/api/v1/volunteers/${volunteerID}/costs/link`, { EntryID: entryID, Kind: kind, ...(actionID ? { ActionID: actionID } : {}), ...(documentNo ? { DocumentNo: documentNo } : {}) });
    const confirmationCreate = (volunteerID: number, fromDay?: string, toDay?: string, training = ''): Promise<ApiResponse<{ confirmation: { ConfirmationID: number; Minutes: number; ClubID: number; VolunteerID: number } }>> =>
        api.post(`/api/v1/volunteers/${volunteerID}/confirmations`, { ...(fromDay ? { FromDay: fromDay } : {}), ...(toDay ? { ToDay: toDay } : {}), Training: training });
    const confirmationIssue = (confirmationID: number, training = ''): Promise<ApiResponse<{ confirmation: { ConfirmationID: number; Minutes: number; ClubID: number; VolunteerID: number } }>> =>
        api.post(`/api/v1/volunteer-confirmations/${confirmationID}/issue`, { Training: training });

    return {
        mine, action, signUp, withdraw, hoursAnswer, confirmationAsk, consent,
        decide, hoursAdd, hoursUpdate, hoursDelete,
        overview, options, report, actionCreate, actionUpdate, actionStatus, actionGet, putOn, volunteerAdd, volunteerSave, volunteerGet,
        hoursPaper, costAdd, costLink, confirmationCreate, confirmationIssue,
    };
};
