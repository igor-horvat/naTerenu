/**
 * WHEN the over-the-air update check runs (EAS Update, task 28; hooks/useOtaUpdateCheck.ts mounts it) -- pure, with the
 * clock, the offline flag and the check passed in (task 35, eventDrawMe's `autoCheckDue`; tested by
 * utils/__tests__/otaCheck.test.ts). Moved here unchanged from the hook; since task 37 the check → download itself is
 * the one Settings' button shares (utils/updateRun.ts `createUpdateRunner`, hooks/useAppUpdates.ts `checkAndFetchNow`):
 *
 *   - at launch and whenever the app comes back to the foreground, at most once every 30 minutes, one at a time;
 *   - never in offline mode: the person chose to keep the app off the network. The flag is read only once the
 *     persisted store has been (offlineStoreSettled, as the version gate does). OFFLINE IS NOT A CHECK: the time of
 *     the last one stays, so the first foreground after offline mode is switched off asks at once;
 *   - a check that found the phone without any connection (Airplane mode, a tunnel: utils/updateStatus.ts
 *     `noConnection`) is NOT A CHECK either (task 44, weAndMe's 47, tempoLab's rule): the time goes back to what it was,
 *     so the first foreground back online asks at once, and a fix published meanwhile does not wait up to 30 minutes
 *     more;
 *   - any other failure (no answer in time, the update server not found or down) is silent, counts as a check, and is
 *     tried again at the next foreground after the interval;
 *   - a newer bundle is DOWNLOADED, never applied: it starts at the next cold start (or when the person taps Restart,
 *     task 37: never on its own);
 *   - never in __DEV__, on the web, or in a build without updates (`autoChecksRun`).
 */

import { noConnection } from './updateStatus';

export const AUTO_CHECK_INTERVAL_MS = 30 * 60 * 1000;

/** The interval and the one-at-a-time rule (offline mode is asked after the store has been read: `createOtaChecker`). */
export const autoCheckDue = (s: { now: number; lastCheckAt: number; running: boolean; offlineMode: boolean }): boolean =>
    !s.running && !s.offlineMode && s.now - s.lastCheckAt >= AUTO_CHECK_INTERVAL_MS;

/**
 * Whether the automatic check runs at all in this build: not on the web (the web app gets a new version with the next
 * deploy), not in __DEV__ (Metro serves the JS), not where Updates.isEnabled is false (the `coding` variant, a dev / prod
 * build made before its EAS project existed) -- the calls would throw there.
 */
export const autoChecksRun = (s: { web: boolean; dev: boolean; updatesEnabled: boolean }): boolean =>
    !s.web && !s.dev && s.updatesEnabled;

export interface OtaCheckDeps {
    now: () => number;
    /** Resolves once the persisted offline-mode store has been read (offlineStoreSettled). */
    offlineSettled: () => Promise<void>;
    isOffline: () => boolean;
    /**
     * The shared check → download (hooks/useAppUpdates.ts `checkAndFetchNow` over utils/updateRun.ts): expo-updates'
     * checkForUpdateAsync, then fetchUpdateAsync when there is something; downloads, applies nothing. Rejects on a failure,
     * with expo-updates' native message (the run's `done`), so the checker can tell no connection from the rest.
     */
    checkAndFetch: () => Promise<unknown>;
}

/** The check the hook calls at launch and on every return to the foreground; its state lives in the closure. */
export function createOtaChecker(deps: OtaCheckDeps): () => Promise<void> {
    let lastCheckAt = 0;
    let running = false;
    return async () => {
        // The interval before anything else; offline mode only once its store is read.
        if (!autoCheckDue({ now: deps.now(), lastCheckAt, running, offlineMode: false })) return;
        running = true;
        const before = lastCheckAt;
        try {
            await deps.offlineSettled();
            // Offline: lastCheckAt stays as it was, so the first foreground after offline mode is
            // switched off asks at once.
            if (deps.isOffline()) return;
            lastCheckAt = deps.now();
            await deps.checkAndFetch();
        } catch (e) {
            // Silent by design. No connection at all: not a check, so the first foreground back
            // online asks at once. Anything else counts: asked again after the interval.
            if (noConnection(e)) lastCheckAt = before;
        } finally {
            running = false;
        }
    };
}
