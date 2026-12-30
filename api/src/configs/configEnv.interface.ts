export interface IEnvConfigMail {
    spamanje: number; /// slanje maila 0 NE 1 DA
    /**
     * SMTP host. Amazon SES in every profile: email-smtp.<region>.amazonaws.com,
     * overridable with SMTP_HOST.
     */
    sendMailServer: string;
    /**
     * Submission port. 465 = implicit TLS, 587 = STARTTLS. `sendMailSecure` must
     * agree with it (true for 465, false for 587) or the handshake hangs until it
     * times out rather than failing outright. Both are optional; the service
     * defaults to 465/secure, which SES accepts.
     */
    sendMailPort?: number;
    sendMailSecure?: boolean;
    sendMailFrom: string; // '"name" <name@example.com>' -- must be an SES-verified identity
    sendMailAuthMail: string;
    sendMailAuthPass: string;
    sendMailReplayTo: string; // mail na koji ce biti replay
    sendNotificationMailTo: string; // moze biti lista odmaknuta sa 'i@i.hr, m@m.hr'!!!
}

export interface IEnvConfigApi {
    httpPort: number;
    /**
     * Address the HTTP server binds to. '127.0.0.1' on the server: Apache on the
     * same box is the only caller, so 5191/5192 must not answer from outside even
     * if the AWS security group is opened. '0.0.0.0' only for the local `code`
     * profile, which phones on the LAN reach at 192.168.x.x:5190.
     */
    listenHost: string;
    prefix: string;
    version: string;
    /**
     * Number of trusted reverse proxies in front of the API (0 = none). Applied
     * as Express `trust proxy` in main.ts, so `request.ip` -- written by the
     * request log (startEnd.middleware) -- is the client's address from
     * X-Forwarded-For rather than Apache's loopback. Must match the real
     * deployment: too high and a client can put any address it likes in the log.
     */
    trustProxyHops: number;
}
export interface IEnvConfigDir {
    rootOfApp: string;
    // MUST end in '/': configWinston.ts appends the year/month to it directly.
    //
    // saveErrors / requestsDir / responsesDir are gone (2026-10-06). The exception
    // filter used them to write every failed request's full body to disk -- the
    // password of every failed sign-in included. See httpException.filter.ts.
    logsDir: string;
}

export interface IEnvConfigToken {
    // uuid
    secret: string;
    /**
     * The access token of the console, the site and a client that sends no AppName: 8h on dev / prod (the
     * same in every app: api/CLAUDE.md "Sessions"). The console does not renew it (and signs out after 30
     * minutes idle); the site has no sign-in.
     */
    tokenExpiresIn: string;
    /**
     * The phone app's (AppName 'naterenu', its web build too): '30d', the same in every app on this
     * platform. The app renews its token every time it is opened, so it stays signed in while it is opened
     * at least once in this long. Picked by the token's `app` claim (common/auth/sessionLifetime.ts). Must
     * stay within the 31 days UsersRecentlyErasedGet looks back (sessionLifetime.spec.ts).
     */
    appTokenExpiresIn: string;
    // uuid refresh
    secretRefresh: string;
    refreshTokenExpiresIn: string;
}

export interface IEnvConfigCookie {
    useSecretCookie: boolean;
    secretCookie: string;
    domain: string;
    path: string;
}

export interface IEnvConfigDatabase {
    host: string;
    /** DB_PORT; undefined = 3306. */
    port?: number;
    user: string;
    password: string;
    db: string;
}

export interface IEnvConfigCors {
    /**
     * Passed straight to `app.enableCors({ origin })`, which accepts exact strings
     * and RegExps. Use RegExps ONLY in the local `code` profile (e.g. to match any
     * private-LAN dev origin); dev and prod must stay exact strings so a hostile
     * origin can never pattern-match its way in.
     */
    accConAllowOrigin: Array<string | RegExp>;
}

export interface IEnvConfigFixLinks {
    // All on naTerenuWeb (hosts.ts), the only front-end that renders a link arriving from
    // an e-mail. The token follows.
    newPasswordLink: string;
    verifyEMailLink: string;
    /** <web>/invite/ -- an invitation to a club role or to be a child's guardian (PLAN §1.5). */
    inviteLink: string;
    /** <web>/u/ -- the slip by link (PLAN §1.5; task 13): the token follows. Random per charge and payer, noindex. */
    slipLink: string;
    /** <app>/p/ -- the claim code of a club's printed letter (PLAN §1.5; the APP's host, not the site's): the code follows. */
    claimLink: string;
    /** <app>/raspored -- "Raspored" in the app's web build (task 16): where an event's notice and an RSVP reminder mail send. */
    scheduleLink: string;
    /** <app>/obavijest/ -- one club announcement in the app's web build (task 19): its id follows. Where its mail sends. */
    announcementLink: string;
    /** <app>/klubovi/clanstvo/ -- one membership (the child's page) in the app's web build (task 20): the member id follows. Where a medical reminder sends. */
    membershipLink: string;
    /** <app>/klub/lijecnicki -- the medical certificates list in the app's "Klub" mode (task 20): where the weekly digest sends. */
    medicalListLink: string;
    /**
     * The clubs' console (naTerenuSrv's klub build; hosts.ts `klub`, task 75), no trailing slash: where an approved club
     * request sends its president, and where the weekly background mails send the president and the secretary
     * (`/club/board/...` follows). Every mail with it goes to a club's board, never to us (`srvLink` until task 75, our
     * admin's host then).
     */
    klubLink: string;
}

export interface IEnvConfigSwagger {
    status: number; // 0 off 1 on
    path: string;
    url: string;
}

export interface IEnvConfigS3 {
    // Off when bucket/key are blank: files go to the local disk under api/uploads/
    // (common/s3/diskStore.ts) in the code profile.
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
    // Public-read base URL for objects, e.g. "https://<bucket>.s3.<region>.amazonaws.com"
    // (no trailing slash). When set, uploaded object URLs are built off this base.
    publicBaseUrl: string;
}

/**
 * Background cron work, switchable per job. Production is a single instance today; the
 * flag exists so that scaling to several API instances is a deploy change rather than a
 * code change.
 */
export interface IEnvConfigWorker {
    /**
     * `S3_SWEEP_ENABLED` -- the nightly orphan sweep of the file storage (03:47), which
     * DELETES objects nothing in the database points at. OFF unless set, in every
     * profile: deleting from a real bucket is opted into, never inherited.
     * `POST /storage/admin/sweep` works regardless, and is a dry run unless asked to apply.
     */
    s3SweepEnabled: boolean;
}

/**
 * Field encryption (PLAN §5.7; common/crypto/fieldCrypto.ts): one key per profile.
 */
export interface IEnvConfigCrypto {
    /** FIELD_ENCRYPTION_KEY: 64 hex characters (bin/ensureSecrets.sh makes it). Losing it loses the OIBs and chat texts. */
    fieldKey: string;
}

export interface IEnvConfig {
    config: string;
    api: IEnvConfigApi;
    mails: IEnvConfigMail;
    directorys: IEnvConfigDir;
    tokens: IEnvConfigToken;
    cookie: IEnvConfigCookie;
    database: IEnvConfigDatabase;
    cors: IEnvConfigCors;
    fixLinks: IEnvConfigFixLinks;
    swagger: IEnvConfigSwagger;
    s3: IEnvConfigS3;
    worker: IEnvConfigWorker;
    crypto: IEnvConfigCrypto;
}
