import { Platform } from 'react-native';

/**
 * "Get the app" in the web app (PLAN §2.4; naRedu's utils/getTheApp.ts, task 06). Used by
 * components/GetAppBar. Nothing here ever runs inside the phone app, and nothing here may ever
 * stand between a person and a form: it suggests, it never blocks.
 */

export type PhoneOS = 'ios' | 'android';

/**
 * The phone system of THIS browser, or null: on a desktop, and always inside the phone app
 * itself (where the bar never shows).
 */
export function phoneBrowserOS(): PhoneOS | null {
    if (Platform.OS !== 'web') return null;
    const nav = (globalThis as { navigator?: { userAgent?: string; maxTouchPoints?: number } }).navigator;
    const ua = nav?.userAgent ?? '';
    if (/iPhone|iPod|iPad/.test(ua)) return 'ios';
    // iPadOS Safari introduces itself as a Mac; the touch screen gives it away.
    if (/Macintosh/.test(ua) && (nav?.maxTouchPoints ?? 0) > 1) return 'ios';
    if (/Android/.test(ua)) return 'android';
    return null;
}

/**
 * PLACEHOLDERS until the apps are in the stores (ORDERTODO.md). The real links come from the
 * API's config -- AppConfig `store_url_ios_naterenu` / `store_url_android_naterenu`, set in the
 * console's Izdanja i postavke -- through GET /check/version, which the app asks at every start
 * (hooks/useVersionGate keeps them in useVersionCheckStore). Set those rows when the listings
 * exist; nothing here needs to change. Android's is already the real address of the production
 * app (by its package name com.staronaut.naterenu, PLAN §1.2; task 34): it works the day the app is
 * published.
 */
export const PLACEHOLDER_STORE_URLS: Record<PhoneOS, string> = {
    ios: 'https://apps.apple.com/hr/',
    android: 'https://play.google.com/store/apps/details?id=com.staronaut.naterenu',
};

/** Where `os` gets the app: the server's link when it has one, else the placeholder. */
export function storeUrlFor(os: PhoneOS, fromServer: { ios: string | null; android: string | null } | null | undefined): string {
    const url = fromServer?.[os];
    return url && /^https:\/\//.test(url) ? url : PLACEHOLDER_STORE_URLS[os];
}

/** The bar's ✕ hides it until this moment (ms since the epoch), per browser. Kept by a sign-out. */
export const BAR_HIDDEN_UNTIL_KEY = 'naTerenuApp_getAppBarHiddenUntil';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const storage = (): Storage | undefined => (globalThis as { localStorage?: Storage }).localStorage;

export function isGetAppBarHidden(now = Date.now()): boolean {
    try {
        const until = Number(storage()?.getItem(BAR_HIDDEN_UNTIL_KEY) ?? 0);
        return Number.isFinite(until) && until > now;
    } catch {
        return false;
    }
}

/** ✕ on the bar: away for a day, then back. */
export function hideGetAppBarForADay(now = Date.now()): void {
    try { storage()?.setItem(BAR_HIDDEN_UNTIL_KEY, String(now + ONE_DAY_MS)); } catch { /* storage off: hidden for this visit only */ }
}
