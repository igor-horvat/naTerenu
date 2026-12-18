import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * Seasons, groups and members (api/src/modules/core/members; PLAN §4.1, §4.2, §5.12; task 08): a club's structure with
 * "Nova sezona", the member records, a group's roster, a member's page, and the members' own side. Pure fetch: the app
 * and the Vite apps (deep import) share it. The statutory list's file (PDF, Excel) is each front end's own download
 * (a browser blob vs a phone file): `exportPath` gives the address.
 *
 * NO ROLE IS DECIDED HERE, AND NO FIELD IS HIDDEN HERE: the API's procs send each role only its own columns -- the
 * president and the secretary the whole record (with the OIB), the treasurer names, groups and payer contacts, a coach
 * and a team manager the members now in their groups with no OIB and no address. So every field a role may not get is
 * OPTIONAL in these types and simply absent in its rows: a screen shows what arrived.
 */

/** ClubMembers.Category: redovni, podupirući, počasni, član tijela. */
export type MemberCategory = 'active' | 'supporting' | 'honorary' | 'executive';
export const MEMBER_CATEGORIES: readonly MemberCategory[] = ['active', 'supporting', 'honorary', 'executive'];

/** A contact as the club has it: a guardian's relation, or the adult member themself. */
export type ContactRelation = 'mother' | 'father' | 'legal_guardian' | 'grandmother' | 'grandfather' | 'other' | 'self';
export const CONTACT_RELATIONS: readonly ContactRelation[] = ['mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other', 'self'];
export const MAX_MEMBER_CONTACTS = 6;

export type MemberStatusFilter = 'active' | 'left' | 'all';
/** What can be missing on a record (the list's filter; it blocks nothing). */
export type MissingKind = 'oib' | 'birthDate' | 'joined' | 'address' | 'group' | 'contact';
export const MISSING_KINDS: readonly MissingKind[] = ['oib', 'birthDate', 'joined', 'address', 'group', 'contact'];
/** `MissingKind` -> its count in `MembersMissing`. */
export const MISSING_COUNT_KEY: Readonly<Record<MissingKind, keyof MembersMissing>> = {
    oib: 'NoOib', birthDate: 'NoBirthDate', joined: 'NoJoined', address: 'NoAddress', group: 'NoGroup', contact: 'NoContact',
};

/** What the caller is in the club, and whether they keep the members (the president and the secretary). */
export interface MembersMy { IsPresident: number; IsTreasurer: number; IsSecretary: number; IsCoach: number; IsTeamManager: number; CanEdit: number }

/** A row of the list / a roster. Only MemberID, MemberNo, Name, Surname, Groups and GroupIDs come for every role. */
export interface MemberRow {
    MemberID: number; MemberNo: number; Name: string; Surname: string;
    /** 'U9, U11': the groups now. */
    Groups: string;
    /** '3,7' */
    GroupIDs: string;
    /** The president, the secretary and a coach. */
    BirthDate?: string | null; IsMinor?: number;
    /** The board. */
    Category?: MemberCategory; LeftDate?: string | null;
    /** The president and the secretary. */
    Sex?: string; JoinedDate?: string | null; City?: string; HasOib?: number; HasAddress?: number; HasContact?: number;
    /**
     * task 12, fees -- each role gets its own: the president and the secretary `Owes` (0 | 1: "owes / doesn't"), the
     * treasurer `FeeState` and `BalanceCents`, a coach and a team manager `FeeState` only (one icon, never an amount).
     */
    Owes?: number; FeeState?: 'ok' | 'warn' | 'bad'; BalanceCents?: number;
    /** 1 = somebody can act for the record now (a guardian, or the member's own account). */
    Claimed?: number;
    /** task 10: not invited / invited (an open invitation) / a live letter code / claimed. */
    ClaimState?: ClaimState;
    /** The guardians who claimed, 'Ana Horvat (mother), Marko Horvat (father)' ('' = none). */
    Guardians?: string;
}
/** How many CURRENT members lack what ("12 članova bez OIB-a"): the president and the secretary only. */
export interface MembersMissing { Members: number; NoOib: number; NoBirthDate: number; NoJoined: number; NoAddress: number; NoGroup: number; NoContact: number }
export interface MembersList { members: MemberRow[]; my: MembersMy | null; missing: MembersMissing | null }
export interface MembersFilter { Search?: string; GroupID?: number; Category?: MemberCategory | ''; Status?: MemberStatusFilter; Missing?: MissingKind | ''; Claim?: ClaimFilter | '' }

