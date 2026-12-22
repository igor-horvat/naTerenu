import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import type {
    Bookkeeping, ClubChecklist, ClubFeatureRow, ClubPendingInvite, ClubRole, ClubRolePerson, ClubStatus, LegalForm, RoleInviteInput,
    RoleInviteResult, SportKind, SportPick,
} from '@library/services/clubsService';
import type { ClubRequestStatus } from '@library/services/clubRequestsService';
import { config } from '@/environment';
import { reauthHeaders } from '@/utils/reauth';
import type { ClubClosure, ClubExportRow } from '@library/services/clubExitService';

/**
 * Clubs in the console for OUR ADMIN (api/src/modules/core/clubs/clubsAdmin.controller.ts; PLAN §2.5, §3.1 step 3):
 * the routes under /clubs/admin (Users.Role 0, checked again in every proc, all audited), plus the two browser-only
 * pieces the club screens need: uploading a file (the logo, a contract's PDF) and showing a private image or PDF (the
 * API streams it after its check; an <img> can't send the token, so it comes as a blob).
 */

/**
 * The steps our admin may take (the API's clubRules.STATUS_STEPS; AdminClubStatusSet refuses any other, 117008). Closed
 * is final. A requested club has none: it is approved or refused through its request ("Zahtjevi klubova"). A step to
 * `active` also needs the onboarding checklist green (117025).
 */
export const STATUS_STEPS: Readonly<Record<ClubStatus, readonly ClubStatus[]>> = {
    requested: [],
    setup: ['active', 'paused', 'closed'],
    active: ['paused', 'closed'],
    paused: ['setup', 'active', 'closed'],
    closed: [],
};

export type ContractKind = 'dpa' | 'terms' | 'other';
export type ContractStatus = 'draft' | 'signed' | 'ended';
export const CONTRACT_KINDS: readonly ContractKind[] = ['dpa', 'terms', 'other'];
export const CONTRACT_STATUSES: readonly ContractStatus[] = ['draft', 'signed', 'ended'];

/** ClubPlans: 1 free, 2 uprava. */
export const PLAN_IDS = [1, 2] as const;
export type PlanID = (typeof PLAN_IDS)[number];

export interface AdminClubRow {
    ClubID: number;
    ShortName: string;
    LegalName: string;
    Oib: string;
    Slug: string;
    City: string | null;
    Status: ClubStatus;
    StatusAt: string | null;
    PlanID: number;
    /** How many active role rows. */
    Roles: number;
    /** 'Ana Anić, Ivo Ivić' */
    Presidents: string;
    /** 1 = a signed data processing agreement is on record. */
    HasDpa: number;
    CreatedAt: string;
    /** Task 69: the active sections' sports -- '7,17', 'Nogomet, Tenis', 'Football, Tennis' ('' none). */
    SportIDs?: string;
    SportsHr?: string;
    SportsEn?: string;
}

/** Task 69: a sport of the list as our admin's Sportovi shows it (GET /clubs/admin/sports). */
export interface AdminSportRow {
    SportID: number;
    Code: string;
    NameHr: string;
    NameEn: string;
    Kind: SportKind;
    MedicalMonths: number;
    /** The Pravilnik's class (NN 27/2026, Prilog I), '' when the sport is not named there. */
    MedicalClass: string;
    /** 1 = the class (and so the interval) was read in the Pravilnik; 0 = 12 months by default. */
    ClassConfirmed: number;
    Aliases: string;
    SortOrder: number;
    Active: number;
    /** How many sections, and in how many clubs. */
    Sections: number;
    Clubs: number;
}
export interface AdminSportInput {
    Code: string;
    NameHr: string;
    NameEn: string;
    Kind: SportKind;
    MedicalMonths: number;
    Aliases: string;
    SortOrder: number;
    Active: 0 | 1;
}
/** A section with its sport (our admin's club page, task 69). */
export interface AdminClubSection {
    SectionID: number; Sport: string; Active: number; MedicalMonths: number; SportID: number; Code: string; Kind: SportKind;
    NameHr: string; NameEn: string;
}
/** A request's sports (task 69): Name is the typed one for Ostalo, '' for a sport of the list. */
export interface AdminRequestSport {
    SportID: number; Code: string; Kind: SportKind; NameHr: string; NameEn: string; Name: string; MedicalMonths: number;
}

