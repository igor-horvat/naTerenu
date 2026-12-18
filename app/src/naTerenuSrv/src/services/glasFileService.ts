import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import {
    decisionFilePath, decisionFilesPath, decisionFormFields, decisionsCreatePath, decisionsExportPath, pollExportPath,
    type DecisionEntered, type DecisionInput,
} from '@library/services/glasService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * Glas kluba's files in the console (task 24), each sent WITH THE SESSION'S TOKEN: ENTERING A DECISION with its scans (multipart:
 * the browser's File objects + the fields), a scan ADDED later (append-only), an attachment opened through an object URL, THE
 * REGISTER as PDF / Excel and A POLL'S RESULTS as Excel (both audited by the API).
 */
export const useGlasFileService = () => {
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
    const post = async <T,>(path: string, form: FormData): Promise<ApiResponse<T>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${path}`, { method: 'POST', headers: api.authHeaders(), body: form });
            if (!res.ok) return await failure(res);
            return { success: true, data: await res.json() as T };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    const download = async (path: string, fallbackName: string): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${path}`, { headers: api.authHeaders() });
            if (!res.ok) return await failure(res);
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? fallbackName;
            saveBlob(await res.blob(), name);
            return { success: true, data: { FileName: name } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    /** Enter a decision: it gets the next number of its year and is never edited after. */
    const enter = (clubID: number, d: DecisionInput, files: File[]): Promise<ApiResponse<DecisionEntered>> => {
        const form = new FormData();
        for (const [k, v] of Object.entries(decisionFormFields(d))) form.append(k, v);
        for (const f of files) form.append('files', f, f.name);
        return post<DecisionEntered>(decisionsCreatePath(clubID), form);
    };
    /** A scan added to a decision in the register (never removed). */
    const addFiles = (decisionID: number, files: File[]): Promise<ApiResponse<{ files: { DecisionID: number; Files: number; Added: number } }>> => {
        const form = new FormData();
        for (const f of files) form.append('files', f, f.name);
        return post(decisionFilesPath(decisionID), form);
    };
    const open = async (decisionID: number, fileID: number): Promise<boolean> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${decisionFilePath(decisionID, fileID)}`, { headers: api.authHeaders() });
            if (!res.ok) return false;
            const url = URL.createObjectURL(await res.blob());
            window.open(url, '_blank', 'noopener');
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            return true;
        } catch {
            return false;
        }
    };
    const register = (clubID: number, format: 'pdf' | 'xlsx', year: number, lang: 'hr' | 'en'): Promise<ApiResponse<{ FileName: string }>> =>
        download(decisionsExportPath(clubID, format, year, lang), `Knjiga-odluka-${year > 0 ? String(year) : 'sve'}.${format}`);
    const pollResults = (pollID: number, lang: 'hr' | 'en'): Promise<ApiResponse<{ FileName: string }>> =>
        download(pollExportPath(pollID, lang), `Rezultati-ankete-${String(pollID)}.xlsx`);
    return { enter, addFiles, open, register, pollResults };
};
