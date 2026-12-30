import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * Clubs for the people with a role in them (api/src/modules/core/clubs; PLAN §2.1, §2.5, §3.1 steps 4-5, §6): my clubs
 * with my roles, the active club of "Klub" mode, one club with its data, tax profile and settings, its bank accounts,
 * its people and their invitations. Pure fetch: the app and the Vite apps (deep import) share it. Uploads (the logo)
 * and showing a private image are each front end's own (a browser File vs a phone URI).
 *
 * NO ROLE IS DECIDED HERE: the API's procs check the caller's role in that club on every call (a role per (user,
 * club), never in the token). The helpers below only shape the screens, and say the same thing as the API's
 * clubRules.ts.
 */

export type ClubStatus = 'requested' | 'setup' | 'active' | 'paused' | 'closed';
export const CLUB_STATUSES: readonly ClubStatus[] = ['requested', 'setup', 'active', 'paused', 'closed'];

/** ClubRoles.Role. Being a parent or a player is not a club role. */
export type ClubRole = 'president' | 'treasurer' | 'secretary' | 'coach' | 'team_manager';
export const CLUB_ROLES: readonly ClubRole[] = ['president', 'treasurer', 'secretary', 'coach', 'team_manager'];
/** The board: roles that cover the whole club, and the only ones the console is for. */
export const BOARD_ROLES: readonly ClubRole[] = ['president', 'treasurer', 'secretary'];
/**
 * GIVING ONE OF THESE ASKS FOR THE PASSWORD (task 32; the API's STEP_UP_ROLES, presidentStepUp.ts): the club, its money
 * (the treasurer) or its sensitive data (the secretary: OIBs, medical certificates, the coach register). A coach's and a
 * team manager's do not.
 */
export const roleNeedsPassword = (role: string): boolean => (BOARD_ROLES as readonly string[]).includes(role);

export type LegalForm = 'udruga' | 'sdd' | 'doo' | 'obrt' | 'ustanova';
export const LEGAL_FORMS: readonly LegalForm[] = ['udruga', 'sdd', 'doo', 'obrt', 'ustanova'];
export type Bookkeeping = 'single' | 'double';
export const BOOKKEEPING: readonly Bookkeeping[] = ['single', 'double'];

/** A coach's and a team manager's role names at least one group of the club. */
export const needsGroups = (role: string): boolean => role === 'coach' || role === 'team_manager';

/**
 * Who may give (and take away) which role (PLAN §2.1; the API's canGiveRole): the president any; the secretary a
 * coach's or a team manager's; the treasurer none.
 */
export const canGiveRole = (who: { isPresident: boolean; isSecretary: boolean }, role: string): boolean => {
    if (!(CLUB_ROLES as readonly string[]).includes(role)) return false;
    if (who.isPresident) return true;
    if (who.isSecretary) return needsGroups(role);
    return false;
};

/** "The plain case" (PLAN §3.1 step 2): an udruga outside VAT with no profit tax. */
export const isPlainCase = (t: { LegalForm?: string | null; InVat?: number | null; ProfitTaxPayer?: number | null }): boolean =>
    t.LegalForm === 'udruga' && Number(t.InVat ?? 0) !== 1 && Number(t.ProfitTaxPayer ?? 0) !== 1;

/**
 * WHAT THE TAX PROFILE SWITCHES (PLAN §3.1 step 2; the API's taxSwitches / ClubTaxSwitchesGet, sent as GET
 * /clubs/:id `tax` to the board) -- THE ONE FUNCTION the money screens of later tasks call:
 *   plainCase     an udruga outside VAT with no profit tax: everything in the first version works
 *   offersBooks   the two books are single-entry books: not offered with double-entry bookkeeping
 *   fiscalNotice  every money screen carries the fiscal notice (`srv:clubSettings.tax.fiscalNotice`; the API's `FISCAL_NOTICE`) ("Na Terenu ne izdaje fiskalizirane račune ni eRačune")
 */
export interface TaxSwitches { plainCase: boolean; offersBooks: boolean; fiscalNotice: boolean }
export const taxSwitches = (
    t: { LegalForm?: string | null; InVat?: number | null; ProfitTaxPayer?: number | null; Bookkeeping?: string | null },
): TaxSwitches => {
    const plainCase = isPlainCase(t);
    return { plainCase, offersBooks: (t.Bookkeeping ?? 'single') === 'single', fiscalNotice: !plainCase };
};

