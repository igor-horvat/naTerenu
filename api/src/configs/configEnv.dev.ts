import { envFlag } from './envFlag';
import { IEnvConfig } from './configEnv.interface';
import { HOSTS_DEV as H } from './hosts';

// DEVELOPMENT profile -- ~/naTerenu_dev on the server, pm2 `naTerenuApiDev`,
// NODE_ENV=development (in that home's .env), port 5191 behind api.dev.naterenu.app (hosts.ts),
// database naTerenu_dev. Its twin is configEnv.prod.ts. Same box, separate home,
// separate .env, separate secrets, separate bucket. docs/RUNBOOK-environments.md.
//
// `||` (not `??`) so an empty string in .env also falls back to the placeholder --
// which src/loadEnv.ts refuses to start with. The dev API is public too, so it
// gets real secrets of its own (bin/ensureSecrets.sh), never prod's.
const jwtSecret = process.env.JWT_SECRET || 'CHANGE_ME_DEV_JWT_SECRET';
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || 'CHANGE_ME_DEV_JWT_REFRESH_SECRET';
const appCookieSecret = process.env.COOKIE_SECRET || 'CHANGE_ME_DEV_COOKIE_SECRET';

// Deploy home on the server; see configEnv.prod.ts.
const serverRoot = (process.env.SERVER_ROOT || '/home/ec2-user/naTerenu_dev').replace(/\/+$/, '');

export const configEnvDev: IEnvConfig = {
    config: 'dev',
    api: {
        httpPort: 5191,
        listenHost: '127.0.0.1', // loopback only: the api.dev.naterenu.app vhost on this box is the one caller
        prefix: 'api',
        version: 'v1',
        trustProxyHops: 1,     // behind one reverse proxy (Apache)
    },
    mails: {
        spamanje: 1,
        // Amazon SES, same as prod (see configEnv.prod.ts). The dev home may use
        // its own SMTP credentials or prod's -- they only authorise sending, they
        // do not name an environment. While the SES account is still in the
        // sandbox, dev can only mail addresses verified in SES, which is exactly
        // right for a test environment.
        sendMailServer: process.env.SMTP_HOST || 'email-smtp.eu-central-1.amazonaws.com',
        sendMailPort: Number(process.env.SMTP_PORT || 465),
        // A different display name, so a dev mail is recognisable in an inbox.
        sendMailFrom: process.env.MAIL_FROM || '"Na Terenu (dev)" <noreply@naterenu.app>',
        sendMailAuthMail: process.env.SMTP_USER ?? '',
        sendMailAuthPass: process.env.SMTP_PASS ?? '',
        sendMailReplayTo: 'support@naterenu.app',
        sendNotificationMailTo: 'info@naterenu.app',
    },
    directorys: {
        // logsDir MUST end in '/': configWinston.ts appends the year/month to it.
        rootOfApp: `${serverRoot}/working/`,
        logsDir: `${serverRoot}/logs/`,
    },
    tokens: {
        secret: jwtSecret,
        tokenExpiresIn: '8h',     // the console (api/CLAUDE.md "Sessions": the same in every app)
        appTokenExpiresIn: '30d', // the phone app and its web build: signed in while opened once in 30 days
        secretRefresh: jwtRefreshSecret,
        refreshTokenExpiresIn: '36h',
    },
    cookie: {
        useSecretCookie: false,
        secretCookie: appCookieSecret,
        // The dev API is api.dev.naterenu.app, so its cookie stays under .dev.naterenu.app --
        // the production API on api.naterenu.app never sees a dev refresh token.
        domain: `.${H.web}`,
        path: '/',
    },
    database: {
        // ONLY from the environment (~/naTerenu_dev/.env); see configEnv.prod.ts.
        host:     process.env.DB_HOST     ?? '',
        port:     process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
        user:     process.env.DB_USER     ?? '',
        password: process.env.DB_PASSWORD ?? '',
        db:       process.env.DB_NAME     ?? '',
    },
    cors: {
        // EXACTLY the origins of PLAN §1.3 / §1.5 (hosts.ts): the app's web build, the
        // two consoles (ours and the clubs', task 75) and the site. The phone app sends no Origin.
        accConAllowOrigin: [
            `https://${H.app}`,
            `https://${H.admin}`,
            `https://${H.klub}`,
            `https://${H.web}`,
        ],
    },
    fixLinks: {
        newPasswordLink: `https://${H.web}/newpassword/`,
        verifyEMailLink: `https://${H.web}/verifyemail/`,
        inviteLink: `https://${H.web}/invite/`,
        slipLink: `https://${H.web}/u/`,
        claimLink: `https://${H.app}/p/`,
        scheduleLink: `https://${H.app}/raspored`,
        announcementLink: `https://${H.app}/obavijest/`,
        membershipLink: `https://${H.app}/klubovi/clanstvo/`,
        medicalListLink: `https://${H.app}/klub/lijecnicki`,
        klubLink: `https://${H.klub}`,
    },
    swagger: {
        status: 1,
        path: 'docs',
        url: `https://${H.api}`,
    },
    s3: {
        // Dev's own bucket (or prefix) -- never prod's; see configEnv.prod.ts.
        region:          process.env.AWS_REGION         ?? '',
        bucket:          process.env.AWS_S3_BUCKET      ?? '',
        accessKeyId:     process.env.AWS_ACCESS_KEY_ID  ?? '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? '',
        publicBaseUrl:   process.env.AWS_S3_PUBLIC_BASE_URL
            ?? (process.env.AWS_S3_BUCKET && process.env.AWS_REGION
                ? `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com`
                : ''),
    },

    // Background cron work. Dev runs against its own database and bucket.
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
