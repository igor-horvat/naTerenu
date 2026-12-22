import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { tournamentDrawPdfPath, tournamentOrderPdfPath } from '@library/services/tournamentsService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * Turniri's files (task 74): THE DRAW of an event and THE ORDER OF PLAY of a tournament (one day or every day) as PDF -- drawn by the
 * API in Croatian, names only -- sent WITH THE SESSION'S TOKEN, as Privatni sati' CSV (lessonsFileService).
 */
export const useTournamentsFileService = () => {
    const api = useApiClient();
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };
    const download = async (path: string, fallback: string): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${path}`, { headers: api.authHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                return { success: false, errorCode: code, error: describe(code) };
            }
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? fallback;
            saveBlob(await res.blob(), name);
            return { success: true, data: { FileName: name } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    const drawPdf = (eventID: number): Promise<ApiResponse<{ FileName: string }>> => download(tournamentDrawPdfPath(eventID), `Zdrijeb-${String(eventID)}.pdf`);
    const orderPdf = (tournamentID: number, day?: string): Promise<ApiResponse<{ FileName: string }>> =>
        download(tournamentOrderPdfPath(tournamentID, day), `Raspored-meceva-${day ?? String(tournamentID)}.pdf`);
    return { drawPdf, orderPdf };
};
