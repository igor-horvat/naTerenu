// Task 33: the platform parts Na Terenu has, end to end, through the BUILT API on a THROWAWAY
// MySQL -- weAndMe's api/test/platformAgainstDb.mjs (its task 31) as myMails' task 03 ran it
// (both only read): /check and /health, sign-up, sign-in, renewal, sign-out, a password reset,
// an invitation claimed by a guardian, and the erase.
//
//   cd api && npm run build && npm run test:platform
//   API_PORT=5198 npm run test:platform    # beside a local API that holds 5190
//
// It starts and stops everything itself, and touches nothing it did not make:
//   * a MySQL of its own (/tmp/ntplat-*, 127.0.0.1 on a free port: the API connects by host and
//     port), built as common/testing/throwawayMysql.helperspec.ts builds one -- the time-zone
//     tables, mysql/tables/ in number order, the seed and the treasury's types, every procedure,
//     through one mysql client. No demo: every account is the run's own. Never the Mac's MySQL,
//     never naTerenu_code. Deleted at the end.
//   * the built API (dist/main.js) on the CODE profile, port 5190 (or API_PORT), cwd the temp
//     directory, with EVERY key of api/.env overridden: an exported variable wins over .env
//     (dotenv never overwrites), and each key .env has is exported here -- the throwaway DB's,
//     random secrets and a random field key, or empty. So NOTHING GOES OUT: MAIL_SEND=0 and no
//     SMTP credentials (mail is only logged, twice over), PUSH_SEND=0 (and no device registers a
//     push token), JOBS=0 (no worker, no daily step), no AWS key (files to UPLOADS_DIR in the
//     temp directory). Every address is @example.com, and the run STOPS at its first mail if the
//     API did not log it as suppressed (MailLog Sent 2).
//   * the code profile writes its log into api/logs/ (configEnv.code.ts), as the rehearsal's API
//     does; the run reads what it added there and the API's own output, and fails on any password
//     or token of the run.
//
// Nothing printed here is a credential: tokens and passwords stay in memory.
// Left out of weAndMe's checks, and why: a new account's modules, the household and its
// invitation (Na Terenu has neither: persons and guardian links instead -- the guardian
// invitation below is its invitation), store billing and a plan given by hand (none: a club's
// plan is the console's, not an account's), the admin dashboard (not ported), the version floor
// raised in AppConfig for one call (an empty AppConfig's floor 0.0.1 serves), the before/after
// row counts and checksums and the expired sessions put back (the database is thrown away: the
// check is that it is gone). The clubs, roles, members and every flow on top are the
// rehearsal's (bin/rehearsal.sh) and the e2eTaskNN.sh scripts'.

import { spawn, spawnSync } from 'child_process';
import { createRequire } from 'module';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { closeSync, existsSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync } from 'fs';
import { createServer } from 'net';
import { fileURLToPath } from 'url';
import path from 'path';

const require = createRequire(import.meta.url);
const mysql = require('mysql2/promise');

const API_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// configEnv.code.ts's httpPort: 5190, or API_PORT (task 30), which the API started below is
// given too -- so this run can sit beside a local API that holds 5190.
const PORT = Number(process.env.API_PORT || 5190);
const BASE = `http://127.0.0.1:${PORT}/api/v1`;
const ORIGIN = new URL(BASE).origin;
const API_VERSION = JSON.parse(readFileSync(path.join(API_DIR, 'package.json'), 'utf8')).version;
const DB_VERSION = Number(readFileSync(path.join(API_DIR, 'mysql', 'currentDBversion.txt'), 'utf8').trim());
const DB_NAME = 'naTerenu_platform';                 // never naTerenu_code
const APP = 'naterenu';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

// ---- before anything starts ---------------------------------------------------------
function refuse(why) { console.error(`Refusing: ${why}`); process.exit(2); }
const MAIN = path.join(API_DIR, 'dist', 'main.js');
if (!existsSync(MAIN)) refuse('no dist/main.js -- run `npm run build` first.');
const newest = (dir) => readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.ts') && !f.includes('spec'))
    .reduce((m, f) => Math.max(m, statSync(path.join(dir, f)).mtimeMs), 0);
if (newest(path.join(API_DIR, 'src')) > statSync(MAIN).mtimeMs) refuse('src/ is newer than dist/main.js -- run `npm run build` first.');
const MYSQLD = process.env.TEST_MYSQLD || (existsSync('/usr/local/mysql/bin/mysqld') ? '/usr/local/mysql/bin/mysqld' : 'mysqld');
const MYSQL = process.env.TEST_MYSQL || (existsSync(path.join(path.dirname(MYSQLD), 'mysql')) ? path.join(path.dirname(MYSQLD), 'mysql') : 'mysql');
const TZINFO = path.join(path.dirname(MYSQLD), 'mysql_tzinfo_to_sql');
if (spawnSync(MYSQLD, ['--version']).status !== 0) refuse(`no mysqld (${MYSQLD}); set TEST_MYSQLD / TEST_MYSQL.`);
const portFree = (p) => new Promise((resolve) => {
    const s = createServer().once('error', () => resolve(false)).once('listening', () => s.close(() => resolve(true)));
    s.listen(p, '0.0.0.0');
});
if (!(await portFree(PORT))) {
    refuse(`port ${PORT} is taken (a local API?): stop it (lsof -nP -tiTCP:${PORT} -sTCP:LISTEN | xargs kill), or run beside it: API_PORT=5198 npm run test:platform`);
}
const freePort = () => new Promise((resolve) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });

