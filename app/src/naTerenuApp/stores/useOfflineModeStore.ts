import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistJSONStorage, readSettled } from './persistStorage';

/**
 * Offline mode: Settings > Offline mode.
 *
 * While it is on the API client refuses every request before it leaves the phone
 * (App.tsx passes `shouldBlockRequest` to ApiClientProvider), the socket and the
 * alerts poll are stopped, and the footer turns red. Screens show what the
 * persisted stores last held (my clubs and the active club, my people: stores/useClubsStore, usePersonsStore) -- and
 * every change is refused with `errors.offline`, so nothing is half-saved. Ordering and
 * paying (tasks 11-21) need the server: offline mode is for reading.
 *
 * The session calls (refresh, login) are let through on purpose: a token can only
 * be renewed while it is still valid, and a week offline must not end in a
 * sign-out. busLine's offline mode also expires after a while; this one does not,
 * because nothing it shows goes stale dangerously.
 *
 * Reset by clearAllAppData, so a sign-out never leaves the next account offline.
 */
interface OfflineModeState {
    isOffline: boolean;
    /** When it was switched on, ms since epoch. */
    offlineSince: number | null;
    setOffline: (on: boolean) => void;
    reset: () => void;
}

/** The first read from disk is over (see readSettled). Until then `isOffline` is the default `false`. */
const offlineRead = readSettled();
export const isOfflineStoreSettled = offlineRead.isSettled;
export const offlineStoreSettled = offlineRead.whenSettled;

export const useOfflineModeStore = create<OfflineModeState>()(
    persist(
        (set) => ({
            isOffline: false,
            offlineSince: null,
            setOffline: (on) => set({ isOffline: on, offlineSince: on ? Date.now() : null }),
            reset: () => set({ isOffline: false, offlineSince: null }),
        }),
        {
            name: 'offline-mode',
            storage: persistJSONStorage(),
            onRehydrateStorage: offlineRead.onRehydrateStorage,
        },
    ),
);

/** Endpoints offline mode lets through: the ones that keep the session alive. */
const SESSION_ENDPOINTS = ['/api/v1/refresh/', '/api/v1/login'];

/** ApiClientProvider's `shouldBlockRequest`. Read at send time, never captured. */
export const shouldBlockWhileOffline = (_method: string, endpoint: string): boolean =>
    useOfflineModeStore.getState().isOffline
    && !SESSION_ENDPOINTS.some((p) => endpoint.startsWith(p));
