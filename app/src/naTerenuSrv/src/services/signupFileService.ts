import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { consentsExportPath } from '@library/services/consentsService';
import { signupRulesFilePath } from '@library/services/signupService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * The files of "Upisi" (task 11), each fetched WITH THE SESSION'S TOKEN (a plain link would carry none): the club's
 * rules as a PDF (upload, and a look at what is stored) and the consents overview as an Excel file (the API audits it).
 */
export const RULES_PDF_MAX_BYTES = 5 * 1024 * 1024;

export const useSignupFileService = () => {
    const api = useApiClient();

    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };

    /** POST multipart `file`: the rules' PDF. A new file is a new version of the rules (the guardians are asked again). */
    const rulesUpload = async (clubID: number, file: File): Promise<ApiResponse<{ ClubID: number; HasRulesFile: number; RulesFileName: string; RulesVersion: string }>> => {
        const body = new FormData();
        body.append('file', file, file.name);
        try {
            const res = await fetch(`${config.api.baseUrl}${signupRulesFilePath(clubID)}`, { method: 'POST', headers: api.authHeaders(), body });
            const data = await res.json().catch(() => null) as Record<string, unknown> | null;
            if (res.ok) return { success: true, data: data as never };
            const code = String(data?.message ?? res.status);
            return { success: false, errorCode: code, error: describe(code) };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };

    /** The stored PDF, opened in a new tab through an object URL. */
    const rulesOpen = async (clubID: number): Promise<boolean> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${signupRulesFilePath(clubID)}`, { headers: api.authHeaders() });
            if (!res.ok) return false;
            const url = URL.createObjectURL(await res.blob());
            window.open(url, '_blank', 'noopener');
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            return true;
        } catch {
            return false;
        }
    };

    /** The consents overview as .xlsx (every current member, or one group's). */
    const consentsExport = async (clubID: number, groupID: number, fallbackName: string): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${consentsExportPath(clubID, groupID || undefined)}`, { headers: api.authHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                return { success: false, errorCode: code, error: describe(code) };
            }
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? fallbackName;
            saveBlob(await res.blob(), name);
            return { success: true, data: { FileName: name } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };

    return { rulesUpload, rulesOpen, consentsExport };
};
