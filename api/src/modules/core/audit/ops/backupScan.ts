import * as fs from 'fs';
import * as path from 'path';

/**
 * Is there a recent backup of the whole database? (The console's Backups panel,
 * 2026-10-13. busLine has the same panel; its script keeps one flat directory, naTerenu's
 * bin/backupDatabase.sh keeps a ladder of four, so this is written for that layout.)
 *
 *   backups/hourly/   <db>-<stamp>.sql.gz            kept 24 hours
 *   backups/daily/    <db>-<day>-<stamp>.sql.gz      kept  3 days   (hard links)
 *   backups/weekly/   <db>-<week>-<stamp>.sql.gz     kept  8 weeks
 *   backups/monthly/  <db>-<month>-<stamp>.sql.gz    kept 12 months
 *
 * A directory listing, not a table: nothing writes a row saying a backup happened, so
 * nothing can write a row saying one happened when it did not.
 *
 * THE ONE THING THIS MUST NOT DO is let a file count read as a promise. A backup is
 * not a backup until it has been restored, and nothing here restores anything. The
 * script refuses to keep a dump that fails its own checks; that is a check on the
 * file, and the console says so.
 */

export const BACKUP_TIERS = ['hourly', 'daily', 'weekly', 'monthly'] as const;

export interface BackupFile {
    tier: string;
    name: string;
    bytes: number;
    modifiedAt: string;
}

export interface BackupScan {
    dir: string;
    readable: boolean;
    error: string | null;
    tiers: Array<{ tier: string; count: number; bytes: number; newest: string | null; oldest: string | null }>;
    /** Newest file of all tiers -- in practice the latest hourly run. */
    newest: BackupFile | null;
    /** Newest first, at most MAX_FILES. */
    files: BackupFile[];
    /** Unfinished dumps a killed run left behind (anything not ending .sql.gz). */
    strays: string[];
}

const MAX_FILES = 200;

export const scanBackups = (dir: string): BackupScan => {
    const scan: BackupScan = { dir, readable: false, error: null, tiers: [], newest: null, files: [], strays: [] };
    if (!dir) {
        scan.error = 'No backup directory could be derived.';
        return scan;
    }
    const all: BackupFile[] = [];
    try {
        for (const tier of BACKUP_TIERS) {
            const tierDir = path.join(dir, tier);
            let names: string[] = [];
            try {
                names = fs.readdirSync(tierDir);
            } catch {
                // A tier the script has not created yet is an empty tier, not a failure.
                scan.tiers.push({ tier, count: 0, bytes: 0, newest: null, oldest: null });
                continue;
            }
            const files: BackupFile[] = [];
            for (const name of names) {
                if (name.startsWith('.')) continue;
                if (!name.endsWith('.sql.gz')) { scan.strays.push(`${tier}/${name}`); continue; }
                const stat = fs.statSync(path.join(tierDir, name));
                files.push({ tier, name, bytes: stat.size, modifiedAt: stat.mtime.toISOString() });
            }
            files.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
            scan.tiers.push({
                tier,
                count: files.length,
                // Daily / weekly / monthly are HARD LINKS to an hourly dump: the sum
                // over-counts disk use, and the screen says so.
                bytes: files.reduce((n, f) => n + f.bytes, 0),
                newest: files[0]?.modifiedAt ?? null,
                oldest: files[files.length - 1]?.modifiedAt ?? null,
            });
            all.push(...files);
        }
        all.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
        scan.newest = all[0] ?? null;
        scan.files = all.slice(0, MAX_FILES);
        scan.readable = true;
    } catch (error) {
        scan.error = error instanceof Error ? error.message : String(error);
    }
    return scan;
};
