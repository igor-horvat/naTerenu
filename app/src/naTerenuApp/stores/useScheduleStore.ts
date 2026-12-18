import { create } from 'zustand';
import type { MyEventRow } from '@library/services/eventsService';

/**
 * "RASPORED" (task 16): the occurrences of all my people in all clubs for the coming weeks (GET /events/mine), one row per
 * occurrence and member -- read at sign-in, in the foreground and on the socket's `events:changed` (hooks/useSchedule).
 * Početna's "Sljedeći termini" and the Raspored tab read it; another week is the screen's own call. In memory only
 * (utils/clearAllAppData clears it at a sign-out).
 */
interface ScheduleState {
    rows: MyEventRow[];
    from: string;
    to: string;
    loadedAt: number;
    setRows: (rows: MyEventRow[], from: string, to: string) => void;
    /** One answer changed (optimistic, until the next read). */
    patch: (eventID: number, date: string, memberID: number, p: Partial<MyEventRow>) => void;
    clear: () => void;
}

export const useScheduleStore = create<ScheduleState>((set) => ({
    rows: [],
    from: '',
    to: '',
    loadedAt: 0,
    setRows: (rows, from, to) => set({ rows, from, to, loadedAt: Date.now() }),
    patch: (eventID, date, memberID, p) => set((s) => ({
        rows: s.rows.map((r) => (r.EventID === eventID && r.OccurDate === date && r.MemberID === memberID ? { ...r, ...p } : r)),
    })),
    clear: () => set({ rows: [], from: '', to: '', loadedAt: 0 }),
}));
