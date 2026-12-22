import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { AnyPurpose, ConsentPurpose } from '../legal/consentPurposes';
import type { ClubStatus } from './clubsService';

/**
 * THE SIGN-UP FORM AND ITS REQUESTS (api/src/modules/core/members/signup.controller.ts; PLAN §3.3, §2.6; task 11):
 *   * with NO account: the club's public page (the site's /k/<slug>) and the club's form (the app's /k/<slug>/upis);
 *   * the sender's side: send the form, my requests and their status, answer the club's question, withdraw;
 *   * the club's side (the president and the secretary): the form and its questions, the requests, the decision.
 * Pure fetch: the app (and its web build), the console and the site use it. THE API DECIDES EVERYTHING: who may send
 * (a guardian, never a helper), which group fits, what must be signed. The consent texts and their versions come
 * FROM THE API with the form; nothing here sends a version.
 */

export type QuestionKind = 'text' | 'choice' | 'yesno';
export const QUESTION_KINDS: readonly QuestionKind[] = ['text', 'choice', 'yesno'];
export const MAX_QUESTIONS = 20;
export const MAX_OPTIONS = 20;
/** The other guardians typed on the form (the sender is the first contact by themself). */
export const MAX_SIGNUP_CONTACTS = 3;
export const SIGNUP_CONTACT_RELATIONS = ['mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other'] as const;
export type SignupContactRelation = (typeof SIGNUP_CONTACT_RELATIONS)[number];

export interface SignupQuestion { QuestionID: number; Kind: QuestionKind; Label: string; Options: string[]; Required: number; Ord?: number }
export interface SignupGroup { GroupID: number; Name: string; Sport: string; BornFrom: string | null; BornTo: string | null; TakesNewMembers?: number }
/** One text to read and sign: the notice, the club's rules (Body empty: the text is the club's), an optional purpose. */
export interface ConsentText { Purpose: AnyPurpose; Version: string; Title: string; Body: string[]; Required: 0 | 1 }

// ---- with no account -------------------------------------------------------------------------------------------------

/** GET /public/clubs/:slug -- only what the club switched on. Never a person. */
export interface ClubPublicPage {
    club: {
        ShortName: string; LegalName: string; City: string; Slug: string; HasLogo: number; FormOpen: number;
        ShowSports: number; ShowGroups: number; ShowContact: number;
        ContactEmail: string; ContactPhone: string; Website: string; Address: string; PostalCode: string;
    };
    /** Task 69: Sport the Croatian name, NameEn the English one (Ostalo's typed name in both), Kind the sport's kind. */
    sports: Array<{ Sport: string; NameEn?: string; Kind?: string }>;
    groups: Array<{ Name: string; Sport: string; BornFrom: string | null; BornTo: string | null }>;
}
/** GET /public/clubs/:slug/signup-form -- readable signed out. */
export interface SignupFormPublic {
    club: { ShortName: string; LegalName: string; City: string; Slug: string };
    form: { IntroText: string; RulesText: string; HasRulesFile: number; RulesFileName: string; RulesVersion: string };
    questions: SignupQuestion[];
    groups: SignupGroup[];
    consents: ConsentText[];
    /** 1 while the consent texts are drafts ("Nacrt"). */
    Draft: number;
}
/** The two files anybody may fetch (an <img src> and a link work: no token is needed). */
export const clubPublicLogoPath = (slug: string): string => `/api/v1/public/clubs/${slug}/logo`;
export const clubPublicRulesPath = (slug: string): string => `/api/v1/public/clubs/${slug}/rules`;

// ---- the sender's side -------------------------------------------------------------------------------------------------

export type SignupWho = 'child' | 'self';
export type SignupRelation = 'mother' | 'father' | 'legal_guardian';
export interface SignupContactInput { Name: string; Relation: SignupContactRelation; Email?: string; Phone?: string }
export interface SignupRequestInput {
    Who: SignupWho;
    /** child: a child I am already a guardian of (then no name or date is sent). */
    PersonID?: number;
    Relation?: SignupRelation;
    Name?: string;
    Surname?: string;
    /** 'YYYY-MM-DD' */
    BirthDate?: string;
    Sex?: '' | 'm' | 'f';
    Oib?: string;
    Address?: string;
    PostalCode?: string;
    City?: string;
    /** 0 or absent = the club decides. */
    GroupID?: number;
    Phone?: string;
    Contacts?: SignupContactInput[];
    Answers?: Array<{ QuestionID: number; Value: string }>;
    /** The notice and the rules must both be 1; a purpose that is absent is a "no". */
    Consents: { Notice: 0 | 1; Rules: 0 | 1; Purposes: Partial<Record<ConsentPurpose, 0 | 1>> };
    Note?: string;
    AppName?: string;
    Locale?: string;
}
export type SignupStatus = 'open' | 'approved' | 'refused' | 'withdrawn';
export const SIGNUP_STATUSES: readonly SignupStatus[] = ['open', 'approved', 'refused', 'withdrawn'];
export interface MySignupRequest {
    RequestID: number; ClubID: number; ClubName: string; Slug: string; Who: SignupWho; Name: string; Surname: string; BirthDate: string | null;
    GroupName: string; Status: SignupStatus; Question: string; QuestionAt: string | null; Answer: string; AnswerAt: string | null;
    DecideReason: string; CreatedAt: string; DecidedAt: string | null; MemberID: number | null;
}

