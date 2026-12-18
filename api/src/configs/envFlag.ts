/**
 * Reads a boolean out of an environment variable, falling back to the given
 * default when it is unset or blank.
 *
 * Accepts the spellings people actually write — `1/true/yes/on` and
 * `0/false/no/off`, any casing. The naive `process.env.X !== '0'` test this
 * replaced treated `X=false` as TRUE, which is the opposite of what anyone
 * setting it would expect. An unrecognised value falls back to the default
 * rather than to false, so a typo cannot silently disable a background job.
 */
export const envFlag = (raw: string | undefined, fallback: boolean): boolean => {
    if (raw === undefined || raw === null) return fallback;

    const v = String(raw).trim().toLowerCase();
    if (v === '') return fallback;

    if (v === '1' || v === 'true' || v === 'yes' || v === 'on') return true;
    if (v === '0' || v === 'false' || v === 'no' || v === 'off') return false;

    return fallback;
};
