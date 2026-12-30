import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { teamStatsCsvPath } from '@library/services/teamMatchesService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * A team's season as CSV (GET /clubs/:id/matches/stats.csv; task 79): fetched as a blob WITH THE SESSION'S TOKEN and handed to the
 * browser as a download. The board's and the group's coaches' (the API decides); every export is audited (matches.export). The goals
 * of a child under the club's age limit are not in it.
 */
export const useTeamMatchesFileService = () => {
    const api = useApiClient();
    const statsCsv = async (clubID: number, groupID: number, lang: 'hr' | 'en', fallbackName: string): Promise<ApiResponse<{ FileName: string; Rows: number }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${teamStatsCsvPath(clubID, groupID, lang)}`, { headers: api.authHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                const key = `errorcode.${code}`;
                return { success: false, errorCode: code, error: i18n.exists(key) ? String(i18n.t(key)) : code };
            }
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? fallbackName;
            saveBlob(await res.blob(), name);
            return { success: true, data: { FileName: name, Rows: Number(res.headers.get('X-Rows') ?? 0) } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    return { statsCsv };
};
