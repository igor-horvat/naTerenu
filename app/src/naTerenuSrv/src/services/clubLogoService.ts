import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { config } from '@/environment';

/**
 * The club's logo (Postavke kluba; the president uploads, anybody with a role in the club sees it): POST / GET
 * /clubs/:id/logo. Moved out of clubsAdminService in task 75, so the clubs' build carries none of our admin's service.
 * The file goes as multipart `file`; the picture comes back as a blob with the session's token (an <img src> to the API
 * would carry none) and is shown through an object URL (revoke it when done).
 */
export const useClubLogoService = () => {
    const api = useApiClient();

    /** The API's code in words, as the API client does it (the shared `errorcode.*` keys). */
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };

    const logoUpload = async (clubID: number, file: File): Promise<ApiResponse<unknown>> => {
        const body = new FormData();
        body.append('file', file, file.name);
        try {
            const res = await fetch(`${config.api.baseUrl}/api/v1/clubs/${clubID}/logo`, { method: 'POST', headers: api.authHeaders(), body });
            const data = await res.json().catch(() => null) as Record<string, unknown> | null;
            if (res.ok) return { success: true, data };
            const code = String(data?.message ?? res.status);
            return { success: false, errorCode: code, error: describe(code) };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };

    const logoUrl = async (clubID: number): Promise<string | null> => {
        try {
            const res = await fetch(`${config.api.baseUrl}/api/v1/clubs/${clubID}/logo`, { headers: api.authHeaders() });
            if (!res.ok) return null;
            return URL.createObjectURL(await res.blob());
        } catch {
            return null;
        }
    };

    return { logoUpload, logoUrl };
};
