import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MyChild, MyPerson, ReceivedInvite } from '@library/services/personsService';
import type { ReceivedMemberInvite } from '@library/services/membersService';
import { persistJSONStorage } from './persistStorage';

/**
 * My people (PLAN §2.3, §3.2): my own person, the children I am tied to (as a guardian or a
 * helper, each link my own: there is no family), the invitations waiting for me from another
 * adult (`received`) and from a club that tied a member record to my e-mail (`clubInvites`,
 * task 10: "NK Primjer vas je povezao s članom Luka H."; components/ClubInvites). Read by
 * hooks/usePersons at sign-in, on `persons:changed` and after every change made in "Moja
 * djeca". Persisted (`cache-persons`) for offline mode.
 *
 * `selected` is Home's row of people ("Svi · Luka · Ema · Ja"): 'all', 'me' or a child's
 * PersonID. The screens of tasks 12, 16, 19, 20 and 24 filter by it.
 */
export type PersonPick = 'all' | 'me' | number;

interface PersonsState {
    me: MyPerson | null;
    children: MyChild[];
    received: ReceivedInvite[];
    clubInvites: ReceivedMemberInvite[];
    selected: PersonPick;
    loadedAt: number;
    setMine: (me: MyPerson | null, children: MyChild[]) => void;
    setReceived: (received: ReceivedInvite[]) => void;
    setClubInvites: (clubInvites: ReceivedMemberInvite[]) => void;
    setSelected: (selected: PersonPick) => void;
    clear: () => void;
}

export const usePersonsStore = create<PersonsState>()(
    persist(
        (set) => ({
            me: null,
            children: [],
            received: [],
            clubInvites: [],
            selected: 'all',
            loadedAt: 0,
            setMine: (me, children) => set((s) => ({
                me,
                children,
                loadedAt: Date.now(),
                // A child that is no longer mine cannot stay picked.
                selected: typeof s.selected === 'number' && !children.some((c) => c.PersonID === s.selected) ? 'all' : s.selected,
            })),
            setReceived: (received) => set({ received }),
            setClubInvites: (clubInvites) => set({ clubInvites }),
            setSelected: (selected) => set({ selected }),
            clear: () => set({ me: null, children: [], received: [], clubInvites: [], selected: 'all', loadedAt: 0 }),
        }),
        { name: 'cache-persons', storage: persistJSONStorage() },
    ),
);
