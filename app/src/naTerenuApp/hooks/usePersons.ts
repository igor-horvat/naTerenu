import { useCallback } from 'react';
import { usePersonsService } from '@library/services/personsService';
import { useMembersService } from '@library/services/membersService';
import { usePersonsStore } from '../stores/usePersonsStore';

/**
 * My people into stores/usePersonsStore: GET /persons (me, my children with my link to each)
 * GET /persons/invites/received (another adult's invitations waiting for me) and GET
 * /members/invites/received (a club's: a member record tied to my e-mail, task 10). Called at
 * sign-in, in the foreground, on `persons:changed`, on a `guardian_*` / `member_invite` alert and
 * after every change in "Moja djeca".
 */
export function usePersons() {
    const { mine, invitesReceived } = usePersonsService();
    const { invitesReceived: clubInvitesReceived } = useMembersService();

    const loadPersons = useCallback(async (): Promise<boolean> => {
        const [p, r, c] = await Promise.all([mine(), invitesReceived(), clubInvitesReceived()]);
        if (p.success && p.data) usePersonsStore.getState().setMine(p.data.me ?? null, p.data.children ?? []);
        if (r.success && r.data) usePersonsStore.getState().setReceived(r.data.received ?? []);
        if (c.success && c.data) usePersonsStore.getState().setClubInvites(c.data.received ?? []);
        return p.success;
        // the service calls are fresh closures every render; what they call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return { loadPersons };
}
