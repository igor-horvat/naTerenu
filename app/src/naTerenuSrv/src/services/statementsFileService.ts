import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import {
    paymentConfirmationPath, statementFilePath, statementsImportPath, type CsvMapping, type StatementImportAnswer,
} from '@library/services/statementsService';
import { paymentGroupConfirmationPath, refundPngPath } from '@library/services/familyFeesService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * The files of "Izvadci i uplate" (task 14), each sent WITH THE SESSION'S TOKEN: THE STATEMENT'S UPLOAD (multipart
 * `file`, the account for a CSV, and -- the first time a bank's CSV header is seen -- the confirmed mapping), the
 * statement as the bank gave it (a download; the API audits it), and a cash payment's CONFIRMATION (PDF). The API parses
 * the statement in memory and keeps the file as the bank's proof.
 */
export const useStatementsFileService = () => {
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

    /** The upload. `mapping` + `headerRow` only for a CSV whose columns the treasurer confirmed. */
    const importFile = async (clubID: number, file: File, bankAccountID: number | null, mapping?: CsvMapping, headerRow?: number): Promise<ApiResponse<StatementImportAnswer>> => {
        try {
            const body = new FormData();
            body.append('file', file);
            if (bankAccountID) body.append('BankAccountID', String(bankAccountID));
            if (mapping) body.append('Mapping', JSON.stringify(mapping));
            if (headerRow !== undefined && headerRow >= 0) body.append('HeaderRow', String(headerRow));
            const res = await fetch(`${config.api.baseUrl}${statementsImportPath(clubID)}`, { method: 'POST', headers: api.authHeaders(), body });
            if (!res.ok) return await failure(res);
            return { success: true, data: await res.json() as StatementImportAnswer };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    const statementFile = (statementID: number): Promise<ApiResponse<{ FileName: string }>> => download(statementFilePath(statementID), `izvadak-${String(statementID)}`);
    const confirmation = (paymentID: number, lang: 'hr' | 'en'): Promise<ApiResponse<{ FileName: string }>> =>
        download(paymentConfirmationPath(paymentID, lang), `Potvrda-o-uplati-${String(paymentID)}.pdf`);
    // task 77: a family cash payment's ONE confirmation (the group's), a bank refund's barcode for the club's banking app
    const groupConfirmation = (groupID: number, lang: 'hr' | 'en'): Promise<ApiResponse<{ FileName: string }>> =>
        download(paymentGroupConfirmationPath(groupID, lang), `Potvrda-o-uplati-grupa-${String(groupID)}.pdf`);
    const refundPng = (refundID: number): Promise<ApiResponse<{ FileName: string }>> => download(refundPngPath(refundID), `Povrat-${String(refundID)}.png`);
    return { importFile, statementFile, confirmation, groupConfirmation, refundPng };
};
