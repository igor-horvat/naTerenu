import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MyClub, MyClubRole } from '@library/services/clubsService';
import { withActiveClub } from '../utils/clubMode';
import { persistJSONStorage } from './persistStorage';

/**
 * My clubs (GET /clubs: every club where the account holds a CLUB ROLE, with the roles) and
 * the ACTIVE CLUB of "Klub" mode (`activeClubID`, the server's UserSettings.ActiveClubID,
 * PLAN §2.3). Read by hooks/useClubs at sign-in, on return to the foreground (at most once a
 * minute), on `clubs:changed` (a role given or taken, a switch on another device) and after
 * every change made here. Persisted (`cache-clubs`), so offline mode shows the last list.
 * Being a parent or a player is not a club role: those clubs come with the member records
 * (task 08). NO ROLE IS DECIDED HERE: the API checks the role on every call.
 */
interface ClubsState {
    clubs: MyClub[];
    roles: MyClubRole[];
    /** The active club on the server; null = none chosen (or no role there any more). */
    activeClubID: number | null;
    /** When the list was last read (ms), 0 = never. */
    loadedAt: number;
    setMine: (clubs: MyClub[], roles: MyClubRole[], activeClubID: number | null) => void;
    setActive: (activeClubID: number | null) => void;
    clear: () => void;
}

export const useClubsStore = create<ClubsState>()(
    persist(
        (set) => ({
            clubs: [],
            roles: [],
            activeClubID: null,
            loadedAt: 0,
            setMine: (clubs, roles, activeClubID) => set({ clubs, roles, activeClubID, loadedAt: Date.now() }),
            setActive: (activeClubID) => set((s) => ({ activeClubID, clubs: withActiveClub(s.clubs, activeClubID) })),
            clear: () => set({ clubs: [], roles: [], activeClubID: null, loadedAt: 0 }),
        }),
        { name: 'cache-clubs', storage: persistJSONStorage() },
    ),
);

/** klubClubs, activeClubOf, rolesOf: utils/clubMode.ts (pure, tested since task 35), here where the screens import them. */
export { activeClubOf, klubClubs, rolesOf } from '../utils/clubMode';
