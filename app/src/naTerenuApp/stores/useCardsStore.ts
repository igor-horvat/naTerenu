import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CardsMine } from '@library/services/cardsService';
import { persistJSONStorage } from './persistStorage';

/**
 * MY MEMBERSHIP CARDS ON THE PHONE (PLAN §4.23 steps 1-2; task 78): the last answer of GET /cards/mine -- my card and my
 * children's, each app card WITH ITS KEY -- so Moje › Članska iskaznica OPENS WITH NO SIGNAL and its code keeps changing (made on
 * the phone, utils/cardCode.ts). `refreshedAt` says when it was last read ("Osvježeno prije 5 min"); `offsetMs` is the API's
 * clock minus the phone's at that read, so a phone whose clock is wrong still shows a code the coach accepts.
 * `photos`: a photo the holder (own, a parent) chose for a card, ON THIS PHONE ONLY (a small JPEG as a data URI): the club never
 * sees it, nothing is uploaded.
 * PERSISTED (AsyncStorage / localStorage: not the keychain -- a limit the plan names) and wiped by a sign-out
 * (utils/clearAllAppData). The API is the truth: a card cancelled there stops working at the coach's next read of the list.
 */
interface CardsState {
    mine: CardsMine | null;
    refreshedAt: number;
    offsetMs: number;
    photos: Record<number, string>;
    setMine: (mine: CardsMine, phoneMs: number) => void;
    setPhoto: (memberID: number, dataUri: string | null) => void;
    clear: () => void;
}

export const useCardsStore = create<CardsState>()(
    persist(
        (set) => ({
            mine: null,
            refreshedAt: 0,
            offsetMs: 0,
            photos: {},
            setMine: (mine, phoneMs) => set(() => {
                const server = Date.parse(mine.ServerTime);
                return { mine, refreshedAt: phoneMs, offsetMs: Number.isFinite(server) ? server - phoneMs : 0 };
            }),
            setPhoto: (memberID, dataUri) => set((st) => {
                const photos = { ...st.photos };
                if (dataUri) photos[memberID] = dataUri; else delete photos[memberID];
                return { photos };
            }),
            clear: () => set({ mine: null, refreshedAt: 0, offsetMs: 0, photos: {} }),
        }),
        { name: 'member-cards', version: 1, storage: persistJSONStorage() },
    ),
);
