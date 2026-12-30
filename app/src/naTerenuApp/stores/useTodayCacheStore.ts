import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ClubEventsAnswer } from '@library/services/eventsService';
import { persistJSONStorage } from './persistStorage';

/**
 * DANAS WITH NO SIGNAL (PLAN §4.23 step 6; task 78): the last answer of Danas' and Termini's read of the club's occurrences, per
 * club, day and range, so the tab opens on the pitch with no connection (it said "Pokušajte ponovno" until task 78) and its
 * Evidencija tiles open the sheets kept on the phone. At most TODAY_CACHE_MAX answers. PERSISTED and wiped by a sign-out.
 */
export const TODAY_CACHE_MAX = 8;
interface TodayCacheState {
    answers: Record<string, { data: ClubEventsAnswer; at: number }>;
    remember: (key: string, data: ClubEventsAnswer, at: number) => void;
    clear: () => void;
}

export const useTodayCacheStore = create<TodayCacheState>()(
    persist(
        (set) => ({
            answers: {},
            remember: (key, data, at) => set((st) => {
                const next = { ...st.answers, [key]: { data, at } };
                for (const k of Object.keys(next).sort((a, b) => next[b].at - next[a].at).slice(TODAY_CACHE_MAX)) delete next[k];
                return { answers: next };
            }),
            clear: () => set({ answers: {} }),
        }),
        { name: 'today-cache', version: 1, storage: persistJSONStorage() },
    ),
);