export interface AdminClubCore {
    ClubID: number; Oib: string; LegalName: string; ShortName: string; Slug: string; Address: string | null; PostalCode: string | null;
    City: string | null; Country: string | null; LegalForm: LegalForm; InVat: number; ProfitTaxPayer: number; Bookkeeping: Bookkeeping;
    RnoNumber: string | null; RegistryNumber: string | null; ActivityCode: string | null; FoundedYear: number | null;
    Status: ClubStatus; StatusAt: string | null; PlanID: number; ContactEmail: string | null; ContactPhone: string | null;
    Website: string | null; SafeguardingUserID: number | null; PublicPage: number; CreatedAt: string;
    BankAccounts: number; Seasons: number; Groups: number;
}

export interface AdminContract {
    ContractID: number;
    Kind: ContractKind;
    Status: ContractStatus;
    SignedOn: string | null;
    EndedOn: string | null;
    SignedByName: string | null;
    PlanTerms: string | null;
    Notes: string | null;
    HasFile: number;
    FileName: string | null;
    CreatedAt: string;
}

// ---- club onboarding (task 07): the RNO register and the club requests ------------------------------------------

export interface RnoRow {
    Oib: string; RnoNumber: string; Name: string; Address: string; PostalCode: string; City: string;
    /** The register's own text; LegalFormKey is ours when the text says one we know. */
    LegalForm: string; LegalFormKey?: LegalForm | null;
    Status: 'listed' | 'gone'; LoadedAt: string | null; GoneAt: string | null; ClubID?: number | null;
}
export interface RnoLoad {
    LoadID?: number; Token?: string; FileName: string; RowsTotal: number; RowsBad: number; RowsNew: number; RowsChanged: number;
    RowsGone: number; RowsSame: number; AppliedAt?: string | null; LoadedBy?: string | null;
}
export interface RnoStatus {
    status: { Listed: number; Gone: number; LastAppliedAt: string | null; LastFileName: string | null; LastBy: string | null } | null;
    loads: RnoLoad[];
    rows: RnoRow[];
}
/** POST /clubs/admin/rno/dry-run: what applying the file would do. Nothing has changed yet. */
export interface RnoDryRun extends RnoLoad {
    Token: string;
    Listed: number;
    Bad: { oib: number; name: number; duplicate: number };
    Columns: string[];
    Encoding: string;
    sample: Array<{ Kind: 'new' | 'changed' | 'gone'; Oib: string; Name: string; OldName: string | null }>;
}

export interface AdminRequestRow {
    RequestID: number; ClubID: number | null; Oib: string; LegalName: string; ShortName: string; City: string | null;
    RoleClaimed: ClubRole; Status: ClubRequestStatus; InRegistry: number; HasDpa: number; AskerName: string; AskerEmail: string;
    CreatedAt: string; DecidedAt: string | null;
    /** Task 69: the sports asked for, in the list's order ('' none). */
    SportsHr?: string; SportsEn?: string;
}
export interface AdminRequestCore extends AdminRequestRow {
    Address: string; PostalCode: string; RnoNumber: string; LegalForm: LegalForm; InVat: number; ProfitTaxPayer: number;
    Bookkeeping: Bookkeeping; FoundedYear: number | null; PresidentEmail: string; PresidentName: string; Note: string;
    RefuseReason: string; AskerUserID: number | null; AskerPhone: string; Slug: string | null; ClubStatus: ClubStatus | null; DecidedBy: string;
}
export interface AdminRequestDetail {
    request: AdminRequestCore | null;
    /** Our copy of the RNO row for that OIB, or null: not in the register. */
    registry: RnoRow | null;
    contracts: AdminContract[];
    others: Array<{ RequestID: number; Status: ClubRequestStatus; RefuseReason: string; CreatedAt: string; DecidedAt: string | null }>;
    /** Task 69: the sports asked for (the approval makes a section of each). */
    sports?: AdminRequestSport[];
}
export interface RequestApproved {
    RequestID: number; ClubID: number; Status: ClubStatus; Role: ClubRole;
    /** 'asker' = the asker is the president; null = the president's invitation could not be made. */
    President: 'asker' | null | { Result: 'added' | 'invited' };
    /** Task 69: the sections the approval made from the request's sports. */
    sections?: Array<{ SectionID: number; SportID: number; Sport: string; MedicalMonths: number }>;
}

