import { envFlag } from './envFlag';
import { IEnvConfig } from './configEnv.interface';

// A template profile with nothing real in it. bin/exportVersionToAWSgen.sh copies
// its compiled form over dist/configs/configEnv.code.js before packing, so the
// archive that ships to the server never carries the laptop's profile.
//
// That is also why the export is named `configEnvCode`: configEnv.ts imports that
// name from './configEnv.code', and on the server './configEnv.code' IS this file.
// It was `configCode` until 2026-10-06, so the server's code profile resolved to
// undefined.
const jwtSecret = process.env.JWT_SECRET || 'CHANGE_ME_EXAMPLE_JWT_SECRET';
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || 'CHANGE_ME_EXAMPLE_JWT_REFRESH_SECRET';
const appCookieSecret = process.env.COOKIE_SECRET || 'CHANGE_ME_EXAMPLE_COOKIE_SECRET';

export const configEnvCode: IEnvConfig = {
    config: 'example',
    api: {
        httpPort: 5999,
        listenHost: '127.0.0.1',
        prefix: 'api',
        version: 'v1',
        trustProxyHops: 0,
    },
    mails: {
        spamanje: 0,
        sendMailServer: process.env.SMTP_HOST || 'email-smtp.eu-central-1.amazonaws.com',
        sendMailPort: Number(process.env.SMTP_PORT || 465),
        sendMailFrom: '"example" <example@example.com>',
        sendMailAuthMail: process.env.SMTP_USER ?? '',
        sendMailAuthPass: process.env.SMTP_PASS ?? '',
        sendMailReplayTo: 'example@example.com',
        sendNotificationMailTo: 'example@example.com',
    },
    directorys: {
        rootOfApp: 'rootOfApp/',
        logsDir: './logs/',
    },
    tokens: {
        secret: jwtSecret,
        tokenExpiresIn: '1h',     // the console (dev / prod: 8h; api/CLAUDE.md "Sessions")
        appTokenExpiresIn: '30d', // the phone app and its web build: the same in every app on this platform
        secretRefresh: jwtRefreshSecret,
        refreshTokenExpiresIn: '18h',
    },
    cookie: {
        useSecretCookie: false,
        secretCookie: appCookieSecret,
        domain: 'localhost',
        path: '/',
    },
    database: {
        host:     process.env.DB_HOST     ?? '',
        port:     process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
        user:     process.env.DB_USER     ?? '',
        password: process.env.DB_PASSWORD ?? '',
        db:       process.env.DB_NAME     ?? '',
    },
    cors: {
        accConAllowOrigin: ['http://localhost:4200'],
    },
    fixLinks: {
        newPasswordLink: 'http://localhost:4200/newpassword/',
        verifyEMailLink: 'http://localhost:4200/verifyemail/',
        inviteLink: 'http://localhost:4200/invite/',
        slipLink: 'http://localhost:4200/u/',
        claimLink: 'http://localhost:8095/p/',
        scheduleLink: 'http://localhost:8095/raspored',
        announcementLink: 'http://localhost:8095/obavijest/',
        membershipLink: 'http://localhost:8095/klubovi/clanstvo/',
        medicalListLink: 'http://localhost:8095/klub/lijecnicki',
        klubLink: 'http://localhost:5975',
    },
    swagger: {
        status: 0,
        path: 'docs',
        url: 'http://localhost'
    },
    s3: {
        region: '',
        bucket: '',
        accessKeyId: '',
        secretAccessKey: '',
        publicBaseUrl: '',
    },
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
