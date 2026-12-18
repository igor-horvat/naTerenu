import { create } from 'zustand';
import type { AnnouncementRow } from '@library/services/clubAnnouncementsService';

/**
 * THE CLUBS' ANNOUNCEMENTS THAT REACHED ME, AND THOSE I WROTE (task 19; GET /club-announcements/mine) -- read at sign-in with
 * my memberships, in the foreground, on the socket's `announcements:changed` (my own room: a new one, a correction, a
 * withdrawal, somebody opened mine) and `club:changed` 'announcements' (hooks/useClubAnnouncements). Poruke › Obavijesti and
 * Početna read it. In memory only (utils/clearAllAppData clears it at a sign-out).
 */
interface ClubAnnouncementsState {
    rows: AnnouncementRow[];
    unread: number;
    loadedAt: number;
    /** A read is running (task 55: Poruke › Obavijesti shows its spinner only then, never forever). */
    loading: boolean;
    /** The last read failed: its sentence (task 55: "Obavijesti se nisu učitale." with Pokušajte ponovno; it looked empty). */
    failed: string | null;
    /** Bumped on every change: an open announcement or "seen by" reads again. */
    revision: number;
    /** Poruke's segment: the chats, the announcements (Početna's "Sve obavijesti" opens it) or the polls (task 24; "Sve ankete"). */
    segment: 'chats' | 'announcements' | 'polls';
    setSegment: (s: 'chats' | 'announcements' | 'polls') => void;
    setRows: (rows: AnnouncementRow[], unread: number) => void;
    /** A read starts. */
    setLoading: () => void;
    /** A read failed: the rows a read before left stay. */
    setFailed: (error: string) => void;
    /** I opened one (optimistic, until the next read). */
    markSeen: (id: number, at: string) => void;
    bump: () => void;
    clear: () => void;
}

export const useClubAnnouncementsStore = create<ClubAnnouncementsState>((set) => ({
    rows: [],
    unread: 0,
    loadedAt: 0,
    loading: false,
    failed: null,
    revision: 0,
    segment: 'chats',
    setSegment: (segment) => set({ segment }),
    setRows: (rows, unread) => set((s) => ({ rows, unread, loadedAt: Date.now(), loading: false, failed: null, revision: s.revision + 1 })),
    setLoading: () => set({ loading: true }),
    setFailed: (failed) => set({ loading: false, failed }),
    markSeen: (id, at) => set((s) => {
        const was = s.rows.find((r) => r.AnnouncementID === id);
        const counted = was && was.IsRecipient === 1 && !was.SeenAt && !was.WithdrawnAt;
        return {
            rows: s.rows.map((r) => (r.AnnouncementID === id && r.IsRecipient === 1 && !r.SeenAt ? { ...r, SeenAt: at } : r)),
            unread: counted ? Math.max(0, s.unread - 1) : s.unread,
        };
    }),
    bump: () => set((s) => ({ revision: s.revision + 1 })),
    clear: () => set({ rows: [], unread: 0, loadedAt: 0, loading: false, failed: null, revision: 0, segment: 'chats' }),
}));
