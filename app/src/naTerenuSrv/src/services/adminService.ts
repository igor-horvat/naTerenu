import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import type { ClubRole, ClubStatus } from '@library/services/clubsService';
import { reauthHeaders } from '@/utils/reauth';

// Client for the platform routes of our admin (Users.Role 0) this console is built around.
// Follows the same shape as the shared hooks in @library/services: take the API
// client from context, return Promise<ApiResponse<T>>, no state of its own.
//
// Every route here is @Roles('admin') on the API — a non-admin token gets 403 (error
// 3001) — and each proc refuses a non-staff caller again (115202 / 115203). The
// clubs / contracts half is the API's /clubs/admin/... (clubsAdminService.ts), every
// change there audited; a club's board reaches its own club through /clubs/...

/** Every admin list endpoint answers with this envelope. */
export interface AdminPage<T> {
    rows: T[];
    /** Total matching the current filter, ignoring paging — drives the pager. */
    total: number;
    limit: number;
    offset: number;
}

export interface AdminUserRow {
    UserID: number;
    Email: string;
    Name: string;
    Surname: string;
    /** Users.Activity: 1 = active, 0 = not yet verified / disabled. */
    Activity: number;
    /** Users.Role: 0 = admin, 1 = admin-area login, 2 = regular user. */
    Role: number;
    LangID: number;
    ThemeID: number;
    FirstDate: string | null;
    LastDate: string | null;
    /** Set = erased (AdminUserErase): an anonymised tombstone, never an "inactive" account. */
    DeletedAt: string | null;
    /** When the row was made (sign-up, an invitation accepted with no session, the seed). */
    CreatedAt: string | null;
    /** In how many clubs the account has an active club role. */
    ClubCount: number;
    /** How many children the account is tied to (active guardian links, guardians and helpers). */
    ChildCount: number;
}

export interface AdminListQuery {
    q?: string;
    limit?: number;
    offset?: number;
}

const buildQuery = ({ q, limit, offset }: AdminListQuery): string => {
    const params = new URLSearchParams();
    if (q && q.trim()) params.set('q', q.trim());
    if (limit != null) params.set('limit', String(limit));
    if (offset != null) params.set('offset', String(offset));
    const qs = params.toString();
    return qs ? `?${qs}` : '';
};

/** One row of GET /user/admin/deletion-requests (AdminDeletionRequestsList). */
export interface AdminDeletionRequestRow {
    RequestID: number;
    UserID: number;
    Email: string;
    Name: string;
    Surname: string;
    DeletedAt: string | null;
    RequestedAt: string;
    Reason: string;
    /** 'app' | 'email' | 'console' */
    Source: string;
    /** 0 open | 1 erased | 2 refused | 3 withdrawn */
    Status: number;
    /** The erase refuses (115644) while this is null. */
    ExportedAt: string | null;
    ProcessedByUserID: number | null;
    ProcessedByEmail: string | null;
    ProcessedAt: string | null;
    ProcessedNote: string;
    AgeDays: number;
    DueAt: string;
    /** < 2 = staff: the erase refuses (115646). */
    TargetRole: number;
}

/** What POST /user/admin/:UserID/erase returns (AdminUserErase's 'summary'): the counts, never the address. */
export interface AdminEraseSummary {
    UserID: number;
    AlertsTheyTriggeredDeleted: number;
    DevicesSignedOut: number;
    /** ClubRoles rows ended (the club's own records stay, without the name). */
    ClubRolesRemoved: number;
    /** Guardian links ended. */
    GuardianLinksEnded: number;
    /** Children whose last guardian this was and that nothing else pointed at: erased with the account. */
    ChildrenErased: number;
    FilesToDelete: number;
}

export interface AdminDataExport {
    exportedAt: string;
    note: string;
    data: Record<string, Array<Record<string, unknown>>>;
}

/** GET / PUT /admin/flags: the maintenance switch (closing the platform wants the password). */
export interface AdminFlags {
    maintenance: { enabled: boolean; message: string };
}

