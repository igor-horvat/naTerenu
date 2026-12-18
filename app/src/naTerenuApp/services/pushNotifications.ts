import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { getDeviceInfo } from '@library/utils/deviceInfo';
import type { RegisterPushTokenPayload } from '@library/services';

/**
 * Push notifications on a phone (as naRedu restored them; ported by way of mojaRunda): the ONE file
 * that talks to expo-notifications. The
 * hooks, Settings and utils/permissions go through these functions only, so the web
 * build swaps this whole file for pushNotifications.web.ts (Metro picks `.web.ts` on
 * the web) and never loads the native push module. Keep the two files' exports equal:
 * tsc checks this one, Metro bundles the other on the web.
 */

const STORAGE_KEY_LAST_TOKEN = 'last_push_token';

/** The Android channel the API pushes on (api/src/common/push/push.service.ts `channelId`). */
export const ANDROID_CHANNEL_ID = 'naterenualerts';

export type PushPermission = { status: 'granted' | 'denied' | 'undetermined'; canAskAgain: boolean };

/**
 * Whether this build does push at all. Not in a build made without the
 * expo-notifications config plugin -- the local `.code` build unless PUSH=1, because a
 * free Personal Team cannot sign the entitlement (app.config.js `extra.push`) -- and
 * never on the web (pushNotifications.web.ts; web push is a later option). Every push
 * call checks it, so such a build asks for no permission and sets no badge; the Alerts
 * list works through the socket and the poll either way.
 */
export const pushAvailable = (): boolean =>
    Platform.OS !== 'web' && Constants.expoConfig?.extra?.push === true;

/** The notification permission as the phone has it, or null where there is no push. */
export async function getPushPermission(): Promise<PushPermission | null> {
    if (!pushAvailable()) return null;
    const p = await Notifications.getPermissionsAsync();
    return { status: p.status as PushPermission['status'], canAskAgain: p.canAskAgain };
}

/** The system prompt (shown by the OS at most once); null where there is no push. */
export async function requestPushPermission(): Promise<PushPermission | null> {
    if (!pushAvailable()) return null;
    const p = await Notifications.requestPermissionsAsync();
    return { status: p.status as PushPermission['status'], canAskAgain: p.canAskAgain };
}

export async function ensurePermissions(): Promise<boolean> {
    if (!pushAvailable() || !Device.isDevice) return false;
    const existing = await getPushPermission();
    if (existing?.status === 'granted') return true;
    return (await requestPushPermission())?.status === 'granted';
}

export async function getExpoPushTokenIfAvailable(): Promise<string | null> {
    if (!pushAvailable() || !Device.isDevice) return null;

    const granted = await ensurePermissions();
    if (!granted) return null;

    // The variant's EAS project (app.config.js EAS_PROJECTS: dev for the .dev / .code builds, prod
    // for the store app); '' until the owner creates it with `eas init` and fills the id in (task 28).
    const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ||
        Constants.easConfig?.projectId;

    if (!projectId) {
        console.warn('[push] no EAS projectId for this variant (app.config.js EAS_PROJECTS) — cannot fetch ExpoPushToken');
        return null;
    }

    try {
        const result = await Notifications.getExpoPushTokenAsync({ projectId });
        return result.data;
    } catch (e) {
        console.warn('[push] getExpoPushTokenAsync failed:', e);
        return null;
    }
}

export async function buildRegisterPayload(token: string): Promise<RegisterPushTokenPayload> {
    const info = await getDeviceInfo();
    return {
        PushToken: token,
        Platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
        DeviceID: info.deviceId,
        AppVersion: info.appVersion,
    };
}

/** The app-icon badge = the unread alerts. A no-op where there is no push. */
export async function setAppBadge(count: number): Promise<void> {
    if (!pushAvailable()) return;
    try { await Notifications.setBadgeCountAsync(count); } catch { /* the badge is a nicety */ }
}

/**
 * How a push is shown while the app is open (`flags()` is read per push: the user's
 * Settings › Notifications switches), and Android's channel. Once, at start.
 */
export function configureForegroundPush(flags: () => { banner: boolean; sound: boolean }): void {
    if (!pushAvailable()) return;
    Notifications.setNotificationHandler({
        handleNotification: async () => {
            const { banner, sound } = flags();
            return { shouldShowBanner: banner, shouldShowList: banner, shouldPlaySound: sound, shouldSetBadge: true };
        },
    });
    if (Platform.OS === 'android') {
        void Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
            name: 'Na Terenu',
            importance: Notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 250, 250, 250],
            sound: 'default',
            enableLights: true,
            lightColor: '#1F8A4C',
        }).catch(() => { /* the default channel still delivers */ });
    }
}

/** Calls `cb` when a push arrives while the app is running; returns the unsubscribe. */
export function onPushReceived(cb: () => void): () => void {
    if (!pushAvailable()) return () => {};
    const sub = Notifications.addNotificationReceivedListener(() => cb());
    return () => sub.remove();
}

/** What the API puts in a push's data (api/src/common/push/push.service.ts `data`). */
export interface PushOpenData {
    /** The alert's type (club_role_added, guardian_invite, guardian_added, …: the API's Notifications.Type). */
    type?: string;
    /** What it is about: the club, the child's person, the member record (member_request_decided), the invitation (member_invite). */
    refID?: number | null;
    /** Task 18: a chat message's push carries its conversation. */
    conversationID?: number | null;
}

/**
 * Calls `cb` with the push's data when somebody TAPS a push -- also the one that started
 * the app (asked once, at subscribe). Returns the unsubscribe.
 */
export function onPushOpened(cb: (data: PushOpenData) => void): () => void {
    if (!pushAvailable()) return () => {};
    const seen = new Set<string>();
    const open = (response: Notifications.NotificationResponse | null) => {
        if (!response) return;
        const id = response.notification.request.identifier;
        if (seen.has(id)) return;
        seen.add(id);
        cb((response.notification.request.content.data ?? {}) as PushOpenData);
    };
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
}

export const PUSH_TOKEN_STORAGE_KEY = STORAGE_KEY_LAST_TOKEN;
