import * as fs from 'fs';
import * as path from 'path';

/**
 * Reads what the REPO says the database should be, so the API can diff it against
 * what the database actually is (busLineApi's repoScan.ts, plus currentDBversion.txt).
 *
 * Why the filesystem at all: the recurring failure here is not a broken query, it
 * is a deploy where the migration ran and the procedures did not, or the other way
 * round. Neither side can detect that alone — `information_schema` knows what is
 * installed, the repo knows what should be, and only the comparison is useful.
 *
 * The repo root is derived from `directorys.logsDir`, which every profile already
 * sets to `<root>/logs/`. That avoids adding a config key to files that are
 * gitignored and differ per environment. If the derivation is wrong, or the
 * directories are simply not deployed alongside the API, every function here
 * returns an empty list and reports the path it tried — the screen then says "could
 * not read the repo", which is the truth, rather than "nothing to import", which
 * would be a lie in the same shape as a healthy answer.
 */

export interface RepoTransform {
    file: string;
    /** The VersionDB value this file records on success, parsed from its INSERT. */
    targetVersion: number | null;
    modifiedAt: string;
}

export interface RepoProc {
    /** Procedure name, taken from the filename — the convention throughout mysql/proc. */
    name: string;
    /** Directory under mysql/proc, e.g. 'Admin', 'Users'. */
    group: string;
    file: string;
    modifiedAt: string;
}

export interface RepoScan {
    /** Absolute path the scan used. */
    root: string;
    ok: boolean;
    /** Why the scan failed, when it did. */
    error: string | null;
    transforms: RepoTransform[];
    procs: RepoProc[];
    /** mysql/currentDBversion.txt: the version the repo says this schema should be at. */
    expectedVersion: number | null;
}

/** `<root>/logs/` -> `<root>`. Tolerates a missing trailing slash. */
export const repoRootFromLogsDir = (logsDir: string): string => {
    const normalised = (logsDir || '').replace(/\/+$/, '');
    return normalised.endsWith('/logs') ? normalised.slice(0, -'/logs'.length) : normalised;
};

const VERSION_INSERT = /SELECT\s+(\d+)\s+FROM\s+DUAL/i;

export const scanRepo = (logsDir: string): RepoScan => {
    const root = repoRootFromLogsDir(logsDir);
    const transformDir = path.join(root, 'mysql', 'transform');
    const procDir = path.join(root, 'mysql', 'proc');

    const scan: RepoScan = { root, ok: false, error: null, transforms: [], procs: [], expectedVersion: null };

    try {
        const text = fs.readFileSync(path.join(root, 'mysql', 'currentDBversion.txt'), 'utf8').trim();
        scan.expectedVersion = /^\d+$/.test(text) ? Number(text) : null;
    } catch {
        // Absent on a host that does not ship mysql/; the transforms below say so too.
    }

    try {
        for (const file of fs.readdirSync(transformDir)) {
            if (!file.endsWith('.sql')) continue;
            const full = path.join(transformDir, file);
            const text = fs.readFileSync(full, 'utf8');
            const match = VERSION_INSERT.exec(text);
            scan.transforms.push({
                file,
                // A transform with no INSERT INTO VersionDB cannot be checked as
                // applied; null says so rather than guessing from the filename,
                // which can disagree with what the file records.
                targetVersion: match ? Number(match[1]) : null,
                modifiedAt: fs.statSync(full).mtime.toISOString(),
            });
        }

        for (const group of fs.readdirSync(procDir)) {
            const groupPath = path.join(procDir, group);
            if (!fs.statSync(groupPath).isDirectory()) continue;
            // `_archive` and anything prefixed NOT is excluded the same way
            // bin/saveProceduresInDB.sh excludes it.
            if (group.startsWith('_') || group.includes('NOT')) continue;
            for (const file of fs.readdirSync(groupPath)) {
                if (!file.endsWith('.sql')) continue;
                const full = path.join(groupPath, file);
                scan.procs.push({
                    name: file.replace(/\.sql$/, ''),
                    group,
                    file: `${group}/${file}`,
                    modifiedAt: fs.statSync(full).mtime.toISOString(),
                });
            }
        }

        scan.ok = true;
    } catch (error) {
        scan.error = error instanceof Error ? error.message : String(error);
    }

    return scan;
};

/**
 * What build of the API is actually running, for the release panel.
 *
 * Nothing else in the product could answer this. The console reports its OWN build
 * (inlined by Vite at build time) and the database reports its schema version, but
 * "which API is up" was only answerable by ssh-ing in and looking at package.json —
 * which is exactly the question you need answered when a release half-landed.
 *
 * Read from disk on every call rather than captured at import: a deploy that swaps
 * the directory under a running process would otherwise keep reporting the version
 * it started with, and that is the case most worth catching.
 *
 * `startedAt` comes with it, because the version alone cannot distinguish "deployed
 * and restarted" from "deployed and pm2 never picked it up" — the second is a
 * process older than the file, and it is a real failure mode here.
 */
export interface ApiBuild {
    version: string | null;
    name: string | null;
    ok: boolean;
    error: string | null;
    /** ISO timestamp of when THIS process started. */
    startedAt: string;
    uptimeSeconds: number;
    /** mtime of the package.json that was read -- when the files last changed. */
    deployedAt: string | null;
}

export const readApiBuild = (root: string): ApiBuild => {
    const build: ApiBuild = {
        version: null,
        name: null,
        ok: false,
        error: null,
        startedAt: new Date(Date.now() - Math.round(process.uptime() * 1000)).toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        deployedAt: null,
    };

    try {
        const file = path.join(root, 'package.json');
        const parsed = JSON.parse(fs.readFileSync(file, 'utf-8')) as { name?: string; version?: string };
        build.version = typeof parsed.version === 'string' ? parsed.version : null;
        build.name = typeof parsed.name === 'string' ? parsed.name : null;
        build.deployedAt = fs.statSync(file).mtime.toISOString();
        build.ok = true;
    } catch (error) {
        // Same rule as the repo scan: "could not look" must never render as an
        // answer. The screen says the path it tried.
        build.error = error instanceof Error ? error.message : String(error);
    }

    return build;
};
