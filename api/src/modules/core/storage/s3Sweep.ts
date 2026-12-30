/**
 * The orphan sweep's decisions, as pure functions — no S3, no database — so the part
 * that decides what gets DELETED is unit-tested (s3Sweep.spec.ts).
 */

/**
 * The only prefixes the sweep ever lists or deletes under. Anything else in the bucket
 * is not ours to judge: an old `invoices/` PDF from before store billing, a file somebody
 * put there by hand. A new feature that stores files adds its prefix here AND its column
 * to S3ReferencedKeysGet in the same change.
 */
export const SWEPT_PREFIXES = ['avatars/', 'persons/', 'clubs/', 'contracts/', 'imports/', 'chat/', 'announcements/', 'treasury/', 'decisions/', 'club-exports/', 'votes/', 'assemblies/', 'volunteer-contracts/'];
/**
 * Prefixes that are NEVER swept, on purpose (kept even when no row points at a file): the proof of what was imported.
 * statements/ = the bank statements as the bank gave them (task 14: BankStatements.FileS3Key; listed by
 * S3ReferencedKeysGet all the same). The sweep lists only SWEPT_PREFIXES, so a prefix here is never looked at.
 */
export const KEPT_PREFIXES: string[] = ['statements/'];

/** An object younger than this is never an orphan: its row may simply not be saved yet. */
export const GRACE_MS = 24 * 60 * 60 * 1000;

export interface BucketObject {
    key: string;
    size: number;
    lastModified: Date;
}

export interface Reference {
    Ref: string;
    /** 'url' (a public URL) or 'key' (the object key itself). */
    RefKind: string;
    Source: string;
}

/**
 * The object KEY a reference points at, or null when it is not one of ours.
 *
 * Matched on the key, never on the URL: buckets get renamed and CDNs put in front, and
 * a URL compare would then call every live file an orphan. A 'url' reference gives up
 * its path; when `publicBaseUrl` has a path of its own (a CDN prefix) that is stripped
 * too. Query strings and fragments are ignored.
 */
export const keyFromReference = (ref: Reference, publicBaseUrl: string): string | null => {
    const raw = (ref.Ref ?? '').trim();
    if (raw === '') { return null; }
    if (ref.RefKind === 'key') { return raw.replace(/^\/+/, ''); }
    let path: string;
    try {
        path = decodeURIComponent(new URL(raw).pathname);
    } catch {
        return null;
    }
    const basePathOf = (u: string): string => {
        try { return u ? new URL(u).pathname.replace(/\/+$/, '') : ''; } catch { return ''; }
    };
    const basePath = basePathOf(publicBaseUrl);
    if (basePath && path.startsWith(`${basePath}/`)) { path = path.slice(basePath.length); }
    const key = path.replace(/^\/+/, '');
    return key === '' ? null : key;
};

export interface SweepPlan {
    scanned: number;
    referenced: number;
    /** Not referenced, under a swept prefix, older than the grace period. */
    orphans: BucketObject[];
    /** Not referenced but too young to judge yet. */
    tooYoung: number;
}

export const planSweep = (
    objects: BucketObject[], referencedKeys: Set<string>, now: Date, graceMs: number = GRACE_MS,
): SweepPlan => {
    const orphans: BucketObject[] = [];
    let tooYoung = 0;
    let referenced = 0;
    for (const o of objects) {
        if (!SWEPT_PREFIXES.some((p) => o.key.startsWith(p))) { continue; }
        // A key ending in '/' is a folder marker the S3 console makes ("Create folder"),
        // zero bytes and pointed at by nothing by definition. Not an orphan: it was put
        // there on purpose, and S3 folders are only names anyway.
        if (o.key.endsWith('/')) { continue; }
        if (referencedKeys.has(o.key)) { referenced += 1; continue; }
        if (now.getTime() - o.lastModified.getTime() < graceMs) { tooYoung += 1; continue; }
        orphans.push(o);
    }
    return { scanned: objects.length, referenced, orphans, tooYoung };
};

/**
 * Why deleting would be unsafe, or null when it is not.
 *
 * The sweep's failure mode is not "missed an orphan", it is "deleted everything": a
 * reference query that silently returns nothing makes every file look orphaned. So a run
 * that would delete most of what it can see, or that has no references at all while the
 * bucket has files, refuses and says why — a person looks, then runs it again.
 */
export const refuseReason = (plan: SweepPlan, referenceCount: number): string | null => {
    if (plan.orphans.length === 0) { return null; }
    if (referenceCount === 0) {
        return 'The database references no S3 objects at all while the bucket has some: refusing, '
            + 'check S3ReferencedKeysGet before deleting anything.';
    }
    const candidates = plan.referenced + plan.orphans.length;
    if (plan.orphans.length > 20 && plan.orphans.length > candidates / 2) {
        return `${plan.orphans.length} of ${candidates} objects would be deleted — more than half: refusing. `
            + 'Check S3ReferencedKeysGet and bin/CheckS3UrlColumns.sh, then run it again.';
    }
    return null;
};
