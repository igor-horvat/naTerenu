import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import {
    volunteerConfirmationPdfPath, volunteerContractFilePath, volunteerContractPdfPath, volunteerContractUploadPath, volunteerReportCsvPath,
} from '@library/services/volunteersService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * Volonteri's papers in the console (task 83; PLAN §4.28), each sent WITH THE SESSION'S TOKEN: THE CONTRACT TO SIGN as PDF (Zakon o
 * volonterstvu čl. 26-27; a draft until the lawyer's wording), THE SIGNED SCAN uploaded (multipart: `files` + `SignedOn`; a new one
 * replaces the old) and opened through an object URL, A CONFIRMATION OF VOLUNTEERING as PDF (čl. 34), THE YEARLY REPORT's lines as CSV
 * (audited by the API as volunteers.report-export).
 */
export const useVolunteersFileService = () => {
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
    const open = async (path: string): Promise<boolean> => {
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
    /** The contract to sign (PDF). */
    const contractPdf = (signupID: number) => download(volunteerContractPdfPath(signupID), `ugovor-o-volontiranju-${String(signupID)}.pdf`);
    /** The signed scan (one PDF or picture, 10 MB) and the day it was signed. */
    const contractUpload = async (signupID: number, file: File, signedOn: string): Promise<ApiResponse<{ contract: { SignupID: number; ContractSignedOn: string } }>> => {
        try {
            const form = new FormData();
            form.append('SignedOn', signedOn);
            form.append('files', file, file.name);
            const res = await fetch(`${config.api.baseUrl}${volunteerContractUploadPath(signupID)}`, { method: 'POST', headers: api.authHeaders(), body: form });
            if (!res.ok) return await failure(res);
            return { success: true, data: await res.json() as { contract: { SignupID: number; ContractSignedOn: string } } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    const openContract = (signupID: number) => open(volunteerContractFilePath(signupID));
    /** An issued confirmation of volunteering (PDF). */
    const confirmationPdf = (confirmationID: number) => download(volunteerConfirmationPdfPath(confirmationID), `potvrda-o-volontiranju-${String(confirmationID)}.pdf`);
    /** The yearly report's lines (CSV; audited). */
    const reportCsv = (clubID: number, year: number, lang: 'hr' | 'en') =>
        download(volunteerReportCsvPath(clubID, year, lang), lang === 'en' ? `volunteers-report-${String(year)}.csv` : `volonteri-izvjesce-${String(year)}.csv`);
    return { contractPdf, contractUpload, openContract, confirmationPdf, reportCsv };
};
