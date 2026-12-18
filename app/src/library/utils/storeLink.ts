import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Application from 'expo-application';

/**
 * Where THIS build of the phone app gets a newer version, and opening it (busLine,
 * 2026-10-26, ported 2026-10-28).
 *
 * The one helper for every "open the store" button: the Update required screen
 * (hooks/useVersionGate's openStoreListing, which tries the server's link first), the
 * update card on Home and the 4035 alert on the login form. Before, an iPhone was sent
 * to the App Store's front page -- where the dev app, which reaches people through
 * TestFlight only, is not even listed.
 *
 * Driven by app.config.js `extra.store`, per build variant.
 *
 * Phone app only. NOT in the library's utils barrel, and none of the modules naTerenuSrv
 * / naTerenuWeb deep-import may import it: it pulls in react-native, expo-constants and
 * expo-application (CLAUDE.md, "The two non-Expo apps").
 */

interface StoreInfo {
    iosAppId: string | null;
    testflight: boolean;
}

/** app.config.js `extra.store`, per build variant. */
const storeInfo = (): StoreInfo => {
    const s = Constants.expoConfig?.extra?.store as Partial<StoreInfo> | undefined;
    return {
        iosAppId: typeof s?.iosAppId === 'string' && /^\d+$/.test(s.iosAppId) ? s.iosAppId : null,
        testflight: s?.testflight === true,
    };
};

/** Where this build is updated. Product names, so never translated. */
export function updateStoreName(): string {
    if (Platform.OS === 'android') return 'Google Play';
    return storeInfo().testflight ? 'TestFlight' : 'App Store';
}

/**
 * The URLs to try, in order; the first the OS accepts wins. `preferred` (the server's
 * own link for this platform, AppConfig store_url_*) goes first when there is one.
 *
 * Android: the Play listing by package name (internal testers see theirs too).
 * iOS on TestFlight: TestFlight on this app's page, else TestFlight itself, else its
 * web page, which explains how to get TestFlight. iOS on the App Store: this app's
 * page when app.config.js knows its Apple ID, else the App Store's front page.
 */
export function storeUrls(preferred?: string | null): string[] {
    const first = preferred ? [preferred] : [];
    if (Platform.OS === 'android') {
        const id = Application.applicationId;
        return [...first, ...(id
            ? [`market://details?id=${id}`, `https://play.google.com/store/apps/details?id=${id}`]
            : ['https://play.google.com/store/apps'])];
    }
    const { iosAppId, testflight } = storeInfo();
    if (testflight) {
        // A TestFlight build is updated in TestFlight, whatever the server's App Store
        // link says: the store listing is not where this variant comes from.
        return [
            ...(iosAppId ? [`itms-beta://beta.itunes.apple.com/v1/app/${iosAppId}`] : []),
            'itms-beta://',
            'https://testflight.apple.com/',
        ];
    }
    return [...first, ...(iosAppId
        ? [`itms-apps://apps.apple.com/app/id${iosAppId}`, `https://apps.apple.com/app/id${iosAppId}`]
        : ['itms-apps://apps.apple.com/', 'https://apps.apple.com/'])];
}

/**
 * Open the store this build is updated from. Resolves false when the OS took none of
 * the URLs, so the caller can say so rather than leave a button that did nothing.
 */
export async function openStorePage(preferred?: string | null): Promise<boolean> {
    // The web export has no store: a reload is how it gets the new version. Without
    // this it would take the iOS branch and hand the browser an itms-* URL.
    if (Platform.OS === 'web') {
        (globalThis as { location?: { reload(): void } }).location?.reload();
        return true;
    }
    for (const url of storeUrls(preferred)) {
        try {
            await Linking.openURL(url);
            return true;
        } catch {
            // not installed / not allowed here: try the next one
        }
    }
    return false;
}
