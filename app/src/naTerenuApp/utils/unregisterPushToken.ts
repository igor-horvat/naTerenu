import AsyncStorage from '@react-native-async-storage/async-storage';
import { PUSH_TOKEN_STORAGE_KEY } from '../services/pushNotifications';

type DeleteRequest = (
    endpoint: string,
    headers?: Record<string, string>,
    options?: { timeoutMs?: number },
) => Promise<{ success: boolean }>;

/**
 * Tells the server to forget this device's push token. Called by
 * AuthProvider.logout BEFORE it clears the session.
 *
 * It used to happen in usePushTokenRegistration, after the logout had already
 * run -- by then the session was gone (so the DELETE could not authenticate)
 * and clearAllAppData had wiped the stored token (so there was nothing to
 * send). The server kept the row, and a signed-out phone went on receiving the
 * old account's notifications until somebody else signed in on it.
 *
 * Best-effort and short: a sign-out with no signal must still sign out. When
 * this fails the row stays until another account registers the same token, and
 * the stored copy is left for clearAllAppData to remove.
 */
export async function unregisterPushTokenForLogout(del: DeleteRequest): Promise<void> {
    const last = await AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
    if (!last) return;
    const res = await del(
        `/api/v1/notifications/register-token?PushToken=${encodeURIComponent(last)}`,
        undefined,
        { timeoutMs: 4000 },
    );
    if (res.success) await AsyncStorage.removeItem(PUSH_TOKEN_STORAGE_KEY);
}