/** A member's page. `Oib` (and everything after Category) only for the president and the secretary. */
export interface MemberDetail {
    MemberID: number; ClubID: number; MemberNo: number; Name: string; Surname: string;
    BirthDate?: string | null; IsMinor?: number;
    Category?: MemberCategory; LeftDate?: string | null;
    /** The OIB, opened by the API for the president and the secretary; null = none. */
    Oib?: string | null; HasOib?: number;
    /** 1 = an OIB is stored and could not be read (the key changed): shown as "nije moguće pročitati". */
    OibUnreadable?: number;
    Sex?: string; Address?: string; PostalCode?: string; City?: string; JoinedDate?: string | null; LeftReason?: string; Note?: string;
    /** 1 = a person is tied to the record (task 10 brings the claim). */
    Claimed?: number; CreatedAt?: string;
    /** task 10: none | invited | letter | claimed; and a live letter code's expiry (the code itself is never readable). */
    ClaimState?: ClaimState; ClaimCodeExpiresAt?: string | null;
}
/** A stay in a group: `ToDate` null = in it now. A coach gets only the current ones. */
export interface MemberGroupStay { MemberGroupID: number; GroupID: number; Name: string; SeasonName: string; IsCurrent: number; FromDate: string; ToDate: string | null }
/** The treasurer gets only the payers; a coach gets no IsPayer. */
export interface MemberContact { ContactID?: number; Name: string; Relation: ContactRelation; Email: string; Phone: string; IsPayer?: number }
/** A logged change of a statutory field (the president and the secretary). */
export interface MemberChange { ChangeID: number; Field: 'Name' | 'Surname' | 'Oib' | 'BirthDate' | 'JoinedDate' | 'Category' | 'LeftDate'; OldValue: string | null; NewValue: string | null; ByName: string; At: string }
export interface MemberGetReturn {
    member: MemberDetail | null; groups: MemberGroupStay[]; contacts: MemberContact[]; changes: MemberChange[]; my: MembersMy | null;
    /** task 10, the president and the secretary only: who claimed, the open invitations, the guardians' open requests. */
    guardians?: MemberGuardian[]; invites?: MemberInviteRow[]; requests?: MemberRequestRow[];
}

/**
 * A member record to save. Only the name is required. `Oib`: absent = keep what is there, '' or null = no OIB.
 * `Contacts`: absent = keep, a list = the whole new list. `MemberNo` and `GroupIDs` count for a NEW member only.
 */
export interface MemberInput {
    Name: string; Surname?: string; Oib?: string | null; BirthDate?: string | null; Sex?: '' | 'm' | 'f';
    Address?: string; PostalCode?: string; City?: string; JoinedDate?: string | null; Category?: MemberCategory; Note?: string;
    MemberNo?: number; GroupIDs?: number[];
    Contacts?: Array<{ Name: string; Relation: ContactRelation; Email?: string; Phone?: string; IsPayer?: 0 | 1 }>;
}
export interface MemberSaved { MemberID: number; ClubID: number; MemberNo: number; Created: number }

