import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

import { IConfig } from './configEnv.interface';
import { APP_WEB_PORT, KLUB_PORT, SITE_PORT, localApiBaseUrl, localUrl } from './localApi';

// The local API runs on the Mac at port 5190; where it is, as this build sees it (the page's host on the
// web, Metro's host on a phone, ...) is environment/localApi.ts (pure, tested since task 35). Read the
// platform here and pass it in: on the web nothing native is read.
const browser = Platform.OS === 'web' && typeof window !== 'undefined';

const localApiUrl = (): string => localApiBaseUrl({
    override: process.env.EXPO_PUBLIC_API_URL,
    page: browser ? window.location : null,
    metroHostUri: browser ? null : Constants.expoConfig?.hostUri,
    scriptURL: browser ? null : NativeModules.SourceCode?.scriptURL,
    android: Platform.OS === 'android',
    devApiHost: browser ? null : (Constants.expoConfig?.extra?.devApiHost as string | undefined),
});

const API_BASE_URL = localApiUrl();

// Na Terenu app - Coding (the Mac: API 5190, site 5974, console 5973; hosts.ts, PLAN §1.5)
export const configEnvCode: IConfig = {
    api: {
        baseUrl: API_BASE_URL,
        timeout: 10000,
    },

    web: {
        siteUrl: localUrl(API_BASE_URL, SITE_PORT),
        appUrl: localUrl(API_BASE_URL, APP_WEB_PORT),
        srvUrl: localUrl(API_BASE_URL, KLUB_PORT),
    },

    notifications: {
        enabled: true,
        sound: true,
        badge: true,
    },

    debug: {
        enabled: true,
        logLevel: 'debug' as const,
    },
};