/** GET /clubs/admin/:id -- never a member's data. */
export interface AdminClubDetail {
    club: AdminClubCore | null;
    roles: ClubRolePerson[];
    invites: ClubPendingInvite[];
    contracts: AdminContract[];
    EffectivePlanID: number | null;
    /** Task 69: the club's sections with their sports, and the features its sports offer. */
    sections?: AdminClubSection[];
    features?: ClubFeatureRow[];
}

export interface NewClub {
    Oib: string;
    LegalName: string;
    ShortName: string;
    Slug?: string;
    Address?: string;
    PostalCode?: string;
    City?: string;
    LegalForm?: LegalForm;
    InVat?: 0 | 1;
    ProfitTaxPayer?: 0 | 1;
    Bookkeeping?: Bookkeeping;
    PresidentEmail: string;
    PresidentName?: string;
    /** Task 69: the club's sports (a section of each, the default interval); Ostalo with its typed Name. */
    Sports?: SportPick[];
}

export interface NewClubResult {
    ClubID: number;
    Slug: string;
    Status: ClubStatus;
    /** null = the club stands but the invitation failed: invite again from the club's page. */
    President: RoleInviteResult | null;
}

export interface ContractInput {
    Kind: ContractKind;
    Status: ContractStatus;
    SignedOn?: string;
    EndedOn?: string;
    SignedByName?: string;
    PlanTerms?: string;
    Notes?: string;
}

const qs = (params: Record<string, string | number | undefined>): string => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && String(v).trim() !== '') p.set(k, String(v).trim());
    }
    const s = p.toString();
    return s ? `?${s}` : '';
};

/**
 * The OIB's check digit (ISO 7064, MOD 11,10) -- the API's common/validation/oib.ts, here so the form says it before
 * the round trip. The API checks again.
 */
export const isValidOib = (value: string): boolean => {
    if (!/^\d{11}$/.test(value)) return false;
    let a = 10;
    for (let i = 0; i < 10; i++) {
        a = (a + Number(value[i])) % 10;
        if (a === 0) a = 10;
        a = (a * 2) % 11;
    }
    return (11 - a) % 10 === Number(value[10]);
};

/** A slug from a name, as the API's slugOf makes it ("NK Primjer Šibenik" -> "nk-primjer-sibenik"). */
export const slugOf = (name: string): string =>
    name.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{M}+/gu, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');

/** Task 26: our admin's panel on a club's page. */
export interface AdminClubExit {
    closure: ClubClosure | null;
    exports: Array<Pick<ClubExportRow, 'ExportID' | 'Kind' | 'WithSensitive' | 'Status' | 'RequestedByName' | 'RequestedAt' | 'ReadyAt' | 'ExpiresAt' | 'SizeBytes' | 'Downloads' | 'ErrorCode'>>;
}
type SupportRow = Record<string, string | number | null>;
/** Task 26: the READ-ONLY support view -- what the club's board would see, without health, criminal-record data, chat texts or OIBs. */
export interface ClubSupportView {
    club: SupportRow | null; counts: SupportRow | null; chat: SupportRow | null; closure: SupportRow | null;
    roles: SupportRow[]; groups: SupportRow[]; members: SupportRow[]; feePlans: SupportRow[]; chargeRuns: SupportRow[]; chargesByStatus: SupportRow[];
    payments: SupportRow[]; statements: SupportRow[]; events: SupportRow[]; attendance: SupportRow[]; announcements: SupportRow[]; polls: SupportRow[];
    decisions: SupportRow[]; consents: SupportRow[]; imports: SupportRow[]; exports: SupportRow[];
}

