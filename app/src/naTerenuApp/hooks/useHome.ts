import { useCallback } from 'react';
import { useHomeService } from '@library/services/homeService';
import { useHomeStore } from '../stores/useHomeStore';

/** Calls that arrive together (a socket burst) become one read. */
let pending: Promise<boolean> | null = null;
let again = false;

/**
 * Početna in ONE call (GET /home/mine; task 25) into stores/useHomeStore. Called by App.tsx with my memberships (sign-in, the
 * foreground), on the socket's `events:changed`, `fees:changed`, `announcements:changed`, `polls:changed`, `persons:changed` and
 * `club:changed` (events, fees, announcements, polls, members, consents, medical), and by Početna after an answer or a pull.
 * Its medical part is my own record and my FULL guardian children's only: not a logged look, so a socket may read it again.
 */
export function useHome() {
    const svc = useHomeService();
    const loadHome = useCallback(async (): Promise<boolean> => {
        if (pending) { again = true; return pending; }
        const run = async (): Promise<boolean> => {
            let ok = false;
            do {
                again = false;
                const res = await svc.mine();
                ok = res.success && !!res.data;
                if (ok && res.data) useHomeStore.getState().setHome(res.data);
                else useHomeStore.getState().setFailed();
            } while (again);
            return ok;
        };
        pending = run().finally(() => { pending = null; });
        return pending;
        // svc is a fresh object every render; the call it makes never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return { loadHome };
}