// ---- structure
export interface SeasonRow { SeasonID: number; Name: string; StartDate: string; EndDate: string; IsCurrent: number }
export interface GroupRow {
    GroupID: number; GroupKey: number; SeasonID: number; SectionID: number; Sport: string; Name: string;
    /** 'YYYY-MM-DD' or null: the age limits by birth date. */
    BornFrom: string | null; BornTo: string | null;
    PlaceID: number | null; PlaceName: string; TakesNewMembers: number; Active: number;
    /** Members in it now. */
    MemberCount: number; HasMinors: number;
    /** 1 = my coach's / team manager's role covers it. */
    IsMine: number;
}
export interface GroupCoach { GroupID: number; ClubRoleID: number; UserID: number; Name: string; Surname: string; Role: 'coach' | 'team_manager'; Kind: 'main' | 'assistant' }
/** A coach and a team manager get only their own groups. `season` null = the club has no season yet. */
export interface GroupsReturn { season: SeasonRow | null; groups: GroupRow[]; coaches: GroupCoach[]; my: MembersMy | null }
export interface SeasonInput { Name: string; StartDate: string; EndDate: string; IsCurrent?: 0 | 1 }
export interface NewSeasonInput { Name: string; StartDate: string; EndDate: string; MoveByAge?: 0 | 1 }
export interface GroupInput {
    Name: string; SectionID: number; SeasonID?: number; BornFrom?: string | null; BornTo?: string | null; PlaceID?: number;
    TakesNewMembers?: 0 | 1; Active?: 0 | 1;
}
/** "Nova sezona", previewed or applied (`Applied`). */
export interface NewSeasonResult {
    season: { SeasonID: number; Name: string; StartDate: string; EndDate: string; FromSeasonID: number; FromName: string; YearsShift: number; MoveByAge: number; Applied: number } | null;
    groups: Array<{ OldGroupID: number; NewGroupID: number | null; Name: string; Sport: string; BornFrom: string | null; BornTo: string | null; Members: number }>;
    /** Kind 'up' = to another group by age; Reason: '' | noBirthDate | noAgeGroup (why a member stays). */
    moves: Array<{ MemberID: number; MemberNo: number; Name: string; Surname: string; BirthDate: string | null; FromGroup: string; ToGroup: string; Kind: 'up' | 'stay'; Reason: '' | 'noBirthDate' | 'noAgeGroup' }>;
}

// ---- the members' and the parents' side
export type MemberLevel = 'own' | 'full' | 'helper';
/** My membership or my child's. A helper gets no number and no category. */
export interface MyMembership {
    MemberID: number; ClubID: number; ClubName: string; ClubStatus: string; PersonID: number; Name: string; Surname: string; Level: MemberLevel;
    MemberNo: number | null; Category: MemberCategory | null; HasLeft: number;
    /** 1 = my own record, of full age, still a member: the members list may be asked for. */
    CanSeeList: number;
    Groups: string;
}
export interface MyMemberRecord {
    MemberID: number; ClubID: number; ClubName: string; Name: string; Surname: string; Level: MemberLevel; HasLeft: number;
    /** Own / full only. Never the OIB: HasOib says whether the club has one. */
    MemberNo?: number; BirthDate?: string | null; JoinedDate?: string | null; Category?: MemberCategory; LeftDate?: string | null;
    Address?: string; PostalCode?: string; City?: string; HasOib?: number; PersonID?: number; IsMinor?: number;
    /** A helper only: 1 = a guardian named me the payer (the one thing that opens the fees to a helper). */
    IsPayer?: number;
}
/** One adult of the member, as another adult of the same member sees them: the name and the relation, never a contact. */
export interface MyMemberAdult { GuardianID: number; Name: string; Surname: string; Relation: string; Level: 'full' | 'helper'; IsMe: number; IsPayer: number; IsNamedPayer: number }
/** What I asked the club for this member, with its answer. An OIB I sent is never echoed (NewValue null). */
export interface MyMemberRequest {
    RequestID: number; Kind: RequestKind; Field: CorrectionField | ''; NewValue: string | null; Note: string; Status: RequestStatus;
    DecideReason: string; CreatedAt: string; DecidedAt: string | null;
}
export interface MyMemberReturn {
    member: MyMemberRecord | null; groups: Array<{ GroupID: number; Name: string; Sport: string; PlaceName: string; FromDate: string }>;
    /** task 10, own / full only (empty for a helper): the member's adults with who pays, MY OWN contact row, my requests. */
    adults: MyMemberAdult[]; myContact: { ContactID: number; Phone: string; Email: string } | null; requests: MyMemberRequest[];
}
/** The members list for members: `Open` 0 = "Popis članova dostupan je na uvid kod tajnika" and no rows. */
export interface MembersForMembers { ClubID: number; ClubName: string; Open: number; members: Array<{ Name: string; Surname: string; Category: MemberCategory }> }

