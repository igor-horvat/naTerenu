import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * The import of members from Excel and CSV (task 09; the API's membersImport.controller.ts): upload -> dry run ->
 * apply, the template and the log. The console's own service because it carries a browser `File` up and blobs down
 * (with the session's token). THE CONSOLE NEVER SENDS ROWS: "apply" carries only the dry run's fingerprint, and the
 * API checks the kept file again.
 */

/** The fields a column can be (the API's IMPORT_FIELDS); '' = the column is not imported. */
export const IMPORT_FIELDS = [
    'MemberNo', 'Name', 'Surname', 'FullName', 'SurnameName', 'Oib', 'BirthDate', 'Sex', 'Address', 'PostalCode', 'City',
    'JoinedDate', 'Category', 'Group', 'ContactName', 'ContactEmail', 'ContactPhone', 'Contact2Name', 'Contact2Email', 'Contact2Phone', 'Note',
] as const;
export type ImportField = typeof IMPORT_FIELDS[number];

export interface ImportUpload {
    BatchID: number; ClubID: number; FileName: string; Format: 'xlsx' | 'csv'; Encoding: string; Rows: number;
    headers: string[]; sample: string[][]; mapping: Array<ImportField | ''>; remembered: number[];
}
export type ImportRowStatus = 'new' | 'changed' | 'duplicate' | 'wrong' | 'skipped';
export interface ImportIssue { field: string; key: string; value?: string; row?: number; memberNo?: number }
export interface ImportRow {
    Row: number; Status: ImportRowStatus; MemberNo: number | null; Name: string; Surname: string; BirthDate: string | null; MemberID: number | null;
    Changes: Array<{ field: string; old: string; new: string }>; Errors: ImportIssue[]; Warnings: ImportIssue[];
    Of: { kind: 'member' | 'row'; memberNo?: number; row?: number } | null;
}
export interface ImportCounts { Rows: number; New: number; Changed: number; Duplicate: number; Wrong: number; Skipped: number; Warnings: number }
export interface ImportDryRun {
    BatchID: number; ClubID: number; Fingerprint: string; counts: ImportCounts; rows: ImportRow[];
    missingGroups: Array<{ Name: string; Rows: number }>; unmapped: string[];
}
export interface ImportBatch {
    BatchID: number; FileName: string; Format: string; RowsTotal: number; RowsNew: number; RowsChanged: number; RowsDuplicate: number;
    RowsWrong: number; RowsSkipped: number; RowsWarning: number; RefusedRows: number; FileKept: number; ByName: string; AppliedAt: string | null;
}
export interface ImportApplied { BatchID: number; ClubID: number; FileName: string; RowsNew: number; RowsChanged: number; RowsDuplicate: number; RowsWrong: number }

export const useMembersImportService = () => {
    const api = useApiClient();

    /** The API's code in words (the shared `errorcode.*` keys), as the API client does it. */
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };

    const log = (clubID: number): Promise<ApiResponse<{ batches: ImportBatch[] }>> => api.get(`/api/v1/clubs/${clubID}/imports`);

    /** The file as multipart `file`: parsed and kept by the API; the answer is the headers and the guessed mapping. */
    const upload = async (clubID: number, file: File): Promise<ApiResponse<ImportUpload>> => {
        const body = new FormData();
        body.append('file', file, file.name);
        try {
            const res = await fetch(`${config.api.baseUrl}/api/v1/clubs/${clubID}/imports`, { method: 'POST', headers: api.authHeaders(), body });
            const data = await res.json().catch(() => null) as Record<string, unknown> | null;
            if (res.ok) return { success: true, data: data as unknown as ImportUpload };
            // 413: the web server's own limit, before the API's.
            const code = res.status === 413 ? '42088' : String(data?.message ?? res.status);
            return { success: false, errorCode: code, error: describe(code) };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };

    /** What applying would do, per row. Nothing changes; the mapping is remembered for the club. */
    const dryRun = (batchID: number, mapping: Array<ImportField | ''>, skip: number[]): Promise<ApiResponse<ImportDryRun>> =>
        api.post(`/api/v1/imports/${batchID}/dry-run`, { Mapping: mapping, Skip: skip });

    const apply = (batchID: number, fingerprint: string, skip: number[]): Promise<ApiResponse<ImportApplied>> =>
        api.post(`/api/v1/imports/${batchID}/apply`, { Fingerprint: fingerprint, Skip: skip });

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
    /** The template: the headers the import guesses and one example row. */
    const template = (clubID: number) => download(`/api/v1/clubs/${clubID}/imports/template`, 'predlozak-uvoza-clanova.xlsx');
    /** A batch's refused rows (and those that went in with a warning), while its file is kept. */
    const refused = (batchID: number) => download(`/api/v1/imports/${batchID}/refused`, `uvoz-${String(batchID)}-odbijeni-retci.xlsx`);

    return { log, upload, dryRun, apply, template, refused };
};
