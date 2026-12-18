import { create } from 'zustand';
import type { MyConsents } from '@library/services/consentsService';

/**
 * WHOSE CONSENTS ARE STILL MISSING (PLAN §2.3 "a consent is missing", §3.2 step 6; task 11): the
 * members I sign for -- me of full age, a child I am a guardian of -- where at least one purpose
 * the club asks has no answer yet (or was answered under an older text). Home shows them as a
 * card and the first run after a claim opens Privole on that member. Read with my memberships
 * (hooks/useMemberships) and after every write in Privole. In memory only: wiped by
 * utils/clearAllAppData at a sign-out.
 */
export interface MissingConsents { MemberID: number; Name: string; Surname: string; ClubName: string; Count: number }

interface ConsentsState {
    missing: MissingConsents[];
    setFrom: (mine: MyConsents) => void;
    clear: () => void;
}

export const useConsentsStore = create<ConsentsState>((set) => ({
    missing: [],
    setFrom: (mine) => set({
        missing: (mine.members ?? []).filter((m) => Number(m.CanSign) === 1 && m.Missing.length > 0)
            .map((m) => ({ MemberID: m.MemberID, Name: m.Name, Surname: m.Surname, ClubName: m.ClubName, Count: m.Missing.length })),
    }),
    clear: () => set({ missing: [] }),
}));
