import { useApiClient } from '@library/providers';
import type { ApiResponse } from '@library/types';

/**
 * Settings › Account › Delete account and Settings › Privacy (Your data; E-mail me my data, its own row since task 39) —
 * busLine's account-data flow (ver13_to_ver14).
 *
 * A request DELETES NOTHING: it files a row that staff act on within 30 days, and
 * until then it can be withdrawn from the same screen. Apple 5.1.1(v) requires the
 * request to start in the app, not to complete there.
 */

/** 0 = open, 1 = erased, 2 = refused, 3 = withdrawn. */
export type DeletionStatus = 0 | 1 | 2 | 3;

export interface DeletionRequest {
    RequestID: number;
    RequestedAt: string;
    Reason?: string;
    Status: DeletionStatus;
    ProcessedAt?: string | null;
    ProcessedNote?: string;
    /** RequestedAt + 30 days, computed by the server. */
    DueAt: string;
    /** On a create only: 1 = the request was already open, nothing new was filed. */
    AlreadyOpen?: number;
}

export interface DeletionState {
    requests: DeletionRequest[];
    /** 0 = may file a request; 115613 = our admin's own staff account (erased in the console). */
    blockedCode: number;
}

/** POST /user/export/me/email. `sent` false = the mail server refused it; try again. */
export interface DataExportMailResult {
    sent: boolean;
    sets: number;
    records: number;
    sizeBytes: number;
}

export const useAccountService = () => {
    const { get, post, delete: del } = useApiClient();

    const getDeletionState = (): Promise<ApiResponse<DeletionState>> =>
        get<DeletionState>('/api/v1/user/deletion-request');

    const requestDeletion = (reason: string): Promise<ApiResponse<DeletionRequest>> =>
        post<DeletionRequest>('/api/v1/user/deletion-request', reason.trim() ? { Reason: reason.trim() } : {});

    const withdrawDeletion = (): Promise<ApiResponse<{ RequestID: number; Status: number }>> =>
        del<{ RequestID: number; Status: number }>('/api/v1/user/deletion-request');

    /**
     * Mails everything we hold about this account, as a JSON attachment, to the
     * address on the account (the app cannot save a file). One copy per 10 minutes;
     * the API answers 115602 inside that window.
     */
    const emailMyData = (): Promise<ApiResponse<DataExportMailResult>> =>
        post<DataExportMailResult>('/api/v1/user/export/me/email', {});

    return { getDeletionState, requestDeletion, withdrawDeletion, emailMyData };
};
