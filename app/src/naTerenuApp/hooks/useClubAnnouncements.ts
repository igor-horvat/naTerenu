import { useCallback } from 'react';
import { useClubAnnouncementsService } from '@library/services/clubAnnouncementsService';
import { useClubAnnouncementsStore } from '../stores/useClubAnnouncementsStore';

/**
 * My announcements into stores/useClubAnnouncementsStore (GET /club-announcements/mine; task 19): every club's (Poruke filters
 * by club, Početna by person). Called with my memberships (App.tsx: sign-in, the foreground), on the socket's
 * `announcements:changed` / `club:changed` 'announcements', and after I sent, corrected or withdrew one.
 */
export function useClubAnnouncements() {
    const svc = useClubAnnouncementsService();
    const loadAnnouncements = useCallback(async (): Promise<boolean> => {
        const store = useClubAnnouncementsStore.getState();
        store.setLoading();
        const res = await svc.mine(0);
        if (res.success && res.data) store.setRows(res.data.announcements ?? [], res.data.unread?.Unread ?? 0);
        // Task 55: a failed read says so on Poruke › Obavijesti (it looked like "Još nema obavijesti.").
        else store.setFailed(res.error ?? '');
        return res.success;
        // svc is a fresh object every render; the call it makes never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return { loadAnnouncements };
}
