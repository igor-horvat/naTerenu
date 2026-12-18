/**
 * Read a proc's result sets BY NAME rather than by position.
 *
 * Every store-billing proc names each SELECT with a constant first column
 * (`'transaction' AS _set`), and callers ask for sets by that name. In this
 * project's DatabaseService an empty set is kept (data[n] is always the n-th
 * SELECT), so positions are stable today -- but a name says what the caller
 * means, survives a proc gaining a set in the middle, and is the convention the
 * store code was written and tested against in the sibling project.
 *
 * An empty set has no rows and therefore no name, which is exactly the right
 * meaning: absent = empty.
 */

interface TaggedRow { _set?: string; [key: string]: unknown }

/**
 * All rows of the named result set, with the `_set` tag stripped.
 * Returns [] when the proc emitted nothing for that name.
 */
export const pickSet = (data: unknown, name: string): Record<string, unknown>[] => {
    const sets = Array.isArray(data) ? (data as TaggedRow[][]) : [];
    const found = sets.find((set) => Array.isArray(set) && set[0]?._set === name);
    if (!found) return [];
    return found.map((row) => {
        const rest = { ...row };
        delete rest._set;
        return rest;
    });
};

/** The single row of a named result set, or null. */
export const pickRow = (data: unknown, name: string): Record<string, unknown> | null =>
    pickSet(data, name)[0] ?? null;

/**
 * A text cell as a string, NULL as ''. `String(row['X'] ?? '')` would turn an
 * unexpected object into "[object Object]" and carry on. A Buffer (a
 * binary-collation value) is decoded; numbers and booleans keep their text;
 * anything else -- a Date included, which is not text -- becomes ''.
 */
export const cellText = (v: unknown): string =>
    typeof v === 'string' ? v
        : typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean' ? String(v)
            : Buffer.isBuffer(v) ? v.toString('utf8')
                : '';

/**
 * EVERY named set a proc emitted, keyed by name, with the `_set` tag stripped.
 * busLine's helper (2026-10-11).
 *
 * For the one case where the caller does not want to enumerate the names it
 * expects: a GDPR data export (UserDataExportGet) is ~35 sets, most of them empty
 * for any given person, and listing them in the controller would mean a proc that
 * grows a set quietly stops exporting it. Here a new set in the proc appears in
 * the response on its own.
 *
 * Sets with no name are skipped, which drops the trailing `exit_code` set.
 */
export const groupSets = (data: unknown): Record<string, Record<string, unknown>[]> => {
    const sets = Array.isArray(data) ? (data as TaggedRow[][]) : [];
    const out: Record<string, Record<string, unknown>[]> = {};
    for (const set of sets) {
        if (!Array.isArray(set) || set.length === 0) continue;
        const name = set[0]?._set;
        if (typeof name !== 'string' || name.length === 0) continue;
        out[name] = set.map((row) => {
            const rest = { ...row };
            delete rest._set;
            return rest;
        });
    }
    return out;
};
