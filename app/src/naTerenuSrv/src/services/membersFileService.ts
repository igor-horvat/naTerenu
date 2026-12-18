import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { claimLettersPath, membersExportPath } from '@library/services/membersService';
import { config } from '@/environment';

/**
 * The statutory members list as a file (GET /clubs/:id/members/export; task 08): fetched as a blob WITH THE SESSION'S
 * TOKEN (a plain link would carry none) and handed to the browser as a download. The API audits every export.
 *
 * The file's name is the response's Content-Disposition. A browser shows that header to a page on another origin only
 * when the API lists it in Access-Control-Expose-Headers; until it does, `fallbackName` is used.
 */

/** `attachment; filename="a.pdf"; filename*=UTF-8''%C4%8D.pdf` -> the name (the RFC 5987 form first), or null. */
export const fileNameOf = (disposition: string | null): string | null => {
    if (!disposition) return null;
    const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(disposition);
    if (star) {
        try { return decodeURIComponent(star[1].trim()); } catch { /* the plain form below */ }
    }
    const plain = /filename\s*=\s*"([^"]+)"/.exec(disposition) ?? /filename\s*=\s*([^;]+)/.exec(disposition);
    return plain ? plain[1].trim() : null;
};

export const saveBlob = (blob: Blob, name: string): void => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Revoking at once would race the click on some browsers.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const useMembersFileService = () => {
    const api = useApiClient();

    /** The API's code in words (the shared `errorcode.*` keys), as the API client does it. */
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };

    /** Downloads the list; answers like the API client, with the saved file's name. */
    const exportList = async (
        clubID: number, format: 'pdf' | 'xlsx', date: string, former: boolean, fallbackName: string,
    ): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${membersExportPath(clubID, format, date, former)}`, { headers: api.authHeaders() });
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

    /**
     * The letters with a claim code as one PDF (POST /clubs/:id/members/claim-letters; task 10): one page per member.
     * EVERY CALL MAKES NEW CODES for these members and their older letters stop working, so a screen asks first. The
     * API audits it. `Letters` is the X-Letters header (how many pages); 0 when the browser may not read it.
     */
    const claimLetters = async (
        clubID: number, memberIDs: number[], fallbackName: string,
    ): Promise<ApiResponse<{ FileName: string; Letters: number }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${claimLettersPath(clubID)}`, {
                method: 'POST',
                headers: { ...api.authHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ MemberIDs: memberIDs }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                return { success: false, errorCode: code, error: describe(code) };
            }
            const blob = await res.blob();
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? fallbackName;
            saveBlob(blob, name);
            return { success: true, data: { FileName: name, Letters: Number(res.headers.get('X-Letters') ?? 0) || 0 } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };

    return { exportList, claimLetters };
};
