import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { create } from 'zustand';

import { useOfflineModeStore } from '../stores/useOfflineModeStore';
import { restartHoldNow } from './useRestartHold';
import { autoChecksRun } from '../utils/otaCheck';
import { createUpdateRunner, manualCheck, readyPatch } from '../utils/updateRun';
import { UPDATES_OFF, type CheckPhase, type RunningUpdate } from '../utils/updateStatus';

/**
 * Over-the-air updates from JS (task 37; weAndMe's hooks/useAppUpdates.ts, after tempoLab's): what Postavke › O aplikaciji › Verzija
 * shows, its "Provjeri ažuriranja" / "Ponovno pokreni za ažuriranje", and the "Ispravak je spreman" bar above the tab bar
 * (components/UpdateReadyBar).
 *
 * There is ONE check → download (utils/updateRun.ts `createUpdateRunner`): the automatic check (hooks/useOtaUpdateCheck,
 * its timing utils/otaCheck.ts -- launch, foreground, 30 min, never offline) and a tap in Settings both go through it,
 * and a tap while the automatic one is running waits for that one rather than asking again. Either way a downloaded fix
 * sets `downloaded`, which the bar and Settings read.
 *
 * A downloaded fix still starts at the next cold start, or when the person taps Restart -- only then: THE APP NEVER
 * RESTARTS ON ITS OWN. While something is being saved or sent, attendance taps wait in the outbox, or a screen holds it
 * (stores/useSavingStore; read with the outbox by hooks/useRestartHold), Restart waits and says so.
 *
 * expo-updates is loaded only when its native module is in the build (`requireOptionalNativeModule`, as task 36 loads
 * expo-secure-store and expo-localization): never on the web (the web app gets a new version with the next deploy, and
 * expo-updates' web stub says "enabled"). There, in __DEV__ (Metro) and in a build with updates off (the `coding`
 * variant, and every build until its EAS project exists: app.config.js), everything here reads as "off".
 */
type UpdatesModule = typeof import('expo-updates');

const Updates: UpdatesModule | null = Platform.OS !== 'web' && requireOptionalNativeModule('ExpoUpdates')
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ? (require('expo-updates') as UpdatesModule)
    : null;

/** Updates run in this build: a check can reach a server (utils/otaCheck.ts `autoChecksRun`). */
export const updatesOn = autoChecksRun({ web: Platform.OS === 'web', dev: __DEV__, updatesEnabled: Updates?.isEnabled === true });

/** Settings shows the update lines at all: everywhere but the web (where there is nothing to update). */
export const updatesShown = Platform.OS !== 'web';

/** The JS that is running, as expo-updates says at launch. */
export const running: RunningUpdate = Updates && updatesOn
    ? {
        isEnabled: true,
        isEmbeddedLaunch: Updates.isEmbeddedLaunch,
        isEmergencyLaunch: Updates.isEmergencyLaunch,
        updateId: Updates.updateId,
        createdAt: Updates.createdAt,
        channel: Updates.channel,
    }
    : UPDATES_OFF;

interface AppUpdatesState {
    /** Where a check from Settings is. */
    phase: CheckPhase;
    /** The error's message, for `error`. */
    message: string | null;
    /** A fix is downloaded and starts at the next start, or at Restart. */
    downloaded: boolean;
    /** "Kasnije" on the bar: hidden until the next start. */
    barHidden: boolean;
    /** Settings' "Provjeri ažuriranja": check → download. Never throws; the outcome is in `phase`. */
    check(): Promise<void>;
    /** Restart into the downloaded fix; refuses while something is being saved, sent or typed. */
    restart(): Promise<void>;
    hideBar(): void;
}

/** The one run in flight, shared by the automatic check and the button. */
const startRun = Updates && updatesOn
    ? createUpdateRunner(Updates, () => useAppUpdates.setState((s) => readyPatch(s.phase)))
    : null;

/**
 * The automatic check's work (hooks/useOtaUpdateCheck decides when, by utils/otaCheck.ts). Rejects when the check or the
 * download fails, with expo-updates' message; the automatic check stays silent about it, and only reads whether the phone
 * had no connection at all (utils/updateStatus.ts `noConnection`: then it does not count, task 44, weAndMe's 47).
 */
export async function checkAndFetchNow(): Promise<void> {
    if (!startRun) return;
    await startRun().done;
}

export const useAppUpdates = create<AppUpdatesState>((set, get) => ({
    phase: 'idle',
    message: null,
    downloaded: false,
    barHidden: false,

    async check() {
        const { phase } = get();
        if (!startRun || phase === 'checking' || phase === 'downloading') return;
        await manualCheck({
            start: startRun,
            offlineMode: () => useOfflineModeStore.getState().isOffline,
            set: (patch) => set(patch),
        });
    },

    async restart() {
        if (!Updates || !updatesOn || restartHoldNow() !== null) return;
        try {
            await Updates.reloadAsync();
        } catch (e) {
            set({ phase: 'error', message: e instanceof Error ? e.message : String(e) });
        }
    },

    hideBar() { set({ barHidden: true }); },
}));

/**
 * A downloaded fix waits for a restart: from our own runs (`downloaded`), or one the native side fetched by itself after
 * an update failed to start (ON_ERROR_RECOVERY; expo-updates' `isUpdatePending`). The hook is picked once, by the build.
 */
const usePending: () => boolean = Updates && updatesOn ? () => Updates.useUpdates().isUpdatePending : () => false;

export function useUpdateReady(): boolean {
    const pending = usePending();
    const downloaded = useAppUpdates((s) => s.downloaded);
    return pending || downloaded;
}
