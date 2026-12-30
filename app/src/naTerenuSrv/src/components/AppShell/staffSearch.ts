import { useAdminService } from '@/services/adminService';
import { useClubsAdminService } from '@/services/clubsAdminService';
import type { MenuAccess } from '@/navigation/menu';

/** One row of the header search's data half. */
export interface SearchHit {
    kind: 'user' | 'club';
    key: string;
    title: string;
    subtitle: string;
    note: string;
    path: string;
}

export const HITS_PER_KIND = 5;

/** What the header search asks besides the menu's commands: a person's term -> the hits (none = nothing to ask). */
export type DataSearch = (term: string, access: MenuAccess) => Promise<SearchHit[]>;

/**
 * OUR BUILD's data half (admin; task 75 moved it out of GlobalSearch): the list endpoints that already search, five rows
 * each -- users (Role <= 1) and clubs (our admin, Role 0). The clubs' build has none (`useNoDataSearch`): a board's search is
 * the menu's commands only, and its bundle carries neither of our admin's services.
 */
export const useStaffDataSearch = (): DataSearch => {
    const { users } = useAdminService();
    const { clubs } = useClubsAdminService();
    return async (value, access) => {
        const none = Promise.resolve(null);
        const [u, b] = await Promise.all([
            access.platform ? users({ q: value, limit: HITS_PER_KIND }) : none,
            access.ourAdmin ? clubs({ q: value }) : none,
        ]);
        const next: SearchHit[] = [];
        for (const r of u?.success ? (u.data?.rows ?? []) : []) {
            next.push({
                kind: 'user',
                key: `u${r.UserID}`,
                title: r.Email,
                subtitle: [r.Name, r.Surname].filter(Boolean).join(' '),
                note: `#${r.UserID}`,
                path: `/users/${r.UserID}`,
            });
        }
        for (const r of (b?.success ? (b.data?.rows ?? []) : []).slice(0, HITS_PER_KIND)) {
            next.push({
                kind: 'club',
                key: `c${r.ClubID}`,
                title: r.ShortName,
                subtitle: [r.LegalName, r.City].filter(Boolean).join(' · '),
                note: `OIB ${r.Oib}`,
                path: `/admin/clubs/${r.ClubID}`,
            });
        }
        return next;
    };
};

const noHits: DataSearch = async () => [];

/** The clubs' build (klub): the commands only. */
export const useNoDataSearch = (): DataSearch => noHits;
