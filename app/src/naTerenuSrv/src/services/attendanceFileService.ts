import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { attendanceExportPath } from '@library/services/attendanceService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * One group's attendance for a period as an Excel file (GET /clubs/:id/attendance/export; task 17): fetched as a blob WITH
 * THE SESSION'S TOKEN and handed to the browser as a download. The board's (and a coach's own group, by the API); every
 * export is audited (attendance.export).
 */
export const useAttendanceFileService = () => {
    const api = useApiClient();
    const attendanceExport = async (clubID: number, groupID: number, from: string, to: string, fallbackName: string): Promise<ApiResponse<{ FileName: string; Rows: number; Sheets: number }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${attendanceExportPath(clubID, groupID, from, to)}`, { headers: api.authHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                const key = `errorcode.${code}`;
                return { success: false, errorCode: code, error: i18n.exists(key) ? String(i18n.t(key)) : code };
            }
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? fallbackName;
            saveBlob(await res.blob(), name);
            return { success: true, data: { FileName: name, Rows: Number(res.headers.get('X-Rows') ?? 0), Sheets: Number(res.headers.get('X-Sheets') ?? 0) } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    return { attendanceExport };
};