/**
 * SPORTS AND WHAT THEY SWITCH ON (task 69, PLAN §4.17; the API's clubRules.ts CLUB_FEATURES / clubFeatures and the
 * proc ClubFeaturesFill -- the same list, held together by the API's clubFeatures.spec.ts and the app's
 * clubRequestView.test.ts). A sport of the list has a KIND; a club is OFFERED a feature when it has an active section
 * of a kind that offers it, and the feature is ON when offered, built (task 0) and not switched off by the president
 * (Postavke kluba › Moduli). A feature still to come names its task ("dolazi sa zadatkom N").
 */
export type SportKind = 'team' | 'racket' | 'individual' | 'other';
export const SPORT_KINDS: readonly SportKind[] = ['team', 'racket', 'individual', 'other'];
export type ClubFeatureKey = 'courts' | 'booking' | 'courtPrices' | 'lessons' | 'ladder' | 'tournaments' | 'matches';
export const CLUB_FEATURES: readonly { readonly key: ClubFeatureKey; readonly kinds: readonly SportKind[]; readonly task: number }[] = [
    { key: 'courts', kinds: ['racket'], task: 0 },
    { key: 'booking', kinds: ['racket'], task: 0 },
    { key: 'courtPrices', kinds: ['racket'], task: 0 },
    { key: 'lessons', kinds: ['racket'], task: 0 },
    { key: 'ladder', kinds: ['racket'], task: 0 },
    { key: 'tournaments', kinds: ['racket'], task: 0 },
    { key: 'matches', kinds: ['team'], task: 0 },
];
export interface ClubFeatureState { key: ClubFeatureKey; task: number; offered: boolean; built: boolean; enabled: boolean; on: boolean }
/** Every feature for one club: the kinds of its active sections, the features the president switched off. */
export const clubFeatures = (input: { kinds: readonly string[]; off?: readonly string[] }): ClubFeatureState[] => {
    const kinds = new Set(input.kinds);
    const off = new Set(input.off ?? []);
    return CLUB_FEATURES.map((f) => {
        const offered = f.kinds.some((k) => kinds.has(k));
        const built = f.task === 0;
        const enabled = !off.has(f.key);
        return { key: f.key, task: f.task, offered, built, enabled, on: offered && built && enabled };
    });
};
/** The features the chosen sports' kinds would offer (Prijava kluba's live line), in the list's order. */
export const offeredBy = (kinds: readonly string[]): ClubFeatureKey[] => clubFeatures({ kinds }).filter((f) => f.offered).map((f) => f.key);

/** A sport of the list (GET /clubs/sports). */
export interface Sport { SportID: number; Code: string; NameHr: string; NameEn: string; Kind: SportKind; MedicalMonths: number; SortOrder: number }
/** A sport in the reader's language; Ostalo's typed name stays as typed (Name, or a section's Sport). */
export const sportName = (s: { NameHr?: string | null; NameEn?: string | null; Kind?: string | null; Name?: string | null; Sport?: string | null }, lang: string): string => {
    const listed = (lang === 'en' ? s.NameEn : s.NameHr) ?? '';
    if (s.Kind === 'other') return (s.Name ?? '').trim() || (s.Sport ?? '').trim() || listed;
    return listed || (s.Sport ?? '') || (s.Name ?? '');
};
/** A feature as the API sends it for one club (GET /clubs/:id `features`, GET /clubs `features` with ClubID). */
export interface ClubFeatureRow { ClubID?: number; Feature: ClubFeatureKey; Task: number; Offered?: number; Enabled: number; IsOn: number }
/** A sport of one of my clubs (GET /clubs `sports`). */
export interface MyClubSport { ClubID: number; SportID: number; Code: string; Kind: SportKind; NameHr: string; NameEn: string; Name: string }
export interface ClubReadOnlyRow { ClubID: number; Feature: string }
/** Task 84: is the feature read-only in that club now (GET /clubs `readOnly`)? The API refuses a new entry either way. */
export const featureReadOnly = (rows: readonly ClubReadOnlyRow[] | undefined, clubID: number | null | undefined, feature: string): boolean =>
    !!clubID && (rows ?? []).some((r) => Number(r.ClubID) === Number(clubID) && r.Feature === feature);
