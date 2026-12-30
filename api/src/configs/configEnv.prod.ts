import { envFlag } from './envFlag';
import { IEnvConfig } from './configEnv.interface';
import { HOSTS_PROD as H } from './hosts';

// PRODUCTION profile -- ~/naTerenu_prod on the server, pm2 `naTerenuApiProd`,
// NODE_ENV=production (in that home's .env), port 5192 behind api.naterenu.app (hosts.ts), database
// naTerenu_prod. Its twin is configEnv.dev.ts (~/naTerenu_dev, api.dev.naterenu.app,
// naTerenu_dev). Both run on the same box; docs/RUNBOOK-environments.md.
//
// `||` (not `??`) so an empty string in .env also falls back to the placeholder --
// which src/loadEnv.ts then refuses to start with on the server. The secrets MUST
// differ from dev's .env: UserIDs repeat across the two databases (UserID 1 exists
// in both), so a shared JWT_SECRET would make a token minted on dev a valid login
// here. bin/ensureSecrets.sh generates them per home.
const jwtSecret = process.env.JWT_SECRET || 'CHANGE_ME_PROD_JWT_SECRET';
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || 'CHANGE_ME_PROD_JWT_REFRESH_SECRET';
const appCookieSecret = process.env.COOKIE_SECRET || 'CHANGE_ME_PROD_COOKIE_SECRET';

// Deploy home on the server. bin/basicExports.sh derives HOMEDIR from the same
// directory; the deploy unpacks working/, running/, logs/, mysql/ and exports/
// underneath it, so this must track that. Overridable so a differently laid-out
// box does not need a rebuild.
const serverRoot = (process.env.SERVER_ROOT || '/home/ec2-user/naTerenu_prod').replace(/\/+$/, '');

export const configEnvProd: IEnvConfig = {
    config: 'prod',
    api: {
        httpPort: 5192,
        listenHost: '127.0.0.1', // loopback only: the api.naterenu.app vhost on this box is the one caller
        prefix: 'api',
        version: 'v1',
        trustProxyHops: 1,     // behind one reverse proxy (Apache)
    },
    mails: {
        spamanje: 1,
        // Amazon SES over SMTP. SMTP_USER / SMTP_PASS are the SES SMTP
        // credentials (SES console -> SMTP settings -> Create SMTP credentials),
        // which are NOT the IAM access keys the S3 client uses. No fallback for
        // either: the compiled dist/ is what ships, and a literal here would be a
        // password in every archive. Empty means the mail is suppressed and
        // logged, never sent from some other account.
        //
        // The From address must be on an SES-verified domain identity (DKIM CNAMEs
        // + SPF/DMARC in Route 53), and the account must be out of the SES sandbox,
        // or every mail to an unverified recipient is rejected. See the runbook.
        sendMailServer: process.env.SMTP_HOST || 'email-smtp.eu-central-1.amazonaws.com',
        sendMailPort: Number(process.env.SMTP_PORT || 465),
        sendMailFrom: process.env.MAIL_FROM || '"Na Terenu" <noreply@naterenu.app>',
        sendMailAuthMail: process.env.SMTP_USER ?? '',
        sendMailAuthPass: process.env.SMTP_PASS ?? '',
        sendMailReplayTo: 'support@naterenu.app',
        sendNotificationMailTo: 'info@naterenu.app',
    },
    directorys: {
        // Both derive from serverRoot so they cannot drift apart. logsDir MUST end
        // in '/' -- configWinston.ts concatenates the year/month straight onto it.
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
        // Host-only on the API. '.naterenu.app' would also send it to
        // api.dev.naterenu.app, mixing production refresh tokens into dev.
        domain: H.api,
        path: '/',
    },
    database: {
        // ONLY from the environment, in every profile. This file is compiled into
        // dist/, which the export tars and ships, so a literal here is a credential
        // in every archive. DB_HOST, DB_USER, DB_PASSWORD and DB_NAME live in
        // ~/naTerenu_prod/.env; loadEnv refuses to start without all four.
        host:     process.env.DB_HOST     ?? '',
        port:     process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
        user:     process.env.DB_USER     ?? '',
        password: process.env.DB_PASSWORD ?? '',
        db:       process.env.DB_NAME     ?? '',
    },
    cors: {
        // EXACTLY the origins of PLAN §1.3 / §1.5 (hosts.ts): the app's web build, the
        // two consoles (ours and the clubs', task 75) and the site (with www). The phone app sends no Origin.
        accConAllowOrigin: [
            `https://${H.app}`,
            `https://${H.admin}`,
            `https://${H.klub}`,
            `https://${H.web}`,
            ...H.webAliases.map((h) => `https://${h}`),
        ],
    },
    // Baked into mail that will sit in people's inboxes: changing a host here does
    // not invalidate links already sent, so the old one has to keep answering.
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
        // Off in production: the docs enumerate every admin endpoint. The dev API has it.
        status: 0,
        path: 'docs',
        url: `https://${H.api}`,
    },
    s3: {
        // A bucket of its own (not dev's): sharing one would let either
        // environment's cleanup delete the other's files.
        region:          process.env.AWS_REGION         ?? '',
        bucket:          process.env.AWS_S3_BUCKET      ?? '',
        accessKeyId:     process.env.AWS_ACCESS_KEY_ID  ?? '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? '',
        publicBaseUrl:   process.env.AWS_S3_PUBLIC_BASE_URL
            ?? (process.env.AWS_S3_BUCKET && process.env.AWS_REGION
                ? `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com`
                : ''),
    },

    // Background cron work. Single production instance today.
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