/** '3,7' -> [3, 7] (the API sends a member's groups that way). */
export const parseGroupIds = (csv: string | null | undefined): number[] =>
    (csv ?? '').split(',').map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n > 0);

/** The birth YEARS a group covers, for a label: "2015.–2016.", "od 2015.", "do 2016." or ''. */
export const bornLabel = (from: string | null, to: string | null): string => {
    const y = (d: string | null): string => (d ? d.slice(0, 4) : '');
    if (from && to) return y(from) === y(to) ? `${y(from)}.` : `${y(from)}.–${y(to)}.`;
    if (from) return `${y(from)}.+`;
    if (to) return `–${y(to)}.`;
    return '';
};

const query = (o: Record<string, string | number | undefined | null>): string => {
    const parts = Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 0)
        .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
    return parts.length ? `?${parts.join('&')}` : '';
};

/**
 * The statutory members list's file (GET, with the session's token; the API audits every export). `date` 'YYYY-MM-DD'
 * ("stanje na dan"; absent = today), `former` = with former members. The president and the secretary.
 */
export const membersExportPath = (clubID: number, format: 'pdf' | 'xlsx', date?: string, former?: boolean): string =>
    `/api/v1/clubs/${clubID}/members/export${query({ Format: format, Date: date, Former: former ? 1 : undefined })}`;

// ---- guardians, invitations and claims (task 10; api/src/modules/core/members/claims.controller.ts) ---------------
/** A member record's state for the console: 'letter' = a live claim code was printed. */
export type ClaimState = 'none' | 'invited' | 'letter' | 'claimed';
/** The list's filter: 'invited' covers an open invitation and a live letter code. */
export type ClaimFilter = 'none' | 'invited' | 'claimed';
export const CLAIM_FILTERS: readonly ClaimFilter[] = ['none', 'invited', 'claimed'];
/** What a claimer says they are: the claim always gives level full (roditelj / skrbnik). */
export type ClaimRelation = 'mother' | 'father' | 'legal_guardian';
export const CLAIM_RELATIONS: readonly ClaimRelation[] = ['mother', 'father', 'legal_guardian'];
/** What the club's record says an invited address is; 'self' = the member's own (an adult, or an own account from 16). */
export type InviteRelation = ClaimRelation | 'other' | 'self';
export const INVITE_RELATIONS: readonly InviteRelation[] = ['mother', 'father', 'legal_guardian', 'other', 'self'];
export type MemberInviteStatus = 'queued' | 'pending' | 'accepted' | 'declined' | 'revoked' | 'failed' | 'expired';
/** Why the batch did not invite ('' = queued). */
export type InviteSkip = '' | 'noEmail' | 'left' | 'noBirthDate' | 'under16' | 'adult' | 'claimed' | 'tied';
export type RequestKind = 'correction' | 'leave';
export type RequestStatus = 'open' | 'accepted' | 'refused' | 'withdrawn';
/** The statutory fields a guardian may ask to have corrected. */
export type CorrectionField = 'Name' | 'Surname' | 'Oib' | 'BirthDate';
export const CORRECTION_FIELDS: readonly CorrectionField[] = ['Name', 'Surname', 'Oib', 'BirthDate'];
/** The code of a printed letter: ten symbols, no 0 / O / 1 / I / L, shown as XXXXX-XXXXX (the API's claimRules.ts). */
export const CLAIM_CODE_PATTERN = /^[2-9A-HJKMNP-Za-hjkmnp-z]{5}[-\s]?[2-9A-HJKMNP-Za-hjkmnp-z]{5}$/;
export const isClaimCode = (v: string): boolean => CLAIM_CODE_PATTERN.test(v.trim());
/** 'k7m2pxq4rt' -> 'K7M2P-XQ4RT' (as printed). */
export const formatClaimCode = (v: string): string => {
    const c = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return c.length > 5 ? `${c.slice(0, 5)}-${c.slice(5, 10)}` : c;
};
export const SELF_CLAIM_MIN_AGE = 16;

