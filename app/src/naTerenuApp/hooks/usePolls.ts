import { useCallback } from 'react';
import { useGlasService } from '@library/services/glasService';
import { usePollsStore } from '../stores/usePollsStore';

/**
 * My polls into stores/usePollsStore (GET /polls/mine; task 24): every club's (Poruke filters by club, Početna by person). Called
 * with my memberships (App.tsx: sign-in, the foreground), on the socket's `polls:changed` / `club:changed` 'polls', and after I
 * answered, asked or closed one.
 */
export function usePolls() {
    const svc = useGlasService();
    const loadPolls = useCallback(async (): Promise<boolean> => {
        const store = usePollsStore.getState();
        store.setLoading();
        const res = await svc.mine(0);
        if (res.success && res.data) store.setRows(res.data.polls ?? [], res.data.unread?.Open ?? 0);
        // Task 55: a failed read says so on Poruke › Ankete (it said "Nema anketa.").
        else store.setFailed(res.error ?? '');
        return res.success;
        // svc is a fresh object every render; the call it makes never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return { loadPolls };
}
