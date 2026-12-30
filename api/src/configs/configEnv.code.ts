import { envFlag } from './envFlag';
import { IEnvConfig } from './configEnv.interface';
import { LOCAL, WEB_LOCAL } from './hosts';

// `||` (not `??`) so an empty string in .env also falls back to the placeholder.
// Without this, `JWT_SECRET=` in .env produces an empty signing key and JWT throws
// "secret or public key must be provided" on every login.
const jwtSecret = process.env.JWT_SECRET || 'CHANGE_ME_CODE_JWT_SECRET';
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || 'CHANGE_ME_CODE_JWT_REFRESH_SECRET';
const appCookieSecret = process.env.COOKIE_SECRET || 'CHANGE_ME_CODE_COOKIE_SECRET';

export const configEnvCode: IEnvConfig = {
    config: 'code',
    api: {
        // 5190 code / 5191 dev / 5192 prod (PLAN §1.3; ~/_mycode/_docs/PORTS.txt).
        // API_PORT (task 30, weAndMe's): a second local API beside the first, for a test that
        // wants two (`API_PORT=5199 bash bin/rehearsal.sh` while `npm run start:dev` keeps
        // 5190). This profile only: the server's code profile is configEnv.example.ts, and dev /
        // prod are fixed. Unset or empty = 5190. The front ends and the e2eTask scripts still
        // call 5190 (hosts.ts LOCAL.api).
        httpPort: Number(process.env.API_PORT || 5190),
        // Every interface, so a phone on the LAN reaches the laptop. Local only:
        // dev and prod bind to 127.0.0.1 behind Apache.
        listenHost: '0.0.0.0',
        prefix: 'api',
        version: 'v1',
        trustProxyHops: 0,     // local dev: connections arrive directly
    },
    mails: {
        // 0 = DO NOT SEND (the default). This is the local profile: a signup or a
        // password reset here is a test, and a test must never put a real message in
        // a real inbox. MAIL_SEND=1 in .env turns sending on for a deliberate test --
        // a switch in .env rather than an edit here, so it cannot be committed or
        // shipped by accident. Remove it from .env afterwards.
        spamanje: envFlag(process.env.MAIL_SEND, false) ? 1 : 0,
        // Amazon SES, the same sender as dev and prod (configEnv.prod.ts). The
        // SMTP credentials are in .env because they are a credential and must not
        // sit in source; with spamanje 0 they are not even used. While the SES
        // account is in the sandbox only SES-verified recipients receive anything.
        sendMailServer: process.env.SMTP_HOST || 'email-smtp.eu-central-1.amazonaws.com',
        sendMailPort: Number(process.env.SMTP_PORT || 465),
        sendMailFrom: process.env.MAIL_FROM || '"Na Terenu (local)" <noreply@naterenu.app>',
        sendMailAuthMail: process.env.SMTP_USER ?? '',
        sendMailAuthPass: process.env.SMTP_PASS ?? '',
        sendMailReplayTo: 'support@naterenu.app',
        sendNotificationMailTo: 'info@naterenu.app',
    },
    directorys: {
        rootOfApp: '/Users/igorhorvat/_mycode/naTerenu/api/',
        logsDir: '/Users/igorhorvat/_mycode/naTerenu/api/logs/',
    },
    tokens: {
        secret: jwtSecret,
        tokenExpiresIn: '4h',     // the console; shorter than dev / prod's 8h (api/CLAUDE.md "Sessions")
        appTokenExpiresIn: '30d', // the phone app and its web build, as on dev / prod (jest tests the expiry with a moved clock)
        secretRefresh: jwtRefreshSecret,
        refreshTokenExpiresIn: '72h',
    },
    cookie: {
        useSecretCookie: false,
        secretCookie: appCookieSecret,
        domain: 'localhost',
        path: '/',
    },
    database: {
        // ONLY from the environment, like dev and prod: DB_HOST, DB_USER,
        // DB_PASSWORD and DB_NAME in api/.env. These used to be literals here so
        // the bin/ scripts could grep them out of this file; the scripts now read
        // the same four keys from .env (resolveDbCreds in bin/basicExports.sh),
        // which is also how they work on the server.
        host:     process.env.DB_HOST     ?? '',
        port:     process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
        user:     process.env.DB_USER     ?? '',
        password: process.env.DB_PASSWORD ?? '',
        db:       process.env.DB_NAME     ?? '',
    },
    cors: {
        // EXACTLY the origins of PLAN §1.3 (hosts.ts LOCAL; ~/_mycode/_docs/PORTS.txt).
        accConAllowOrigin: [
            LOCAL.app,                      // naTerenuApp on Metro 8095 (also `npm run web`)
            LOCAL.appPreview,               // the app's web build, preview 4975
            LOCAL.srv,                      // naTerenuSrv, our build (Vite dev server, 5973)
            LOCAL.srvPreview,               // naTerenuSrv, our build, `vite preview` (4973)
            LOCAL.klub,                     // naTerenuSrv, the clubs' build (`npm run dev:klub`, 5975; task 75)
            LOCAL.klubPreview,              // naTerenuSrv, the clubs' build, `npm run preview:klub` (4976)
            WEB_LOCAL,                      // naTerenuWeb (Vite dev server, 5974): the mailed links
            LOCAL.webPreview,               // naTerenuWeb `vite preview` (4974)
            // The same ports reached over the LAN (a phone on the Wi-Fi) -- a pattern because
            // the LAN address changes. LOCAL PROFILE ONLY: anchored, http-only, private
            // ranges, just these ports. dev/prod keep exact origins.
            /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}:(8095|4975|5973|4973|5975|4976|5974|4974)$/,
            /^http:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}:(8095|4975|5973|4973|5975|4976|5974|4974)$/,
        ],
    },
    fixLinks: {
        // naTerenuWeb renders every link that arrives in a mail (task 04), on 5974
        // locally. Never the API's own GET or the console. Wrong here and sign-up cannot
        // be finished.
        newPasswordLink: `${WEB_LOCAL}/newpassword/`,
        verifyEMailLink: `${WEB_LOCAL}/verifyemail/`,
        inviteLink: `${WEB_LOCAL}/invite/`,
        slipLink: `${WEB_LOCAL}/u/`,
        claimLink: `${LOCAL.app}/p/`,
        scheduleLink: `${LOCAL.app}/raspored`,
        announcementLink: `${LOCAL.app}/obavijest/`,
        membershipLink: `${LOCAL.app}/klubovi/clanstvo/`,
        medicalListLink: `${LOCAL.app}/klub/lijecnicki`,
        klubLink: LOCAL.klub,
    },
    swagger: {
        status: 1,
        path: 'docs',
        url: 'http://localhost'
    },
    // S3 from env. naTerenu's own bucket -- never another project's. With no bucket
    // (the usual local case) files go to disk under api/uploads/ behind the same
    // service (common/s3/s3.service.ts), so uploads work on the Mac.
    s3: {
        region:          process.env.AWS_REGION         ?? '',
        bucket:          process.env.AWS_S3_BUCKET      ?? '',
        accessKeyId:     process.env.AWS_ACCESS_KEY_ID  ?? '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? '',
        publicBaseUrl:   process.env.AWS_S3_PUBLIC_BASE_URL
            ?? (process.env.AWS_S3_BUCKET && process.env.AWS_REGION
                ? `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com`
                : ''),
    },

    // Background cron work.
    worker: {
        // Deletes from S3 -- opt-in only, never on by default.
        s3SweepEnabled: envFlag(process.env.S3_SWEEP_ENABLED, false),
    },
    // Field encryption (PLAN §5.7; common/crypto): AES-256-GCM for OIBs and chat texts, with a
    // keyed hash (HMAC) beside it. One key per profile, 64 hex characters, from .env
    // (bin/ensureSecrets.sh makes it). LOSING IT LOSES THE DATA: docs/RUNBOOK-environments.md
    // says where the copy is kept.
    crypto: {
        fieldKey: process.env.FIELD_ENCRYPTION_KEY ?? '',
    },
}