// ---- tiny harness --------------------------------------------------------------------
let passed = 0;
const failures = [];
function check(name, ok, detail) {
    if (ok) { passed++; return; }
    failures.push(name);
    console.log(`  FAIL ${name}${detail !== undefined ? ` -- ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}
const section = (s) => console.log(`- ${s}`);

// ---- the throwaway MySQL -------------------------------------------------------------
// /tmp, not os.tmpdir(): a Unix socket path must stay under ~104 characters on macOS.
const TMP = mkdtempSync('/tmp/ntplat-');
const SOCKET = path.join(TMP, 's.sock');
const DB_PORT = await freePort();
const DB_USER = 'naTerenuPlatform';
const DB_PASSWORD = randomBytes(18).toString('hex');
// As the helper's server: utf8mb4_unicode_ci, and nothing a throwaway server needs to survive a power cut.
const FAST = ['--skip-log-bin', '--innodb-redo-log-capacity=8M', '--innodb-doublewrite=OFF', '--innodb-flush-log-at-trx-commit=0'];
let mysqld = null;
let api = null;
let apiOut = '';
let db = null;

async function startMysql() {
    const base = path.dirname(path.dirname(MYSQLD));
    const init = spawnSync(MYSQLD, ['--no-defaults', '--initialize-insecure', `--datadir=${path.join(TMP, 'data')}`, `--basedir=${base}`, ...FAST], { encoding: 'utf8' });
    if (init.status !== 0) throw new Error(`mysqld --initialize failed: ${String(init.stderr).slice(-400)}`);
    mysqld = spawn(MYSQLD, ['--no-defaults', `--datadir=${path.join(TMP, 'data')}`, `--basedir=${base}`, `--socket=${SOCKET}`,
        `--port=${DB_PORT}`, '--bind-address=127.0.0.1', '--mysqlx=OFF', `--pid-file=${path.join(TMP, 'p.pid')}`,
        `--log-error=${path.join(TMP, 'err.log')}`, '--innodb-buffer-pool-size=32M', '--performance-schema=OFF',
        '--character-set-server=utf8mb4', '--collation-server=utf8mb4_unicode_ci', ...FAST], { stdio: 'ignore' });
    for (let i = 0; i < 300 && !existsSync(SOCKET); i++) await sleep(100);
    if (!existsSync(SOCKET)) throw new Error('the throwaway mysqld did not start');
}
/** SQL through the mysql client as root, on the socket; throws with its stderr. */
function rootSql(text, database) {
    const r = spawnSync(MYSQL, ['--no-defaults', `--socket=${SOCKET}`, '-uroot', '--default-character-set=utf8mb4', ...(database ? [database] : [])],
        { input: text, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) throw new Error(String(r.stderr).trim());
}
/** The helper's closedLikeEof: a file ended as the client ends it at the end of its input, so files can be joined. */
function closedLikeEof(text) {
    let delim = ';';
    let afterLast = '';
    for (const line of text.split('\n')) {
        const d = /^\s*DELIMITER\s+(\S+)\s*$/i.exec(line);
        if (d) { delim = d[1]; afterLast = ''; continue; }
        const code = line.replace(/(^|\s)--(\s.*)?$/, '').replace(/^\s*#.*$/, '');
        const at = code.lastIndexOf(delim);
        afterLast = at >= 0 ? code.slice(at + delim.length) : `${afterLast}\n${code}`;
    }
    let out = text.endsWith('\n') ? text : `${text}\n`;
    if (afterLast.trim() !== '') out += `${delim}\n`;
    if (delim !== ';') out += 'DELIMITER ;\n';
    return out;
}
/** As the helper (and bin/createTablesInDB.sh + bin/saveProceduresInDB.sh): USE lines out, names with NOT left out. */
function buildSchema() {
    const tz = spawnSync(TZINFO, ['/usr/share/zoneinfo'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (!tz.stdout) throw new Error('mysql_tzinfo_to_sql gave nothing');
    rootSql(tz.stdout, 'mysql');
    rootSql(`CREATE DATABASE ${DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
        CREATE USER '${DB_USER}'@'127.0.0.1' IDENTIFIED BY '${DB_PASSWORD}';
        GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'127.0.0.1';`);
    const strip = (file) => readFileSync(file, 'utf8').split('\n').filter((l) => !/^USE /.test(l)).join('\n');
    const load = (files) => {
        try { rootSql(files.map((f) => closedLikeEof(strip(f))).join(''), DB_NAME); }
        catch (err) { throw new Error(`${path.relative(API_DIR, files[0])}${files.length > 1 ? ' ...' : ''}: ${err.message}`); }
    };
    const tables = path.join(API_DIR, 'mysql', 'tables');
    load(readdirSync(tables).filter((f) => f.endsWith('.sql') && !f.includes('NOT'))
        .sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0) || a.localeCompare(b)).map((f) => path.join(tables, f)));
    load([path.join(API_DIR, 'mysql', 'defaultData', 'exportDefaultData.sql'), path.join(API_DIR, 'mysql', 'defaultData', 'treasuryTypes.sql')]);
    const procs = path.join(API_DIR, 'mysql', 'proc');
    for (const dir of readdirSync(procs).filter((d) => !d.includes('NOT')).sort()) {
        load(readdirSync(path.join(procs, dir)).filter((f) => f.endsWith('.sql')).sort().map((f) => path.join(procs, dir, f)));
    }
}

// ---- the API, on the code profile, every .env key overridden -------------------------
function apiEnv() {
    const env = { ...process.env };
    delete env.NODE_ENV;                              // unset = the code profile (configEnv.ts)
    // Every key api/.env has, blank first: nothing of .env reaches this API.
    const envFile = path.join(API_DIR, '.env');
    if (existsSync(envFile)) {
        for (const line of readFileSync(envFile, 'utf8').split('\n')) {
            const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
            if (m) env[m[1]] = '';
        }
    }
    const secret = () => randomBytes(32).toString('hex');
    return Object.assign(env, {
        DB_HOST: '127.0.0.1', DB_PORT: String(DB_PORT), DB_USER, DB_PASSWORD, DB_NAME,
        JWT_SECRET: secret(), JWT_REFRESH_SECRET: secret(), COOKIE_SECRET: secret(),
        FIELD_ENCRYPTION_KEY: secret(), FIELD_ENCRYPTION_KEY_ID: '', FIELD_ENCRYPTION_KEYS_OLD: '', FIELD_HASH_KEY: '',
        MAIL_SEND: '0', SMTP_USER: '', SMTP_PASS: '', SMTP_HOST: '127.0.0.1', SMTP_PORT: '9',
        AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '', AWS_SESSION_TOKEN: '', AWS_PROFILE: '', AWS_REGION: '', AWS_S3_BUCKET: '',
        AWS_SHARED_CREDENTIALS_FILE: '/dev/null', AWS_CONFIG_FILE: '/dev/null', UPLOADS_DIR: path.join(TMP, 'uploads'),
        PUSH_SEND: '0', EXPO_ACCESS_TOKEN: '', JOBS: '0',
        DOCS_USER: '', DOCS_PASSWORD: '',
        API_PORT: String(PORT),
    });
}
async function startApi() {
    // cwd: the temp directory, so the cwd's .env is none (loadEnv also reads dist/.. = api/.env,
    // whose every key is overridden above).
    api = spawn(process.execPath, [MAIN], { cwd: TMP, env: apiEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
    api.stdout.on('data', (d) => { apiOut += d; });
    api.stderr.on('data', (d) => { apiOut += d; });
    for (let i = 0; i < 150; i++) {
        if (api.exitCode !== null) break;
        try { if ((await fetch(`${BASE}/health`)).ok) return; } catch { /* not yet */ }
        await sleep(200);
    }
    throw new Error(`the API did not start:\n${apiOut.split('\n').slice(-25).join('\n')}`);
}
async function stopAll() {
    if (api && api.exitCode === null) {
        const gone = new Promise((r) => api.once('exit', r));
        api.kill('SIGTERM');
        await Promise.race([gone, sleep(8000)]);
        if (api.exitCode === null && api.signalCode === null) api.kill('SIGKILL');
    }
    if (db) await db.end().catch(() => undefined);
    if (mysqld && mysqld.exitCode === null) {
        const gone = new Promise((r) => mysqld.once('exit', r));
        mysqld.kill('SIGTERM');
        await Promise.race([gone, sleep(15000)]);
        if (mysqld.exitCode === null && mysqld.signalCode === null) { mysqld.kill('SIGKILL'); await sleep(500); }
    }
    rmSync(TMP, { recursive: true, force: true });
}

// The code profile's own log files (api/logs/<YYYYMM>/<YYYY-MM-DD>.log and .error.log), read
// from where they stood at the start.
const today = new Date();
const pad = (x) => String(x).padStart(2, '0');
const logDir = path.join(API_DIR, 'logs', `${today.getFullYear()}${pad(today.getMonth() + 1)}`);
const logDay = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
const LOGS = [path.join(logDir, `${logDay}.log`), path.join(logDir, `${logDay}.error.log`)]
    .map((file) => ({ file, from: existsSync(file) ? statSync(file).size : 0 }));
function logSince({ file, from }) {
    if (!existsSync(file)) return '';
    const size = statSync(file).size;
    if (size <= from) return '';
    const buf = Buffer.alloc(size - from);
    const fd = openSync(file, 'r');
    try { readSync(fd, buf, 0, buf.length, from); } finally { closeSync(fd); }
    return buf.toString('utf8');
}

// ---- HTTP and the socket -------------------------------------------------------------
async function call(method, p, { token, body, headers = {} } = {}) {
    const h = { ...headers };
    if (token) h.Authorization = `Bearer ${token}`;
    let payload;
    if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(p.startsWith('http') ? p : BASE + p, { method, headers: h, body: payload });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, json, text, code: json?.message ?? null };
}
const ok = (r) => r.status >= 200 && r.status < 300;
// A failed answer is an error body: it never carries a token, so it may be printed.
function expectOk(name, r) { check(name, ok(r), `${r.status} ${r.code ?? r.text.slice(0, 200)}`); return r.json; }
function expectCode(name, r, status, code) {
    check(`${name} -> ${status} ${code}`, r.status === status && String(r.code) === code, `${r.status} ${r.code ?? r.text.slice(0, 200)}`);
}
/** A minimal socket.io v4 client on /realtime (Engine.IO over Node's WebSocket, as bin/socketCheck.js), the token in `auth` as the apps send it (task 32). */
function realtime(token) {
    return new Promise((resolve) => {
        const ws = new WebSocket(`${ORIGIN.replace(/^http/, 'ws')}/socket.io/?EIO=4&transport=websocket`);
        const state = { connected: false, disconnected: false, events: [] };
        Object.defineProperty(state, 'ws', { value: ws, enumerable: false });   // never printed
        ws.onmessage = (m) => {
            const d = String(m.data);
            if (d.startsWith('0')) ws.send(`40/realtime,${JSON.stringify(token ? { token } : {})}`);
            else if (d === '2') ws.send('3');
            else if (d.startsWith('40/realtime')) state.connected = true;
            else if (d.startsWith('41/realtime') || d.startsWith('44/realtime')) state.disconnected = true;
            else if (d.startsWith('42/realtime,')) state.events.push(JSON.parse(d.slice('42/realtime,'.length)));
        };
        ws.onclose = () => { state.disconnected = true; };
        ws.onopen = () => resolve(state);
        ws.onerror = () => resolve(state);
    });
}
const closeAll = (...socks) => { for (const s of socks) { try { s?.ws.close(); } catch { /* closed */ } } };

// ---- the run --------------------------------------------------------------------------
const RUN = randomBytes(3).toString('hex');
const PASSWORD = `Run${RUN}Pass2x`;                  // the API's rule: 8+, lower, upper, digit
const NEW_PASSWORD = `New${RUN}Pass4y`;
const FATHER_PASSWORD = `Dad${RUN}Pass5z`;
const GRAN_PASSWORD = `Gran${RUN}Pass6w`;
const STAFF_PASSWORD = `Staff${RUN}Pass1v`;
const PASSWORDS = [PASSWORD, NEW_PASSWORD, FATHER_PASSWORD, GRAN_PASSWORD, STAFF_PASSWORD];
const E = (tag) => `ntplat-${RUN}-${tag}@example.com`;
const secrets = [];                                   // every token of the run, for the log check
const device = (id) => ({ DeviceId: `ntplat-${RUN}-${id}-000000000000000000`.slice(0, 36), DeviceInfo: `platform test ${id}`, AppVersion: API_VERSION, AppName: APP });
async function login(email, password, dev, version) {
    const r = await call('POST', '/login', { body: { Email: email, Password: password, ...device(dev), ...(version ? { AppVersion: version } : {}) } });
    if (typeof r.json?.Token === 'string') secrets.push(r.json.Token);
    return r;
}
const sql = async (q, p = []) => (await db.query(q, p))[0];
/** A token's claims, NOT verified: only to see that no club or role rides in it. */
const claimsOf = (t) => { try { return JSON.parse(Buffer.from(String(t).split('.')[1] ?? '', 'base64url').toString('utf8')); } catch { return {}; } };
/** The code profile logs a suppressed mail's links: `|mail (code profile, not sent) kind=<kind> links: …`. */
function linkOf(kind, word) {
    const lines = apiOut.split('\n').filter((l) => l.includes(`kind=${kind} links:`));
    const m = [...(lines[lines.length - 1] ?? '').matchAll(new RegExp(`/${word}/([0-9a-fA-F-]{36})`, 'g'))];
    const token = m.length ? m[m.length - 1][1] : null;
    if (token) secrets.push(token);
    return token;
}
let MAIL0 = 0;
/** The newest MailLog row of a kind to an address, of this run. */
async function lastMail(to, kind) {
    return (await sql('SELECT MailLogID, Sent, BodyText, Subject FROM MailLog WHERE ToMail = ? AND Kind = ? AND MailLogID > ? ORDER BY MailLogID DESC LIMIT 1', [to, kind, MAIL0]))[0];
}
async function signUp(email, password, name, surname = 'Platform') {
    return call('POST', '/user/signup', { body: { Email: email, Password: password, Name: name, Surname: surname, AcceptPrivacy: true, AcceptTerms: true, Locale: 'hr' } });
}

let sockA; let sockB; let sockNone; let sockGone;
let exitCode = 0;
try {
    section(`a throwaway MySQL (${TMP}, 127.0.0.1:${DB_PORT}) and the built API on the code profile (:${PORT})`);
    await startMysql();
    buildSchema();
    db = await mysql.createConnection({ host: '127.0.0.1', port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME, dateStrings: true });
    await startApi();
    check('the API did not try SES at boot (no "mail transport" line: sending is off)', !/mail transport/.test(apiOut));

    section('the public /health and /check (task 27, task 30)');
    const health = await call('GET', '/health');
    const h = expectOk('GET /health without a token', health);
    check('/health answers ok, config, version, db, schema, time -- and nothing else',
        JSON.stringify(Object.keys(h ?? {}).sort()) === JSON.stringify(['config', 'db', 'ok', 'schema', 'time', 'version']), h);
    check(`/health: the code profile, version ${API_VERSION}, the throwaway database up at DB ${DB_VERSION}`,
        h?.ok === true && h?.config === 'code' && h?.version === API_VERSION && h?.db === true && h?.schema === DB_VERSION, h);
    check('/health: the server\'s time, ISO UTC, now', typeof h?.time === 'string' && h.time.endsWith('Z') && Math.abs(Date.parse(h.time) - Date.now()) < 60_000, h?.time);
    check('/health names no one', !health.text.includes('@'), health.text);
    const c = expectOk('GET /check (public, always 200)', await call('GET', '/check'));
    check('/check: the API and the database ok, the jobs worker off (JOBS=0)', c?.api === 'ok' && c?.db === 'ok' && c?.jobs === 'off', c);
    const ch = await call('GET', '/check/health');
    check('/check/health is 503 with the timer off (the uptime check would mail)', ch.status === 503, `${ch.status} ${ch.text.slice(0, 120)}`);

    section('the version gate');
    const v = expectOk('GET /check/version current', await call('GET', `/check/version?v=${API_VERSION}&app=${APP}`));
    check(`version ${API_VERSION} passes the gate for the app`, v?.ok === true && v?.app === APP && v?.maintenance?.enabled === false, v);
    const old = expectOk('GET /check/version below the floor', await call('GET', `/check/version?v=0.0.0&app=${APP}`));
    check('0.0.0 is below the floor (0.0.1: AppConfig names none)', old?.ok === false && old?.minVersion === '0.0.1', old);
    expectCode('a sign-in below the floor', await login('nobody@example.com', PASSWORD, 'x', '0.0.0'), 428, '4035');

    section('sign-up (the mother)');
    MAIL0 = Number((await sql('SELECT IFNULL(MAX(MailLogID), 0) m FROM MailLog'))[0].m);
    expectCode('sign-up without the consents', await call('POST', '/user/signup', {
        body: { Email: E('nope'), Password: PASSWORD, Name: 'No', Surname: 'Pe', AcceptPrivacy: false, AcceptTerms: true, Locale: 'hr' },
    }), 406, '115663');
    check('no account was made without them', Number((await sql('SELECT COUNT(*) n FROM Users WHERE Email = ?', [E('nope')]))[0].n) === 0);
    expectOk('POST /user/signup', await signUp(E('mama'), PASSWORD, 'Ana'));
    await sleep(300);
    const vmail = await lastMail(E('mama'), 'verify_email');
    // The safety stop: the first mail of the run, to an @example.com address. Unless the API
    // logged it as suppressed, it sends for real -- nothing more may be mailed.
    if (Number(vmail?.Sent) !== 2) {
        throw new Error(`the API SENDS mail (MailLog Sent ${vmail?.Sent ?? 'none'} for the first mail of the run): stopped before anything else was mailed`);
    }
    check('the verification mail was logged, not sent (Sent 2)', Number(vmail?.Sent) === 2);
    const [mama] = await sql('SELECT UserID, Activity, LangID, Timezone FROM Users WHERE Email = ?', [E('mama')]);
    const mamaID = Number(mama?.UserID ?? 0);
    check('the account: inactive until verified, Croatian, Europe/Zagreb', mamaID > 0 && Number(mama.Activity) === 0 && Number(mama.LangID) === 5 && mama.Timezone === 'Europe/Zagreb', mama);
    const consents = await sql('SELECT DocType, DocVersion FROM UserConsents WHERE UserID = ? ORDER BY DocType', [mamaID]);
    check('both consents recorded at sign-up, with their versions', consents.length === 2 && consents.every((x) => x.DocVersion), consents);
    const [own] = await sql('SELECT (SELECT COUNT(*) FROM Persons WHERE UserID = ?) p, (SELECT COUNT(*) FROM Guardians WHERE AdultUserID = ?) g, (SELECT COUNT(*) FROM ClubRoles WHERE UserID = ?) r', [mamaID, mamaID, mamaID]);
    check('signing up made the account\'s own person, and nothing else', Number(own.p) === 1 && Number(own.g) === 0 && Number(own.r) === 0, own);
    const verifyToken = linkOf('verify_email', 'verifyemail');
    check('the verification link is in the API\'s output only (the site\'s /verifyemail/<uuid>)', !!verifyToken);
    check('the verification token is not in the mail log', verifyToken && !(vmail?.BodyText ?? '').includes(verifyToken), (vmail?.BodyText ?? '').slice(0, 200));
    expectCode('a sign-in before the verification', await login(E('mama'), PASSWORD, 'a'), 406, '100102');

    section('verify (the site\'s POST)');
    expectOk('POST /user/verifyemail', await call('POST', '/user/verifyemail', { body: { Uuid: verifyToken } }));
    const again = await call('POST', '/user/verifyemail', { body: { Uuid: verifyToken } });
    check('the same token again is refused (102501)', again.status === 406 && again.code === '102501', `${again.status} ${again.code}`);
    check('the account is active', Number((await sql('SELECT Activity FROM Users WHERE UserID = ?', [mamaID]))[0].Activity) === 1);

    section('sign-in on two phones, /check/token, the sessions');
    const a = expectOk('sign-in phone A', await login(E('mama'), PASSWORD, 'a'));
    const b = expectOk('sign-in phone B', await login(E('mama'), PASSWORD, 'b'));
    check('the answer: a token and the account, no password', typeof a?.Token === 'string' && Number(a?.UserID) === mamaID
        && !('Password' in (a ?? {})) && !('Salt' in (a ?? {})), { UserID: a?.UserID });
    const claims = claimsOf(a?.Token);
    check('the token carries no club and no club role (PLAN §5.1)', claims.userID === mamaID && !Object.keys(claims).some((k) => /club/i.test(k)), Object.keys(claims));
    check('the phone app\'s sign-in lasts 30 days (task 38: its `app` claim is the AppName naterenu)', claims.app === APP && claims.exp - claims.iat === 30 * 86400, { app: claims.app, life: claims.exp - claims.iat });
    expectCode('a wrong password', await login(E('mama'), 'Wrong9Pass', 'a'), 406, '100208');
    expectCode('an unknown address', await login(E('nobody'), PASSWORD, 'a'), 406, '100105');
    const ct = await call('GET', '/check/token', { token: a.Token });
    check('GET /check/token with the session', ct.status === 200, `${ct.status} ${ct.code}`);
    expectCode('GET /check/token without a token', await call('GET', '/check/token'), 401, '4001');
    const sessions = expectOk('GET /user/sessions', await call('GET', '/user/sessions', { token: a.Token }));
    const list = Array.isArray(sessions) ? sessions : (sessions?.sessions ?? []);
    check('two sessions, one of them this one', list.length === 2 && list.filter((s) => Number(s.IsCurrent) === 1 || s.IsCurrent === true).length === 1, list.length);
    const persons = expectOk('GET /persons', await call('GET', '/persons', { token: a.Token }));
    check('her own person, no children yet', persons?.me?.Name === 'Ana' && Array.isArray(persons?.children) && persons.children.length === 0, persons?.me);

    section('renewal (GET /refresh/token)');
    const [before] = await sql('SELECT ExpiresAt e FROM UserSessions WHERE UserID = ? ORDER BY SessionID LIMIT 1', [mamaID]);
    await sleep(1100);
    const renewed = expectOk('GET /refresh/token', await call('GET', '/refresh/token', { token: a.Token }));
    const tokenA = typeof renewed === 'string' ? renewed : (renewed?.Token ?? null);
    if (tokenA) secrets.push(tokenA);
    check('a new token, the same session', typeof tokenA === 'string' && tokenA !== a.Token && claimsOf(tokenA).jti === claims.jti);
    check('the renewal gives 30 more days from now (the app renews at every open)', claimsOf(tokenA).app === APP && claimsOf(tokenA).exp - claimsOf(tokenA).iat === 30 * 86400
        && claimsOf(tokenA).exp > claims.exp, { exp: claimsOf(tokenA).exp, before: claims.exp });
    expectOk('the renewed token works', await call('GET', '/user/profile/me', { token: tokenA }));
    const [after] = await sql('SELECT ExpiresAt e FROM UserSessions WHERE UserID = ? ORDER BY SessionID LIMIT 1', [mamaID]);
    check('no third session row, the expiry moved on', Number((await sql('SELECT COUNT(*) n FROM UserSessions WHERE UserID = ?', [mamaID]))[0].n) === 2
        && String(after?.e) >= String(before?.e), { before: before?.e, after: after?.e });

    section('sign-out (POST /user/sessions/current/revoke) and the socket');
    sockA = await realtime(tokenA);
    const out = expectOk('phone B signs out', await call('POST', '/user/sessions/current/revoke', { token: b.Token }));
    check('one session ended', Number(out?.SessionsRevoked) === 1, out);
    expectCode('phone B\'s token is refused', await call('GET', '/user/profile/me', { token: b.Token }), 401, '4002');
    expectCode('phone B\'s token does not renew', await call('GET', '/refresh/token', { token: b.Token }), 401, '4002');
    expectOk('phone A still works', await call('GET', '/user/profile/me', { token: tokenA }));
    sockB = await realtime(b.Token);
    sockNone = await realtime(null);
    await sleep(800);
    check('phone A is let in on the socket (auth: { token })', sockA.connected && !sockA.disconnected, sockA);
    check('the signed-out phone B is refused on the socket', sockB.disconnected && sockB.events.length === 0, sockB);
    check('no token is refused on the socket', sockNone.disconnected && sockNone.events.length === 0, sockNone);
    closeAll(sockA, sockB, sockNone);

    section('a password reset (forgot -> new): every session ends');
    expectOk('POST /user/forgotpassword', await call('POST', '/user/forgotpassword', { body: { Email: E('mama') } }));
    await sleep(300);
    const rmail = await lastMail(E('mama'), 'password_reset');
    check('the reset mail was logged, not sent (Sent 2)', Number(rmail?.Sent) === 2, rmail?.Sent);
    const resetToken = linkOf('password_reset', 'newpassword');
    check('the reset link is in the API\'s output only', !!resetToken);
    check('the reset token is not in the mail log', resetToken && !(rmail?.BodyText ?? '').includes(resetToken), (rmail?.BodyText ?? '').slice(0, 200));
    expectCode('the current password as the new one', await call('POST', '/user/newpassword', { body: { Uuid: resetToken, Password: PASSWORD } }), 406, '4024');
    expectOk('POST /user/newpassword', await call('POST', '/user/newpassword', { body: { Uuid: resetToken, Password: NEW_PASSWORD } }));
    expectCode('the same link again', await call('POST', '/user/newpassword', { body: { Uuid: resetToken, Password: `${NEW_PASSWORD}x` } }), 406, '100801');
    await sleep(200);
    expectCode('phone A is signed out by the reset', await call('GET', '/user/profile/me', { token: tokenA }), 401, '4002');
    expectCode('the old password no longer signs in', await login(E('mama'), PASSWORD, 'a'), 406, '100208');
    const m2 = expectOk('the new password signs in', await login(E('mama'), NEW_PASSWORD, 'a'));
    const MAMA = m2?.Token;

    section('an invitation claimed by a guardian (persons and guardian links, PLAN §3.2)');
    const child = expectOk('the mother adds a child (POST /persons/children)', await call('POST', '/persons/children', {
        token: MAMA, body: { Name: 'Luka', Surname: 'Platform', BirthDate: '2016-03-21', Sex: 'm', Relation: 'mother' },
    }));
    const lukaID = Number(child?.PersonID ?? 0);
    check('Luka is hers, she is his first guardian', lukaID > 0 && Number(child?.GuardianID) > 0, child);
    expectCode('she cannot invite her own address', await call('POST', '/persons/invites', {
        token: MAMA, body: { Email: E('mama'), Relation: 'father', ChildIDs: [lukaID] },
    }), 406, '117308');
    const inv = expectOk('she invites the father\'s address, which has no account', await call('POST', '/persons/invites', {
        token: MAMA, body: { Email: E('tata'), Name: 'Ivan', Relation: 'father', ChildIDs: [lukaID] },
    }));
    check('the father is a full guardian, no account yet, and the answer carries no token', inv?.Level === 'full' && Number(inv?.HasAccount) === 0
        && !('Token' in (inv ?? {})) && !JSON.stringify(inv ?? {}).includes('invite/'), inv);
    await sleep(300);
    const imail = await lastMail(E('tata'), 'guardian_invite');
    check('the invitation mail was logged, not sent (Sent 2)', Number(imail?.Sent) === 2, imail?.Sent);
    const inviteToken = linkOf('guardian_invite', 'invite');
    check('the invitation link is in the API\'s output only (the site\'s /invite/<token>)', !!inviteToken);
    check('the invitation token is not in the mail log', inviteToken && !(imail?.BodyText ?? '').includes(inviteToken), (imail?.BodyText ?? '').slice(0, 200));
    const [hashes] = await sql('SELECT (SELECT COUNT(*) FROM GuardianInvites WHERE TokenHash = ?) raw, (SELECT COUNT(*) FROM GuardianInvites WHERE TokenHash = SHA2(?, 256)) hashed', [inviteToken, inviteToken]);
    check('the database holds only the token\'s SHA-256', Number(hashes.raw) === 0 && Number(hashes.hashed) === 1, hashes);
    const page = expectOk('GET /invites/:token (the site\'s page, signed out)', await call('GET', `/invites/${inviteToken}`));
    check('the page: a guardian\'s invitation for Luka, as the father, no account; no ids', page?.Kind === 'guardian' && page?.Children === 'Luka'
        && page?.Relation === 'father' && Number(page?.EmailHasAccount) === 0 && !('InviteID' in (page ?? {})), page);
    expectCode('a made-up token', await call('GET', `/invites/${randomUUID()}`), 406, '117101');
    const before2 = expectOk('the mother\'s children before he answers', await call('GET', '/persons', { token: MAMA }));
    check('nothing attached before he answers', Number(before2?.children?.[0]?.Adults) === 1, before2?.children);
    const claimed = expectOk('the father sets a password on the link (POST /invites/:token/signup)', await call('POST', `/invites/${inviteToken}/signup`, {
        body: { Name: 'Ivan', Surname: 'Platform', Password: FATHER_PASSWORD, AcceptPrivacy: true, AcceptTerms: true, Locale: 'hr' },
    }));
    check('the claim attaches him to Luka (the link proves the address)', claimed?.Kind === 'guardian' && Number(claimed?.Attached) === 1, claimed);
    expectCode('the link is spent', await call('POST', `/invites/${inviteToken}/signup`, {
        body: { Name: 'Ivan', Surname: 'Platform', Password: FATHER_PASSWORD, AcceptPrivacy: true, AcceptTerms: true, Locale: 'hr' },
    }), 406, '117101');
    const f = expectOk('the father signs in at once (the link verified his address)', await login(E('tata'), FATHER_PASSWORD, 'f'));
    const TATA = f?.Token;
    const fp = expectOk('GET /persons as the father', await call('GET', '/persons', { token: TATA }));
    check('the father sees Luka, as a full guardian', fp?.children?.length === 1 && Number(fp.children[0].PersonID) === lukaID
        && fp.children[0].Level === 'full' && fp.children[0].Relation === 'father', fp?.children);
    const lp = expectOk('GET /persons/:id as the father', await call('GET', `/persons/${lukaID}`, { token: TATA }));
    check('Luka\'s adults: names, relations, levels -- never a contact', Array.isArray(lp?.adults) && lp.adults.length === 2
        && !JSON.stringify(lp.adults).includes('@example.com'), lp?.adults);
    // An address that has an account gets an alert and confirms: nothing attaches unasked.
    expectOk('the grandmother signs up', await signUp(E('baka'), GRAN_PASSWORD, 'Marija'));
    await sleep(300);
    const gToken = linkOf('verify_email', 'verifyemail');
    const gpage = await call('GET', `${ORIGIN}/api/v1/user/verifyemail/${gToken}`);
    check('the API\'s GET /user/verifyemail/:uuid (the fallback page) verifies her', gpage.status === 200 && Number((await sql('SELECT Activity FROM Users WHERE Email = ?', [E('baka')]))[0].Activity) === 1,
        `${gpage.status} ${gpage.text.slice(0, 120)}`);
    const g = expectOk('the grandmother signs in', await login(E('baka'), GRAN_PASSWORD, 'g'));
    const ginv = expectOk('the mother invites her (an account already): pratnja', await call('POST', '/persons/invites', {
        token: MAMA, body: { Email: E('baka'), Name: 'Marija', Relation: 'grandmother', ChildIDs: [lukaID] },
    }));
    check('an invitation to confirm, a helper (pratnja)', Number(ginv?.HasAccount) === 1 && ginv?.Level === 'helper', ginv);
    const rec = expectOk('GET /persons/invites/received', await call('GET', '/persons/invites/received', { token: g.Token }));
    check('she sees it waiting: Luka, from Ana', rec?.received?.length === 1 && rec.received[0].Children === 'Luka', rec?.received);
    expectCode('the father cannot take her invitation by its id', await call('POST', `/persons/invites/${rec?.received?.[0]?.InviteID}/decide`, {
        token: TATA, body: { Accept: 1 },
    }), 406, '117101');
    const dec = expectOk('she confirms', await call('POST', `/persons/invites/${rec?.received?.[0]?.InviteID}/decide`, { token: g.Token, body: { Accept: 1 } }));
    check('the link is made', Number(dec?.Accepted) === 1 && Number(dec?.Attached) === 1, dec);
    const gp = expectOk('GET /persons as the grandmother', await call('GET', '/persons', { token: g.Token }));
    check('she sees Luka as a helper only', gp?.children?.length === 1 && gp.children[0].Level === 'helper', gp?.children);

    section('the erase: the father\'s deletion request, our admin\'s erase behind the step-up');
    const tataID = Number(f?.UserID ?? 0);
    sockGone = null;
    const req = expectOk('the father asks for deletion (POST /user/deletion-request)', await call('POST', '/user/deletion-request', { token: TATA, body: { Reason: 'platform test' } }));
    const reqID = Number(req?.RequestID ?? 0);
    check('a request is open, the answer has no address', reqID > 0 && !JSON.stringify(req ?? {}).includes('@'), req);
    await sleep(300);
    const dmail = await lastMail(E('tata'), 'deletion_request');
    check('the receipt was logged, not sent (Sent 2)', Number(dmail?.Sent) === 2, dmail?.Sent);
    // Our admin: the first one is made by SQL on a server too (Users.Role 0).
    await sql(`INSERT INTO Users (Email, Name, Surname, Password, Salt, PassUuid, Activity, Role, Perm, ExpireDate, FirstDate)
               VALUES (?, 'Admin', 'Platform', ?, ?, UUID(), 1, 0, '11-111111111', NOW() + INTERVAL 1 MONTH, NOW())`,
    [E('admin'), sha256(STAFF_PASSWORD + `salt${RUN}`), `salt${RUN}`]);
    const s = expectOk('our admin signs in', await login(E('admin'), STAFF_PASSWORD, 's'));
    const S = s?.Token;
    expectCode('a user cannot erase', await call('POST', `/user/admin/${tataID}/erase`, { token: MAMA, body: { ConfirmEmail: E('tata'), RequestID: reqID } }), 403, '3001');
    expectCode('the erase without the step-up', await call('POST', `/user/admin/${tataID}/erase`, { token: S, body: { ConfirmEmail: E('tata'), RequestID: reqID } }), 406, '46901');
    expectCode('with a forged proof', await call('POST', `/user/admin/${tataID}/erase`, {
        token: S, body: { ConfirmEmail: E('tata'), RequestID: reqID }, headers: { 'X-Reauth-Proof': 'x'.repeat(40) },
    }), 406, '46902');
    expectCode('the step-up with a wrong password', await call('POST', '/user/reauth', { token: S, body: { Password: 'Wrong9Pass' } }), 406, '115658');
    const proof = expectOk('POST /user/reauth', await call('POST', '/user/reauth', { token: S, body: { Password: STAFF_PASSWORD } }));
    if (proof?.ReauthProof) secrets.push(proof.ReauthProof);
    check('the proof lasts 5 minutes', Number(proof?.ExpiresInSeconds) === 300, proof?.ExpiresInSeconds);
    const reauth = { 'X-Reauth-Proof': proof?.ReauthProof };
    expectCode('the erase before an export', await call('POST', `/user/admin/${tataID}/erase`, { token: S, body: { ConfirmEmail: E('tata'), RequestID: reqID }, headers: reauth }), 406, '115644');
    const exp = expectOk('our admin takes the export first (GET /user/admin/:id/export)', await call('GET', `/user/admin/${tataID}/export`, { token: S, headers: reauth }));
    check('the export has no password hash or salt', exp && !JSON.stringify(exp).includes('"Password"') && !JSON.stringify(exp).includes('"Salt"'));
    expectCode('the erase with a wrong address typed', await call('POST', `/user/admin/${tataID}/erase`, { token: S, body: { ConfirmEmail: E('tato'), RequestID: reqID }, headers: reauth }), 406, '115643');
    sockGone = await realtime(TATA);
    await sleep(500);
    check('until the erase his socket is let in', sockGone.connected && !sockGone.disconnected, sockGone);
    closeAll(sockGone);
    const erased = expectOk('POST /user/admin/:id/erase', await call('POST', `/user/admin/${tataID}/erase`, { token: S, body: { ConfirmEmail: E('tata'), RequestID: reqID }, headers: reauth }));
    check('the erase answers its counts: his link to Luka ended, no child erased (the mother is still there)',
        Number(erased?.GuardianLinksEnded) === 1 && Number(erased?.ChildrenErased ?? 0) === 0, erased);
    const [tomb] = await sql('SELECT Email, Name, DeletedAt, Activity FROM Users WHERE UserID = ?', [tataID]);
    check('the Users row is an anonymised tombstone', tomb?.Email === `deleted-${tataID}@invalid.local` && tomb?.DeletedAt && Number(tomb?.Activity) === 0, tomb);
    const [left] = await sql(`SELECT
        (SELECT COUNT(*) FROM UserDevices WHERE UserID = ?) d, (SELECT COUNT(*) FROM UserSettings WHERE UserID = ?) st,
        (SELECT COUNT(*) FROM MailLog WHERE UserID = ? OR ToMail = ?) m, (SELECT COUNT(*) FROM UserTokens WHERE UserID = ?) t,
        (SELECT COUNT(*) FROM UserSessions WHERE UserID = ? AND RevokedAt IS NULL) live,
        (SELECT COUNT(*) FROM Persons WHERE UserID = ?) p,
        (SELECT COUNT(*) FROM Guardians WHERE AdultUserID = ? AND EndedAt IS NULL) g,
        (SELECT COUNT(*) FROM Persons WHERE PersonID = ?) luka`,
    [tataID, tataID, tataID, E('tata'), tataID, tataID, tataID, tataID, lukaID]);
    check('his devices, settings, mails, tokens and own person gone, no live session, no link; Luka stays',
        Number(left.d) === 0 && Number(left.st) === 0 && Number(left.m) === 0 && Number(left.t) === 0 && Number(left.live) === 0
        && Number(left.p) === 0 && Number(left.g) === 0 && Number(left.luka) === 1, left);
    expectCode('the erased account\'s token is refused', await call('GET', '/user/profile/me', { token: TATA }), 401, '4002');
    expectCode('the erased account cannot sign in', await login(E('tata'), FATHER_PASSWORD, 'f'), 406, '100105');
    sockGone = await realtime(TATA);
    await sleep(600);
    check('the erased account is refused on the socket', sockGone.disconnected && sockGone.events.length === 0, sockGone);
    closeAll(sockGone);
    const mp = expectOk('the mother still has Luka', await call('GET', `/persons/${lukaID}`, { token: MAMA }));
    check('Luka\'s adults now: the mother and the grandmother', Array.isArray(mp?.adults) && mp.adults.length === 2
        && mp.adults.every((x) => x.Relation !== 'father'), mp?.adults?.map((x) => x.Relation));
    await sleep(300);
    const emails = await sql("SELECT Kind, Sent FROM MailLog WHERE Kind IN ('deletion_request_staff', 'account_erased') AND MailLogID > ?", [MAIL0]);
    check('the staff notice and the erase confirmation were logged, not sent', emails.length >= 1 && emails.every((x) => Number(x.Sent) === 2), emails);
    const acts = await sql('SELECT Action, Result FROM AdminActions WHERE ActorUserID = ? ORDER BY AdminActionID', [Number(s?.UserID ?? 0)]);
    const names = acts.map((x) => `${x.Action}:${x.Result}`);
    check('the refused erases and the erase are in the audit log', names.filter((n) => n === 'user.erase:0').length >= 4 && names.includes('user.erase:1')
        && names.includes('user.export:1'), names);

    section('Swagger (open on the code profile)');
    const docs = await call('GET', `${ORIGIN}/api/v1/docs-json`);
    const paths = Object.keys(docs.json?.paths ?? {});
    check('Swagger answers', docs.status === 200 && paths.length > 60, `${docs.status} ${paths.length}`);
    check(`Swagger title and version (Na Terenu API ${API_VERSION})`, docs.json?.info?.title === 'Na Terenu API' && docs.json?.info?.version === API_VERSION, docs.json?.info);
    const want = ['/api/v1/user/signup', '/api/v1/login', '/api/v1/refresh/token', '/api/v1/user/sessions/current/revoke', '/api/v1/user/newpassword',
        '/api/v1/invites/{Token}/signup', '/api/v1/persons/invites', '/api/v1/user/admin/{UserID}/erase', '/api/v1/user/reauth', '/api/v1/health'];
    check('the platform\'s routes are listed', want.every((p) => paths.includes(p)), want.filter((p) => !paths.includes(p)));

    section('nothing went out');
    const runMails = await sql('SELECT Kind, Sent FROM MailLog WHERE MailLogID > ? ORDER BY MailLogID', [MAIL0]);
    check('every mail of the run is in the mail log with Sent 2 (suppressed)', runMails.length >= 5 && runMails.every((x) => Number(x.Sent) === 2), runMails);
    check('the API never sent or failed a mail', !/mail sent to=|mail FAILED/.test(apiOut));
    check('no push left the API (no device registered a token; PUSH_SEND=0)', Number((await sql('SELECT COUNT(*) n FROM UserDeviceTokens'))[0].n) === 0
        && !/push: sendPushNotificationsAsync|tickets/i.test(apiOut));
    console.log(`  (${runMails.length} mails, all suppressed: ${[...new Set(runMails.map((x) => x.Kind))].join(', ')}; the erased father's own went with him)`);

    section('the API log');
    const logged = `${apiOut}\n${LOGS.map(logSince).join('\n')}`;
    check('the log has this run in it', /router POST user\/signup/i.test(logged) && /user\/admin/i.test(logged), `${logged.length} characters`);
    check('no password of this run is in the API log', !PASSWORDS.some((x) => logged.includes(x)));
    // The code profile prints a suppressed mail's links on purpose (that line only, so a developer can click them);
    // every other line must not carry a token.
    const notLinks = logged.split('\n').filter((l) => !l.includes(' links: ')).join('\n');
    check('no token of this run is in the API log (beyond the code profile\'s "not sent" links line)', secrets.length >= 8 && !secrets.some((t) => t && notLinks.includes(t)), `${secrets.length} tokens`);
    check('nothing UNHANDLED', !/UNHANDLED/.test(logged), logged.split('\n').filter((l) => /UNHANDLED/.test(l)).slice(0, 3));
    check('no procedure error (Log4Procedures empty)', Number((await sql('SELECT COUNT(*) n FROM Log4Procedures'))[0].n) === 0,
        (await sql('SELECT Log FROM Log4Procedures LIMIT 3')).map((x) => x.Log));
    console.log(`  (${secrets.length} tokens and ${PASSWORDS.length} passwords looked for; the API's output and ${LOGS.filter((l) => existsSync(l.file)).map((l) => path.relative(API_DIR, l.file)).join(', ')})`);
} catch (err) {
    failures.push(`crashed: ${err?.message ?? err}`);
    console.log(`  CRASH ${err?.stack ?? err}`);
} finally {
    closeAll(sockA, sockB, sockNone, sockGone);
    await stopAll();
    check('the throwaway MySQL and the API\'s files are gone', !existsSync(TMP));
    console.log(`- stopped the API and the throwaway MySQL, deleted ${TMP}`);
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log(failures.map((x) => `  - ${x}`).join('\n')); exitCode = 1; }
process.exit(exitCode);
