import { useEffect } from 'react';
import { create } from 'zustand';

/**
 * Something is still being saved, sent or typed (task 37, weAndMe's stores/useSavingStore.ts). The restart into an
 * over-the-air update (hooks/useAppUpdates.ts) waits while anything here is going on, and says what; the app never
 * restarts on its own. The rule is utils/updateRun.ts `restartHold`:
 *
 *   - `writes`: requests that change something, in flight -- every save, a payment recorded ("Naplati gotovinu", a
 *     treasury bill), a photo or file upload, a message sent, an attendance batch. The API client counts them
 *     (ApiConfig.onWriteChange, wired in App.tsx) from the start until the answer is read.
 *   - THE ATTENDANCE OUTBOX: taps still waiting to be sent (stores/useAttendanceOutboxStore, `waitingToSend`) -- the
 *     offline queue goes first, however long the connection takes. Not read here: the outbox is another store, so what
 *     reads both is hooks/useRestartHold.ts (`restartHoldNow`, `useRestartHold`; task 44: no store imports another).
 *   - `holds`: a screen that must not be cut (`useHoldRestart`): an open attendance sheet, a message being typed.
 *
 * Restart is offered only in the ready bar above the tab bar (components/UpdateReadyBar, drawn by AppFooterNav on the tab
 * screens) and on Postavke › O aplikaciji (task 39; opened from ☰ › Postavke). A pushed screen -- a form, the payment slip, an attendance sheet --
 * covers the tab bar, and the one under the top screen is drawn anew without its input, so none of them is ever behind a
 * Restart button with what was typed in it; the holds make it explicit for the two named.
 */
interface SavingState {
    writes: number;
    holds: number;
}

export const useSavingStore = create<SavingState>(() => ({ writes: 0, holds: 0 }));

/** ApiConfig.onWriteChange: a write started (+1) or its answer was read (-1). */
export const countWrite = (delta: 1 | -1): void =>
    useSavingStore.setState((s) => ({ writes: Math.max(0, s.writes + delta) }));

/** While `active`, Restart waits (an open attendance sheet; a composer with a message or pictures in it). */
export function useHoldRestart(active: boolean): void {
    useEffect(() => {
        if (!active) return undefined;
        useSavingStore.setState((s) => ({ holds: s.holds + 1 }));
        return () => useSavingStore.setState((s) => ({ holds: Math.max(0, s.holds - 1) }));
    }, [active]);
}