/** Is the feature on in the club (GET /clubs' rows)? */
export const featureOn = (features: readonly ClubFeatureRow[] | undefined, clubID: number | null | undefined, key: string): boolean =>
    !!clubID && (features ?? []).some((f) => Number(f.ClubID) === Number(clubID) && f.Feature === key && Number(f.IsOn) === 1);
/** A request's sports as sent ("Koji sport?"): a sport of the list, Ostalo with its name. */
export interface SportPick { SportID: number; Name?: string }

/** The role the asker of a club request holds: a board role. */
export const REQUEST_ROLES: readonly ClubRole[] = ['president', 'treasurer', 'secretary'];
export type PlaceKind = 'field' | 'hall' | 'other';
export const PLACE_KINDS: readonly PlaceKind[] = ['field', 'hall', 'other'];
/** A sport's medical interval in months: 12 or 24, or shorter. */
export const MEDICAL_MONTHS_MIN = 1;
export const MEDICAL_MONTHS_MAX = 24;

/** '3,7' (GROUP_CONCAT) or [3, 7] as numbers. */
export const parseIds = (raw: unknown): number[] => {
    if (Array.isArray(raw)) return raw.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    return String(raw ?? '').split(',').map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n > 0);
};

/** 'coach,treasurer' (GROUP_CONCAT) as roles. */
export const parseRoles = (raw: unknown): ClubRole[] =>
    String(raw ?? '').split(',').map((s) => s.trim()).filter((s): s is ClubRole => (CLUB_ROLES as readonly string[]).includes(s));

/** The HR IBAN as people read it: 'HR12 3456 7890 1234 5678 9'. */
export const formatIban = (iban: string | null | undefined): string => String(iban ?? '').replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();

export interface MyClub {
    ClubID: number;
    ShortName: string;
    LegalName: string;
    Slug: string;
    City: string | null;
    Status: ClubStatus;
    HasLogo: number;
    /** 'coach,treasurer': my active roles there. */
    Roles: string;
    /** 1 = my active club of "Klub" mode (UserSettings.ActiveClubID). */
    IsActive: number;
}

export interface MyClubRole {
    ClubRoleID: number;
    ClubID: number;
    Role: ClubRole;
    /** '3,7' for a coach or a team manager, '' otherwise. */
    GroupIDs: string;
}

export interface MyClubs {
    clubs: MyClub[];
    roles: MyClubRole[];
    ActiveClubID: number | null;
    /** Task 69: the sports and the offered features of every club of mine (a role's, and a member record's). */
    sports?: MyClubSport[];
    features?: ClubFeatureRow[];
    /** Task 84: what takes nothing new now in a club of mine; reads and exports work. An older API sends none. */
    readOnly?: ClubReadOnlyRow[];
}

/** Does this person sit on the club's board (the console's club part)? */
export const isBoardOf = (c: Pick<MyClub, 'Roles'>): boolean => parseRoles(c.Roles).some((r) => BOARD_ROLES.includes(r));

/** GET /clubs/:id `club`. The tax profile and the settings are null for a coach or a team manager. */
export interface ClubDetail {
    ClubID: number;
    ShortName: string;
    LegalName: string;
    Slug: string;
    Address: string | null;
    PostalCode: string | null;
    City: string | null;
    Country: string | null;
    Status: ClubStatus;
    HasLogo: number;
    ContactEmail: string | null;
    ContactPhone: string | null;
    Website: string | null;
    Oib: string | null;
    LegalForm: LegalForm | null;
    InVat: number | null;
    ProfitTaxPayer: number | null;
    Bookkeeping: Bookkeeping | null;
    RnoNumber: string | null;
    RegistryNumber: string | null;
    ActivityCode: string | null;
    FoundedYear: number | null;
    SafeguardingUserID: number | null;
    SafeguardingName?: string | null;
    ChargeRunDay: number | null;
    AutoIssueCharges: number | null;
    PhotosInMinorsChats: number | null;
    ParentChats: number | null;
    SecretarySeesBackground: number | null;
    /** Task 21: the club's interval for a new criminal-record check, in months (default 12). */
    BackgroundMonths?: number | null;
    MembersSeeList: number | null;
    ManagersTakeAttendance: number | null;
    /** Task 16: a team manager writes events of own groups (default 1). */
    ManagersEditEvents: number | null;
    PublicPage: number | null;
}

export interface ClubMyAccess {
    IsPresident: number;
    IsTreasurer: number;
    IsSecretary: number;
    IsCoach: number;
    IsTeamManager: number;
}

