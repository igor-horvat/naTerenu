// Loads .env before anything else imports a config profile. Kept in its own
// module because `import './loadEnv'` is guaranteed to run before the imports
// that follow it in main.ts, and configEnv.*.ts reads process.env at import
// time.
//
// Why not plain `import 'dotenv/config'` (what main.ts used until 2026-10-06):
// dotenv resolves `.env` against process.cwd() and never searches upward. On the
// server pm2 runs `<home>/running/main.js` while the .env sits one level up in
// `<home>/` (running/ is `rm -rf`'d on every deploy, so it cannot live there).
// The sibling project lost every env-only variable exactly this way when pm2's
// cwd moved to running/ on a redeploy: blank S3 credentials, and JWT secrets
// falling back to their CHANGE_ME placeholders. Resolving relative to __dirname
// as well makes the load independent of however the process gets started.
import * as path from 'path';
import * as dotenv from 'dotenv';

// First file to define a var wins -- dotenv never overwrites what is already in
// the environment. Missing files are ignored.
const candidates = [
    path.resolve(process.cwd(), '.env'),        // local dev / correct pm2 cwd
    path.resolve(__dirname, '.env'),            // .env beside the build output
    path.resolve(__dirname, '..', '.env'),      // deploy layout: <home>/.env, main.js in <home>/running/
];

for (const file of candidates) {
    dotenv.config({ path: file, quiet: true });
}

const onServer = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'development';

// A missing var here does not crash anything on its own -- it degrades silently
// into a broken feature (dead S3 uploads, no mail, tokens signed with a
// placeholder secret). Say so at boot instead.
const recommended = [
    'JWT_SECRET',
    'JWT_REFRESH_SECRET',
    'COOKIE_SECRET',
    'AWS_REGION',
    'AWS_S3_BUCKET',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    // Amazon SES SMTP credentials. Without them every verification, password
    // reset and invitation mail is suppressed -- which only shows up the first
    // time somebody waits for one, long after boot.
    'SMTP_USER',
    'SMTP_PASS',
];
const missing = recommended.filter((name) => !process.env[name]);

// On the SERVER (production AND development) a missing or placeholder signing
// secret is fatal, not a warning. The profiles fall back to 'CHANGE_ME_...'
// literals, which are in the source and in every shipped dist/, so an API
// signing tokens with one accepts a token anyone can forge -- an admin login for
// whoever reads the code. The dev API is public too (api.dev.naterenu.*), so it
// gets no exemption. Better not to boot at all.
//
// The length floor catches a hand-typed "secret" -- bin/ensureSecrets.sh writes
// 64 hex characters.
const signingSecrets = ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'COOKIE_SECRET'];
const MIN_SECRET_LENGTH = 32;
const badSecrets = signingSecrets.filter((name) => {
    const v = process.env[name] ?? '';
    return v.length < MIN_SECRET_LENGTH || v.startsWith('CHANGE_ME');
});
if (onServer && badSecrets.length > 0) {
    throw new Error(
        `[loadEnv] refusing to start (NODE_ENV=${process.env.NODE_ENV}): ${badSecrets.join(', ')} missing, `
        + `a CHANGE_ME placeholder, or shorter than ${MIN_SECRET_LENGTH} characters. `
        + `Run bin/ensureSecrets.sh in the deploy home. Looked in: ${candidates.join(', ')}.`,
    );
}
// The access and refresh secrets must differ: with one value for both, a token
// minted as one kind verifies as the other.
if (onServer && process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET) {
    throw new Error('[loadEnv] refusing to start: JWT_SECRET and JWT_REFRESH_SECRET are the same value.');
}

// Field encryption (PLAN §5.7; common/crypto): the key that members' OIBs and chat texts are
// encrypted with. A server without it would take those writes and fail them one by one (or,
// worse, somebody would "fix" that by storing plain values) -- refuse to start instead.
if (onServer && !/^[0-9a-fA-F]{64}$/.test((process.env.FIELD_ENCRYPTION_KEY ?? '').trim())) {
    throw new Error('[loadEnv] refusing to start: FIELD_ENCRYPTION_KEY is missing or not 64 hex characters. Run bin/ensureSecrets.sh in the deploy home (and keep the key\'s copy in the password manager: docs/RUNBOOK-environments.md).');
}

if (missing.length > 0) {
    // console, not the Nest logger -- this runs before the logger exists.
    console.warn(
        `[loadEnv] .env not fully loaded. Missing: ${missing.join(', ')}. `
        + `Looked in: ${candidates.join(', ')} (cwd=${process.cwd()}).`,
    );
}

/**
 * The database settings come ONLY from the environment, in every profile -- code,
 * dev and prod. The profiles used to carry literals (the local password, the RDS
 * host), and those were compiled into every dist/ and every export archive. With
 * no fallback the pool would connect with an empty value and fail on the first
 * query, long after boot -- so the server refuses to start instead.
 *
 * A function and not a module-level check, so that only the server pays for it:
 * main.ts calls it before Nest is created.
 */
export function assertDatabaseEnv(): void {
    const dbVars = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
    const missingDb = dbVars.filter((name) => !process.env[name]);
    if (missingDb.length > 0) {
        throw new Error(
            `[loadEnv] refusing to start: ${missingDb.join(', ')} not set (NODE_ENV=${process.env.NODE_ENV ?? 'code'}). `
            + `Put DB_HOST, DB_USER, DB_PASSWORD and DB_NAME in the home's .env. Looked in: ${candidates.join(', ')}.`,
        );
    }
}
