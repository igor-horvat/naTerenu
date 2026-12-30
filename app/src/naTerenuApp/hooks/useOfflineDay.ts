import { useEffect } from 'react';
import { useAttendanceService } from '@library/services/attendanceService';
import { useCardsService } from '@library/services/cardsService';

import { useAttendanceOutboxStore } from '../stores/useAttendanceOutboxStore';
import { useCheckinStore } from '../stores/useCheckinStore';
import { sheetKey } from '../utils/attendance';

/**
 * THE COACH'S DAY ON THE PHONE BEFORE THE SIGNAL GOES (PLAN §4.23 step 6; task 78): when Danas has read today's occurrences
 * online, each sheet I may write TODAY is read once into the outbox's cache (so it opens with no connection, as a sheet opened
 * once always did) and its check-in list into stores/useCheckinStore (so cards are checked with no connection). `sheets` are
 * todayView's `offlineSheets` (at most OFFLINE_SHEETS_MAX); the same keys again read nothing (the effect follows the keys, not
 * the socket's bump). Neither read is a logged look: no medical column on either.
 */
export function useOfflineDay(sheets: readonly { eventID: number; date: string }[], online: boolean): void {
    const attendance = useAttendanceService();
    const cards = useCardsService();
    const remember = useAttendanceOutboxStore((s) => s.remember);
    const rememberCheckin = useCheckinStore((s) => s.remember);
    const keys = sheets.map((s) => sheetKey(s.eventID, s.date)).join(',');
    useEffect(() => {
        if (!online || !keys) return;
        let gone = false;
        void (async () => {
            for (const s of sheets) {
                if (gone) return;
                const key = sheetKey(s.eventID, s.date);
                const [a, c] = await Promise.all([attendance.sheet(s.eventID, s.date), cards.sheet(s.eventID, s.date)]);
                if (gone) return;
                if (a.success && a.data) remember(key, a.data);
                if (c.success && c.data && c.data.my.CanWrite === 1) rememberCheckin(key, c.data, Date.now());
            }
        })();
        return () => { gone = true; };
        // `sheets` is a fresh array every render: its keys say when it changed; the services are fresh objects every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [online, keys]);
}
