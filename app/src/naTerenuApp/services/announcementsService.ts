import { useApiClient } from '@library/providers';
import type { ApiResponse } from '@library/types';

/**
 * The Home announcement card (API DB 25, devel-PLAN 3B.1): one card at a time, written
 * by staff in the console, in the user's language (else English). It is how the paid
 * launch gets announced -- so this ships in the first public build, before there is
 * anything to announce.
 */
export interface Announcement {
    AnnouncementID: number;
    /** Where the card's button goes. 'none' = no button. */
    LinkTarget: 'none' | 'plans' | 'modules';
    StartsAt: string;
    EndsAt: string | null;
    LangISO: string;
    Title: string;
    Body: string;
}

export const useAnnouncementsService = () => {
    const { get } = useApiClient();

    /** The live announcement, or { announcement: null }. A 404 from an older API reads as none. */
    const getCurrent = (): Promise<ApiResponse<{ announcement: Announcement | null }>> =>
        get<{ announcement: Announcement | null }>('/api/v1/announcements/current');

    return { getCurrent };
};
