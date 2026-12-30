import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TeamMatchDetail, TeamMatchTapInput } from '@library/services/teamMatchesService';
import { persistJSONStorage } from './persistStorage';
import {
    addMatchTap, discardFailed, failMatch, rememberMatch, takeSentTaps, triedMatch,
    type MatchCache, type OutboxMatch, type OutboxMatches,
} from '../utils/teamMatchOutbox';

/**
 * THE MATCH'S TAPS ON THE PHONE (PLAN §4.24 step 4; task 79): the scorer's taps wait here until the API took them, with no signal
 * too, and the last matches read open again with none. Every rule is utils/teamMatchOutbox.ts (pure, tested); this store only keeps
 * them, persisted, and is wiped by a sign-out (utils/clearAllAppData). Nothing here is the truth: the API is.
 */
export type { OutboxMatch } from '../utils/teamMatchOutbox';
export { matchTapsWaiting } from '../utils/teamMatchOutbox';

interface TeamMatchOutboxState {
    matches: OutboxMatches;
    cache: MatchCache;
    add: (meta: Pick<OutboxMatch, 'key' | 'eventID' | 'date'>, tap: TeamMatchTapInput | null, takeOver?: number) => void;
    sent: (key: string, clientIDs: string[], tookOver: boolean) => void;
    fail: (key: string, message: string) => void;
    tried: (key: string) => void;
    discard: (key: string) => void;
    remember: (key: string, detail: TeamMatchDetail) => void;
    clear: () => void;
}

export const useTeamMatchOutboxStore = create<TeamMatchOutboxState>()(
    persist(
        (set) => ({
            matches: {},
            cache: {},
            add: (meta, tap, takeOver = 0) => set((st) => ({ matches: addMatchTap(st.matches, meta, tap, takeOver) })),
            sent: (key, clientIDs, tookOver) => set((st) => {
                const matches = takeSentTaps(st.matches, key, clientIDs, tookOver);
                return matches === st.matches ? {} : { matches };
            }),
            fail: (key, message) => set((st) => ({ matches: failMatch(st.matches, key, message) })),
            tried: (key) => set((st) => {
                const matches = triedMatch(st.matches, key, Date.now());
                return matches === st.matches ? {} : { matches };
            }),
            discard: (key) => set((st) => ({ matches: discardFailed(st.matches, key) })),
            remember: (key, detail) => set((st) => ({ cache: rememberMatch(st.cache, key, detail, Date.now()) })),
            clear: () => set({ matches: {}, cache: {} }),
        }),
        {
            name: 'team-match-outbox',
            version: 1,
            storage: persistJSONStorage(),
            partialize: (s) => ({ matches: s.matches, cache: s.cache }) as unknown as TeamMatchOutboxState,
        },
    ),
);
