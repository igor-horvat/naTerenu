import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { lessonsHoursCsvPath } from '@library/services/lessonsService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * Privatni sati' file (task 72): THE COACH HOURS as CSV (ClubLessonHours: one row per coach and month; UTF-8 with a BOM, ';'), sent
 * WITH THE SESSION'S TOKEN, as Blagajna's export (treasuryFileService).
 */
export const useLessonsFileService = () => {
    const api = useApiClient();
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };
    const hoursCsv = async (clubID: number, month: string, coachUserID = 0): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${lessonsHoursCsvPath(clubID, month, coachUserID)}`, { headers: api.authHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                return { success: false, errorCode: code, error: describe(code) };
            }
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? `Sati-trenera-${month}.csv`;
            saveBlob(await res.blob(), name);
            return { success: true, data: { FileName: name } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    return { hoursCsv };
};
