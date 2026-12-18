/**
 * The legal documents an account accepts, and the version of each that is currently
 * published (BUILD-STEPS 13.1 / 13.2; ported from busLine without its company 'dpa').
 *
 * THIS IS THE AUTHORITY for what a consent row records: the API stamps these strings,
 * the client never sends a version. An installed app can be months behind, so letting
 * it decide what "current" means would let an old build report everybody compliant.
 *
 * The same two strings live in the app's shared library
 * (app/src/library/legal/legalVersions.ts), which the website's /privacy and /terms
 * pages show as their "last updated". `app/bin/CheckLegalVersions.sh` fails when the
 * two copies differ — run it before a release.
 *
 * Bumping a string re-prompts EVERY account (the Home card). Publish the new document
 * first, then bump to its date; never bump for a typo fix.
 */
export const USER_DOC_TYPES = ['privacy', 'terms'] as const;
export type UserDocType = (typeof USER_DOC_TYPES)[number];

export const LEGAL_VERSIONS: Record<UserDocType, string> = {
    // 2026-11-11 (task 04): the date of the first Na Terenu DRAFTS on the site (naTerenuWeb /privacy, /terms,
    // marked "Nacrt"). The lawyer's texts replace them (PLAN §10 step 3): bump both then. The demo seed uses these too.
    // The privacy DRAFT changed on 2026-11-13 (task 28: Expo also delivers the app's updates) and kept this date on
    // purpose: nothing is published, and a bump would ask every account to accept a draft again.
    privacy: '2026-11-11',
    terms: '2026-11-11',
};

export const isUserDocType = (v: unknown): v is UserDocType =>
    typeof v === 'string' && (USER_DOC_TYPES as readonly string[]).includes(v);

export interface StoredConsent { DocType: string; DocVersion: string; AcceptedAt?: unknown }

/**
 * Which documents this account still has to accept: those whose newest accepted
 * version is not the published one. Rows arrive newest first (UserConsentsGet).
 */
export const outstandingConsents = (stored: StoredConsent[]): UserDocType[] =>
    USER_DOC_TYPES.filter((doc) => {
        const latest = stored.find((c) => c.DocType === doc);
        return !latest || latest.DocVersion !== LEGAL_VERSIONS[doc];
    });
