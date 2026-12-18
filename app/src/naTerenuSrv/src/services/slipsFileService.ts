import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { slipSamplePdfPath, slipsBatchPath, type SlipsBatchQuery } from '@library/services/slipsService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * The slips' PDFs in the console (task 13), each fetched WITH THE SESSION'S TOKEN and saved as a download: the BATCH PDF
 * for printing (one slip per open charge; the API audits every one as fees.slips-batch) and the board's SAMPLE (a
 * made-up member, "PRIMJER"). Nothing is kept by the API: a PDF is drawn when it is asked for.
 */
export const useSlipsFileService = () => {
    const api = useApiClient();
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };
    const download = async (path: string, fallbackName: string): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${path}`, { headers: api.authHeaders() });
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
    const batch = (clubID: number, q: SlipsBatchQuery): Promise<ApiResponse<{ FileName: string }>> => download(slipsBatchPath(clubID, q), 'Uplatnice.pdf');
    const samplePdf = (clubID: number, lang: 'hr' | 'en'): Promise<ApiResponse<{ FileName: string }>> => download(slipSamplePdfPath(clubID, lang), 'Primjer-uplatnice.pdf');
    return { batch, samplePdf };
};
