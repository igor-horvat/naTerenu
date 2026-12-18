import { useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import { useNotificationsService } from '../services/notificationsService';
import { useUserSettingsStore } from '../stores/useUserSettingsStore';
import { useAppNavigationStore } from '../stores/useAppNavigationStore';
import { useRealtimeStore } from '../stores/useRealtimeStore';
import { configureForegroundPush, onPushReceived, setAppBadge } from '../services/pushNotifications';

// Keeps the in-app alert list, its unread count and the app-icon badge fresh. Signals:
//   1. WebSocket events (instant; primary)
//   2. a push received while the app is running (services/pushNotifications)
//   3. AppState foreground transitions (catches anything missed while backgrounded)
//   4. A slow safety poll, only while the WebSocket is disconnected
//
// Where there is no push (the web, a build without the entitlement:
// services/pushNotifications.ts `pushAvailable`) 2 never fires and the badge is left
// alone; the rest works the same.
const FALLBACK_POLL_INTERVAL_MS = 5 * 60_000;

/**
 * `paused` is offline mode: no polling, but the badge keeps its last count — the
 * alerts are still unread, there is just no asking about new ones.
 */
export function useNotificationPolling(isAuthenticated: boolean, paused = false): void {
    const { getNotifications } = useNotificationsService();
    const { setUnreadNotificationsCount } = useAppNavigationStore();
    const refetchRef = useRef<(() => Promise<void>) | null>(null);

    // How a push is shown while the app is open: the user's two switches
    // (Settings › Notifications) are the whole decision.
    useEffect(() => {
        configureForegroundPush(() => {
            const { PushNotifications, AlertSounds } = useUserSettingsStore.getState();
            return { banner: PushNotifications === 1, sound: AlertSounds === 1 };
        });
    }, []);

    const refetch = useCallback(async () => {
        const res = await getNotifications();
        if (!res.success || !Array.isArray(res.data)) return;
        const unread = res.data.filter((n) => n.IsRead === 0).length;
        setUnreadNotificationsCount(unread);
        void setAppBadge(unread);
    }, [getNotifications, setUnreadNotificationsCount]);

    // Keep ref up-to-date so callbacks always see the latest version
    useEffect(() => {
        refetchRef.current = refetch;
    }, [refetch]);

    useEffect(() => {
        if (!isAuthenticated) {
            setUnreadNotificationsCount(0);
            void setAppBadge(0);
            return;
        }
        if (paused) return;

        // Initial fetch on login / app start
        void refetchRef.current?.();

        // 1. WebSocket signals → trigger refetch. Two cases:
        //    (a) any server event happened (bumpCounter increments)
        //    (b) the socket just (re)connected — catch up on events missed while disconnected
        let lastBump = useRealtimeStore.getState().bumpCounter;
        let lastConnected = useRealtimeStore.getState().isConnected;
        const unsubRealtime = useRealtimeStore.subscribe((state) => {
            if (state.bumpCounter !== lastBump) {
                lastBump = state.bumpCounter;
                void refetchRef.current?.();
            }
            if (state.isConnected && !lastConnected) {
                void refetchRef.current?.();
            }
            lastConnected = state.isConnected;
        });

        // 2. A push delivered while the app is running: the OS has shown it (or not,
        //    by the handler above); the list is re-read.
        const offPush = onPushReceived(() => { void refetchRef.current?.(); });

        // 3. AppState transition to active → catches notifications that arrived while backgrounded
        const appStateSub = AppState.addEventListener('change', (s) => {
            if (s === 'active') void refetchRef.current?.();
        });

        // 4. Safety poll — runs only when the WebSocket is NOT connected. We re-evaluate every tick,
        //    so a connection coming up effectively pauses the fallback.
        const fallbackInterval = setInterval(() => {
            if (!useRealtimeStore.getState().isConnected) {
                void refetchRef.current?.();
            }
        }, FALLBACK_POLL_INTERVAL_MS);

        return () => {
            offPush();
            unsubRealtime();
            appStateSub.remove();
            clearInterval(fallbackInterval);
        };
    }, [isAuthenticated, paused, setUnreadNotificationsCount]);
}
