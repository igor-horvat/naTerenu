import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { cardPdfPath } from '@library/services/cardsService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * A printed membership card as a PDF (GET /cards/:id/pdf; task 78, PLAN §4.23 step 3): fetched as a blob WITH THE SESSION'S TOKEN
 * and handed to the browser as a download, as the members list is. The API decides who may (the board, the member, a parent; a
 * card that is not an active printed one: 118186 / 118189).
 */
export const useCardsFileService = () => {
    const api = useApiClient();
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };
    const pdf = async (cardID: number, lang: 'hr' | 'en', fallbackName: string): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${cardPdfPath(cardID, lang)}`, { headers: api.authHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                return { success: false, errorCode: code, error: describe(code) };
            }
            const blob = await res.blob();
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? fallbackName;
            saveBlob(blob, name);
            return { success: true, data: { FileName: name } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    return { pdf };
};
