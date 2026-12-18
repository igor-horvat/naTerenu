import * as Device from 'expo-device';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { tokenStore } from './appTokenStore';

export interface DeviceInfo {
    deviceId: string;
    deviceInfo: string;
    appVersion: string;
}

const generateUUID = (): string =>
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });

/**
 * A new id for this device: the vendor id on iOS, the Android ID, else (the web build) a bare
 * UUIDv4 (UserDevices.DeviceID is char(36)).
 */
const makeDeviceId = async (): Promise<string> => {
    try {
        let installationId: string | null = null;
        if (Platform.OS === 'android') {
            installationId = Application.getAndroidId();
        }
        if (Platform.OS === 'ios') {
            installationId = await Application.getIosIdForVendorAsync();
        }
        if (installationId) return installationId;
    } catch (e) {
        console.warn('Could not get installation ID:', e);
    }
    return generateUUID();
};

/**
 * This device's id, made once and kept by the token store with the login (task 36, as weAndMe's):
 * the keychain on a phone (key `naterenu_device_id`, where expo-secure-store kept it before), this
 * browser's localStorage on the web build (the same key: PLAN §2.4, a device ID per browser, so two
 * browsers of one account are two devices to the API, whose sessions are per device).
 */
const getUniqueDeviceId = async (): Promise<string> => {
    try {
        return await tokenStore.deviceId(makeDeviceId);
    } catch (error) {
        console.error('Error getting unique device ID:', error);
        return 'unknown';
    }
};

/**
 * Get device information for API requests
 */
export const getDeviceInfo = async (): Promise<DeviceInfo> => {
    let deviceId = 'unknown';
    let deviceInfo = 'unknown';

    try {
        // Get unique device ID
        deviceId = await getUniqueDeviceId();

        // Get device info string
        if (Device.isDevice) {
            // Create device info string with device details
            const deviceDetails = [
                `Model: ${Device.modelName || Device.modelId || 'Unknown'}`,
                `OS: ${Platform.OS} ${Device.osVersion || 'Unknown'}`,
                `Brand: ${Device.brand || 'Unknown'}`,
                `Manufacturer: ${Device.manufacturer || 'Unknown'}`,
            ];
            deviceInfo = deviceDetails.join(', ');
        } else {
            // Simulator/Emulator
            deviceInfo = `Simulator: ${Platform.OS}`;
        }
    } catch (error) {
        console.error('Error getting device info:', error);
        deviceId = `fallback-${Platform.OS}`;
        deviceInfo = `Platform: ${Platform.OS}`;
    }

    // Get app version - prefer native version from expo-application, then Constants
    let appVersion = '1.0.0';
    
    try {
        // Try to get native version from expo-application (comes from native build config)
        if (Application.nativeApplicationVersion) {
            appVersion = Application.nativeApplicationVersion;
        } else if (Application.nativeBuildVersion) {
            // Fallback to build version if available
            appVersion = Application.nativeBuildVersion;
        } else {
            // Fallback to Constants (reads from app.json). Not Constants.manifest:
            // the embedded manifest has no version field, so it only ever gave undefined.
            appVersion = Constants.expoConfig?.version ||
                        Constants.manifest2?.extra?.expoClient?.version ||
                        '1.0.0';
        }
    } catch (e) {
        // Final fallback
        appVersion = Constants.expoConfig?.version ||
                    '1.0.0';
    }

    return {
        deviceId,
        deviceInfo,
        appVersion,
    };
};

