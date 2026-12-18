import { create } from 'zustand';
import type { PollRow } from '@library/services/glasService';

/**
 * MY POLLS (task 24; GET /polls/mine): the polls asked of me (one row per account, `Via` = through which children) and the ones I
 * asked -- read at sign-in with my memberships, in the foreground, on the socket's `polls:changed` (my own room: a new one, it
 * closed, an answer to mine) and `club:changed` 'polls' (hooks/usePolls). Poruke › Ankete and Početna read it. In memory only
 * (utils/clearAllAppData clears it at a sign-out). It holds no answer of anybody else's.
 */
interface PollsState {
    rows: PollRow[];
    /** Asked of me, still open, not answered. */
    open: number;
    loadedAt: number;
    /** A read is running (task 55: Poruke › Ankete shows its spinner only then, never forever). */
    loading: boolean;
    /** The last read failed: its sentence (task 55: "Ankete se nisu učitale." with Pokušajte ponovno; it said "Nema anketa."). */
    failed: string | null;
    /** Bumped on every change: an open poll reads again. */
    revision: number;
    setRows: (rows: PollRow[], open: number) => void;
    /** A read starts. */
    setLoading: () => void;
    /** A read failed: the rows a read before left stay. */
    setFailed: (error: string) => void;
    bump: () => void;
    clear: () => void;
}

export const usePollsStore = create<PollsState>((set) => ({
    rows: [],
    open: 0,
    loadedAt: 0,
    loading: false,
    failed: null,
    revision: 0,
    setRows: (rows, open) => set((s) => ({ rows, open, loadedAt: Date.now(), loading: false, failed: null, revision: s.revision + 1 })),
    setLoading: () => set({ loading: true }),
    setFailed: (failed) => set({ loading: false, failed }),
    bump: () => set((s) => ({ revision: s.revision + 1 })),
    clear: () => set({ rows: [], open: 0, loadedAt: 0, loading: false, failed: null, revision: 0 }),
}));
