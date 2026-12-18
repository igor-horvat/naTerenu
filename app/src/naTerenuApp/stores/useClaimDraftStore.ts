import { create } from 'zustand';
import type { ClaimResult } from '@library/services/membersService';

/**
 * The claim screen's own memory (/p/<code>, task 10; PLAN §3.2): the code as typed or scanned,
 * and the member a finished claim tied me to. HERE, NOT IN THE SCREEN: a pushed screen is drawn
 * again when another one covers and uncovers it (sign-in, the membership opened from the success
 * state), and a claimed code is dead -- checking it again would say "used". In memory only: a code
 * is a key to a child's record and has no business on the disk. Wiped by utils/clearAllAppData.
 */
export interface ClaimDone extends ClaimResult {
    /** The code that was claimed, without the dash. */
    Code: string;
    /** The member's full name, for "Povezani ste s članom …". */
    MemberName: string;
    Self: boolean;
}

interface ClaimDraftState {
    code: string;
    done: ClaimDone | null;
    setCode: (code: string) => void;
    setDone: (done: ClaimDone | null) => void;
    clear: () => void;
}

export const useClaimDraftStore = create<ClaimDraftState>((set) => ({
    code: '',
    done: null,
    setCode: (code) => set({ code }),
    setDone: (done) => set({ done }),
    clear: () => set({ code: '', done: null }),
}));

/**
 * "Imam kod za povezivanje" (Početna, Moji klubovi): the claim screen with no code, starting
 * clean -- not on the success of an earlier claim.
 */
export const openClaimScreen = (open: (s: { screen: 'claim'; code: string }) => void): void => {
    useClaimDraftStore.getState().clear();
    open({ screen: 'claim', code: '' });
};
