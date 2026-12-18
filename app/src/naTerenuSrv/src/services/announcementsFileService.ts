import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import {
    announcementFormFields, clubAnnouncementFilePath, clubAnnouncementsSendPath, type AnnouncementAudience, type AnnouncementSent,
} from '@library/services/clubAnnouncementsService';
import { config } from '@/environment';

/**
 * The club's announcements' files in the console (task 19): THE SEND (multipart: the browser's File objects + the fields) and an
 * attachment opened WITH THE SESSION'S TOKEN (an <a href> to the API would carry none) through an object URL.
 */
export const useAnnouncementsFileService = () => {
    const api = useApiClient();
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };

    const send = async (clubID: number, title: string, body: string, a: AnnouncementAudience, files: File[]): Promise<ApiResponse<AnnouncementSent>> => {
        const form = new FormData();
        for (const [k, v] of Object.entries(announcementFormFields(title, body, a))) form.append(k, v);
        for (const f of files) form.append('files', f, f.name);
        try {
            const res = await fetch(`${config.api.baseUrl}${clubAnnouncementsSendPath(clubID)}`, { method: 'POST', headers: api.authHeaders(), body: form });
            const data = await res.json().catch(() => null) as Record<string, unknown> | null;
            if (res.ok) return { success: true, data: data as never };
            const code = String(data?.message ?? res.status);
            return { success: false, errorCode: code, error: describe(code) };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };

    const open = async (announcementID: number, fileID: number): Promise<boolean> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${clubAnnouncementFilePath(announcementID, fileID)}`, { headers: api.authHeaders() });
            if (!res.ok) return false;
            const url = URL.createObjectURL(await res.blob());
            window.open(url, '_blank', 'noopener');
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            return true;
        } catch {
            return false;
        }
    };

    return { send, open };
};