/**
 * GET /admin/books (task 23): the two books' column definitions (api/src/modules/core/books/definitions/) and whether the club's
 * accountant's confirmation of THIS version is recorded ("Nacrt" on every page otherwise).
 */
export interface AdminBook {
    Book: 'cash' | 'receipts'; TitleHr: string; TitleEn: string; Version: string; ConfigKey: string; Stored: string; Confirmed: number; BasisHr: string;
    Columns: Array<{ Field: string; Hr: string; En: string; Law: string }>;
    Header: Array<{ Field: string; Hr: string; En: string; Law: string }>;
}

/** One run of a daily step (JobRuns; the jobs worker, api/src/common/jobs). */
export interface DailyJobRun {
    RunDate: string;
    Status: 'running' | 'done' | 'failed' | string;
    Forced: number;
    Runs: number;
    RunBy: string;
    StartedAt: string | null;
    FinishedAt: string | null;
    Summary: Record<string, unknown> | null;
}

/** A daily step of the jobs worker (GET /admin/jobs). */
export interface DailyJobStep {
    name: string;
    group: string | null;
    label: string;
    hour: number;
    nextRunAt: string | null;
    due: boolean;
    runs: DailyJobRun[];
}

/** A minute job (a queue or a poller) under its database lease (JobLocks). */
export interface MinuteJob {
    name: string;
    label: string;
    lock: Record<string, unknown> | null;
}

/** GET /admin/jobs: Zagreb's today, whether this API process runs the timer, the daily steps and the minute jobs. */
export interface DailyJobStatus {
    today: string;
    timer: boolean;
    runBy: string;
    asOfAllowed: boolean;
    steps: DailyJobStep[];
    minuteJobs: MinuteJob[];
}

/** POST /admin/jobs/run. */
export interface DailyJobRunResult {
    Step: string;
    Day: string;
    Claimed: number;
    Reason: string;
    Status: 'done' | 'failed' | null;
    Summary: Record<string, unknown> | null;
    Error: string | null;
}

/** Where an announcement's button leads in the apps: nowhere, or the person's clubs. */
export type AnnouncementLinkTarget = 'none' | 'clubs';

/** One announcement of GET /admin/announcements (DB 25). */
export interface AdminAnnouncementRow {
    AnnouncementID: number;
    LinkTarget: AnnouncementLinkTarget;
    StartsAt: string;
    EndsAt: string | null;
    IsActive: number;
    IsLive: number;
    CreatedByUserID: number;
    UpdatedByUserID: number;
    CreatedAt: string;
    DateLC: string;
}

export interface AdminAnnouncementText {
    AnnouncementID?: number;
    LangISO: string;
    Title: string;
    Body: string;
}

/** PUT /admin/announcements. AnnouncementID 0 / absent = a new one. Texts REPLACE all of its texts. */
export interface AdminAnnouncementSave {
    AnnouncementID?: number;
    LinkTarget: AnnouncementLinkTarget;
    StartsAt: string;
    EndsAt: string | null;
    IsActive: 0 | 1;
    Texts: Array<{ LangISO: string; Title: string; Body: string }>;
}

/** One row of the audit trail (AdminActions). */
export interface AdminActionRow {
    AdminActionID: number;
    ActorUserID: number;
    ActorRole: number;
    ActorName: string;
    Action: string;
    TargetType: string;
    TargetID: number;
    Summary: string;
    Details: unknown;
    RequestID: string;
    /** 1 = applied, 0 = refused / failed. */
    Result: number;
    DateLC: string;
}

type Row = Record<string, unknown>;

