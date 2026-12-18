import { create } from 'zustand';

interface RealtimeState {
    isConnected: boolean;
    /** Monotonically incremented every time a server-pushed event happens.
     *  Screens can subscribe to this to know "something happened, refresh me". */
    bumpCounter: number;

    setConnected: (v: boolean) => void;
    bump: () => void;
}

export const useRealtimeStore = create<RealtimeState>((set) => ({
    isConnected: false,
    bumpCounter: 0,
    setConnected: (isConnected) => set({ isConnected }),
    bump: () => set((s) => ({ bumpCounter: s.bumpCounter + 1 })),
}));
