import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { AnyPurpose } from '../legal/consentPurposes';
import type { ConsentText } from './signupService';

/**
 * CONSENTS (privole; api/src/modules/core/members/consents.controller.ts; PLAN §3.3 step 3; task 11): one per purpose
 * and per member, signed by a guardian (or the member of full age), APPEND-ONLY: every switch adds a row.
 *   * ☰ -> Privole: each member I may read consents of, each purpose with its state and date, the texts, the history;
 *   * the club's side (the president and the secretary): the overview per group, a member's rows, the export.
 * THE API DECIDES who may sign (a guardian of a minor, the member of full age; never a helper) and stamps the text's
 * version and the device; a screen sends a purpose and yes or no.
 */

export type ConsentStateName = 'given' | 'refused' | 'none';
export interface ConsentState {
    Purpose: AnyPurpose;
    State: ConsentStateName;
    Required: 0 | 1;
    /** The newest row was signed under an older text than the one published now: ask again. */
    Outdated: 0 | 1;
    Version: string;
    SignedAt: string | null;
    SignedByName: string;
}
export interface ConsentMember {
    MemberID: number; ClubID: number; ClubName: string; Name: string; Surname: string;
    /** own = the member themself | full = I am a guardian. A child I only help with is not here. */
    Level: 'own' | 'full';
    /** 1 = I may switch: a guardian of a minor, or the member of full age. */
    CanSign: number;
    /** minor = an own account under 18: the guardian signs | adult = of full age: the member signs. */
    WhyNot: '' | 'minor' | 'adult';
    HasRules?: number;
}
/** GET /members/consents: everybody at once, with what is missing (the first run after a claim asks for those). */
export interface MyConsents {
    members: Array<ConsentMember & { States: ConsentState[]; Missing: AnyPurpose[] }>;
    Draft: number;
}
export interface ConsentHistoryRow {
    ConsentID: number; Purpose: AnyPurpose; Given: number; TextVersion: string; SignedAt: string; SignedByName: string; SignedAs: 'guardian' | 'self';
    Source: 'signup' | 'app';
}
/** GET /members/mine/:id/consents: one member with the texts to read and every row there ever was. */
export interface MemberConsents {
    member: ConsentMember;
    states: ConsentState[];
    missing: AnyPurpose[];
    texts: ConsentText[];
    /** The club's rules. The PDF: the public address while the club's form is open (`FormOpen`), else `memberRulesFilePath` with the token. */
    rules: { RulesText: string; HasRulesFile: number; RulesFileName: string; RulesVersion: string; Slug: string; FormOpen: number };
    history: ConsentHistoryRow[];
    Draft: number;
    /** After a write: how many rows were added. */
    Written?: number;
}
/** The club's rules as a PDF, for a member's guardian (with the session's token: each front end fetches it itself). */
export const memberRulesFilePath = (memberID: number): string => `/api/v1/members/mine/${memberID}/rules-file`;

// ---- the club's side ---------------------------------------------------------------------------------------------------

export interface ConsentsOverviewRow {
    MemberID: number; MemberNo: number; Name: string; Surname: string; BirthDate: string | null; Groups: string;
    /** 1 = somebody can sign for the record now (a guardian of a minor, or an adult member with an own account). */
    CanSign: number;
    States: ConsentState[];
    /** How many purposes nobody answered yet (or answered under an older text). */
    Missing: number;
}
export interface ConsentsOverview {
    purposes: AnyPurpose[];
    groups: Array<{ GroupID: number; Name: string }>;
    rows: ConsentsOverviewRow[];
    totals: Array<{ Purpose: AnyPurpose; Given: number; Refused: number; None: number }>;
    summary: { Members: number; WithMissing: number; CannotSign: number };
    Draft: number;
}
export interface ClubConsentRow {
    ConsentID: number; Purpose: AnyPurpose; Given: number; TextVersion: string; SignedByName: string; SignedAs: 'guardian' | 'self'; SignedAt: string;
    AppName: string; Locale: string; DeviceID: string; Source: 'signup' | 'app';
}
export interface ClubMemberConsents { member: { MemberID: number; ClubID: number; MemberNo: number; Name: string; Surname: string }; rows: ClubConsentRow[] }

/** The overview as an Excel file (a GET with the session's token; the API audits it): each front end downloads it itself. */
export const consentsExportPath = (clubID: number, groupID?: number): string =>
    `/api/v1/clubs/${clubID}/consents/export${groupID ? `?GroupID=${groupID}` : ''}`;

export const useConsentsService = () => {
    const api = useApiClient();

    // ---- ☰ -> Privole
    const mine = (): Promise<ApiResponse<MyConsents>> => api.get<MyConsents>('/api/v1/members/consents');
    const mineGet = (memberID: number, lang: 'hr' | 'en'): Promise<ApiResponse<MemberConsents>> =>
        api.get<MemberConsents>(`/api/v1/members/mine/${memberID}/consents?Lang=${lang}`);
    /** One switch, or the first run's whole list: every item that changes something is a NEW ROW (a revocation too). */
    const set = (memberID: number, items: Array<{ Purpose: AnyPurpose; Given: 0 | 1 }>, lang: 'hr' | 'en', appName?: string): Promise<ApiResponse<MemberConsents>> =>
        api.post<MemberConsents>(`/api/v1/members/mine/${memberID}/consents?Lang=${lang}`, { Items: items, Locale: lang, AppName: appName });

    // ---- the club's side (the president and the secretary)
    const overview = (clubID: number, groupID?: number): Promise<ApiResponse<ConsentsOverview>> =>
        api.get<ConsentsOverview>(`/api/v1/clubs/${clubID}/consents${groupID ? `?GroupID=${groupID}` : ''}`);
    const memberRows = (memberID: number): Promise<ApiResponse<ClubMemberConsents>> => api.get<ClubMemberConsents>(`/api/v1/members/${memberID}/consents`);

    return { mine, mineGet, set, overview, memberRows };
};