/** GET /user/admin/:UserID (AdminUserDetail). Never a password, salt, full jti or push token. */
export interface AdminUserDetail {
    core: (Row & {
        UserID: number; Email: string; Phone: string | null; Name: string; Surname: string;
        Activity: number; Role: number; RetryNr: number; Timezone: string; Perm: string;
        FirstDate: string; LastDate: string; ExpireDate: string; DeletedAt: string | null; HasAvatar: number;
        LangID: number; ThemeID: number; CreatedAt: string | null;
    }) | null;
    settings: Row | null;
    devices: Array<Row & { UserDeviceID: number; DeviceID: string; Logins: number; DeviceInfo: string | null; AppVersion: string | null; AppName: string | null; FirstSeen: string; LastSeen: string; LastLoginAt: string | null }>;
    sessions: Array<Row & { SessionID: number; DeviceID: string; AppName: string | null; AppVersion: string | null; IssuedAt: string; ExpiresAt: string; RevokedAt: string | null; RevokedByUserID: number | null; IsLive: number; JtiPrefix: string }>;
    pushtokens: Array<Row & { UserDeviceTokenID: number; Platform: string; DeviceID: string; AppVersion: string | null; LastSeenLC: string; DateLC: string; PushTokenPrefix: string }>;
    deletion: Array<Row & { RequestID: number; RequestedAt: string; Source: string; Status: number; ExportedAt: string | null; ProcessedAt: string | null; ProcessedNote: string; ProcessedByUserID: number | null }>;
    consents: Array<Row & { ConsentID: number; DocType: string; DocVersion: string; AcceptedAt: string; Source: string; AppName: string | null; Locale: string | null }>;
    /** Every club role row (ClubRoles), several per club; `Active` 0 = taken away (kept: who held it, from when to when). */
    clubs: Array<Row & {
        ClubRoleID: number; ClubID: number; ClubName: string; ClubStatus: ClubStatus; Role: ClubRole;
        Active: number; FromDate: string | null; ToDate: string | null;
    }>;
    /** The account's guardian links: the child's name and birth year only. `EndedAt` set = an ended link. */
    children: Array<Row & {
        GuardianID: number; PersonID: number; Name: string; Surname: string; BirthYear: number | null;
        Relation: string; Level: 'full' | 'helper'; CreatedAt: string; EndedAt: string | null;
    }>;
    logins: Array<Row & { UserLoginID: number; AppName: string | null; AppVersion: string | null; DateLC: string; DeviceID: string }>;
    counters: (Row & { Alerts: number; AlertsUnread: number; LiveSessions: number }) | null;
}

/** One row of GET /admin/config. */
export interface AdminConfigRow {
    ConfigKey: string;
    ConfigValue: string;
    DateLC: string;
    /** Whether PUT /admin/config takes this key (the API's configKeys.ts). */
    Writable: boolean;
}

// ── operations (GET /admin/logs, /db-state, /health, /backups; 2026-10-13) ───────

export interface AdminLogLine {
    timestamp: string;
    level: string;
    /** The counter the API returns in every response and stamps on every audit row. */
    request: string;
    context: string;
    message: string;
}

export interface AdminLogResult {
    ok: boolean;
    error: string | null;
    file: string;
    availableDates: string[];
    rows: AdminLogLine[];
    total: number;
    /** true = the file was too big and only its tail was read. Never silent. */
    truncated: boolean;
    linesRead: number;
}

export interface AdminLogQuery {
    date: string;
    q?: string;
    requestID?: string;
    level?: string;
    limit?: number;
    offset?: number;
}

export interface AdminApiBuild {
    version: string | null;
    name: string | null;
    ok: boolean;
    error: string | null;
    startedAt: string;
    uptimeSeconds: number;
    deployedAt: string | null;
}

export interface AdminDbState {
    counts: Record<string, unknown> | null;
    versions: number[];
    /** mysql/currentDBversion.txt on the API host; null when it could not be read. */
    expectedVersion: number | null;
    tables: Array<{ Name: string; ApproxRows: number; UpdatedAt: string | null }>;
    api: AdminApiBuild;
    /** `ok: false` = the API could not read mysql/ -- "could not look", never "nothing pending". */
    repo: { root: string; ok: boolean; error: string | null; transformCount: number; procCount: number };
    pendingMigrations: Array<{ file: string; targetVersion: number | null; modifiedAt: string }>;
    missingProcs: Array<{ name: string; group: string; file: string; modifiedAt: string }>;
    staleProcs: Array<{ name: string; group: string; file: string; modifiedAt: string; lastAltered: string }>;
    orphanProcs: Array<{ name: string; lastAltered: string }>;
}

