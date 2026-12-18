import { useCallback } from 'react';
import { useConsentsService } from '@library/services/consentsService';
import { useFeesService } from '@library/services/feesService';
import { useMembersService } from '@library/services/membersService';
import { useConsentsStore } from '../stores/useConsentsStore';
import { useFeesStore } from '../stores/useFeesStore';
import { useMembershipsStore } from '../stores/useMembershipsStore';

/**
 * My memberships and my children's into stores/useMembershipsStore (GET /members/mine; task 08).
 * Called with my clubs (App.tsx: sign-in, the foreground), on `club:changed` for members, and
 * when "Moji klubovi" or a membership opens. With them: whose consents are missing
 * (stores/useConsentsStore; task 11) and whose fees I may see, with what is open (stores/useFeesStore; task 12).
 */
export function useMemberships() {
    const { mine } = useMembersService();
    const consents = useConsentsService();
    const fees = useFeesService();

    const loadMemberships = useCallback(async (): Promise<boolean> => {
        const res = await mine();
        if (res.success && res.data) useMembershipsStore.getState().setMine(res.data.members ?? []);
        // Task 11: whose consents are still missing (Home's card; the first run after a claim). Only with a membership.
        if (res.success && (res.data?.members ?? []).length > 0) {
            void consents.mine().then((c) => { if (c.success && c.data) useConsentsStore.getState().setFrom(c.data); });
        } else if (res.success) useConsentsStore.getState().clear();
        // Task 12: the fees of the members I act for (Home's card, ☰ › Članarine). Only with a membership.
        if (res.success && (res.data?.members ?? []).length > 0) {
            void fees.mine().then((f) => { if (f.success && f.data) useFeesStore.getState().setMine(f.data.members ?? []); });
        } else if (res.success) useFeesStore.getState().clear();
        return res.success;
        // mine() is a fresh closure every render; the call it makes never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return { loadMemberships };
}
