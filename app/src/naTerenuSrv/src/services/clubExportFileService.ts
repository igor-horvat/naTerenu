import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { clubExportFilePath } from '@library/services/clubExitService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * A club's export as a file (GET /club-exports/:id/file; task 26): the ZIP, fetched as a blob WITH THE SESSION'S TOKEN and handed to
 * the browser as a download. The API audits every download (club.export-download); one with the sensitive data goes only to the
 * president who asked for it (118003 to anybody else).
 */
export const useClubExportFileService = () => {
    const api = useApiClient();
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };
    const download = async (exportID: number, fallbackName: string): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${clubExportFilePath(exportID)}`, { headers: api.authHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                return { success: false, errorCode: code, error: describe(code) };
            }
            const blob = await res.blob();
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? fallbackName;
            saveBlob(blob, name);
            return { success: true, data: { FileName: name } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    return { download };
};
