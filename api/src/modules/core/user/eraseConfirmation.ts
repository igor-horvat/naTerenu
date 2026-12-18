/**
 * The typed-address check in front of AdminUserErase (POST /user/admin/:UserID/erase), ported from busLine.
 *
 * WHY THE API CHECKS AT ALL (2026-10-06). The proc has always compared the address
 * it is given with the account's and refused on a mismatch (115643) -- but the
 * console sent the address off the record it had loaded, not what staff typed, so
 * that comparison could never fail. The console now sends the typed value, and this
 * is the API's own check of it, made BEFORE anything is deleted. The proc keeps its
 * check too: it runs in the erase's own transaction, so an address that changed
 * between this read and the scrub is still caught there.
 *
 * Stricter than the proc's, on purpose. The proc compares under the database's
 * collation (utf8mb4_unicode_ci, and nothing in the proc pins it), which besides
 * letter case also equates accents and expansions such as "ss" = "ß". Here it is
 * trim + lower-case and nothing else: a confirmation means the same address.
 *
 * Pure, so it is tested without a database (eraseConfirmation.spec.ts). No address
 * leaves this file: the refusal is a code, and the caller audits only the code.
 */

/** The account as the erase's pre-check reads it: the address it holds now, and whether it is already a tombstone. */
export interface EraseTarget {
    Email: string | null;
    DeletedAt: unknown;
}

/** Trimmed and lower-cased. Anything that is not a string becomes '' (and '' never matches). */
export function normaliseConfirmEmail(value: unknown): string {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * The error code to refuse the erase with, or null when it may go on to the proc.
 *
 * The order is the proc's: no such account (115642), already erased (115645), then
 * the address (115643). An account whose address is empty cannot be confirmed by
 * typing nothing -- two empties are a refusal, never a match.
 */
export function eraseConfirmationRefusal(typed: unknown, target: EraseTarget | null): string | null {
    if (target === null) return '115642';
    if (target.DeletedAt !== null && target.DeletedAt !== undefined) return '115645';
    const want = normaliseConfirmEmail(target.Email);
    const got = normaliseConfirmEmail(typed);
    if (want === '' || got !== want) return '115643';
    return null;
}