/** The console: a guardian who claimed (GuardianID 0 + Relation 'self' = the member's own account). Never a contact. */
export interface MemberGuardian { GuardianID: number; Name: string; Surname: string; Relation: string; Since: string; IsPayer: number }
export interface MemberInviteRow {
    InviteID: number; Email: string; Name: string; Relation: InviteRelation; Status: MemberInviteStatus; CreatedAt: string; SentAt: string | null; ExpiresAt: string | null;
    /** Only in the club's list. */
    MemberID?: number; MemberNo?: number; MemberName?: string; MemberSurname?: string; AcceptedAt?: string | null; InvitedByName?: string;
}
export interface MemberInvitesList { invites: MemberInviteRow[]; summary: { Queued: number; Pending: number; Accepted: number; Prepared: number } | null }
export interface InviteBatchResult {
    results: Array<{ MemberID: number; MemberNo: number; Name: string; Surname: string; Email: string; InviteID: number; Skip: InviteSkip }>;
    /** Prepared 1 = the club is not active: the invitations wait and go out when it is. */
    summary: { Queued: number; Skipped: number; Prepared: number };
}
export interface InvitePreview {
    preview: { ClubID: number; ClubName: string; Status: string; SampleMember: string; Members: number; WithEmail: number; NoEmail: number; Queued: number; PreviewSeenAt: string | null };
    mail: { Subject: string; Html: string };
    letter: { Code: string; Link: string };
}
/** A guardian's request as the secretary sees it. For 'Oib' both values are readable (the president and the secretary). */
export interface MemberRequestRow {
    RequestID: number; Kind: RequestKind; Field: CorrectionField | ''; NewValue: string | null; Note: string; ByName: string; CreatedAt: string;
    /** Only in the club's list. */
    MemberID?: number; MemberNo?: number; MemberName?: string; MemberSurname?: string; OldValue?: string | null; Status?: RequestStatus;
    DecidedByName?: string; DecideReason?: string; DecidedAt?: string | null;
}
export interface MemberRequestsList { requests: MemberRequestRow[]; summary: { Open: number } | null }

/** A club's invitation waiting for me: "NK Primjer vas je povezao s članom Luka H." */
export interface ReceivedMemberInvite {
    InviteID: number; ClubName: string; MemberName: string; Relation: InviteRelation; IsSelf: number; ExpiresAt: string;
    /** A child I am already a guardian of with that name and birth date ("is it the same child?"), or null. */
    MatchPersonID: number | null;
}
/** What a claim code shows before I confirm: the record's name and date of birth, to check. */
export interface ClaimCheck {
    claim: { ClubName: string; Name: string; Surname: string; BirthDate: string | null; CanSelf: number; CanGuardian: number; Claimed: number; Mine: number };
    matches: Array<{ PersonID: number; Name: string; Surname: string; BirthDate: string | null }>;
}
export interface ClaimResult { MemberID: number; PersonID: number; ClubID: number; ClubName: string }
export interface MyContactInput { Phone?: string; Email?: string; Address?: string; PostalCode?: string; City?: string }

