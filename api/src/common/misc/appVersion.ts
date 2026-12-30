// Per-app version gate.
//
// Every client app versions independently (PLAN §1.2) -- naTerenuApp on phones and its web
// build (naterenu), the naTerenuSrv console (srv) and the naTerenuWeb site (web) -- so a
// single global
// `AppConfig.min_required_version` cannot serve all of them: raising the floor for a
// mobile release would lock the admin console out with 4035.
//
// AppConfig therefore carries one row per app,
//
//     min_required_version_naterenu     / min_required_version_expire_naterenu     / app_version_naterenu
//     min_required_version_srv         / ...                                    / app_version_srv
//     min_required_version_web         / ...                                    / app_version_web
//
// with the unsuffixed rows kept as the fallback for a client that sends no
// AppName (older builds) or an app that has no row of its own yet.
//
// The console is TWO builds of one source since task 75 -- admin (ours, admin.naterenu.app) and klub (the clubs' boards,
// klub.naterenu.app) -- and BOTH send AppName 'srv': one version (APPVERSION.txt), one floor, one row each above. A third
// name would need a schema change (AppConfig rows, the login's lifetime per app) for nothing a floor could tell apart.
//
// `app_version_<app>` is the version ANNOUNCED as current (busLine, 2026-10-14): GET
// /check/version returns it as `latestVersion`, and the phone app shows a "New
// version available" card on Home while it is below it. `announce_from_<app>` holds
// that answer back until an instant (the console's "Announce in 1 hour", 2026-10-22).

/** Apps that identify themselves to the API (the `AppName` they send). */
export const APP_NAMES = ['naterenu', 'srv', 'web'] as const;

/** The one installed from a store: its gate really matters, and it announces updates. */
export const STORE_APP_NAMES: readonly AppName[] = ['naterenu'];

export type AppName = typeof APP_NAMES[number];

export interface VersionGate {
    /** The minimum version this app must be at. */
    minVersion: string;
    /** true ⇒ the client version is below minVersion and must update. */
    ok: boolean;
    /** true ⇒ the configured expire date is within 30 days, so warn the user. */
    expireWarning: boolean;
    /** Which AppConfig suffix answered, or null when the global fallback did. */
    appName: AppName | null;
    /**
     * The expire date itself (`min_required_version_expire[_<app>]`) as a calendar day,
     * 'YYYY-MM-DD', or null when the row is missing or is not a date (busLine,
     * 2026-10-26). See expireCalendarDay. Unlike `expireWarning` it is sent whatever the
     * distance, and the client decides what is near: the app counts LOCAL days to it.
     */
    expireDate: string | null;
}

/** A version as AdminConfigSet stores one: 1 to 4 dotted numbers. */
const VERSION_RE = /^\d+(\.\d+){0,3}$/;

/** Numeric dotted-version compare. Missing segments count as 0, so 0.1 === 0.1.0. */
export function compareVersions(v1: string, v2: string): number {
    const a = (v1 || '').split('.').map(Number);
    const b = (v2 || '').split('.').map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const d = (a[i] || 0) - (b[i] || 0);
        if (d !== 0) return d;
    }
    return 0;
}

/**
 * An unknown or absent app name is not an error — it just means "no per-app row",
 * and the caller falls back to the global keys. That keeps already-released
 * clients, which send no AppName at all, working unchanged.
 */
export function normalizeAppName(raw?: string | null): AppName | null {
    if (!raw) return null;
    const wanted = String(raw).trim().toLowerCase();
    if (APP_NAMES.includes(wanted as AppName)) return wanted as AppName;
    // Accept the package name too ('naterenusrv', 'naTerenuSrv', 'naTerenuWeb') so a client
    // can send either its package name or the short code.
    const short = wanted.replace(/^naterenu/, '');
    return APP_NAMES.includes(short as AppName) ? (short as AppName) : null;
}

/**
 * An expire row as a calendar day, 'YYYY-MM-DD', or null when it is not one.
 *
 * A DAY, never an instant: `new Date('2026-11-30')` is UTC midnight, which a phone
 * west of Greenwich shows as 29 Nov. The client reads the string as a day of its own
 * local calendar. The leading Y-M-D is taken and zero-padded ('2026-1-5' and
 * '2026-11-30 12:00' pass, as STR_TO_DATE lets them in), and an impossible day
 * (2026-02-30) is null rather than rolled over into March.
 */
