import { useCallback } from 'react';
import { addDays, isoDay, useEventsService } from '@library/services/eventsService';
import { useScheduleStore } from '../stores/useScheduleStore';

/** The window the store keeps: yesterday to four weeks on. */
export const SCHEDULE_DAYS = 28;

/**
 * Raspored's data into stores/useScheduleStore (GET /events/mine; task 16): called with my memberships (App.tsx: sign-in,
 * the foreground), on the socket's `events:changed` / `club:changed` 'events', and after an answer.
 */
export function useSchedule() {
    const svc = useEventsService();
    const loadSchedule = useCallback(async (): Promise<boolean> => {
        const today = isoDay(new Date());
        const from = addDays(today, -1);
        const to = addDays(today, SCHEDULE_DAYS);
        const res = await svc.mine(from, to);
        if (res.success && res.data) useScheduleStore.getState().setRows(res.data.events ?? [], from, to);
        return res.success;
        // svc is a fresh object every render; the call it makes never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return { loadSchedule };
}
