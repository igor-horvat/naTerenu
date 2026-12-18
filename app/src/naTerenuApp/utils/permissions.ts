/**
 * Permission flows (naRedu's). The camera is asked by whatever uses it
 * (screens/ScanScreen), when it opens.
 *
 * One entry point: requestNotificationPermission(t), which runs after login and is
 * once-per-day throttled by the caller via usePermissionCheckStore. Notifications
 * are the only permission this app asks for, so there is no chain to walk.
 *
 * The flow:
 *   1. Read current status.
 *   2. If 'granted' — done.
 *   3. If 'undetermined' — request it; the OS shows its system prompt once.
 *   4. If 'denied' — show an in-app explanatory Alert with an "Open Settings" button
 *      (Linking.openSettings). The OS will not reshow its native prompt after a deny.
 */

import { Linking } from 'react-native';
import { appAlert } from '@library/utils/appAlert';
import { getPushPermission, requestPushPermission } from '../services/pushNotifications';

type Translate = (key: string) => string;

export type PermStatus = 'granted' | 'denied' | 'undetermined';

const denyAlert = (t: Translate, titleKey: string, msgKey: string): Promise<void> =>
    new Promise((resolve) => {
        appAlert(
            t(titleKey),
            t(msgKey),
            [
                { text: t('permissions.notNow'), style: 'cancel', onPress: () => resolve() },
                { text: t('permissions.openSettings'), onPress: () => { void Linking.openSettings(); resolve(); } },
            ],
            { cancelable: false },
        );
    });

async function ensureNotifications(t: Translate): Promise<boolean> {
    // null: nothing to ask for on the web, or in a build without push (services/pushNotifications).
    const current = await getPushPermission();
    if (!current) return false;
    if (current.status === 'granted') return true;
    if (current.status === 'undetermined' || current.canAskAgain) {
        const asked = await requestPushPermission();
        if (asked?.status === 'granted') return true;
    }
    await denyAlert(t, 'permissions.notificationsDeniedTitle', 'permissions.notificationsDeniedMsg');
    return false;
}

export async function requestNotificationPermission(t: Translate): Promise<void> {
    await ensureNotifications(t);
}
