import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { type BookId, treasuryBookPath, treasuryDocumentPath, treasuryExportPath, treasuryFilePath, treasuryFileUploadPath } from '@library/services/treasuryService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * The files of Blagajna (task 22), each sent WITH THE SESSION'S TOKEN: an entry's ATTACHMENT (the bill's photo or PDF: a
 * multipart `file`; opened through an object URL), the CASH DOCUMENT of a cash entry (uplatnica / isplatnica, a PDF), and THE
 * ACCOUNTANT'S EXPORT (CSV, Excel, ZIP with the attachments; audited by the API), and (task 23) THE BOOKS as PDF / Excel (audited).
 */
export const useTreasuryFileService = () => {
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
    /** The bill's photo or PDF onto an entry. */
    const upload = async (entryID: number, file: File): Promise<ApiResponse<{ file: { FileID: number; FileName: string } }>> => {
        try {
            const body = new FormData();
            body.append('file', file);
            const res = await fetch(`${config.api.baseUrl}${treasuryFileUploadPath(entryID)}`, { method: 'POST', headers: api.authHeaders(), body });
            if (!res.ok) return await failure(res);
            return { success: true, data: await res.json() as { file: { FileID: number; FileName: string } } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    /** An attachment in a new tab (an object URL: an <img src> to the API would carry no token). */
    const open = async (fileID: number): Promise<boolean> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${treasuryFilePath(fileID)}`, { headers: api.authHeaders() });
            if (!res.ok) return false;
            const url = URL.createObjectURL(await res.blob());
            window.open(url, '_blank', 'noopener');
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            return true;
        } catch {
            return false;
        }
    };
    const documentPdf = (entryID: number, lang: 'hr' | 'en'): Promise<ApiResponse<{ FileName: string }>> =>
        download(treasuryDocumentPath(entryID, lang), `Blagajnicki-dokument-${String(entryID)}.pdf`);
    const exportFile = (clubID: number, format: 'csv' | 'xlsx' | 'zip', from: string, to: string): Promise<ApiResponse<{ FileName: string }>> =>
        download(treasuryExportPath(clubID, format, from, to), `Blagajna-${from}-${to}.${format}`);
    const bookFile = (clubID: number, book: BookId, format: 'pdf' | 'xlsx', from: string, to: string, lang: 'hr' | 'en'): Promise<ApiResponse<{ FileName: string }>> =>
        download(treasuryBookPath(clubID, book, format, from, to, lang), `${book === 'cash' ? 'Knjiga-blagajne' : 'Knjiga-primitaka-i-izdataka'}-${from}-${to}.${format}`);
    return { upload, open, documentPdf, exportFile, bookFile };
};