export interface ClubBankAccount {
    BankAccountID: number;
    Iban: string;
    BankName: string | null;
    HolderName: string | null;
    /** Euro cents. */
    OpeningBalance: number;
    OpeningDate: string | null;
    IsDefault: number;
    Active: number;
}

export interface ClubSeason { SeasonID: number; Name: string; StartDate: string; EndDate: string; IsCurrent: number }
export interface ClubSection {
    SectionID: number; Sport: string; MedicalMonths: number; Active: number;
    /** Task 69: the sport of the list (Sport is its Croatian name, or Ostalo's typed name). */
    SportID?: number; SportCode?: string; SportKind?: SportKind; SportNameHr?: string; SportNameEn?: string; SportMedicalMonths?: number;
}
/**
 * A group as GET /clubs/:id lists it: EVERY season's groups, with `IsCurrent` 1 for the current season's -- a screen
 * that offers groups (a coach's role, a member's group) shows those. The groups with their coaches and member counts
 * are membersService.groups.
 */
export interface ClubGroup {
    GroupID: number; GroupKey: number | null; SeasonID: number; SectionID: number; Name: string;
    /** 'YYYY-MM-DD' or null. */
    BornFrom: string | null; BornTo: string | null;
    PlaceID: number | null; PlaceName: string; TakesNewMembers: number; Active: number;
    /** 1 = a group of the club's current season. */
    IsCurrent: number;
}

/** A club's place. `court` (task 70) is a court: listed here (the calendar's Gdje?), edited only in Tereni (`bookingsService`). */
export interface ClubPlace { PlaceID: number; Name: string; Address: string | null; Kind: PlaceKind | 'court'; Active: number }
/** What the tax profile switches, as the API worked it out (the board only). */
export interface ClubTax { PlainCase: number; OffersBooks: number; FiscalNotice: number }

/** One line of the onboarding checklist (PLAN §3.1; the API's ClubChecklistState). */
export interface ChecklistLine {
    Ord: number;
    /** request | taxProfile | dpa | clubData | board | structure | members | fees | signupForm | preview | active */
    Key: string;
    /** 1 = the plan's ●: the club goes active only when it is green (if it can be checked yet). */
    Required: number;
    /** 0 = built; else the build task that brings this line ("comes with task N"). */
    Task: number;
    Done: number;
    State: 'done' | 'todo' | 'later';
    /** What is missing, as keys: 'address,bankAccount'. */
    Missing: string;
}
export interface ClubChecklist {
    lines: ChecklistLine[];
    Status: ClubStatus;
    /** How many ● lines stop "go active". */
    Blocking: number;
    CanGoActive: number;
    /** 1 = the caller may press it (the president; our admin). */
    MayGoActive: number;
}

/** Task 69: by the sport of the list (Sport only Ostalo's name); MedicalMonths absent = the sport's default. */
export interface SectionInput { SportID?: number; Sport?: string; MedicalMonths?: number; Active?: 0 | 1 }
export interface PlaceInput { Name: string; Address?: string; Kind: PlaceKind; Active?: 0 | 1 }

export interface ClubGetReturn {
    club: ClubDetail | null;
    my: ClubMyAccess | null;
    tax: ClubTax | null;
    places: ClubPlace[];
    /** Only for the president and the treasurer. */
    bankAccounts: ClubBankAccount[];
    seasons: ClubSeason[];
    sections: ClubSection[];
    /** A coach sees their own. */
    groups: ClubGroup[];
    /** Task 69: the features the club's sports offer, with the president's switch (Postavke kluba › Moduli). */
    features?: ClubFeatureRow[];
}

/** PUT /clubs/:id: only the fields sent change. The OIB, the slug and the status are our admin's. */
export interface ClubUpdate {
    LegalName?: string;
    ShortName?: string;
    Address?: string;
    PostalCode?: string;
    City?: string;
    LegalForm?: LegalForm;
    InVat?: 0 | 1;
    ProfitTaxPayer?: 0 | 1;
    Bookkeeping?: Bookkeeping;
    RnoNumber?: string;
    RegistryNumber?: string;
    ActivityCode?: string;
    FoundedYear?: number | null;
    ContactEmail?: string;
    ContactPhone?: string;
    Website?: string;
    ChargeRunDay?: number;
    AutoIssueCharges?: 0 | 1;
    PhotosInMinorsChats?: 0 | 1;
    ParentChats?: 0 | 1;
    /** Task 21: changing it needs the step-up (the proof: `update`'s last argument). */
    SecretarySeesBackground?: 0 | 1;
    /** Task 21: 1-36 months. */
    BackgroundMonths?: number;
    MembersSeeList?: 0 | 1;
    ManagersTakeAttendance?: 0 | 1;
    ManagersEditEvents?: 0 | 1;
    PublicPage?: 0 | 1;
}

