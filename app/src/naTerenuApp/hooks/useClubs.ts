import { useCallback } from 'react';
import { useClubsService } from '@library/services/clubsService';
import { useClubsStore } from '../stores/useClubsStore';
import { klubEntry } from '../utils/clubMode';
import { useAppModeStore, type AppMode } from '../stores/useAppModeStore';

/**
 * App.tsx's AppContent opening a mode after the hook has set it (`ScreenNavigationProps.onOpenMode`): that footer's first tab,
 * nothing pushed. Task 45 (weAndMe's rule: only AppContent moves): the hook decides when, the screen hands it AppContent's.
 */
export type OpenMode = (mode: AppMode) => void;

/**
 * My clubs and the active club (PLAN §2.1, §2.3), over the library's clubsService:
 *
 *   loadMine()             GET /clubs -> stores/useClubsStore (roles, the server's active club)
 *   enterKlub(open)        "Klub: …": "Klub" mode in the server's active club; with none chosen, the
 *                          only club is set on the server, and with several the switcher opens ('pick')
 *   switchClub(id, open)   the switcher: PUT /clubs/active, so a second device opens the same club
 *   leaveKlub(open)        back to "Moje" ON THIS DEVICE (the server's active club stays)
 *
 * `open` is App.tsx's (OpenMode, above): the mode is set here, the stack and the tab are AppContent's.
 *
 * Every refusal comes from the API (403 / 406 with its errorcode text): nothing here decides
 * a role, it only shapes the screens.
 */
export function useClubs() {
    const { mine, setActive } = useClubsService();

    const loadMine = useCallback(async (): Promise<boolean> => {
        const res = await mine();
        if (res.success && res.data) {
            useClubsStore.getState().setMine(res.data.clubs ?? [], res.data.roles ?? [], res.data.ActiveClubID ?? null, res.data.sports ?? [], res.data.features ?? [],
                res.data.readOnly ?? []);
            return true;
        }
        return false;
        // mine() is a fresh closure every render; the call it makes never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const openKlubMode = (open: OpenMode) => {
        useAppModeStore.getState().setMode('klub');
        open('klub');
    };

    /** The switcher's pick: the server remembers it, then "Klub" mode opens there. */
    const switchClub = useCallback(async (clubID: number, open: OpenMode): Promise<{ ok: boolean; error?: string }> => {
        const res = await setActive(clubID);
        if (!res.success) return { ok: false, error: res.error };
        useClubsStore.getState().setActive(res.data?.ActiveClubID ?? clubID);
        openKlubMode(open);
        return { ok: true };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const enterKlub = useCallback(async (open: OpenMode): Promise<'klub' | 'pick' | 'none' | { error: string }> => {
        // A fresh read first: a role given or taken since, or a switch made on another device.
        await loadMine();
        // Which club opens: utils/clubMode.ts' klubEntry (pure, tested; App.tsx asks the same).
        const st = useClubsStore.getState();
        const entry = klubEntry(st.clubs, st.activeClubID);
        if (entry.kind === 'none') return 'none';
        if (entry.kind === 'open') {
            openKlubMode(open);
            return 'klub';
        }
        if (entry.kind === 'switch') {
            const r = await switchClub(entry.clubID, open);
            return r.ok ? 'klub' : { error: r.error ?? '' };
        }
        return 'pick';
    }, [loadMine, switchClub]);

    const leaveKlub = useCallback((open: OpenMode) => {
        useAppModeStore.getState().setMode('moje');
        open('moje');
    }, []);

    return { loadMine, enterKlub, switchClub, leaveKlub };
}
