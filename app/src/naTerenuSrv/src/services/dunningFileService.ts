import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { debtorsExportPath } from '@library/services/dunningService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * The debtors as an Excel file (GET /clubs/:id/debtors/export; task 15): fetched as a blob WITH THE SESSION'S TOKEN and
 * handed to the browser as a download. The treasurer's and the president's only; the API audits every export.
 */
export const useDunningFileService = () => {
    const api = useApiClient();
    const debtorsExport = async (clubID: number, groupID: number, fallbackName: string): Promise<ApiResponse<{ FileName: string; Rows: number }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${debtorsExportPath(clubID, groupID)}`, { headers: api.authHeaders() });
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
    return { debtorsExport };
};