// ---- the club's side ---------------------------------------------------------------------------------------------------

export interface ClubSignupForm {
    club: { ClubID: number; ShortName: string; Slug: string; Status: ClubStatus; PublicPage: number; HasLogo: number };
    form: {
        Open: number; IntroText: string; Purposes: ConsentPurpose[]; RulesText: string; HasRulesFile: number; RulesFileName: string; RulesVersion: string;
        PageLogo: number; PageSports: number; PageGroups: number; PageContact: number; Saved: number;
    };
    questions: SignupQuestion[];
    groups: SignupGroup[];
    summary: { OpenRequests: number };
    /** The addresses to hand out: the form (the app's web build) and the public page (the site). */
    links: { Form: string; Page: string };
    /** Every text we have (the notice, the rules' line, the six purposes), so the board reads what a switch asks. */
    texts: ConsentText[];
    Draft: number;
}
export interface SignupFormInput {
    Open: 0 | 1;
    IntroText?: string;
    Purposes: ConsentPurpose[];
    /** Absent = keep. */
    RulesText?: string;
    PublicPage?: 0 | 1;
    PageLogo?: 0 | 1;
    PageSports?: 0 | 1;
    PageGroups?: 0 | 1;
    PageContact?: 0 | 1;
    /** The whole list, in order; absent = keep. QuestionID 0 or absent = new. */
    Questions?: Array<{ QuestionID?: number; Kind: QuestionKind; Label: string; Options?: string[]; Required?: 0 | 1 }>;
    /** Exactly these groups take new members; absent = keep. */
    OpenGroupIDs?: number[];
}
export interface ClubSignupRequestRow {
    RequestID: number; Who: SignupWho; Name: string; Surname: string; BirthDate: string | null; GroupID: number | null; GroupName: string; ByName: string;
    Status: SignupStatus; HasOib: number; HasQuestion: number; HasAnswer: number; CreatedAt: string; DecidedAt: string | null; DecidedByName: string;
    DecideReason: string; MemberID: number | null;
}
export interface ClubSignupRequests { requests: ClubSignupRequestRow[]; summary: { Open: number } }
export interface ClubSignupRequest {
    request: {
        RequestID: number; ClubID: number; Who: SignupWho; Relation: string; Name: string; Surname: string; BirthDate: string | null; Sex: string;
        /** Opened for the president and the secretary only. */
        Oib: string | null;
        Address: string; PostalCode: string; City: string; GroupID: number | null; GroupName: string; ByName: string; ByEmail: string; Phone: string;
        Contacts: Array<{ Name: string; Relation: string; Email: string; Phone: string }>;
        Answers: Array<{ QuestionID: number; Label: string; Kind: QuestionKind; Value: string }>;
        Consents: Array<{ Purpose: AnyPurpose; Given: number; Version: string }>;
        Note: string; Status: SignupStatus; Question: string; QuestionAt: string | null; QuestionByName: string; Answer: string; AnswerAt: string | null;
        DecidedByName: string; DecideReason: string; DecidedAt: string | null; MemberID: number | null; CreatedAt: string;
        /** 1 = the sender already has this child in the app (it is matched, not made again). */
        KnownPerson: number;
        /** A member of the club with the same OIB (the approval is refused), and how many share the name and the date of birth. */
        SameOibMemberID: number | null; SameNameMembers: number;
    };
    groups: SignupGroup[];
}
export type SignupAction = 'approve' | 'refuse' | 'question';
export interface SignupDecision { RequestID: number; ClubID: number; Action: SignupAction; Status: SignupStatus; MemberID: number | null; MemberNo: number | null; PersonID: number | null }

