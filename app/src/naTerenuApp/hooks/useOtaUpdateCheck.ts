import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useOfflineModeStore, offlineStoreSettled } from '../stores/useOfflineModeStore';
import { createOtaChecker } from '../utils/otaCheck';
import { checkAndFetchNow, updatesOn } from './useAppUpdates';

/**
 * EAS Update (task 28; busLine 0.4.6 by way of weAndMe): asks the build's EAS project for a
 * newer JS bundle on this build's channel and runtime, and downloads it. Nothing is applied
 * here: a downloaded update starts at the NEXT COLD START, so a form being filled in, an
 * attendance sheet being tapped or a message being typed never has its JS swapped underneath
 * it, and nothing reloads in front of the user. Since task 37 the person can also restart into
 * it (the "Ispravak je spreman" bar above the tab bar, Postavke › O aplikaciji › Verzija): only when they tap
 * it, and never while something is being saved, sent or typed (stores/useSavingStore).
 *
 * This file is WHEN the automatic check runs. The check itself is hooks/useAppUpdates.ts
 * `checkAndFetchNow`, the same one Settings' "Provjeri ažuriranja" uses (one run in flight at
 * a time, shared: utils/updateRun.ts), and what it downloads shows there and on the bar.
 *
 * The native side does not check by itself (app.config.js: checkAutomatically
 * ON_ERROR_RECOVERY), so this is the only check:
 *   - at launch and whenever the app comes back to the foreground, at most once every
 *     30 minutes;
 *   - never in offline mode: the person chose to keep the app off the network. The flag is
 *     read only once the persisted store has been (offlineStoreSettled, as the version gate
 *     does): until then it reads its default `false`, which says nothing. A read that failed
 *     for good counts as online, as it does for every API request;
 *   - never in __DEV__, on web, or in a build without updates (the `coding` variant, and a
 *     dev / prod build made before its EAS project existed): `updatesOn` is false there
 *     (utils/otaCheck.ts `autoChecksRun`) and the calls would throw.
 *
 * A failed check (the update server down, no answer in time) is silent and tried again at the
 * next foreground after the interval. A check that found the phone without any connection
 * (Airplane mode, a tunnel) does not count (task 44, weAndMe's 47: utils/otaCheck.ts), so the
 * first foreground back online asks at once.
 *
 * Nothing here touches the version gate (hooks/useVersionGate): an update keeps the store
 * build's version, and the gate is about store builds.
 */
// The timing rules are utils/otaCheck.ts (pure, tested since task 35); here they get the real clock, the offline
// store and the shared check → download. One checker for the whole JS process: its state is the last check's time.
const checkAndFetch = createOtaChecker({
    now: () => Date.now(),
    offlineSettled: offlineStoreSettled,
    isOffline: () => useOfflineModeStore.getState().isOffline,
    checkAndFetch: checkAndFetchNow,
});

export function useOtaUpdateCheck(): void {
    useEffect(() => {
        // updatesOn is false on web, in __DEV__, in a build without expo-updates' native module and
        // wherever Updates.isEnabled is false (hooks/useAppUpdates.ts).
        if (!updatesOn) return;
        void checkAndFetch();
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') void checkAndFetch();
        });
        return () => sub.remove();
    }, []);
}
