import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistJSONStorage } from './persistStorage';

import type { Announcement } from '../services/announcementsService';

/**
 * The current announcement and the ones this device has dismissed (per device, like
 * the footer shortcuts). A dismissed card stays dismissed; a NEW announcement -- a new
 * id -- shows again. Only the last 50 ids are kept.
 */
interface AnnouncementState {
    current: Announcement | null;
    dismissedIDs: number[];
    setCurrent: (a: Announcement | null) => void;
    dismiss: (id: number) => void;
}

export const useAnnouncementStore = create<AnnouncementState>()(
    persist(
        (set) => ({
            current: null,
            dismissedIDs: [],
            setCurrent: (current) => set({ current }),
            dismiss: (id) => set((s) => ({
                dismissedIDs: [...s.dismissedIDs.filter((d) => d !== id), id].slice(-50),
            })),
        }),
        {
            name: 'announcements',
            storage: persistJSONStorage(),
        },
    ),
);

/** The card to show now, or null (none live, or this one was dismissed). */
export const visibleAnnouncement = (s: Pick<AnnouncementState, 'current' | 'dismissedIDs'>): Announcement | null =>
    s.current && !s.dismissedIDs.includes(s.current.AnnouncementID) ? s.current : null;
