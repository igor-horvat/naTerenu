import { create } from 'zustand';
import type { HomeAnswer } from '@library/services/homeService';

/**
 * POČETNA'S ANSWER (task 25; GET /home/mine): every part for all my people in ONE call -- the API read each through its own proc
 * and access check. Početna filters by the pick with each row's `PersonIDs`. Read with my memberships (sign-in, the foreground),
 * on the socket's events / fees / announcements / polls changes, and after an RSVP from Početna (hooks/useHome). In memory only
 * (utils/clearAllAppData clears it at a sign-out): it holds my children's medical dates.
 */
interface HomeState {
    home: HomeAnswer | null;
    loadedAt: number;
    /** The last read failed (no connection, an older API): Početna keeps what it showed. */
    failed: boolean;
    setHome: (home: HomeAnswer) => void;
    setFailed: () => void;
    clear: () => void;
}

export const useHomeStore = create<HomeState>((set) => ({
    home: null,
    loadedAt: 0,
    failed: false,
    setHome: (home) => set({ home, loadedAt: Date.now(), failed: false }),
    setFailed: () => set({ failed: true }),
    clear: () => set({ home: null, loadedAt: 0, failed: false }),
}));
