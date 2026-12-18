import * as fs from 'fs';

/**
 * The service checks behind `GET /admin/health` (busLineApi's healthChecks.ts without
 * its two Mapbox checks -- naTerenu has no map).
 *
 * Three rules run through all of them, and they are the reason this is a file rather
 * than five inline try/catches:
 *
 *  1. **Every check says what it does NOT prove.** A green light that overstates
 *     itself is worse than no light: "mail OK" that only means the port answered
 *     will be believed the next time somebody cannot reset their password.
 *  2. **Nothing here writes, sends, or spends.** SMTP is verified without a message,
 *     S3 with a HEAD.
 *  3. **A check that cannot run reports `skip`, never `ok`.** "Not configured" and
 *     "working" are different answers, and collapsing them is how an unconfigured
 *     bucket reads as a healthy one.
 *
 * They are run ON DEMAND — the console has a button — precisely because two of them
 * touch somebody else's server. A dashboard that authenticates against the SMTP host
 * every time a tab is opened is a dashboard that gets the API rate-limited.
 */

export type HealthStatus = 'ok' | 'warn' | 'fail' | 'skip';

export interface HealthCheck {
    key: string;
    label: string;
    status: HealthStatus;
    /** How long the check itself took. */
    ms: number;
    detail: string;
    /** The limit of what a green light here means. Shown next to it, always. */
    proves: string;
}

const timed = async (
    key: string, label: string, proves: string,
    run: () => Promise<{ status: HealthStatus; detail: string }>,
): Promise<HealthCheck> => {
    const started = Date.now();
    try {
        const { status, detail } = await run();
        return { key, label, status, ms: Date.now() - started, detail, proves };
    } catch (err) {
        // A check that throws is a failed check, never a missing one: an exception
        // here would otherwise drop the row and the screen would show four lights
        // where there are five.
        return {
            key, label, status: 'fail', ms: Date.now() - started,
            detail: err instanceof Error ? err.message : String(err),
            proves,
        };
    }
};

/** Anything slower than this is answering, but not well. */
const SLOW_MS = 1500;

export const checkDatabase = (ping: () => Promise<unknown>): Promise<HealthCheck> =>
    timed('db', 'Database round-trip', 'The pool can reach MySQL and get an answer back. Not that any particular query is fast.', async () => {
        const started = Date.now();
        await ping();
        const ms = Date.now() - started;
        return {
            status: ms > SLOW_MS ? 'warn' : 'ok',
            detail: `SELECT 1 answered in ${ms} ms`,
        };
    });

export const checkMail = (verify: () => Promise<{ ok: boolean; detail: string }>): Promise<HealthCheck> =>
    timed('mail', 'Mail sender', 'The SMTP host answers and accepts our credentials. NOT that a message would be delivered or escape a spam filter — only a real send exercises SPF and the relay rules.', async () => {
        const { ok, detail } = await verify();
        return { status: ok ? 'ok' : 'fail', detail };
    });

export const checkS3 = (head: () => Promise<{ ok: boolean; detail: string }>, enabled: boolean): Promise<HealthCheck> =>
    timed('s3', 'S3 bucket', 'The bucket is reachable and our credentials are accepted for it. NOT that a PUT would succeed — write permission is a separate grant, and testing it means writing.', async () => {
        if (!enabled) {
            return { status: 'skip', detail: 'Not configured — avatars cannot be stored' };
        }
        const { ok, detail } = await head();
        return { status: ok ? 'ok' : 'fail', detail };
    });

/**
 * Free space where the API writes.
 *
 * The path is the logs directory because that is what the API actually fills: a
 * request log per day (bin/cleanLogs.sh prunes them). A full
 * disk there stops the logging, then the writes, then everything.
 */
export const checkDisk = (path: string): Promise<HealthCheck> =>
    timed('disk', 'Disk space', 'Free space on the filesystem the API logs to. Other volumes — and the database host — are not this one.', async () => {
        if (!path) return { status: 'skip', detail: 'No logs directory configured' };
        const stat = await fs.promises.statfs(path);
        const freeBytes = stat.bavail * stat.bsize;
        const totalBytes = stat.blocks * stat.bsize;
        const freeGB = freeBytes / 1024 ** 3;
        const pct = totalBytes > 0 ? (freeBytes / totalBytes) * 100 : 0;
        const detail = `${freeGB.toFixed(1)} GB free of ${(totalBytes / 1024 ** 3).toFixed(0)} GB (${pct.toFixed(0)}%) on ${path}`;
        // Percentages lie on a small volume and gigabytes lie on a huge one, so both
        // have to be low before this is an alarm.
        if (pct < 5 && freeGB < 5) return { status: 'fail', detail };
        if (pct < 15 || freeGB < 10) return { status: 'warn', detail };
        return { status: 'ok', detail };
    });