/** The club's switches (PLAN §6), in the order the settings screen shows them. */
export const CLUB_SWITCHES = [
    'AutoIssueCharges', 'PhotosInMinorsChats', 'ParentChats', 'SecretarySeesBackground', 'MembersSeeList',
    'ManagersTakeAttendance', 'ManagersEditEvents', 'PublicPage',
] as const;
export type ClubSwitch = (typeof CLUB_SWITCHES)[number];

export interface ClubPlan {
    PlanID: number;
    PlanKey: string;
    PlanName: string;
    EffectivePlanID: number;
    EffectivePlanKey: string;
    /** 1 = a free club that may use Uprava while everything is free (the beta). */
    IsBeta: number;
    MaxMembers: number | null;
}

export interface BankAccountInput {
    Iban: string;
    BankName?: string;
    HolderName?: string;
    /** Euro cents. */
    OpeningBalance?: number;
    /** YYYY-MM-DD */
    OpeningDate?: string;
    IsDefault?: 0 | 1;
    Active?: 0 | 1;
}

export interface ClubRolePerson {
    ClubRoleID: number;
    UserID: number;
    Name: string;
    Surname: string;
    Email: string;
    Role: ClubRole;
    GroupIDs: string;
    FromDate: string | null;
}

export interface ClubPendingInvite {
    InviteID: number;
    Email: string;
    Name: string | null;
    Role: ClubRole;
    GroupIDs: string | null;
    ExpiresAt: string;
    InviterName?: string | null;
    CreatedAt?: string;
}

export interface ClubRoles {
    roles: ClubRolePerson[];
    invites: ClubPendingInvite[];
}

/** An invitation's answer: a verified account got the role at once ('added'), otherwise a link was mailed. Never the link. */
export interface RoleInviteResult {
    Result: 'added' | 'invited';
    AlreadyHad?: number;
    ClubID?: number;
    Role?: ClubRole;
    GroupIDs?: string;
    UserID?: number | null;
    InviteID?: number | null;
    ExpiresAt?: string | null;
    [key: string]: unknown;
}

export interface RoleInviteInput {
    Email: string;
    Name?: string;
    Role: ClubRole;
    GroupIDs?: number[];
}

/** The password step-up's header (POST /user/reauth gives the proof). */
const proofHeader = (proof?: string): Record<string, string> | undefined => (proof ? { 'X-Reauth-Proof': proof } : undefined);