export interface AdminHealthCheck {
    key: string;
    label: string;
    status: 'ok' | 'warn' | 'fail' | 'skip';
    ms: number;
    detail: string;
    proves: string;
}

export interface AdminBackupFile {
    tier: string;
    name: string;
    bytes: number;
    modifiedAt: string;
}

/** `readable: false` is NOT "no backups" -- it is "could not look". */
export interface AdminBackupScan {
    dir: string;
    readable: boolean;
    error: string | null;
    tiers: Array<{ tier: string; count: number; bytes: number; newest: string | null; oldest: string | null }>;
    newest: AdminBackupFile | null;
    files: AdminBackupFile[];
    strays: string[];
}

// ── platform screens: dashboard, notifications, ref data ──────────────────────

export interface AdminDashboardKpi {
    UsersTotal: number; UsersActive: number; UsersUnverified: number; UsersErased: number; Staff: number;
    Signups7d: number; Signups30d: number; SignedIn7d: number; LiveSessions: number;
    ClubsRequested: number; ClubsSetup: number; ClubsActive: number; ClubsPaused: number; ClubsClosed: number;
    ClubStaffPeople: number; Children: number; GuardianLinks: number; InvitesPending: number; GuardianInvitesPending: number;
    ContractsSigned: number;
    DeletionOpen: number; Alerts24h: number; PushTokens: number;
    MaintenanceEnabled: string | null;
}

/**
 * Severity 1 = act now, 2 = soon, 3 = look. Link is a console path. Title and Detail are the
 * API's English; the console words a known Kind itself from RefID / N / Subject / Note.
 */
export interface AdminAttentionItem {
    Severity: number;
    /** 'deletion' | 'locked' | 'club' (paused) | 'contract' (active without a signed DPA); any other: show Title / Detail as they come. */
    Kind: string;
    Title: string;
    Detail: string;
    Link: string;
    Since: string | null;
    /** The row's id: RequestID, UserID, ClubID. Absent from an API older than the console. */
    RefID?: number | null;
    /** deletion: the request's age in days; locked: failed sign-ins; otherwise 0. */
    N?: number | null;
    /** locked: the e-mail; club and contract: the club's short name. */
    Subject?: string | null;
    /** Not used yet ('' ). */
    Note?: string | null;
}

export interface AdminSeriesRow { Series: string; Day: string; N: number }

export interface AdminNotificationRow {
    NotificationID: number; UserID: number; Email: string | null; FromUserID: number | null; FromEmail: string | null;
    Type: string; RefID: number | null; Message: string; IsRead: number; IsDeleted: number; DateLC: string;
}

export interface AdminPushTokenRow {
    UserDeviceTokenID: number; UserID: number; Email: string | null; UserActivity: number | null;
    Platform: string; DeviceID: string; AppVersion: string | null; TokenMasked: string; TokenLength: number;
    /** 0 = not an Expo token: PushService deletes it on its next send attempt. */
    Expo: number; LastSeenLC: string; DateLC: string; StaleDays: number;
}

export interface AdminRefData {
    /** Active = offered to accounts (hr, en, de, it; the LangID numbering is the one ported from weAndMe). */
    languages: Array<{ LangID: number; LangISO: string; LangName: string; Active: number; DateLC: string; Users: number }>;
    themes: Array<{ ThemeID: number; ThemeName: string; DateLC: string; Users: number }>;
}

/** One row of GET /admin/mail-log (DB 29). Sent: 1 sent, 0 failed, 2 suppressed. */
export interface AdminMailLogRow {
    MailLogID: number; RequestID: string; Kind: string; ToMail: string; UserID: number | null;
    Subject: string; Sent: number; MessageID: string | null; Reason: string | null;
    Attachment: string | null; DateLC: string; BodyPreview: string | null; BodyTruncated: number;
    /**
     * Task 31: SES's own id of the sent mail, and what SES told us afterwards -- bounce (permanent) | softbounce | complaint | delivery --
     * and when. Null until an event comes (locally always: nothing is sent).
     */
    SesID?: string | null; Event?: string | null; EventAt?: string | null;
}

