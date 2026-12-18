import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

export interface RegisterPushTokenPayload {
    PushToken: string;
    Platform: 'ios' | 'android' | 'web';
    DeviceID?: string;
    AppVersion?: string;
}

export interface DeletePushTokenPayload {
    PushToken: string;
}

export const usePushTokenService = () => {
    const { post, delete: deleteRequest } = useApiClient();

    const registerToken = (payload: RegisterPushTokenPayload): Promise<ApiResponse<{ registered: boolean }>> =>
        post<{ registered: boolean }>('/api/v1/notifications/register-token', payload);

    // ApiClient.delete doesn't take a body; we tunnel via POST? Backend accepts DELETE with body.
    // RN fetch supports `body` on DELETE, but our wrapper's delete() doesn't pass one.
    // We use a small inline call by going through fetch via the client wrapper's DELETE — but that signature
    // ignores body. So instead expose a separate DELETE wrapper that accepts body via custom path:
    const deleteToken = (payload: DeletePushTokenPayload): Promise<ApiResponse<{ deleted: boolean }>> =>
        // Append the token as a query param so we don't need a body on DELETE.
        deleteRequest<{ deleted: boolean }>(`/api/v1/notifications/register-token?PushToken=${encodeURIComponent(payload.PushToken)}`);

    return { registerToken, deleteToken };
};