export const useClubsService = () => {
    const api = useApiClient();

    /** The clubs where I have a club role (clubs where I am only a parent come with the member records, task 08). */
    const mine = (): Promise<ApiResponse<MyClubs>> => api.get<MyClubs>('/api/v1/clubs');
    /** The active club of "Klub" mode (PLAN §2.3); 0 = none. */
    const setActive = (ClubID: number): Promise<ApiResponse<{ ActiveClubID: number | null }>> => api.put('/api/v1/clubs/active', { ClubID });

    const get = (clubID: number): Promise<ApiResponse<ClubGetReturn>> => api.get<ClubGetReturn>(`/api/v1/clubs/${clubID}`);
    /** The president: the club's data, the tax profile, the settings. */
    /** The club's data and settings; turning SecretarySeesBackground on or off needs the step-up proof (46901 without it). */
    const update = (clubID: number, patch: ClubUpdate, reauthProof?: string): Promise<ApiResponse<{ ClubID: number }>> =>
        api.put(`/api/v1/clubs/${clubID}`, patch, proofHeader(reauthProof));
    const plan = (clubID: number): Promise<ApiResponse<ClubPlan>> => api.get<ClubPlan>(`/api/v1/clubs/${clubID}/plan`);

    /** A bank account: the president, behind the password step-up (the proof from POST /user/reauth). */
    const bankAccountAdd = (clubID: number, b: BankAccountInput, reauthProof?: string): Promise<ApiResponse<{ BankAccountID: number }>> =>
        api.post(`/api/v1/clubs/${clubID}/bank-accounts`, b, proofHeader(reauthProof));
    const bankAccountUpdate = (clubID: number, bankAccountID: number, b: BankAccountInput, reauthProof?: string): Promise<ApiResponse<{ BankAccountID: number }>> =>
        api.put(`/api/v1/clubs/${clubID}/bank-accounts/${bankAccountID}`, b, proofHeader(reauthProof));

    /** The club's people and their pending invitations: the board. */
    const roles = (clubID: number): Promise<ApiResponse<ClubRoles>> => api.get<ClubRoles>(`/api/v1/clubs/${clubID}/roles`);
    /** Give a role by e-mail. A president's, a treasurer's or a secretary's role needs the step-up proof (46901 without it; roleNeedsPassword). */
    const roleInvite = (clubID: number, body: RoleInviteInput, reauthProof?: string): Promise<ApiResponse<RoleInviteResult>> =>
        api.post<RoleInviteResult>(`/api/v1/clubs/${clubID}/roles/invite`, body, proofHeader(reauthProof));
    /** Which groups a coach's or a team manager's role covers. */
    const roleGroups = (clubRoleID: number, GroupIDs: number[]): Promise<ApiResponse<{ ClubRoleID: number; GroupIDs: string }>> =>
        api.put(`/api/v1/clubs/roles/${clubRoleID}/groups`, { GroupIDs });
    /** Take a role away (or leave my own). A president's role needs the step-up proof (46901 without it). */
    const roleRemove = (clubRoleID: number, reauthProof?: string): Promise<ApiResponse<{ ClubRoleID: number; ClubID: number; Role: ClubRole; StillInClub: number }>> =>
        api.delete(`/api/v1/clubs/roles/${clubRoleID}`, proofHeader(reauthProof));
    const inviteRevoke = (inviteID: number): Promise<ApiResponse<unknown>> => api.delete(`/api/v1/invites/id/${inviteID}`);

    // ---- onboarding (task 07)
    /** The onboarding checklist: the board. */
    const checklist = (clubID: number): Promise<ApiResponse<ClubChecklist>> => api.get<ClubChecklist>(`/api/v1/clubs/${clubID}/checklist`);
    /** "Go active": the president, only when every ● line that can be checked is green (117025 otherwise). */
    const goActive = (clubID: number): Promise<ApiResponse<{ ClubID: number; Status: ClubStatus }>> => api.post(`/api/v1/clubs/${clubID}/go-active`, {});
    /** A sport with its medical interval: the president or the secretary. */
    /** Task 69: the sports list (Prijava kluba's "Koji sport?", the sections' picker) and what each kind switches on. */
    const sports = (): Promise<ApiResponse<{ sports: Sport[] }>> => api.get<{ sports: Sport[] }>('/api/v1/clubs/sports');
    /** Postavke kluba › Moduli: the president switches an offered feature off, or on again. */
    const featureSet = (clubID: number, feature: ClubFeatureKey, Enabled: 0 | 1): Promise<ApiResponse<ClubFeatureRow>> =>
        api.put(`/api/v1/clubs/${clubID}/features/${feature}`, { Enabled });
    const sectionSave = (clubID: number, sectionID: number, body: SectionInput): Promise<ApiResponse<{ SectionID: number }>> =>
        sectionID > 0 ? api.put(`/api/v1/clubs/${clubID}/sections/${sectionID}`, body) : api.post(`/api/v1/clubs/${clubID}/sections`, body);
    const placeSave = (clubID: number, placeID: number, body: PlaceInput): Promise<ApiResponse<{ PlaceID: number }>> =>
        placeID > 0 ? api.put(`/api/v1/clubs/${clubID}/places/${placeID}`, body) : api.post(`/api/v1/clubs/${clubID}/places`, body);
    /** The safeguarding contact: somebody with a role in the club; 0 = nobody. The president; naming somebody needs the step-up proof (task 32). */
    const safeguardingSet = (clubID: number, UserID: number, reauthProof?: string): Promise<ApiResponse<{ SafeguardingUserID: number | null; SafeguardingName: string | null }>> =>
        api.put(`/api/v1/clubs/${clubID}/safeguarding`, { UserID }, proofHeader(reauthProof));

    return {
        mine, setActive, get, update, plan, bankAccountAdd, bankAccountUpdate, roles, roleInvite, roleGroups, roleRemove, inviteRevoke,
        checklist, goActive, sectionSave, placeSave, safeguardingSet, sports, featureSet,
    };
};
