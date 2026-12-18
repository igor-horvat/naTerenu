import { ChildProcess, spawn, spawnSync } from 'child_process';
import { randomBytes } from 'crypto';
import { constants, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import * as mysql from 'mysql2';
import { describe, it, jest } from '@jest/globals';

/**
 * A THROWAWAY MySQL FOR SPECS THAT RUN THE REAL PROCEDURES (task 33; weAndMe's common/testing/throwawayMysql.helperspec.ts,
 * its task 31, which is only read -- the same file apart from the names and Na Terenu's four additions marked "Na Terenu"
 * below). A fresh server is started in a temp directory as the current user, on a Unix socket only (--skip-networking:
 * nothing listens on a port, so `pnpm test` never meets the rehearsal's 3399 or another project's), the schema is built as
 * bin/createTablesInDB.sh builds it (mysql/tables/ in number order, then mysql/defaultData/exportDefaultData.sql and
 * treasuryTypes.sql) and every procedure in mysql/proc/ is loaded as bin/saveProceduresInDB.sh loads it (USE stripped,
 * one file at a time, names with NOT left out); `stop()` kills it and deletes the directory. It never touches the Mac's
 * own MySQL or the naTerenu_code database. About 10 s; with the demo about 15 s.
 *
 * Na Terenu's additions:
 *   1. the server runs with utf8mb4 / utf8mb4_unicode_ci and no binary log (as the rehearsal's: utf8mb4, no 1418 on a
 *      function), and MySQL's TIME-ZONE TABLES are loaded (mysql_tzinfo_to_sql): the procs use CONVERT_TZ(…, 'Europe/Zagreb');
 *   2. treasuryTypes.sql after the seed (createTablesInDB.sh's order);
 *   3. `{ demo: true }` loads THE DEMO ("NK Primjer" and "KK Primjer", bin/seedDemo.sh, the same script the laptop and the
 *      rehearsal use) through the socket, as a user of its own; its encrypted parts (the OIBs, the claim code, the chat)
 *      are made from src/ (SEED_FROM_SRC=1: no `npm run build` needed) with a FIELD_ENCRYPTION_KEY made for this server,
 *      which is put into process.env too, so the spec's loadFieldKeys() opens what the seed sealed. The logins the seed
 *      prints are never kept: they die with the server;
 *   4. `connectOptions` for the spec's own mysql2/promise connections (the socket, root, the database);
 *   5. ONE BUILD PER `pnpm test`, A CLONE PER SPEC (templateOf below): under jest every spec gets a server of its own, started
 *      on a copy of one data directory built once per run -- fifteen builds at once were three minutes and timeouts.
 *
 * How it compares with bin/rehearsal.sh (task 33's question): the same way to start a server -- `mysqld --no-defaults
 * --initialize-insecure` into a temp directory, then mysqld on it as the current user, utf8mb4_unicode_ci, the time-zone
 * tables, the demo by bin/seedDemo.sh --, but no shared code. The rehearsal keeps its own because it REHEARSES the scripts a
 * server runs (createDBAndUser.sh, createTablesInDB.sh, saveProceduresInDB.sh, one client per file) with the code profile's
 * user and password over TCP, and the API from dist/ connects only by host and port. This helper loads the same files
 * through ONE client (~5 s instead of ~30 s) on a socket, which a spec needs and a parallel `pnpm test` wants.
 *
 * The binaries: TEST_MYSQLD / TEST_MYSQL, else /usr/local/mysql/bin, else the PATH. A spec wraps itself in
 * `describeWithMysql()`, which SKIPS it and says why when there are none (or DB_TESTS=0), so `npm test` passes
 * on a machine without MySQL.
 * (Named *.helperspec.ts: left out of `nest build` by the **\/*spec.ts rule, not a jest spec by its regex.)
 */
export interface ThrowawayMysql {
    db: string;
    socket: string;
    pool: mysql.Pool;
    /** Na Terenu: what a spec's own `createConnection` needs (the socket, root, the database); its options go on top. */
    connectOptions: { socketPath: string; user: string; database: string };
    /** Run SQL through the mysql client (DELIMITER-aware); throws with the client's stderr. */
    sql(text: string): string;
    stop(): Promise<void>;
}

export interface ThrowawayMysqlOptions {
    /** Na Terenu: load the demo data (bin/seedDemo.sh) after the schema and the procedures. */
    demo?: boolean;
}

const which = (bin: string): string | null => {
    const r = spawnSync('/usr/bin/which', [bin], { encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() : null;
};

/** A path from the environment counts only if it is there: TEST_MYSQLD=/nowhere is "no MySQL". */
const fromEnv = (name: string): string | null | undefined => {
    const v = process.env[name];
    if (v === undefined || v === '') return undefined;
    return existsSync(v) ? v : null;
};

export function findMysqlBinaries(): { mysqld: string; mysql: string } | null {
    const envd = fromEnv('TEST_MYSQLD');
    const mysqld = envd !== undefined ? envd
        : (existsSync('/usr/local/mysql/bin/mysqld') ? '/usr/local/mysql/bin/mysqld' : which('mysqld'));
    const envc = fromEnv('TEST_MYSQL');
    const client = envc !== undefined ? envc
        : (mysqld && existsSync(join(dirname(mysqld), 'mysql')) ? join(dirname(mysqld), 'mysql') : which('mysql'));
    return mysqld && client ? { mysqld, mysql: client } : null;
}

/**
 * Why a throwaway-MySQL spec cannot run here, or null when it can. Printed by the spec and put in its title, so a
 * skip is never silent.
 */
export function mysqlSkipReason(): string | null {
    if (process.env.DB_TESTS === '0') return 'DB_TESTS=0';
    if (!findMysqlBinaries()) {
        return 'no mysqld / mysql binaries found (looked at TEST_MYSQLD / TEST_MYSQL, /usr/local/mysql/bin, the PATH)';
    }
    return null;
}

/**
 * `describe` for a suite that needs the throwaway MySQL. Without one it skips the suite and runs ONE test that
 * prints why: jest shows no console output for a suite that is skipped whole, so a plain describe.skip would
 * skip silently in `npm test`.
 */
export function describeWithMysql(title: string, fn: () => void): void {
    const reason = mysqlSkipReason();
    // Na Terenu: two minutes a test and a hook, not jest's 5 s: fifteen suites with a server each in one `pnpm test` are
    // slower than one alone (a suite's own longer timeouts still win).
    if (!reason) { jest.setTimeout(DB_TEST_TIMEOUT_MS); describe(title, fn); return; }
    describe(title, () => {
        it(`SKIPPED: ${reason}`, () => { console.warn(`${title} -- SKIPPED: ${reason}`); });
    });
    describe.skip(title, fn);
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** `sort -V` of the table files: their numbers are the dependency order (3_Users before 13_UserDevices). */
const byNumber = (a: string, b: string): number => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0) || a.localeCompare(b);
/** The bin/ scripts' `grep -v NOT`: a file or folder named with NOT is not loaded. */
const loaded = (name: string): boolean => !name.includes('NOT');

/**
 * One file, ended as the mysql client ends it at the end of its input, so files can be joined: a last statement
 * with no delimiter after it (`) ENGINE = InnoDB ...` in some table files, a bare `END` in some procedure files)
 * gets its delimiter, and a file that leaves `DELIMITER $$` on is put back to `;`. Comments are ignored when
 * looking for the pending statement.
 */
export function closedLikeEof(text: string): string {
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

/** Na Terenu: a DB suite's default timeout (describeWithMysql). */
export const DB_TEST_TIMEOUT_MS = 120_000;

/** Na Terenu: the database every throwaway server holds. */
const DB = 'naTerenu_test';

/**
 * The server's options. Na Terenu's on top of weAndMe's: as the rehearsal's server (and the production one) utf8mb4 /
 * utf8mb4_unicode_ci; and what a server of one test needs none of -- no binary log, an 8 MB redo log, no doublewrite, no
 * flush at each commit (nothing here has to survive a power cut: the directory is deleted at the end).
 */
const serverArgs = (base: string, dir: string): string[] => ['--no-defaults', `--datadir=${join(dir, 'data')}`, `--basedir=${base}`,
    `--socket=${join(dir, 's.sock')}`, '--skip-networking', '--mysqlx=OFF', `--pid-file=${join(dir, 'p.pid')}`, `--log-error=${join(dir, 'err.log')}`,
    '--innodb-buffer-pool-size=32M', '--performance-schema=OFF',
    '--character-set-server=utf8mb4', '--collation-server=utf8mb4_unicode_ci', ...FAST];
const FAST = ['--skip-log-bin', '--innodb-redo-log-capacity=8M', '--innodb-doublewrite=OFF', '--innodb-flush-log-at-trx-commit=0'];

type Bins = { mysqld: string; mysql: string };
type Running = { server: ChildProcess; dir: string; socket: string; run: (text: string, database?: string) => string };

/** mysqld on `dir`/data, as the current user; resolves once its socket is there. */
async function startServer(bins: Bins, dir: string): Promise<Running> {
    const socket = join(dir, 's.sock');
    const server: ChildProcess = spawn(bins.mysqld, serverArgs(dirname(dirname(bins.mysqld)), dir), { stdio: 'ignore' });
    // The test owns its lifetime (stop()); the handle must not keep jest's worker alive.
    server.unref();
    for (let i = 0; i < 300 && !existsSync(socket) && server.exitCode === null; i += 1) await sleep(100);
    if (!existsSync(socket)) {
        server.kill('SIGKILL');
        const log = existsSync(join(dir, 'err.log')) ? readFileSync(join(dir, 'err.log'), 'utf8').split('\n').filter((l) => /ERROR/.test(l)).slice(-3).join('\n') : '';
        throw new Error(`the throwaway mysqld did not start${log ? `:\n${log}` : ''}`);
    }
    const run = (text: string, database?: string): string => {
        const r = spawnSync(bins.mysql, ['--no-defaults', `--socket=${socket}`, '-uroot', '--default-character-set=utf8mb4', '-B',
            ...(database ? [database] : [])], { input: text, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
        if (r.status !== 0) throw new Error(r.stderr.trim());
        return r.stdout;
    };
    return { server, dir, socket, run };
}

/** SIGTERM (a clean shutdown: everything on disk), then SIGKILL after 8 s. */
async function stopServer(server: ChildProcess): Promise<void> {
    if (server.exitCode !== null || server.signalCode !== null) return;
    const exited = new Promise<void>((resolve) => server.once('exit', () => resolve()));
    server.kill('SIGTERM');
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([exited, new Promise<void>((resolve) => { timer = setTimeout(resolve, 8000); })]);
    clearTimeout(timer);
    if (server.exitCode === null && server.signalCode === null) server.kill('SIGKILL');
}

/** A new server in `dir` (weAndMe's build): initialised, started, the schema, the seed, every procedure; the demo when asked. */
async function buildServer(apiRoot: string, bins: Bins, options: ThrowawayMysqlOptions, dir: string): Promise<Running> {
    const init = spawnSync(bins.mysqld, ['--no-defaults', '--initialize-insecure', `--datadir=${join(dir, 'data')}`,
        `--basedir=${dirname(dirname(bins.mysqld))}`, ...FAST], { encoding: 'utf8' });
    if (init.status !== 0) throw new Error(`mysqld --initialize failed: ${init.stderr.slice(-500)}`);
    const s = await startServer(bins, dir);
    const { run } = s;
    try {
        // Na Terenu: the time-zone tables ('Europe/Zagreb' in CONVERT_TZ), as the rehearsal loads them.
        const tz = spawnSync(join(dirname(bins.mysqld), 'mysql_tzinfo_to_sql'), ['/usr/share/zoneinfo'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
        if (!tz.stdout) throw new Error(`mysql_tzinfo_to_sql failed: ${tz.stderr.slice(-300)}`);
        run(tz.stdout, 'mysql');
        run(`CREATE DATABASE ${DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
        // Many files through ONE mysql client (a client per file is ~660 starts, half a minute). The client stops at
        // the first error and names its line, which is mapped back to the file it came from.
        const strip = (file: string): string => readFileSync(file, 'utf8').split('\n').filter((l) => !/^USE /.test(l)).join('\n');
        const load = (files: string[]): void => {
            const parts = files.map((file) => ({ file, text: closedLikeEof(strip(file)) }));
            try { run(parts.map((p) => p.text).join(''), DB); } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                const line = Number(/at line (\d+)/.exec(msg)?.[1] ?? 0);
                let start = 1;
                for (const p of parts) {
                    const lines = p.text.split('\n').length - 1;
                    if (line >= start && line < start + lines) throw new Error(`${p.file} (the statement at line ${String(line - start + 1)}): ${msg}`, { cause: err });
                    start += lines;
                }
                throw new Error(`${files.length === 1 ? files[0] : `${files[0]} ...`}: ${msg}`, { cause: err });
            }
        };
        const tablesDir = join(apiRoot, 'mysql/tables');
        load(readdirSync(tablesDir).filter((n) => n.endsWith('.sql') && loaded(n)).sort(byNumber).map((f) => join(tablesDir, f)));
        // Na Terenu: the treasury's income and expense types after the seed, as createTablesInDB.sh loads them.
        load([join(apiRoot, 'mysql/defaultData/exportDefaultData.sql'), join(apiRoot, 'mysql/defaultData/treasuryTypes.sql')]);
        const procDir = join(apiRoot, 'mysql/proc');
        for (const sub of readdirSync(procDir).filter(loaded).sort()) {
            load(readdirSync(join(procDir, sub)).filter((n) => n.endsWith('.sql')).sort().map((f) => join(procDir, sub, f)));
        }
        if (options.demo) seedDemo(apiRoot, s.socket, DB, run, dir);
    } catch (err) {
        s.server.kill('SIGKILL');
        throw err;
    }
    return s;
}

/**
 * Na Terenu: ONE BUILD PER `pnpm test`, A CLONE PER SPEC. Fifteen specs building their own server with the demo at once took
 * the run from 40 s to three minutes on this Mac, and two specs ran out of time under the load; so jest's globalSetup
 * (throwawayMysql.setup.helperspec.ts) gives the run a directory (NT_TEST_RUN_DIR), the first spec that needs a kind of
 * server (the schema, or the schema and the demo) builds it there ONCE under a lock and shuts it down cleanly, and every
 * spec starts its own mysqld on a copy of that data directory (APFS clones it: no time, no space until written). The
 * globalTeardown deletes the directory, the template with it. Without the run directory (a script calling this outside
 * jest), every call builds a server of its own, as weAndMe's does.
 */
async function templateOf(apiRoot: string, bins: Bins, options: ThrowawayMysqlOptions, runDir: string): Promise<string> {
    const tpl = join(runDir, options.demo ? 'template-demo' : 'template-schema');
    const lock = `${tpl}.lock`;
    const failed = `${tpl}.failed`;
    const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
    for (let i = 0; i < 3000; i += 1) {                                     // 5 minutes
        if (existsSync(join(tpl, 'READY'))) return tpl;
        if (existsSync(failed)) throw new Error(readFileSync(failed, 'utf8'));
        let mine = false;
        try { mkdirSync(lock); mine = true; } catch {
            // Another worker builds it; one that died (a killed jest worker) leaves its lock behind: take it over.
            const pid = Number(existsSync(join(lock, 'pid')) ? readFileSync(join(lock, 'pid'), 'utf8') : 0);
            if (pid > 0 && !alive(pid)) rmSync(lock, { recursive: true, force: true });
        }
        if (mine) {
            writeFileSync(join(lock, 'pid'), String(process.pid));
            const building = `${tpl}.building`;
            rmSync(building, { recursive: true, force: true });
            mkdirSync(building);
            try {
                const s = await buildServer(apiRoot, bins, options, building);
                await stopServer(s.server);
                writeFileSync(join(building, 'READY'), '');
                renameSync(building, tpl);
                return tpl;
            } catch (err) {
                writeFileSync(failed, err instanceof Error ? err.message : String(err));
                rmSync(building, { recursive: true, force: true });
                throw err;
            }
        }
        await sleep(100);
    }
    throw new Error(`the throwaway MySQL's template did not appear in 5 minutes (${tpl})`);
}

export async function startThrowawayMysql(apiRoot: string, options: ThrowawayMysqlOptions = {}): Promise<ThrowawayMysql> {
    const bins = findMysqlBinaries();
    if (!bins) throw new Error('no mysqld / mysql binary (set TEST_MYSQLD and TEST_MYSQL)');
    const runDir = process.env.NT_TEST_RUN_DIR && existsSync(process.env.NT_TEST_RUN_DIR) ? process.env.NT_TEST_RUN_DIR : null;
    // /tmp, not os.tmpdir(): a Unix socket path must stay under ~104 characters on macOS.
    const dir = mkdtempSync(runDir ? join(runDir, 'c-') : '/tmp/ntdb-');
    let s: Running;
    try {
        if (runDir) {
            const tpl = await templateOf(apiRoot, bins, options, runDir);
            cpSync(join(tpl, 'data'), join(dir, 'data'), { recursive: true, mode: constants.COPYFILE_FICLONE });
            if (options.demo) Object.assign(process.env, fieldKeysOf(readFileSync(join(tpl, 'field.key'), 'utf8').trim()));
            s = await startServer(bins, dir);
        } else {
            s = await buildServer(apiRoot, bins, options, dir);
            if (options.demo) Object.assign(process.env, fieldKeysOf(readFileSync(join(dir, 'field.key'), 'utf8').trim()));
        }
    } catch (err) {
        rmSync(dir, { recursive: true, force: true });
        throw err;
    }
    const { server, socket, run } = s;
    // As the API's pool (common/database/mysql2.db.module.ts): utf8mb4, local time, DATE columns as strings.
    const pool = mysql.createPool({ socketPath: socket, user: 'root', database: DB, charset: 'utf8mb4', timezone: 'local', dateStrings: ['DATE'], connectionLimit: 4 });
    return {
        db: DB, socket, pool,
        connectOptions: { socketPath: socket, user: 'root', database: DB },
        sql: (text: string) => run(text, DB),
        stop: async () => {
            await new Promise<void>((resolve) => pool.end(() => resolve()));
            await stopServer(server);
            rmSync(dir, { recursive: true, force: true });
        },
    };
}

/** The field-encryption variables of a throwaway server: its own key, nothing else (api/.env's never reach a spec). */
const fieldKeysOf = (key: string): Record<string, string> => ({ FIELD_ENCRYPTION_KEY: key, FIELD_ENCRYPTION_KEY_ID: '', FIELD_ENCRYPTION_KEYS_OLD: '', FIELD_HASH_KEY: '' });

/**
 * Na Terenu: THE DEMO on the throwaway server, by bin/seedDemo.sh itself. The script connects as the bin/ scripts do
 * (`mysql -h localhost -u … --password=…`: with MYSQL_UNIX_PORT, "localhost" is this socket), so it gets a user and a
 * random password of its own here. Every database and field-key variable is set for it, so nothing of api/.env reaches
 * it; the key is put into this process too (the spec opens what the seed sealed). Its output -- the demo logins -- is
 * dropped unless it fails, and then only its last lines are shown, without a password line.
 */
function seedDemo(apiRoot: string, socket: string, db: string, run: (text: string, database?: string) => string, dir: string): void {
    const user = 'naTerenuTest';
    const password = `Nt${randomBytes(12).toString('hex')}`;
    run(`CREATE USER '${user}'@'localhost' IDENTIFIED BY '${password}'; GRANT ALL PRIVILEGES ON \`${db}\`.* TO '${user}'@'localhost';`);
    const fieldKeys = fieldKeysOf(randomBytes(32).toString('hex'));
    writeFileSync(join(dir, 'field.key'), fieldKeys.FIELD_ENCRYPTION_KEY, { mode: 0o600 });
    const env: NodeJS.ProcessEnv = {
        ...process.env, ...fieldKeys,
        DB_HOST: 'localhost', DB_PORT: '', DB_USER: user, DB_PASSWORD: password, DB_NAME: db,
        MYSQL_UNIX_PORT: socket, SEED_FROM_SRC: '1',
    };
    for (const k of ['NODE_ENV', 'MYSQL_TCP_PORT', 'MYSQL_PWD', 'MYSQL_HOST']) delete env[k];
    const r = spawnSync('bash', [join(apiRoot, 'bin/seedDemo.sh')], { cwd: apiRoot, env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    const out = `${r.stdout}\n${r.stderr}`;
    if (r.status !== 0 || !out.includes('Na Terenu demo logins') || /ERROR|WITHOUT/.test(out)) {
        const shown = out.split('\n').filter((l) => !/@naterenu\.test\s+\S/.test(l) && !l.includes(password)).slice(-25).join('\n');
        throw new Error(`the demo seed (bin/seedDemo.sh) failed on the throwaway MySQL:\n${shown}`);
    }
}
