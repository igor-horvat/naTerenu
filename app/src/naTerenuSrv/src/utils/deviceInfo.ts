import { APP_VERSION } from '@/environment';

// Web counterpart of @library/utils/deviceInfo, which is expo-device /
// expo-application / expo-constants and therefore native-only.
//
// The API's POST /login wants DeviceId, DeviceInfo and AppVersion; it stores the
// first two via UserDeviceSave so an account's sessions can be told apart, and it
// compares AppVersion against the `min_required_version_srv` row in AppConfig (a
// lower version is rejected with error 4035). The `_srv` suffix comes from the
// AppName: 'srv' the login sends — see AuthProvider.

export interface DeviceInfo {
    deviceId: string;
    deviceInfo: string;
    appVersion: string;
}

const DEVICE_ID_KEY = 'naterenusrv_device_id';

// A browser has no hardware id. Mint one per browser profile and keep it, so the
// same workstation stays one device row instead of a new one on every login.
const getOrCreateDeviceId = (): string => {
    try {
        const existing = window.localStorage.getItem(DEVICE_ID_KEY);
        if (existing) return existing;

        const generated = typeof window.crypto?.randomUUID === 'function'
            ? window.crypto.randomUUID()
            // randomUUID needs a secure context; plain http://<lan-ip> dev servers
            // do not get one, so fall back to something merely unique-enough.
            : `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

        window.localStorage.setItem(DEVICE_ID_KEY, generated);
        return generated;
    } catch {
        // Storage blocked (private mode): a per-session id still lets login succeed.
        return 'web-unknown';
    }
};

// UserDevices.DeviceInfo is a bounded column, and a modern UA string is long, so
// keep the useful head of it rather than sending the whole thing.
const describeBrowser = (): string => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown';
    return `naTerenuSrv (web) ${ua}`.slice(0, 190);
};

export const getDeviceInfo = (): DeviceInfo => ({
    deviceId: getOrCreateDeviceId(),
    deviceInfo: describeBrowser(),
    appVersion: APP_VERSION,
});
