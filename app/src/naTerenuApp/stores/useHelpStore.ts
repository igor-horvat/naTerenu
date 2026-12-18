import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistJSONStorage } from './persistStorage';

/**
 * What this phone has done with the How-to articles: which were opened (the ✓ on
 * the index) and the answer to "Was this helpful?". busLine keeps the two in two
 * stores; here they are one, because nothing reads one without the other.
 *
 * Local only -- there is no endpoint for ratings. A "No" opens a mail instead.
 */
interface HelpState {
    read: Record<string, true>;
    answers: Record<string, boolean>;
    markRead: (id: string) => void;
    setAnswer: (id: string, helpful: boolean) => void;
}

export const useHelpStore = create<HelpState>()(
    persist(
        (set) => ({
            read: {},
            answers: {},
            markRead: (id) => set((s) => (s.read[id] ? s : { read: { ...s.read, [id]: true } })),
            setAnswer: (id, helpful) => set((s) => ({ answers: { ...s.answers, [id]: helpful } })),
        }),
        {
            name: 'help-progress',
            storage: persistJSONStorage(),
        },
    ),
);
