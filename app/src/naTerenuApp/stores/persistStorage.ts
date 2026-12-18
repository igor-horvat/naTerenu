import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage, type PersistStorage } from 'zustand/middleware';

/**
 * The storage every persisted store uses: AsyncStorage as JSON, with NO WRITE BEFORE
 * THE FIRST READ (busLine, 2026-10-26; ported 2026-10-28).
 *
 * zustand 5's persist writes the WHOLE state on every set(), and a set() made before
 * the store has been read from disk writes the DEFAULTS over the stored copy. The read
 * then puts the real state back in memory but not on disk (it merges with the raw
 * set, which does not write), so until the store's next write the disk says "nothing
 * here" -- and an app killed in that window lost it. That happens at every cold start
 * here: App sets the app version on mount (useUserSettingsStore -- theme, language and
 * text size on disk reset to the defaults), signing out clears stores, and in offline
 * mode the persisted caches are the ONLY copy of the account's data on the phone.
 *
 * So writes are dropped until the read has settled. Nothing is lost by that: whatever
 * a store holds after its read is what the read put back (merge: stored over current),
 * and its next set() writes it.
 *
 * A read that fails is tried twice more (150 ms, 600 ms). After that writes resume,
 * so a copy that can never be read (corrupt JSON, an Android row over the 2 MB cursor
 * window) is replaced by the next write instead of blocking the store for good -- every
 * store here is a cache of the server's data or a phone setting, and the log says so.
 * (busLine keeps an unreadable copy of its offline drive queue, the only copy of the
 * drives; Na Terenu queues nothing offline.)
 */
const READ_RETRY_DELAYS_MS = [150, 600];

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export const persistJSONStorage = <S>(): PersistStorage<S> | undefined => {
    const json = createJSONStorage<S>(() => AsyncStorage);
    if (!json) return undefined;
    let readSettled = false;
    return {
        getItem: async (name) => {
            for (let attempt = 0; ; attempt++) {
                try {
                    const value = await json.getItem(name);
                    readSettled = true;
                    return value;
                } catch (e) {
                    if (attempt < READ_RETRY_DELAYS_MS.length) {
                        await sleep(READ_RETRY_DELAYS_MS[attempt]);
                        continue;
                    }
                    readSettled = true;
                    console.warn(`[persist] ${name} could not be read; the next write replaces it`, e);
                    throw e;
                }
            }
        },
        setItem: (name, value) => (readSettled ? json.setItem(name, value) : undefined),
        removeItem: (name) => json.removeItem(name),
    };
};

/**
 * Whether a persisted store's first read is over, whether it worked or not.
 *
 * zustand's own `persist.hasHydrated()` stays false for good after a FAILED read, and
 * `onFinishHydration` never fires then, so waiting on those could wait forever. Pass
 * `onRehydrateStorage` to persist(): zustand calls what it returns on success and on
 * failure alike. Used by the version gate's start check (hooks/useVersionGate), which
 * must not ask before the gate store and the offline-mode store have been read.
 */
export interface ReadSettled {
    onRehydrateStorage: () => () => void;
    isSettled: () => boolean;
    whenSettled: () => Promise<void>;
}

export const readSettled = (): ReadSettled => {
    let settled = false;
    const waiters = new Set<() => void>();
    return {
        onRehydrateStorage: () => () => {
            settled = true;
            waiters.forEach((fn) => fn());
            waiters.clear();
        },
        isSettled: () => settled,
        whenSettled: () => (settled ? Promise.resolve() : new Promise<void>((resolve) => { waiters.add(resolve); })),
    };
};
