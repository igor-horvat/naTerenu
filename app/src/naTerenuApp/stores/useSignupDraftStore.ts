import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { EMPTY_SIGNUP_DRAFT, SIGNUP_DRAFT_VERSION, migrateSignupDrafts, type SignupDraft } from '../utils/signupSteps';
import { persistJSONStorage } from './persistStorage';

export { EMPTY_SIGNUP_DRAFT, type SignupDraft, type SignupDraftContact } from '../utils/signupSteps';

/**
 * What somebody typed into a club's sign-up form (/k/<slug>/upis) and has not sent yet, per
 * club (PLAN §2.4, §3.3; tasks 06 and 11). The form is readable and fillable signed out; sending
 * needs an account, so sign-in or sign-up opens over the form (App.tsx requireAccount) and comes
 * back to it. THE TYPED TEXT LIVES HERE, not in the screen: the screen is drawn again when the
 * sign-in screen covers and uncovers it, and a sign-up can take a mailed link and another tab.
 * Persisted on this device (`draft-signup`), so a reload or a new tab still has it.
 *
 * **Task 61 (one question per screen): THE STEP PATH LIVES HERE TOO** (`stack`, the steps walked), so the sign-in that
 * sending opens comes back to the summary with everything kept. The draft's shape, the empty draft and the migration are
 * utils/signupSteps.ts' (pure, tested); version 3 keeps a version-2 draft's answers and starts it at the first step.
 *
 * A club's draft is cleared once its request is sent (`clearDraft`). A sign-out wipes every
 * draft (utils/clearAllAppData): the next person on this device must not find a child's data here.
 */
interface SignupDraftState {
    drafts: Record<string, SignupDraft>;
    setDraft: (slug: string, patch: Partial<SignupDraft>) => void;
    clearDraft: (slug: string) => void;
    clear: () => void;
}

export const useSignupDraftStore = create<SignupDraftState>()(
    persist(
        (set) => ({
            drafts: {},
            setDraft: (slug, patch) => set((s) => ({
                drafts: { ...s.drafts, [slug]: { ...EMPTY_SIGNUP_DRAFT, ...(s.drafts[slug] ?? {}), ...patch } },
            })),
            clearDraft: (slug) => set((s) => {
                const { [slug]: _gone, ...rest } = s.drafts;
                return { drafts: rest };
            }),
            clear: () => set({ drafts: {} }),
        }),
        // version 2 (task 11): the real form's fields; a draft of the test form (task 06) is dropped. Version 3 (task 61): the
        // step path (`stack`); a version-2 draft keeps its answers.
        {
            name: 'draft-signup', storage: persistJSONStorage(), version: SIGNUP_DRAFT_VERSION,
            migrate: (persisted, version) => migrateSignupDrafts(persisted, version) as unknown as SignupDraftState,
        },
    ),
);
