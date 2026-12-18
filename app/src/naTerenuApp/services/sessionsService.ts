import { useApiClient } from '@library/providers';
import type { ApiResponse } from '@library/types';

/** One place this account is signed in (DB 21). Only your own are ever listed. */
export interface SessionRow {
    SessionID: number;
    IssuedAt: string;
    ExpiresAt: string;
    AppName: string | null;
    AppVersion: string | null;
    /** What the app said about the device at sign-in ('' when it said nothing). */
    DeviceInfo: string;
    /** 1 for the session this phone is using. */
    IsCurrent: number;
}

export const useSessionsService = () => {
    const { get, post, delete: del } = useApiClient();

    const getSessions = (): Promise<ApiResponse<SessionRow[]>> => get<SessionRow[]>('/api/v1/user/sessions');

    /** Sign out one device — refused from its next request. */
    const revokeSession = (sessionID: number) => del<{ SessionsRevoked: number }>(`/api/v1/user/sessions/${sessionID}`);

    /** Sign out every device but this one. */
    const revokeOthers = () => post<{ SessionsRevoked: number }>('/api/v1/user/sessions/others/revoke', {});

    return { getSessions, revokeSession, revokeOthers };
};
