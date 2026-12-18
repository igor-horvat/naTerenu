import { create } from 'zustand';
import type { MyFeesMember } from '@library/services/feesService';

/**
 * WHOSE FEES I MAY SEE, WITH WHAT IS OPEN (PLAN §2.3 Home "open fees", §4.3 step 7; task 12): me, each child I am a
 * guardian of, and a member whose NAMED PAYER I am -- as GET /fees/mine answers (the API applies
 * MemberFeesAccessCheck; a helper who is not the payer has no row). Home shows the open ones for
 * the picked person; ☰ › Članarine lists all. Read with my memberships (hooks/useMemberships) and
 * when the fees screen opens. In memory only: wiped by utils/clearAllAppData at a sign-out.
 */
interface FeesState {
    members: MyFeesMember[];
    loaded: boolean;
    setMine: (members: MyFeesMember[]) => void;
    clear: () => void;
}

export const useFeesStore = create<FeesState>((set) => ({
    members: [],
    loaded: false,
    setMine: (members) => set({ members, loaded: true }),
    clear: () => set({ members: [], loaded: false }),
}));
