import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AttendanceSheet } from '@library/services/attendanceService';
import { persistJSONStorage } from './persistStorage';
import {
    addTap, failSheet, rememberSheet, takeSent, triedSheet,
    type OutboxSheet, type OutboxSheets, type PendingMark, type SheetCache,
} from '../utils/attendanceOutbox';

/**
 * THE ATTENDANCE SHEET'S OUTBOX ON THE PHONE (PLAN §4.8 step 2; task 17): "saved at once per tap; with no connection the sheet
 * stays on the phone and is sent when the connection is back, with a visible 'nije poslano'".
 *
 *   * Every tap is put HERE FIRST (with its instant, `TappedAt`), then sent (hooks/useAttendanceOutbox). What the API took is
 *     taken out; what got NO ANSWER (no connection, a timeout, offline mode: `ApiResponse.unreachable`) stays and is sent again
 *     -- at the next tap, every 15 s while something waits, when the browser says it is online again, on the return to the
 *     foreground. SENDING TWICE CHANGES NOTHING: the API answers 'same' for a tap it already has and 'stale' for a tap older
 *     than one it saved since (AttendanceMarkApply), so a request that reached the server and lost its answer is harmless.
 *   * One mark per person per sheet: a newer tap replaces the older one waiting (only the last one matters; both keep their
 *     time). "Svi prisutni" waits as `allPresentAt`; the API applies it before the marks.
 *   * A REFUSAL (the API answered with a code: the 7 days are over, the training was cancelled meanwhile...) is never dropped
 *     silently: the sheet keeps `failed` with the sentence until the coach discards it ("Odbaci").
 *   * `cache` keeps the last sheets read (at most 20), so a sheet opened while online can be opened again with no connection.
 * PERSISTED (AsyncStorage / localStorage) and wiped by a sign-out (utils/clearAllAppData): the logout question warns when
 * something is still unsent. Nothing here is the truth: the API is; this is what is still on its way to it.
 */
// The types and every rule below (what a tap, an answer, a refusal does to the queue) are utils/attendanceOutbox.ts
// since task 35 (pure, tested against the API's twin of AttendanceSave); this store only keeps them, persisted.
export type { OutboxSheet, PendingMark } from '../utils/attendanceOutbox';
export { pendingCount, waitingToSend } from '../utils/attendanceOutbox';

interface OutboxState {
    sheets: OutboxSheets;
    cache: SheetCache;
    /** Sheets being sent right now (in memory only). */
    sending: Record<string, boolean>;
    add: (meta: Pick<OutboxSheet, 'key' | 'eventID' | 'date' | 'title' | 'startLocal'>, op: { allPresentAt?: string; mark?: PendingMark }) => void;
    /** What the API took: exactly these (a tap made while they were on their way stays). */
    sent: (key: string, allPresentAt: string | null, marks: PendingMark[]) => void;
    fail: (key: string, message: string) => void;
    tried: (key: string) => void;
    setSending: (key: string, on: boolean) => void;
    discard: (key: string) => void;
    remember: (key: string, sheet: AttendanceSheet) => void;
    clear: () => void;
}

export const useAttendanceOutboxStore = create<OutboxState>()(
    persist(
        (set) => ({
            sheets: {},
            cache: {},
            sending: {},
            add: (meta, op) => set((st) => ({ sheets: addTap(st.sheets, meta, op) })),
            sent: (key, allPresentAt, marks) => set((st) => {
                const sheets = takeSent(st.sheets, key, allPresentAt, marks);
                return sheets === st.sheets ? {} : { sheets };
            }),
            fail: (key, message) => set((st) => ({ sheets: failSheet(st.sheets, key, message) })),
            tried: (key) => set((st) => {
                const sheets = triedSheet(st.sheets, key, Date.now());
                return sheets === st.sheets ? {} : { sheets };
            }),
            setSending: (key, on) => set((st) => ({ sending: { ...st.sending, [key]: on } })),
            discard: (key) => set((st) => { const sheets = { ...st.sheets }; delete sheets[key]; return { sheets }; }),
            remember: (key, sheet) => set((st) => ({ cache: rememberSheet(st.cache, key, sheet, Date.now()) })),
            clear: () => set({ sheets: {}, cache: {}, sending: {} }),
        }),
        {
            name: 'attendance-outbox',
            version: 1,
            storage: persistJSONStorage(),
            partialize: (s) => ({ sheets: s.sheets, cache: s.cache }) as unknown as OutboxState,
        },
    ),
);
