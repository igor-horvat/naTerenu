import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import {
    type VoteFileRow, sessionMinutesPdfPath, sessionMinutesScanPath, sessionProxiesUploadPath, sessionProxyFilePath, voteFilePath, voteFilesUploadPath,
    voteRollPdfPath,
} from '@library/services/votesService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * Glasanja's paper in the console (task 80; PLAN §4.25 step 5): THE FROZEN ROLL AS PDF -- the notice first (binding or only a
 * consultation), the vote's number, the roll's day, every member with the right or the reason without it, the corrections with
 * their reasons -- fetched WITH THE SESSION'S TOKEN and handed to the browser as a download. The API audits it. Task 81 (PLAN §4.26
 * step 1): A VOTE'S FILES added before it opens (multipart, field `files`: the opening locks their fingerprints with the texts) and one
 * opened through an object URL, again with the session's token. Task 82 (PLAN §4.27): a session's MINUTES as PDF (the recorder's text or
 * the app's draft), THE SIGNED SCAN uploaded and opened, A PROXY's signed paper (multipart: Principal, Holder and one file) and opened.
 */
export const useVotesFileService = () => {
    const api = useApiClient();
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };
    const rollPdf = async (voteID: number, lang: 'hr' | 'en', fallbackName: string): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${voteRollPdfPath(voteID, lang)}`, { headers: api.authHeaders() });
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
    const failure = async (res: Response): Promise<{ success: false; errorCode: string; error: string }> => {
        const data = await res.json().catch(() => null) as Record<string, unknown> | null;
        const code = String(data?.message ?? res.status);
        return { success: false, errorCode: code, error: describe(code) };
    };
    const addFiles = async (voteID: number, picked: File[]): Promise<ApiResponse<{ files: VoteFileRow[] }>> => {
        try {
            const form = new FormData();
            for (const f of picked) form.append('files', f, f.name);
            const res = await fetch(`${config.api.baseUrl}${voteFilesUploadPath(voteID)}`, { method: 'POST', headers: api.authHeaders(), body: form });
            if (!res.ok) return await failure(res);
            return { success: true, data: await res.json() as { files: VoteFileRow[] } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    const openFile = async (voteID: number, fileID: number): Promise<boolean> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${voteFilePath(voteID, fileID)}`, { headers: api.authHeaders() });
            if (!res.ok) return false;
            const url = URL.createObjectURL(await res.blob());
            window.open(url, '_blank', 'noopener');
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            return true;
        } catch {
            return false;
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
    const openPath = async (path: string): Promise<boolean> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${path}`, { headers: api.authHeaders() });
            if (!res.ok) return false;
            const url = URL.createObjectURL(await res.blob());
            window.open(url, '_blank', 'noopener');
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            return true;
        } catch {
            return false;
        }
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
    /** The minutes as PDF (audited by the API). */
    const minutesPdf = (voteID: number, fallbackName: string) => download(sessionMinutesPdfPath(voteID), fallbackName);
    /** The signed minutes' scan (one file). */
    const minutesScanAdd = (voteID: number, file: File): Promise<ApiResponse<{ minutes: Record<string, unknown> }>> => {
        const form = new FormData();
        form.append('files', file, file.name);
        return post(`${sessionMinutesScanPath(voteID)}`, form);
    };
    const openMinutesScan = (voteID: number) => openPath(sessionMinutesScanPath(voteID));
    /** A proxy: who gives it (Principal), who holds it (Holder), the signed paper (one file). */
    const proxyAdd = (voteID: number, principal: number, holder: number, file: File): Promise<ApiResponse<{ proxy: { ProxyID: number } }>> => {
        const form = new FormData();
        form.append('Principal', String(principal));
        form.append('Holder', String(holder));
        form.append('files', file, file.name);
        return post(sessionProxiesUploadPath(voteID), form);
    };
    const openProxyFile = (proxyID: number) => openPath(sessionProxyFilePath(proxyID));
    return { rollPdf, addFiles, openFile, minutesPdf, minutesScanAdd, openMinutesScan, proxyAdd, openProxyFile };
};
