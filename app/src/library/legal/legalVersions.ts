/**
 * The published version (= "last updated" date) of each legal text. ONE place for the
 * site's /privacy, /terms and /cookies pages and the app's sign-up form; RN-free, so
 * naTerenuWeb can import it.
 *
 * LEGAL_VERSIONS are the two an account ACCEPTS. The API holds the copy that a consent row
 * records (api/src/common/legal/legalVersions.ts) and is the authority;
 * `app/bin/CheckLegalVersions.sh` fails when the two differ. To publish a new text: change
 * it, then bump BOTH strings to its date in the same release. Never bump for a typo fix:
 * every account is asked to accept again.
 *
 * NOTICE_VERSIONS are published but never accepted (the cookie notice, and the public summary
 * of the data processing agreement, /dpa): the site shows the date, nothing records it, so the
 * API has no copy. The agreement itself is signed with each club, on its contract record.
 *
 * 2026-11-11 (task 04): the date of the first Na Terenu DRAFTS on the site (marked "Nacrt").
 * The lawyer's texts replace them (PLAN §10 step 3): bump every date then, both sides.
 * The privacy DRAFT has changed since without a bump, on purpose (task 28, 2026-11-13: Expo also
 * delivers the app's updates, and what it receives): nothing is published, and a bump would ask
 * every account -- the demo seed's included -- to accept a draft again.
 */
export const LEGAL_VERSIONS = {
    privacy: '2026-11-11',
    terms: '2026-11-11',
} as const;

export type LegalDocType = keyof typeof LEGAL_VERSIONS;

export const NOTICE_VERSIONS = {
    // 2026-11-13 (task 27): the cookie notice lists every key the app, its web build and the console keep; the DPA's
    // summary matches docs/legal/DPA-nacrt.md (bin/CheckLegalVersions.sh holds the two dates together). The same day, task 28
    // added the phone app's update files and EAS installation id (expo-updates) to the cookie notice.
    cookies: '2026-11-13',
    dpa: '2026-11-13',
} as const;