/** What POST /storage/admin/sweep answers (S3SweepService.run). */
export interface AdminSweepReport {
    dryRun: boolean;
    /** false = no bucket configured on this API: nothing was looked at. */
    s3Enabled: boolean;
    scanned: number;
    referenced: number;
    /** Unreferenced but younger than 24 hours, so left alone this time. */
    tooYoung: number;
    orphanCount: number;
    orphanBytes: number;
    /** The first 200. */
    orphans: Array<{ key: string; size: number; lastModified: string }>;
    deleted: number;
    /** Set when deleting was refused, or the listing failed. */
    refused: string | null;
}

/** One guardian link as GET /persons/admin/users/:id/guardians lists it. */
export interface AdminGuardianLink {
    GuardianID: number;
    PersonID: number;
    ChildName: string;
    BirthDate: string | null;
    AdultUserID: number;
    AdultName: string;
    Relation: string;
    Level: 'full' | 'helper';
    CreatedAt: string;
}

export const useAdminService = () => {
    const { get, post, put, delete: del } = useApiClient();

    const users = (query: AdminListQuery = {}): Promise<ApiResponse<AdminPage<AdminUserRow>>> =>
        get<AdminPage<AdminUserRow>>(`/api/v1/user/admin/list${buildQuery(query)}`);

    // ── the account-deletion queue (ver13_to_ver14, busLine's console) ─────────
    const deletionRequests = (query: { status: number; limit?: number; offset?: number }): Promise<ApiResponse<AdminPage<AdminDeletionRequestRow>>> => {
        const params = new URLSearchParams({ status: String(query.status) });
        if (query.limit != null) params.set('limit', String(query.limit));
        if (query.offset != null) params.set('offset', String(query.offset));
        return get<AdminPage<AdminDeletionRequestRow>>(`/api/v1/user/admin/deletion-requests?${params.toString()}`);
    };

    /**
     * The person's whole export. Taking it is what unblocks the erase (ExportedAt).
     * Behind the password (@RequireReauth): `reauthProof` from ActionButton.
     */
    const exportUser = (userID: number, reauthProof?: string): Promise<ApiResponse<AdminDataExport>> =>
        get<AdminDataExport>(`/api/v1/user/admin/${userID}/export`, reauthHeaders(reauthProof));

    /** A request that arrived by e-mail becomes a queue row like any other. */
    const fileDeletionRequest = (userID: number, source: 'email' | 'console', reason: string): Promise<ApiResponse<{ RequestID: number; AlreadyOpen: number }>> =>
        post<{ RequestID: number; AlreadyOpen: number }>(`/api/v1/user/admin/${userID}/deletion-request`, { Source: source, Reason: reason });

    /** IRREVERSIBLE. `confirmEmail` must be what the operator TYPED. Behind the password. */
    const eraseUser = (userID: number, confirmEmail: string, requestID: number, reauthProof?: string): Promise<ApiResponse<AdminEraseSummary>> =>
        post<AdminEraseSummary>(`/api/v1/user/admin/${userID}/erase`, { ConfirmEmail: confirmEmail, RequestID: requestID }, reauthHeaders(reauthProof));

    /** Closes a request WITHOUT erasing: 2 refused, 3 closed. The note is required. */
    const resolveDeletionRequest = (requestID: number, status: 2 | 3, note: string): Promise<ApiResponse<{ RequestID: number; Status: number }>> =>
        post<{ RequestID: number; Status: number }>(`/api/v1/user/admin/deletion-requests/${requestID}/resolve`, { Status: status, Note: note });

    // ── System page (DB 23): runtime switches and the audit trail ───────────────
    const flags = (): Promise<ApiResponse<AdminFlags>> => get<AdminFlags>('/api/v1/admin/flags');

    /**
     * Only the fields given change. Audited on the API (flags.set). Maintenance ON is
     * behind the password; anything else ignores `reauthProof`.
     */
    const setFlags = (patch: { MaintenanceEnabled?: 0 | 1; MaintenanceMessage?: string }, reauthProof?: string): Promise<ApiResponse<AdminFlags>> =>
        put<AdminFlags>('/api/v1/admin/flags', patch, reauthHeaders(reauthProof));

    // ── the books' "Nacrt" (task 23): the accountant confirmed a book's columns -- confirming is behind the password, audited ──
    const books = (): Promise<ApiResponse<{ books: AdminBook[] }>> => get<{ books: AdminBook[] }>('/api/v1/admin/books');
    const bookConfirm = (book: AdminBook['Book'], confirmed: boolean, reauthProof?: string): Promise<ApiResponse<{ ConfigKey: string; Before: string; After: string }>> =>
        put<{ ConfigKey: string; Before: string; After: string }>(`/api/v1/admin/books/${book}`, { Confirmed: confirmed ? 1 : 0 }, reauthHeaders(reauthProof));

    // ── the jobs worker: every daily step and minute job, their runs, "run now" ──
    const dailyJob = (): Promise<ApiResponse<DailyJobStatus>> => get<DailyJobStatus>('/api/v1/admin/jobs');

    /** One job now, forced (idempotent), audited (jobs.run); `asOf` another day: a daily step, the API's code profile only. */
    const runDailyStep = (step: string, asOf?: string): Promise<ApiResponse<DailyJobRunResult>> =>
        post<DailyJobRunResult>('/api/v1/admin/jobs/run', asOf ? { Step: step, AsOf: asOf } : { Step: step });

    // ── Announcements page (DB 25): the Home card every app build shows ─────────
    const announcements = (): Promise<ApiResponse<{ announcements: AdminAnnouncementRow[]; texts: AdminAnnouncementText[] }>> =>
        get<{ announcements: AdminAnnouncementRow[]; texts: AdminAnnouncementText[] }>('/api/v1/admin/announcements');

    /** Audited on the API (announcement.save). */
    const saveAnnouncement = (body: AdminAnnouncementSave): Promise<ApiResponse<{ AnnouncementID: number }>> =>
        put<{ AnnouncementID: number }>('/api/v1/admin/announcements', body);

    const actions = (query: AdminListQuery & { targetType?: string; targetID?: number } = {}): Promise<ApiResponse<AdminPage<AdminActionRow>>> => {
        const params = new URLSearchParams();
        if (query.targetType) params.set('targetType', query.targetType);
        if (query.targetID) params.set('targetID', String(query.targetID));
        if (query.limit != null) params.set('limit', String(query.limit));
        if (query.offset != null) params.set('offset', String(query.offset));
        const qs = params.toString();
        return get<AdminPage<AdminActionRow>>(`/api/v1/admin/actions${qs ? `?${qs}` : ''}`);
    };

    // ── one account (2026-10-13) ────────────────────────────────────────────────
    /** Everything about one account. Audited on the API (user.view). */
    const userDetail = (userID: number): Promise<ApiResponse<AdminUserDetail>> =>
        get<AdminUserDetail>(`/api/v1/user/admin/${userID}`);

    /** Signs them out of every device. Audited (user.sessions_revoke). */
    const revokeAllSessions = (userID: number): Promise<ApiResponse<{ SessionsRevoked: number }>> =>
        post<{ SessionsRevoked: number }>(`/api/v1/user/admin/${userID}/sessions/revoke-all`, {});

    /** Clears the failed sign-in counter (over 10 locks sign-in). Audited (user.clear_retry). */
    const clearRetry = (userID: number): Promise<ApiResponse<{ RetryNrBefore: number }>> =>
        post<{ RetryNrBefore: number }>(`/api/v1/user/admin/${userID}/clear-retry`, {});

    /** Mails them the "Forgot password" link. Audited (user.password_reset). */
    const sendPasswordReset = (userID: number): Promise<ApiResponse<{ Sent: number }>> =>
        post<{ Sent: number }>(`/api/v1/user/admin/${userID}/password-reset`, {});

    // ── Release & configuration (2026-10-13) ───────────────────────────────────
    const configList = (): Promise<ApiResponse<{ rows: AdminConfigRow[] }>> =>
        get<{ rows: AdminConfigRow[] }>('/api/v1/admin/config');

    /** One row. A floor (min_required_version*) is behind the password. Audited (config.set). */
    const configSet = (key: string, value: string, reauthProof?: string): Promise<ApiResponse<{ ConfigKey: string; Before: string; After: string }>> =>
        put<{ ConfigKey: string; Before: string; After: string }>('/api/v1/admin/config', { Key: key, Value: value }, reauthHeaders(reauthProof));

    // ── platform screens ────────────────────────────────────────────────────────
    const dashboard = (): Promise<ApiResponse<{ kpi: AdminDashboardKpi | null; attention: AdminAttentionItem[] }>> =>
        get<{ kpi: AdminDashboardKpi | null; attention: AdminAttentionItem[] }>('/api/v1/admin/dashboard');

    const timeSeries = (days: number): Promise<ApiResponse<{ days: number; rows: AdminSeriesRow[] }>> =>
        get<{ days: number; rows: AdminSeriesRow[] }>(`/api/v1/admin/timeseries?days=${String(days)}`);

    const notifications = (query: AdminListQuery & { type?: string; state?: string; userID?: number }): Promise<ApiResponse<AdminPage<AdminNotificationRow>>> => {
        const params = new URLSearchParams();
        if (query.q?.trim()) params.set('q', query.q.trim());
        if (query.type) params.set('type', query.type);
        if (query.state) params.set('state', query.state);
        if (query.userID) params.set('userID', String(query.userID));
        if (query.limit != null) params.set('limit', String(query.limit));
        if (query.offset != null) params.set('offset', String(query.offset));
        return get<AdminPage<AdminNotificationRow>>(`/api/v1/admin/notifications?${params.toString()}`);
    };

    const pushTokens = (userID = 0): Promise<ApiResponse<{ rows: AdminPushTokenRow[] }>> =>
        get<{ rows: AdminPushTokenRow[] }>(`/api/v1/admin/push-tokens${userID ? `?userID=${String(userID)}` : ''}`);

    /** Audited (push.token.delete). The device registers again on its next launch. */
    const pushTokenDelete = (tokenID: number): Promise<ApiResponse<unknown>> =>
        del<unknown>(`/api/v1/admin/push-tokens/${tokenID}`);

    /** Audited (push.token.test). Goes to every device the OWNER has registered. */
    const pushTokenTest = (tokenID: number): Promise<ApiResponse<{ UserID: number; Email: string | null; Devices: number }>> =>
        post<{ UserID: number; Email: string | null; Devices: number }>(`/api/v1/admin/push-tokens/${tokenID}/test`, {});

    const mailLog = (query: AdminListQuery & { kind?: string; status?: string; userID?: number; from?: string; to?: string }): Promise<ApiResponse<AdminPage<AdminMailLogRow>>> => {
        const params = new URLSearchParams();
        if (query.q?.trim()) params.set('q', query.q.trim());
        for (const k of ['kind', 'status', 'from', 'to'] as const) if (query[k]) params.set(k, String(query[k]));
        if (query.userID) params.set('userID', String(query.userID));
        if (query.limit != null) params.set('limit', String(query.limit));
        if (query.offset != null) params.set('offset', String(query.offset));
        return get<AdminPage<AdminMailLogRow>>(`/api/v1/admin/mail-log?${params.toString()}`);
    };

    const refData = (): Promise<ApiResponse<AdminRefData>> => get<AdminRefData>('/api/v1/admin/ref-data');

    /** Renames a language or a theme -- the name only. Audited (refdata.*.set). */
    const refRename = (kind: 'language' | 'theme', id: number, name: string): Promise<ApiResponse<unknown>> =>
        put<unknown>(`/api/v1/admin/ref-data/${kind}/${id}`, { Name: name });

    // ── operations ──────────────────────────────────────────────────────────────
    const logs = (query: AdminLogQuery): Promise<ApiResponse<AdminLogResult>> => {
        const params = new URLSearchParams({ date: query.date });
        if (query.q?.trim()) params.set('q', query.q.trim());
        if (query.requestID?.trim()) params.set('requestID', query.requestID.trim());
        if (query.level) params.set('level', query.level);
        if (query.limit != null) params.set('limit', String(query.limit));
        if (query.offset != null) params.set('offset', String(query.offset));
        return get<AdminLogResult>(`/api/v1/admin/logs?${params.toString()}`, undefined, { timeoutMs: 30000 });
    };
    const dbState = (): Promise<ApiResponse<AdminDbState>> => get<AdminDbState>('/api/v1/admin/db-state');
    /** On demand only: two of the checks authenticate against an external service. */
    const health = (): Promise<ApiResponse<{ checkedAt: string; checks: AdminHealthCheck[] }>> =>
        get<{ checkedAt: string; checks: AdminHealthCheck[] }>('/api/v1/admin/health', undefined, { timeoutMs: 30000 });
    const backups = (): Promise<ApiResponse<AdminBackupScan>> => get<AdminBackupScan>('/api/v1/admin/backups');

    // ── S3 cleanup ──────────────────────────────────────────────────────────────
    /**
     * The orphan sweep. `apply` false is a dry run that only reports; true deletes, from
     * a FRESH scan the API makes itself, never from a list sent by this console. Both
     * are audited (storage.sweep.dry_run / .apply).
     */
    const s3Sweep = (apply: boolean, reauthProof?: string): Promise<ApiResponse<AdminSweepReport>> =>
        post<AdminSweepReport>('/api/v1/storage/admin/sweep', { Apply: apply ? 1 : 0 }, reauthHeaders(reauthProof), { timeoutMs: 120000 });

    // ── the password step-up ────────────────────────────────────────────────────
    /**
     * Checks the caller's own password; the proof goes to the @RequireReauth calls. POST /user/reauth works for every
     * signed-in user: our admin, and a club's president for the bank accounts and the president's role (later the
     * criminal-record data, task 21).
     */
    const reauth = (password: string): Promise<ApiResponse<{ ReauthProof: string; ExpiresInSeconds: number; ExpiresAt: string }>> =>
        post<{ ReauthProof: string; ExpiresInSeconds: number; ExpiresAt: string }>('/api/v1/user/reauth', { Password: password });

    /** The children one account is tied to, each with ALL its adults (audited as guardian.view). */
    const guardiansOfUser = (userID: number): Promise<ApiResponse<{ links: AdminGuardianLink[] }>> =>
        get(`/api/v1/persons/admin/users/${userID}/guardians`);
    /** Remove a link, a guardian's included: the step-up proof, audited (guardian.remove). */
    const guardianRemove = (guardianID: number, reauthProof?: string): Promise<ApiResponse<{ GuardianID: number; PersonErased: number }>> =>
        del(`/api/v1/persons/admin/guardians/${guardianID}`, reauthProof ? { 'X-Reauth-Proof': reauthProof } : undefined);

    return {
        guardiansOfUser, guardianRemove,
        dashboard, timeSeries, notifications, mailLog, pushTokens, pushTokenDelete, pushTokenTest, refData, refRename,
        logs, dbState, health, backups,
        configList, configSet,
        reauth, s3Sweep, userDetail, revokeAllSessions, clearRetry, sendPasswordReset,
        users, deletionRequests, exportUser, fileDeletionRequest, eraseUser, resolveDeletionRequest,
        flags, setFlags, dailyJob, runDailyStep, actions, announcements, saveAnnouncement, books, bookConfirm,
    };
};
