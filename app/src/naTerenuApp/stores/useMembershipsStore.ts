import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MyMembership } from '@library/services/membersService';
import { persistJSONStorage } from './persistStorage';

/**
 * My memberships and my children's (GET /members/mine; task 08): the clubs where I am a member
 * or a parent -- not a club role, so they are not in useClubsStore. Read by hooks/useMemberships
 * with my clubs (sign-in, the foreground, `club:changed` for members) and when "Moji klubovi"
 * opens. Persisted (`cache-memberships`) for offline mode; wiped by utils/clearAllAppData.
 */
interface MembershipsState {
    memberships: MyMembership[];
    /** When the list was last read (ms), 0 = never. */
    loadedAt: number;
    setMine: (memberships: MyMembership[]) => void;
    clear: () => void;
}

export const useMembershipsStore = create<MembershipsState>()(
    persist(
        (set) => ({
            memberships: [],
            loadedAt: 0,
            setMine: (memberships) => set({ memberships, loadedAt: Date.now() }),
            clear: () => set({ memberships: [], loadedAt: 0 }),
        }),
        { name: 'cache-memberships', storage: persistJSONStorage() },
    ),
);
