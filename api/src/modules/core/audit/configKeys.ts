import { APP_NAMES, STORE_APP_NAMES, compareVersions, parseIsoInstant } from '../../../common/misc/appVersion';

/**
 * Which AppConfig rows the console's Configuration page may WRITE, and what each may
 * hold (2026-10-13; busLine's ConfigScreen rules, narrowed to naTerenu).
 *
 * The runtime switches are NOT here: maintenance has its own audited endpoint (PUT /admin/flags) with their own rules, and a second
 * way to write them is how the two drift. Everything else in AppConfig is read-only
 * from the console until it needs to be otherwise.
 *
 * The rules the release runbook used to state in prose:
 *   * a floor (min_required_version*) may never be above the RELEASED version of the
 *     same app (app_version*): a phone floor above what is on the store shelf bricks
 *     every install until it is lowered again (115207);
 *   * the unsuffixed rows answer only for clients too old to send an AppName -- raising
 *     one raises the floor for every app at once. Writable, and the console says so.
 */

/**
 * What a writable key may hold; `configWriteRefusal` checks the shape per kind. Only the kinds Na Terenu's keys use
 * (task 32: tempoLab's mechanism, as weAndMe's task 37 and eventDrawMe's task 20): tempoLab also has `flag` ('0' / '1'),
 * `count` (a whole number, 0-99999) and `usd` (up to 2 decimals) for its assistant's settings. Na Terenu's on/off
 * switches (maintenance, the free beta `beta_all_free`) are PUT /admin/flags, not here, and it has no counted or priced
 * key in AppConfig (a club's plan, the price list and the `subscription_*` keys have their own routes behind the step-up, /clubs/admin/subscriptions, task 84). A new key of such a
 * kind brings its kind and its check from tempoLab's configKeys.ts.
 */
type Kind = 'version' | 'date' | 'url' | 'instant';

const SUFFIXES = ['', ...APP_NAMES.map((a) => `_${a}`)];

export const CONFIG_WRITABLE: Readonly<Record<string, Kind>> = Object.freeze({
    ...Object.fromEntries(SUFFIXES.flatMap((s): Array<[string, Kind]> => [
        [`app_version${s}`, 'version'],
        [`min_required_version${s}`, 'version'],
        [`min_required_version_expire${s}`, 'date'],
    ])),
    // Per phone app (one store listing per store: Na Terenu):
    //   store_url_ios_<app> / store_url_android_<app>  where "Update required" sends people;
    //   announce_from_<app>  busLine's "Announce in 1 hour": GET /check/version gives the
    //   app `latestVersion` only from this instant on. ISO-8601 with a zone, or '' = no hold.
    ...Object.fromEntries(STORE_APP_NAMES.flatMap((a): Array<[string, Kind]> => [
        [`store_url_ios_${a}`, 'url'],
        [`store_url_android_${a}`, 'url'],
        [`announce_from_${a}`, 'instant'],
    ])),
});

const WRITABLE_KEYS: ReadonlySet<string> = new Set(Object.keys(CONFIG_WRITABLE));

/** Own keys only: `toString` and friends are not settings. */
export const isWritableKey = (key: unknown): key is string => typeof key === 'string' && WRITABLE_KEYS.has(key);

/** A version floor (min_required_version*, not its expire date). */
export const isFloorKey = (key: unknown): boolean =>
    typeof key === 'string' && /^min_required_version(_(naterenu|srv|web))?$/.test(key);

/**
 * Writing these wants the operator's password (@RequireReauth on PUT /admin/config, task 32 as weAndMe's task 37):
 * today the floors only (a floor above what is installed locks every phone out). A key that can lock people out or
 * cost money joins here.
 *
 * Trimmed first, as the route trims `Key` before it writes: `"min_required_version_naterenu "` is the floor it writes,
 * so it is the floor that wants the password (weAndMe found the padded key skipping the step-up).
 */
export const needsStepUp = (key: unknown): boolean => typeof key === 'string' && isFloorKey(key.trim());

const VERSION = /^\d{1,4}(\.\d{1,4}){0,3}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The suffix of a versioned key ('' / '_app' / ...), or null for any other key. */
const suffixOf = (key: string): string | null => {
    const m = /^(?:app_version|min_required_version(?:_expire)?)((?:_(?:naterenu|srv|web))?)$/.exec(key);
    return m ? m[1] : null;
};

/**
 * Why writing `value` to `key` is refused, as an error code, or null when it is fine.
 * `current` is AppConfig as it is now (key -> value).
 *   115205  not a key the console may write
 *   115206  a value of the wrong shape for the key
 *   115207  a floor above the released version, or a released version below its floor
 */
export const configWriteRefusal = (key: string, value: string, current: Record<string, string>): string | null => {
    if (!isWritableKey(key)) return '115205';
    const kind = CONFIG_WRITABLE[key];

    if (kind === 'version' && !VERSION.test(value)) return '115206';
    if (kind === 'date') {
        // A real calendar day: 2027-02-30 is refused, not rolled over into March.
        const day = new Date(`${value}T00:00:00Z`);
        if (!DATE.test(value) || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value) return '115206';
    }
    if (kind === 'url' && value !== '' && !/^https:\/\/[^\s]{3,190}$/.test(value)) return '115206';
    // '' = no hold. Anything else must be an instant that says its zone: a bare
    // '2026-10-28T14:00' is nobody's 14:00, and the API refuses to guess which.
    if (kind === 'instant' && value !== '' && parseIsoInstant(value) === null) return '115206';

    const suffix = suffixOf(key);
    if (kind === 'version' && suffix !== null) {
        if (key.startsWith('min_required_version')) {
            const released = current[`app_version${suffix}`];
            if (released && compareVersions(value, released) > 0) return '115207';
        } else {
            const floor = current[`min_required_version${suffix}`];
            if (floor && compareVersions(value, floor) < 0) return '115207';
        }
    }
    return null;
};
