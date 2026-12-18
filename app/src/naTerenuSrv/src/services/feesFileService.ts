import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { openingsImportPath, openingsTemplatePath, type OpeningsImportAnswer } from '@library/services/feesService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * The files of "Članarine -> Početna stanja" (task 12), each sent WITH THE SESSION'S TOKEN: the Excel to fill in (the
 * club's members by number) and the upload of the filled file -- first the check only, then, with `apply`, the same
 * file again and the rows that passed are written. The API parses the file in memory and keeps none.
 */
export const useFeesFileService = () => {
    const api = useApiClient();
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };
    const failure = async (res: Response): Promise<{ success: false; errorCode: string; error: string }> => {
        const data = await res.json().catch(() => null) as Record<string, unknown> | null;
        const code = String(data?.message ?? res.status);
        return { success: false, errorCode: code, error: describe(code) };
    };

    const openingsTemplate = async (clubID: number, fallbackName: string): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${openingsTemplatePath(clubID)}`, { headers: api.authHeaders() });
            if (!res.ok) return await failure(res);
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? fallbackName;
            saveBlob(await res.blob(), name);
            return { success: true, data: { FileName: name } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };

    const openingsImport = async (clubID: number, file: File, apply: boolean, onDate: string): Promise<ApiResponse<OpeningsImportAnswer>> => {
        try {
            const body = new FormData();
            body.append('file', file);
            if (apply) body.append('Apply', '1');
            if (onDate) body.append('OnDate', onDate);
            const res = await fetch(`${config.api.baseUrl}${openingsImportPath(clubID)}`, { method: 'POST', headers: api.authHeaders(), body });
            if (!res.ok) return await failure(res);
            return { success: true, data: await res.json() as OpeningsImportAnswer };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };

    return { openingsTemplate, openingsImport };
};
