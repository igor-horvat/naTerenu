import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePushTokenService } from '@library/services/pushTokenService';
import { getExpoPushTokenIfAvailable, buildRegisterPayload, PUSH_TOKEN_STORAGE_KEY } from '../services/pushNotifications';

/**
 * Registers the device's Expo push token with the backend on login. Dropping
 * it on logout is AuthProvider.logout's job (utils/unregisterPushToken.ts),
 * because only there is the session still alive to authenticate the DELETE.
 *
 * Idempotent: only re-registers if the token actually changed since last run.
 *
 * `authLoading` is the AuthProvider restore phase — during it `isAuthenticated`
 * is still false even though the session is about to come back, so we must not
 * treat it as a logout (that fired an unauthenticated DELETE → HTTP 401).
 */
export function usePushTokenRegistration(isAuthenticated: boolean, authLoading: boolean = false): void {
    const { registerToken } = usePushTokenService();

    useEffect(() => {
        let cancelled = false;

        // Session state not settled yet — do nothing until it is.
        if (authLoading) return;

        // Logged out: nothing to do. The server is told to forget the token by
        // AuthProvider.logout itself, BEFORE the session is cleared
        // (utils/unregisterPushToken.ts) -- by the time this effect sees
        // isAuthenticated go false, the request could no longer authenticate.
        if (!isAuthenticated) return;

        void (async () => {
            // null on the web, in a build without push, on a simulator, without the
            // permission, or before `eas init` (services/pushNotifications.ts).
            const token = await getExpoPushTokenIfAvailable();
            if (cancelled || !token) return;

            const last = await AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
            if (last === token) return; // nothing to do

            const payload = await buildRegisterPayload(token);
            const res = await registerToken(payload);
            if (cancelled) return;
            if (res.success) {
                await AsyncStorage.setItem(PUSH_TOKEN_STORAGE_KEY, token);
            } else {
                console.warn('[push] registerToken failed:', res.error);
            }
        })();

        return () => { cancelled = true; };
    }, [isAuthenticated, authLoading]);
}