export function expireCalendarDay(raw: string | null | undefined): string | null {
    const m = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(String(raw ?? ''));
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const probe = new Date(Date.UTC(y, mo - 1, d));
    if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
    return `${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Strict ISO-8601 instant: date, `T`, hours and minutes, optional seconds and
 * milliseconds, and a REQUIRED zone (`Z` or `+hh:mm` / `+hhmm`). Without the zone
 * `Date.parse('2026-10-10T01:00')` means "01:00 wherever this process runs", which is
 * nobody's 01:00, so such a value is refused rather than guessed at.
 */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/i;

/** The instant `value` names, or null when it is empty, malformed or not a real date. */
export function parseIsoInstant(value: string | null | undefined): Date | null {
    const text = String(value ?? '').trim();
    if (text === '' || !ISO_INSTANT.test(text)) return null;
    const ms = Date.parse(text);
    if (!Number.isFinite(ms)) return null;
    // Date.parse rolls 2026-02-30 over into March. Compare the calendar day asked for
    // with the one produced, in the value's own zone, so an impossible date is refused.
    const zone = /([+-])(\d{2}):?(\d{2})$/.exec(text);
    const offsetMin = zone ? (zone[1] === '-' ? -1 : 1) * (Number(zone[2]) * 60 + Number(zone[3])) : 0;
    if (new Date(ms + offsetMin * 60_000).toISOString().slice(0, 10) !== text.slice(0, 10)) return null;
    return new Date(ms);
}

/** Flatten the AppConfigGet key/value rows into a plain lookup. */
export function toAppConfigMap(rows?: { ConfigKey: string; ConfigValue: string }[]): Record<string, string> {
    const config: Record<string, string> = {};
    rows?.forEach((r) => { config[r.ConfigKey] = r.ConfigValue; });
    return config;
}

/**
 * Resolve the version gate for one app. Per-app row wins; the unsuffixed row is
 * the fallback; '0.0.1' (i.e. everything passes) is the last resort so a missing
 * config row can never lock every client out of the product.
 */
export function resolveVersionGate(
    appConfig: Record<string, string>,
    clientVersion: string,
    rawAppName?: string | null,
): VersionGate {
    const appName = normalizeAppName(rawAppName);

    const pick = (base: string): string | undefined =>
        (appName ? appConfig[`${base}_${appName}`] : undefined) ?? appConfig[base];

    const minVersion = pick('min_required_version') ?? '0.0.1';

    let expireWarning = false;
    const expireStr = pick('min_required_version_expire');
    if (expireStr) {
        const expireDate = new Date(expireStr);
        const thirtyDaysFromNow = new Date();
        thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
        if (!isNaN(expireDate.getTime()) && expireDate <= thirtyDaysFromNow) {
            expireWarning = true;
        }
    }

    return {
        minVersion,
        ok: !!clientVersion && compareVersions(clientVersion, minVersion) >= 0,
        expireWarning,
        appName,
        expireDate: expireCalendarDay(expireStr),
    };
}

/**
 * The version announced as current for one app (`app_version_<app>`), or null.
 *
 * GET /check/version returns it as `latestVersion`, and the phone app shows an update
 * card on Home while its own version is below it. It refuses nothing -- that is still
 * the floor's job.
 *
 * The per-app row only, with no fallback to the unsuffixed `app_version`, unlike the
 * floor: that row speaks for builds that send no AppName, and those builds never read
 * this answer. No app name, no row, or a value that is not a version all give null,
 * which the app reads as "nothing announced".
 *
 * Held back while `announce_from_<app>` names an instant still in the future: a Play
 * release reaches the store about an hour after it is rolled out, and an announcement
 * made before then sends Android to a store page that has no update yet. Until that
 * instant the answer is null. An empty or unreadable value holds nothing back: a typo
 * can only announce early, never hold a release back for good.
 */
export function announcedVersion(
    appConfig: Record<string, string>,
    rawAppName?: string | null,
    now: number = Date.now(),
): string | null {
    const appName = normalizeAppName(rawAppName);
    if (!appName) return null;
    const from = parseIsoInstant(appConfig[announceFromKey(appName)]);
    if (from && now < from.getTime()) return null;
    const v = (appConfig[`app_version_${appName}`] ?? '').trim();
    return VERSION_RE.test(v) ? v : null;
}

/**
 * The row that holds an announcement back until an instant, as ISO-8601 with a zone.
 * Not `app_version_from_<app>`: AdminConfigSet requires every `app_version%` value to
 * be a version.
 */
export const announceFromKey = (appName: AppName): string => `announce_from_${appName}`;
