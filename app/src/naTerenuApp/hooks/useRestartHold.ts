import { useAttendanceOutboxStore, waitingToSend } from '../stores/useAttendanceOutboxStore';
import { useSavingStore } from '../stores/useSavingStore';
import { matchTapsWaiting, useTeamMatchOutboxStore } from '../stores/useTeamMatchOutboxStore';
import { restartHold, type RestartHold } from '../utils/updateRun';

/**
 * Whether the restart into an over-the-air update waits, and for what (task 37; the rule is utils/updateRun.ts
 * `restartHold`): two stores give it, the saving store (writes in flight, a screen's hold) and the attendance outbox
 * (taps still on the phone: the offline queue goes first). It reaches across the two areas, so it is a hook, not a
 * store's export: no store imports another (stores/__tests__/storeAreas.test.ts; the owner, 2026-11-24, task 44).
 * Moved here unchanged from stores/useSavingStore.ts.
 */

/** Read once, at the restart (hooks/useAppUpdates.ts `restart`). */
export const restartHoldNow = (): RestartHold => {
    const { writes, holds } = useSavingStore.getState();
    return restartHold({
        writes, holds, attendanceWaiting: waitingToSend(useAttendanceOutboxStore.getState().sheets),
        matchWaiting: matchTapsWaiting(useTeamMatchOutboxStore.getState().matches),
    });
};

/** For the Restart buttons (the ready bar, O aplikaciji's UpdatesRow): greyed, with a line saying why, while not null. */
export function useRestartHold(): RestartHold {
    const writes = useSavingStore((s) => s.writes);
    const holds = useSavingStore((s) => s.holds);
    const attendanceWaiting = useAttendanceOutboxStore((s) => waitingToSend(s.sheets));
    const matchWaiting = useTeamMatchOutboxStore((s) => matchTapsWaiting(s.matches));
    return restartHold({ writes, holds, attendanceWaiting, matchWaiting });
}
