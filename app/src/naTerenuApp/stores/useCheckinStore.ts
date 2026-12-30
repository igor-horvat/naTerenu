import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CheckinList } from '@library/services/cardsService';
import { persistJSONStorage } from './persistStorage';
import { rememberList, type CheckinLists } from '../utils/checkinView';

/**
 * THE CHECK-IN LISTS ON THE COACH'S PHONE (PLAN §4.23 steps 4-6; task 78): per sheet ('EventID|YYYY-MM-DD', the outbox's key)
 * the last GET /events/:id/attendance/cards -- the keys of the sheet's members, the cancelled cards, the fees as this role sees
 * them -- so a card is checked WITH NO SIGNAL. Read when the sheet opens online and when Danas loads (the day's sheets, before
 * the coach leaves the signal); at most CHECKIN_MAX lists. A card cancelled after the last read still passes until the next one
 * (a limit the plan names). PERSISTED and wiped by a sign-out (utils/clearAllAppData).
 */
interface CheckinState {
    lists: CheckinLists;
    remember: (key: string, list: CheckinList, phoneMs: number) => void;
    clear: () => void;
}

export const useCheckinStore = create<CheckinState>()(
    persist(
        (set) => ({
            lists: {},
            remember: (key, list, phoneMs) => set((st) => ({ lists: rememberList(st.lists, key, list, phoneMs) })),
            clear: () => set({ lists: {} }),
        }),
        { name: 'checkin-lists', version: 1, storage: persistJSONStorage() },
    ),
);
