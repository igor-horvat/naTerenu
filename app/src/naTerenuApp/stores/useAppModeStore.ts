import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistJSONStorage } from './persistStorage';

/**
 * "Moje" mode or "Klub" mode, ON THIS DEVICE (PLAN §2.3). Everyone starts in "Moje"; the
 * switch in ☰ and on Home ("Klub: NK Primjer") is there only for somebody with a club role.
 *
 * The mode is the device's own, the club is the server's: the ACTIVE CLUB is
 * UserSettings.ActiveClubID (stores/useClubsStore), so a second device that enters "Klub"
 * mode opens the same club, and a switch made on one follows on the other. "Moje" mode never
 * has an active club: it shows all my people in all clubs. Going back to "Moje" on a phone
 * does NOT clear the server's active club (the laptop on the same account keeps working).
 *
 * Persisted, so a coach's phone opens on Danas after a restart. Reset by a sign-out
 * (utils/clearAllAppData). App.tsx drops back to "Moje" when no club role is left.
 */
export type AppMode = 'moje' | 'klub';

interface AppModeState {
    mode: AppMode;
    setMode: (mode: AppMode) => void;
    reset: () => void;
}

export const useAppModeStore = create<AppModeState>()(
    persist(
        (set) => ({
            mode: 'moje',
            setMode: (mode) => set({ mode }),
            reset: () => set({ mode: 'moje' }),
        }),
        { name: 'app-mode', storage: persistJSONStorage() },
    ),
);