/** The rules' PDF for the board (with the session's token: each front end fetches it itself). */
export const signupRulesFilePath = (clubID: number): string => `/api/v1/clubs/${clubID}/signup-form/rules-file`;

/**
 * THE AGE FILTER, as the API applies it (signupRules.ts groupFitsBirth; SignupRequestCreate): a group fits a date of
 * birth when BornFrom <= birth <= BornTo; a missing limit is open. No date typed yet = every group is offered.
 */
export function groupFitsBirth(g: { BornFrom: string | null; BornTo: string | null }, birth: string | null | undefined): boolean {
    const day = (v: string | null | undefined): string | null => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
    const b = day(birth);
    if (!b) return true;
    const from = day(g.BornFrom); const to = day(g.BornTo);
    return (!from || b >= from) && (!to || b <= to);
}
export const groupsForBirth = <T extends { BornFrom: string | null; BornTo: string | null }>(groups: readonly T[], birth: string | null | undefined): T[] =>
    groups.filter((g) => groupFitsBirth(g, birth));

const query = (o: Record<string, string | number | undefined | null>): string => {
    const parts = Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
    return parts.length ? `?${parts.join('&')}` : '';
};

export const useSignupService = () => {
    const api = useApiClient();

    // ---- with no account
    /** The club's public page; a page that is off, a club that is not active and an unknown slug are one 404 (117561). */
    const publicPage = (slug: string): Promise<ApiResponse<ClubPublicPage>> => api.get<ClubPublicPage>(`/api/v1/public/clubs/${encodeURIComponent(slug)}`);
    /** The club's form with the consent texts in `lang`; 117562 = the club takes no sign-ups through the form now. */
    const publicForm = (slug: string, lang: 'hr' | 'en'): Promise<ApiResponse<SignupFormPublic>> =>
        api.get<SignupFormPublic>(`/api/v1/public/clubs/${encodeURIComponent(slug)}/signup-form${query({ Lang: lang })}`);

    // ---- the sender's side
    const send = (slug: string, input: SignupRequestInput): Promise<ApiResponse<{ RequestID: number; ClubID: number; Status: SignupStatus }>> =>
        api.post(`/api/v1/signup/${encodeURIComponent(slug)}/requests`, input);
    const mine = (): Promise<ApiResponse<{ requests: MySignupRequest[] }>> => api.get('/api/v1/signup/requests');
    const withdraw = (requestID: number): Promise<ApiResponse<{ RequestID: number; ClubID: number; Status: SignupStatus }>> =>
        api.post(`/api/v1/signup/requests/${requestID}/withdraw`, {});
    const answer = (requestID: number, text: string): Promise<ApiResponse<{ RequestID: number; ClubID: number }>> =>
        api.post(`/api/v1/signup/requests/${requestID}/answer`, { Answer: text });

    // ---- the club's side (the president and the secretary)
    const formGet = (clubID: number, lang: 'hr' | 'en'): Promise<ApiResponse<ClubSignupForm>> => api.get<ClubSignupForm>(`/api/v1/clubs/${clubID}/signup-form${query({ Lang: lang })}`);
    const formSave = (clubID: number, input: SignupFormInput): Promise<ApiResponse<{ ClubID: number; Open: number; RulesVersion: string }>> =>
        api.put(`/api/v1/clubs/${clubID}/signup-form`, input);
    const rulesFileRemove = (clubID: number): Promise<ApiResponse<{ ClubID: number; HasRulesFile: number; RulesVersion: string }>> =>
        api.delete(signupRulesFilePath(clubID));
    const requestsList = (clubID: number, status: SignupStatus | 'all' = 'open'): Promise<ApiResponse<ClubSignupRequests>> =>
        api.get<ClubSignupRequests>(`/api/v1/clubs/${clubID}/signup-requests${query({ Status: status })}`);
    const requestGet = (requestID: number): Promise<ApiResponse<ClubSignupRequest>> => api.get<ClubSignupRequest>(`/api/v1/signup-requests/${requestID}`);
    /** approve (into `groupID`; absent = the group the request wanted), refuse (with the reason) or question (the question). */
    const decide = (requestID: number, action: SignupAction, opts: { groupID?: number; text?: string } = {}): Promise<ApiResponse<SignupDecision>> =>
        api.post<SignupDecision>(`/api/v1/signup-requests/${requestID}/decide`, { Action: action, GroupID: opts.groupID || undefined, Text: opts.text || undefined });

    return { publicPage, publicForm, send, mine, withdraw, answer, formGet, formSave, rulesFileRemove, requestsList, requestGet, decide };
};
