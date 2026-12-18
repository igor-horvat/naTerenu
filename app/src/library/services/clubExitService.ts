import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * THE CLUB'S EXIT (task 26; PLAN §3.1 "When a club leaves"): the club's export (one ZIP of CSV, Excel and PDF, built by the API's jobs
 * worker; the alert `club_export_ready` says when) and asking to close the club -- THE PRESIDENT's (the API answers 118001 / 118011 to
 * anybody else). The download is each front end's own (a blob with the session's token): `clubExportFilePath`.
 */
export type ClubExportStatus = 'queued' | 'running' | 'ready' | 'failed' | 'expired';
export const CLUB_EXPORT_STATUSES: readonly ClubExportStatus[] = ['queued', 'running', 'ready', 'failed', 'expired'];
export type ClubClosureStatus = 'asked' | 'withdrawn' | 'closed';
export const CLOSE_REASON_MAX = 500;

export interface ClubExportRow {
    ExportID: number; Kind: 'export' | 'closing'; WithSensitive: number; RequestedByName: string; RequestedAt: string; Status: ClubExportStatus;
    ReadyAt: string | null; ExpiresAt: string | null; FileName: string; SizeBytes: number;
    /** What went in: { parts: { <file>: rows }, pdfs, files, missing, treasuryYears, bookYears, withSensitive } (no names). */
    Contents: { parts?: Record<string, number>; pdfs?: string[]; files?: number; missing?: number } | null;
    ErrorCode: number | null; Downloads: number; LastDownloadAt: string | null;
    /** 1 = I asked for it. */
    Mine: number;
    /** 1 = ready, still kept, and mine to take (one with the sensitive data goes only to the president who asked). */
    CanDownload: number;
}
export interface ClubClosure {
    ClosureID: number; Status: ClubClosureStatus; Reason: string; AskedByName: string; AskedAt: string; ExportID: number | null;
    ExportStatus: ClubExportStatus | null; WithdrawnAt: string | null; ClosedAt: string | null;
}
export interface ClubExportsList {
    club: { ClubID: number; ShortName: string; Status: string } | null;
    exports: ClubExportRow[];
    closure: ClubClosure | null;
}

/** GET: the ZIP (application/zip). */
export const clubExportFilePath = (exportID: number): string => `/api/v1/club-exports/${exportID}/file`;

/** "1,2 MB" */
export function formatBytes(n: number): string {
    if (!n) return '';
    if (n < 1024) return `${String(n)} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} kB`;
    return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** Still being made: the screen looks again in a few seconds. */
export const exportBusy = (rows: readonly ClubExportRow[]): boolean => rows.some((r) => r.Status === 'queued' || r.Status === 'running');

const proofHeader = (proof?: string): Record<string, string> | undefined => (proof ? { 'X-Reauth-Proof': proof } : undefined);

export const useClubExitService = () => {
    const api = useApiClient();
    const list = (clubID: number): Promise<ApiResponse<ClubExportsList>> => api.get(`/api/v1/clubs/${clubID}/exports`);
    /** 1 = with the health and criminal-record data (the president only; the API logs the look as an export). Audited. */
    const request = (clubID: number, withSensitive: boolean): Promise<ApiResponse<{ ExportID: number; Status: ClubExportStatus }>> =>
        api.post(`/api/v1/clubs/${clubID}/exports`, { WithSensitive: withSensitive ? 1 : 0 });
    /** Behind the step-up (the proof from POST /user/reauth; 46901 without it). The closing export is queued at once. */
    const closeAsk = (clubID: number, reason: string, withSensitive: boolean, reauthProof?: string): Promise<ApiResponse<{ ClosureID: number; ExportID: number }>> =>
        api.post(`/api/v1/clubs/${clubID}/close`, { Reason: reason.trim(), WithSensitive: withSensitive ? 1 : 0 }, proofHeader(reauthProof));
    const closeWithdraw = (clubID: number): Promise<ApiResponse<{ ClosureID: number }>> => api.delete(`/api/v1/clubs/${clubID}/close`);
    return { list, request, closeAsk, closeWithdraw };
};
