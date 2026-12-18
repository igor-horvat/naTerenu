/**
 * The forced update's rules, pure (task 35, eventDrawMe's utils/versionGate.ts, as tempoLab's ui/updateStatus.ts):
 * versions compared, what an answer of GET /check/version puts in the store, the stored gate lifted at hydration, when
 * a return to the foreground asks again, and when Home's update card shows. Moved here unchanged from
 * hooks/useVersionGate.ts, stores/useVersionCheckStore.ts (`merge`), utils/appUpdate.ts and
 * screens/HomeScreen/UpdateAvailableCard.tsx, which now call it. The runtime part -- asking, the stores, AppState --
 * stays there. Tests: utils/__tests__/versionGate.test.ts (`npm test`).
 */
import type { VersionCheckResult } from '@library/services/checkService';
import type { ApiResponse } from '@library/types';

import { isCalendarDay, updateDeadline, type UpdateDeadline } from './updateDeadline';

/** A version as the API stores one (configKeys.ts, 115206): 1 to 4 dotted numbers. */
const VERSION_RE = /^\d+(\.\d+){0,3}$/;

/**
 * Numeric dotted-version compare, the same rule as the API's
 * (api/src/common/misc/appVersion.ts): missing parts count as 0.
 */
export function compareVersions(a: string, b: string): number {
    const x = a.split('.').map(Number);
    const y = b.split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const d = (x[i] || 0) - (y[i] || 0);
        if (d !== 0) return d;
    }
    return 0;
}

/** True only when both are versions and `latest` is above `current`. */
export function isNewerVersion(latest: string | null | undefined, current: string | null | undefined): boolean {
    if (!latest || !current || !VERSION_RE.test(latest) || !VERSION_RE.test(current)) return false;
    return compareVersions(latest, current) > 0;
}

/**
 * True only when both are versions and `installed` is at or above `floor` -- the
 * API's own `ok` (resolveVersionGate). Anything unreadable is false, so the
 * Update required gate is never cleared on a guess (busLine 2026-10-26, useVersionCheckStore).
 */
export function meetsVersionFloor(installed: string | null | undefined, floor: string | null | undefined): boolean {
    if (!installed || !floor || !VERSION_RE.test(installed) || !VERSION_RE.test(floor)) return false;
    return compareVersions(installed, floor) >= 0;
}

/** What one answer of GET /check/version puts into useVersionCheckStore. */
export interface VersionVerdict {
    updateRequired: boolean;
    minVersion: string | null;
    expireWarning: boolean;
    /** A local calendar day, 'YYYY-MM-DD'; absent or not a day = none. Home's update card counts down to it. */
    expireDate: string | null;
    /** Absent (an older API) reads as nothing announced. */
    latestVersion: string | null;
    /** Only when the server sent one: the stored link is kept otherwise. */
    storeUrl?: { ios: string | null; android: string | null };
}

export interface VersionAnswer {
    verdict: VersionVerdict;
    /** The maintenance window when the server says one is on (its message as sent), else null. */
    maintenance: { message: string } | null;
}

/**
 * The server's verdict, or null when there was none (no network, an error, a body that
 * is not the answer). A failed check changes nothing: it never sets the gate and never
 * clears it.
 */
export function readVersionAnswer(res: ApiResponse<VersionCheckResult>): VersionAnswer | null {
    const data: unknown = res.success ? res.data : undefined;
    // A 200 that is not JSON reaches here as a string; `!data.ok` on it would raise the
    // gate on a proxy's error page.
    if (!data || typeof data !== 'object' || typeof (data as { ok?: unknown }).ok !== 'boolean') return null;
    const d = data as VersionCheckResult;
    return {
        verdict: {
            updateRequired: !d.ok,
            minVersion: typeof d.minVersion === 'string' ? d.minVersion : null,
            expireWarning: d.expireWarning === true,
            expireDate: isCalendarDay(d.expireDate) ? d.expireDate : null,
            latestVersion: typeof d.latestVersion === 'string' ? d.latestVersion : null,
            ...(d.storeUrl ? { storeUrl: d.storeUrl } : {}),
        },
        maintenance: d.maintenance?.enabled ? { message: d.maintenance.message } : null,
    };
}

/**
 * useVersionCheckStore's `merge`, at hydration. The gate is persisted, and the copy
 * outlives the build that earned it: installing the newer version from the store kept the
 * old `true` (busLine 2026-10-26). It is lifted here, on the way in, when the stored floor
 * is one THIS build meets: before it can reach the screen, with no network, and against
 * app.json's version, the string GET /check/version is asked about. Unreadable or missing
 * floor: kept, and the start check settles it.
 */
export function mergeStoredGate<S extends { updateRequired: boolean; minVersion: string | null }>(
    persisted: Partial<S> | undefined,
    current: S,
    installed: string,
): S {
    const merged = { ...current, ...persisted };
    if (merged.updateRequired && meetsVersionFloor(installed, merged.minVersion)) merged.updateRequired = false;
    return merged;
}

/** Once the gate is down, at most one foreground re-check an hour: the answer changes when an operator says so. */
export const FOREGROUND_RECHECK_MS = 60 * 60 * 1000;

/**
 * A return to the foreground asks again while no check has got through this run, while
 * the gate is up, and otherwise once FOREGROUND_RECHECK_MS has passed since the last answer.
 */
export const foregroundCheckDue = (
    s: { settled: boolean; updateRequired: boolean; lastCheckedAt: number | null },
    nowMs: number,
): boolean => !s.settled || s.updateRequired || nowMs - (s.lastCheckedAt ?? 0) >= FOREGROUND_RECHECK_MS;

/** What Home's update card needs from useVersionCheckStore and the installed version. */
export interface UpdateCardInput {
    latestVersion: string | null;
    /** This build's version (useUserSettingsStore.appVersion). */
    current: string | null;
    updateRequired: boolean;
    dismissedUpdateVersion: string | null;
    expireDate: string | null;
    dismissedDeadline: string | null;
}

/** The card to show: its deadline (null = the plain card) and the key ✕ stores for it. */
export interface UpdateCard {
    deadline: UpdateDeadline | null;
    /** `<expireDate>|<tier>`, or null without a deadline. */
    deadlineKey: string | null;
}

/**
 * Home's "New version available" card, or null. Never under the gate (Update required
 * stands in for it) and only below the announced version. ✕ hides THAT announced version;
 * with a deadline (utils/updateDeadline) it hides that tier of that date, and the next,
 * nearer tier brings the card back even for a version whose plain card was closed.
 * (The web build never shows it: UpdateAvailableCard checks STORE_UPDATES_APPLY first.)
 */
export function updateCard(s: UpdateCardInput, now: Date = new Date()): UpdateCard | null {
    if (s.updateRequired || !s.latestVersion) return null;
    if (!isNewerVersion(s.latestVersion, s.current)) return null;
    const deadline = updateDeadline(s.expireDate, now);
    const deadlineKey = deadline ? `${s.expireDate}|${deadline.tier}` : null;
    if (s.latestVersion === s.dismissedUpdateVersion && (!deadlineKey || deadlineKey === s.dismissedDeadline)) return null;
    return { deadline, deadlineKey };
}