export const useClubsAdminService = () => {
    const api = useApiClient();

    // ---- our admin: clubs, status, plan, roles
    const clubs = (q: { q?: string; status?: string; sport?: number } = {}): Promise<ApiResponse<{ rows: AdminClubRow[] }>> =>
        api.get(`/api/v1/clubs/admin/list${qs({ q: q.q, status: q.status, sport: q.sport || undefined })}`);
    /** A club and its first president's invitation: behind the step-up proof (task 32; 46901 without it). */
    const clubCreate = (c: NewClub, reauthProof?: string): Promise<ApiResponse<NewClubResult>> =>
        api.post('/api/v1/clubs/admin', c, reauthHeaders(reauthProof));
    const clubDetail = (clubID: number): Promise<ApiResponse<AdminClubDetail>> => api.get(`/api/v1/clubs/admin/${clubID}`);
    /** Audited (club.status). Every switch needs the step-up proof (task 32). */
    const clubStatus = (clubID: number, Status: ClubStatus, reauthProof?: string): Promise<ApiResponse<{ ClubID: number; Status: ClubStatus; OldStatus: ClubStatus }>> =>
        api.put(`/api/v1/clubs/admin/${clubID}/status`, { Status }, reauthHeaders(reauthProof));
    /** The plan: behind the step-up proof (task 32). */
    const clubPlan = (clubID: number, PlanID: PlanID, reauthProof?: string): Promise<ApiResponse<{ ClubID: number; PlanID: number }>> =>
        api.put(`/api/v1/clubs/admin/${clubID}/plan`, { PlanID }, reauthHeaders(reauthProof));
    /** A role by e-mail from the console. A president's, a treasurer's and a secretary's need the step-up proof (task 32). */
    const roleInvite = (clubID: number, body: RoleInviteInput, reauthProof?: string): Promise<ApiResponse<RoleInviteResult>> =>
        api.post(`/api/v1/clubs/admin/${clubID}/roles/invite`, body, reauthHeaders(reauthProof));
    /** A president's role needs the step-up proof (46901 without it: ActionButton asks and repeats). */
    const roleRemove = (clubRoleID: number, reauthProof?: string): Promise<ApiResponse<unknown>> =>
        api.delete(`/api/v1/clubs/admin/roles/${clubRoleID}`, reauthHeaders(reauthProof));
    const inviteRevoke = (inviteID: number): Promise<ApiResponse<unknown>> => api.delete(`/api/v1/clubs/admin/invites/${inviteID}`);

    // ---- our admin: club onboarding (task 07)
    /** The club's onboarding checklist, as its board sees it. */
    const clubChecklist = (clubID: number): Promise<ApiResponse<ClubChecklist>> => api.get(`/api/v1/clubs/admin/${clubID}/checklist`);
    const rnoStatus = (q = ''): Promise<ApiResponse<RnoStatus>> => api.get(`/api/v1/clubs/admin/rno${qs({ q })}`);
    /** Applies a dry run by its token. Audited (rno.apply). */
    const rnoApply = (Token: string): Promise<ApiResponse<RnoLoad>> => api.post('/api/v1/clubs/admin/rno/apply', { Token });
    const requests = (status = ''): Promise<ApiResponse<{ rows: AdminRequestRow[]; Open: number }>> =>
        api.get(`/api/v1/clubs/admin/requests${qs({ status })}`);
    const request = (requestID: number): Promise<ApiResponse<AdminRequestDetail>> => api.get(`/api/v1/clubs/admin/requests/${requestID}`);
    /** Needs the signed DPA with its PDF on the club's contract record (117024), and the step-up proof (task 32). Audited. */
    const requestApprove = (requestID: number, reauthProof?: string): Promise<ApiResponse<RequestApproved>> =>
        api.post(`/api/v1/clubs/admin/requests/${requestID}/approve`, {}, reauthHeaders(reauthProof));
    const requestRefuse = (requestID: number, Reason: string): Promise<ApiResponse<unknown>> =>
        api.post(`/api/v1/clubs/admin/requests/${requestID}/refuse`, { Reason });

    // ---- our admin: the sports list (task 69, PLAN §4.17); a sport's kind decides what a club with it is offered. Audited (sport.save).
    const sports = (): Promise<ApiResponse<{ rows: AdminSportRow[] }>> => api.get('/api/v1/clubs/admin/sports');
    const sportSave = (sportID: number, b: AdminSportInput): Promise<ApiResponse<{ SportID: number }>> =>
        sportID > 0 ? api.put(`/api/v1/clubs/admin/sports/${sportID}`, b) : api.post('/api/v1/clubs/admin/sports', b);

    // ---- our admin: the contract record (the DPA above all)
    const contractCreate = (clubID: number, c: ContractInput): Promise<ApiResponse<{ ContractID: number; ClubID: number }>> =>
        api.post(`/api/v1/clubs/admin/${clubID}/contracts`, c);
    const contractUpdate = (clubID: number, contractID: number, c: ContractInput): Promise<ApiResponse<{ ContractID: number; ClubID: number }>> =>
        api.put(`/api/v1/clubs/admin/${clubID}/contracts/${contractID}`, c);

    // ---- files: multipart uploads and private downloads (fetch with the session's token)
    const authHeader = (): Record<string, string> => api.authHeaders();

    /** The API's code in words, as the API client does it (the shared `errorcode.*` keys). */
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };

    /** POSTs one file as multipart field `file`; answers like the API client (success / errorCode / error). */
    const uploadFile = async <T = unknown>(path: string, file: File): Promise<ApiResponse<T>> => {
        const body = new FormData();
        body.append('file', file, file.name);
        try {
            const res = await fetch(`${config.api.baseUrl}${path}`, { method: 'POST', headers: authHeader(), body });
            const data = await res.json().catch(() => null) as Record<string, unknown> | null;
            if (res.ok) return { success: true, data: data as T };
            const code = String(data?.message ?? res.status);
            return { success: false, errorCode: code, error: describe(code) };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };

    /** GETs a private file and hands back an object URL (revoke it when done), or null. */
    const fetchBlobUrl = async (path: string): Promise<string | null> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${path}`, { headers: authHeader() });
            if (!res.ok) return null;
            return URL.createObjectURL(await res.blob());
        } catch {
            return null;
        }
    };

    /** The RNO register's CSV: the dry run (nothing changes; the answer's Token applies it). */
    const rnoDryRun = (file: File) => uploadFile<RnoDryRun>('/api/v1/clubs/admin/rno/dry-run', file);
    /** The signed PDF of a contract (our admin). */
    const contractFileUpload = (contractID: number, file: File) => uploadFile(`/api/v1/clubs/admin/contracts/${contractID}/file`, file);
    const contractFileUrl = (contractID: number) => fetchBlobUrl(`/api/v1/clubs/admin/contracts/${contractID}/file`);
    /** The club's logo (the president uploads; anybody with a role in the club sees it). */
    const logoUpload = (clubID: number, file: File) => uploadFile(`/api/v1/clubs/${clubID}/logo`, file);
    const logoUrl = (clubID: number) => fetchBlobUrl(`/api/v1/clubs/${clubID}/logo`);

    // ---- our admin: the club's exit (task 26) -- the closing request and the exports (never the file), confirming a closing behind the
    // step-up once its export is ready, and the READ-ONLY support view (every opening audited; no health, criminal-record data, chat
    // texts or OIBs: the API does not send them)
    const clubExit = (clubID: number): Promise<ApiResponse<AdminClubExit>> => api.get(`/api/v1/clubs/admin/${clubID}/exit`);
    const clubCloseConfirm = (clubID: number, reauthProof?: string): Promise<ApiResponse<{ ClubID: number; Status: ClubStatus; OldStatus: ClubStatus }>> =>
        api.post(`/api/v1/clubs/admin/${clubID}/close-confirm`, {}, reauthHeaders(reauthProof));
    const clubSupport = (clubID: number): Promise<ApiResponse<ClubSupportView>> => api.get(`/api/v1/clubs/admin/${clubID}/support`);

    return {
        clubExit, clubCloseConfirm, clubSupport,
        clubs, clubCreate, clubDetail, clubStatus, clubPlan, roleInvite, roleRemove, inviteRevoke,
        contractCreate, contractUpdate, contractFileUpload, contractFileUrl, logoUpload, logoUrl,
        clubChecklist, rnoStatus, rnoDryRun, rnoApply, requests, request, requestApprove, requestRefuse,
        sports, sportSave,
    };
};