/** The letters with a claim code (POST, with the session's token; the API audits it): each front end downloads the PDF itself. */
export const claimLettersPath = (clubID: number): string => `/api/v1/clubs/${clubID}/members/claim-letters`;

export const useMembersService = () => {
    const api = useApiClient();

    // ---- structure (the president and the secretary write; a coach reads their own groups)
    /** The groups of a season (absent = the current one) with their coaches and member counts. */
    const groups = (clubID: number, seasonID?: number): Promise<ApiResponse<GroupsReturn>> =>
        api.get<GroupsReturn>(`/api/v1/clubs/${clubID}/groups${query({ SeasonID: seasonID })}`);
    const groupAdd = (clubID: number, g: GroupInput): Promise<ApiResponse<{ GroupID: number; SeasonID: number }>> =>
        api.post(`/api/v1/clubs/${clubID}/groups`, g);
    const groupUpdate = (clubID: number, groupID: number, g: GroupInput): Promise<ApiResponse<{ GroupID: number; SeasonID: number }>> =>
        api.put(`/api/v1/clubs/${clubID}/groups/${groupID}`, g);
    /** A group's coaches: the whole new list of (club role, main | assistant). The roles are GET /clubs/:id/roles. */
    const groupCoachesSet = (clubID: number, groupID: number, coaches: Array<{ ClubRoleID: number; Kind: 'main' | 'assistant' }>): Promise<ApiResponse<{ GroupID: number; ClubID: number }>> =>
        api.put(`/api/v1/clubs/${clubID}/groups/${groupID}/coaches`, { Coaches: coaches });
    /** An EMPTY season (a club's first is current by itself). */
    const seasonAdd = (clubID: number, s: SeasonInput): Promise<ApiResponse<{ SeasonID: number; IsCurrent: number }>> =>
        api.post(`/api/v1/clubs/${clubID}/seasons`, s);
    const seasonUpdate = (clubID: number, seasonID: number, s: SeasonInput): Promise<ApiResponse<{ SeasonID: number; IsCurrent: number }>> =>
        api.put(`/api/v1/clubs/${clubID}/seasons/${seasonID}`, s);
    /** "Nova sezona", the preview: nothing is written. */
    const seasonNewPreview = (clubID: number, s: NewSeasonInput): Promise<ApiResponse<NewSeasonResult>> =>
        api.post(`/api/v1/clubs/${clubID}/seasons/new/preview`, s);
    /** "Nova sezona": copies the groups by their key, moves the members, makes the new season current. */
    const seasonNew = (clubID: number, s: NewSeasonInput): Promise<ApiResponse<NewSeasonResult>> =>
        api.post(`/api/v1/clubs/${clubID}/seasons/new`, s);

    // ---- members: the club's side
    /** The club's members as far as my role sees them; with `GroupID` a group's roster. */
    const list = (clubID: number, f: MembersFilter = {}): Promise<ApiResponse<MembersList>> =>
        api.get<MembersList>(`/api/v1/clubs/${clubID}/members${query({ Search: f.Search, GroupID: f.GroupID, Category: f.Category, Status: f.Status, Missing: f.Missing, Claim: f.Claim })}`);
    const get = (memberID: number): Promise<ApiResponse<MemberGetReturn>> => api.get<MemberGetReturn>(`/api/v1/members/${memberID}`);
    const add = (clubID: number, m: MemberInput): Promise<ApiResponse<MemberSaved>> => api.post(`/api/v1/clubs/${clubID}/members`, m);
    const update = (memberID: number, m: MemberInput): Promise<ApiResponse<MemberSaved>> => api.put(`/api/v1/members/${memberID}`, m);
    /** The groups the member is in from today (history kept); [] = none. */
    const groupsSet = (memberID: number, groupIDs: number[]): Promise<ApiResponse<{ MemberID: number; ClubID: number; GroupIDs: string }>> =>
        api.put(`/api/v1/members/${memberID}/groups`, { GroupIDs: groupIDs });
    /** Mark as left (`leftDate` 'YYYY-MM-DD'; the row stays), or back in the club (null). */
    const leftSet = (memberID: number, leftDate: string | null, reason?: string): Promise<ApiResponse<{ MemberID: number; ClubID: number; LeftDate: string | null }>> =>
        api.put(`/api/v1/members/${memberID}/left`, { LeftDate: leftDate, Reason: reason ?? '' });

    // ---- the members' and the parents' side
    /** My memberships and my children's (the clubs where I am a member or a parent). */
    const mine = (): Promise<ApiResponse<{ members: MyMembership[] }>> => api.get('/api/v1/members/mine');
    const mineGet = (memberID: number): Promise<ApiResponse<MyMemberReturn>> => api.get<MyMemberReturn>(`/api/v1/members/mine/${memberID}`);
    /** The members list for a member of full age: by the club's switch (117513 for anybody else). */
    const forMembers = (clubID: number): Promise<ApiResponse<MembersForMembers>> => api.get<MembersForMembers>(`/api/v1/clubs/${clubID}/members/for-members`);

    // ---- guardians, invitations and claims (task 10): the club's side (the president and the secretary)
    /** The batch: an invitation is queued to the guardian's e-mail on the record (or the adult member's own). In setup it is only prepared. */
    const inviteBatch = (clubID: number, memberIDs: number[]): Promise<ApiResponse<InviteBatchResult>> =>
        api.post(`/api/v1/clubs/${clubID}/members/invites`, { MemberIDs: memberIDs });
    const invitesList = (clubID: number): Promise<ApiResponse<MemberInvitesList>> => api.get<MemberInvitesList>(`/api/v1/clubs/${clubID}/members/invites`);
    /** What parents will get (nothing is sent); `seen` turns the onboarding checklist's "preview" line green. */
    const invitePreview = (clubID: number, seen = false): Promise<ApiResponse<InvitePreview>> =>
        api.get<InvitePreview>(`/api/v1/clubs/${clubID}/members/invites/preview${query({ Seen: seen ? 1 : undefined })}`);
    /** One invitation from a member's page: the second parent, another address, or the member's own ('self': from 16). */
    const inviteOne = (memberID: number, b: { Email: string; Name?: string; Relation: InviteRelation }): Promise<ApiResponse<{ InviteID: number; MemberID: number; ClubID: number; Prepared: number }>> =>
        api.post(`/api/v1/members/${memberID}/invites`, b);
    const inviteRevoke = (inviteID: number): Promise<ApiResponse<{ InviteID: number; ClubID: number; MemberID: number }>> =>
        api.delete(`/api/v1/members/invites/${inviteID}`);
    /** The secretary ends a guardian's link on a written request, with a reason (audited). */
    const guardianEnd = (memberID: number, guardianID: number, reason: string): Promise<ApiResponse<{ GuardianID: number; MemberID: number; ClubID: number; PersonID: number }>> =>
        api.post(`/api/v1/members/${memberID}/guardians/${guardianID}/end`, { Reason: reason });
    const requestsList = (clubID: number, status: 'open' | 'all' = 'open'): Promise<ApiResponse<MemberRequestsList>> =>
        api.get<MemberRequestsList>(`/api/v1/clubs/${clubID}/members/requests${query({ Status: status })}`);
    /** Accept or refuse; `leftDate` is the end date the club sets when it accepts a "leave". */
    const requestDecide = (requestID: number, accept: boolean, reason?: string, leftDate?: string): Promise<ApiResponse<{ RequestID: number; MemberID: number; ClubID: number; Kind: RequestKind; Field: string; Status: RequestStatus }>> =>
        api.post(`/api/v1/members/requests/${requestID}/decide`, { Accept: accept ? 1 : 0, Reason: reason || undefined, LeftDate: leftDate || undefined });

    // ---- guardians, invitations and claims: the parents' and the members' side (the API's MemberAccessCheck decides)
    const invitesReceived = (): Promise<ApiResponse<{ received: ReceivedMemberInvite[] }>> => api.get('/api/v1/members/invites/received');
    /** Confirm (saying mama / tata / skrbnik; or "it is my child <personID>") or decline. */
    const inviteDecide = (inviteID: number, accept: boolean, relation?: ClaimRelation, personID?: number): Promise<ApiResponse<{ InviteID: number; Accepted: number; MemberID: number | null; PersonID: number | null; ClubID: number }>> =>
        api.post(`/api/v1/members/invites/${inviteID}/decide`, { Accept: accept ? 1 : 0, Relation: relation, PersonID: personID });
    /** The claim screen's first step: whose code is this? Wrong codes are throttled (429, 117550). */
    const claimCheck = (code: string): Promise<ApiResponse<ClaimCheck>> => api.post<ClaimCheck>('/api/v1/members/claim/check', { Code: code });
    /** The claim by code: 'guardian' (with the relation) or 'self' (from 16). The code is dead after it. */
    const claim = (code: string, as: 'guardian' | 'self', relation?: ClaimRelation, personID?: number): Promise<ApiResponse<ClaimResult>> =>
        api.post<ClaimResult>('/api/v1/members/claim', { Code: code, As: as, Relation: relation, PersonID: personID });
    /** Who pays: 0 = every guardian; else the link (GuardianID) of one adult of the child, who may be a helper. */
    const payerSet = (memberID: number, guardianID: number): Promise<ApiResponse<{ MemberID: number; PayerGuardianID: number }>> =>
        api.put(`/api/v1/members/mine/${memberID}/payer`, { GuardianID: guardianID });
    /** My own contact for this member and the member's address: they change at once. */
    const contactMineSet = (memberID: number, c: MyContactInput): Promise<ApiResponse<{ MemberID: number; ClubID: number; ContactID: number }>> =>
        api.put(`/api/v1/members/mine/${memberID}/contact`, c);
    /** A correction of statutory fields: a request the secretary accepts or refuses. */
    const correctionRequest = (memberID: number, corrections: Array<{ Field: CorrectionField; Value: string }>, note?: string): Promise<ApiResponse<{ requests: Array<{ RequestID: number }> }>> =>
        api.post(`/api/v1/members/mine/${memberID}/requests`, { Kind: 'correction', Corrections: corrections, Note: note || undefined });
    /** "Leave the club": a request to the secretary (the end date is the club's to set). */
    const leaveRequest = (memberID: number, note?: string): Promise<ApiResponse<{ requests: Array<{ RequestID: number }> }>> =>
        api.post(`/api/v1/members/mine/${memberID}/requests`, { Kind: 'leave', Note: note || undefined });
    /** The rule at 18, my own say: my guardians stay after I turn 18 (false once of full age: their links end now). */
    const keepGuardians = (keep: boolean): Promise<ApiResponse<{ PersonID: number; KeepGuardians: number; Ended: number }>> =>
        api.put('/api/v1/persons/me/keep-guardians', { Keep: keep ? 1 : 0 });

    return {
        groups, groupAdd, groupUpdate, groupCoachesSet, seasonAdd, seasonUpdate, seasonNewPreview, seasonNew,
        list, get, add, update, groupsSet, leftSet, mine, mineGet, forMembers,
        inviteBatch, invitesList, invitePreview, inviteOne, inviteRevoke, guardianEnd, requestsList, requestDecide,
        invitesReceived, inviteDecide, claimCheck, claim, payerSet, contactMineSet, correctionRequest, leaveRequest, keepGuardians,
    };
};
