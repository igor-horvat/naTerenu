/**
 * Which profile a build is, and where the CODE profile's API is -- pure, no React Native (task 35, so `npm test` can run
 * it: environment/__tests__/configEnv.test.ts). Moved here unchanged from configEnv.ts (the pick) and configEnv.code.ts
 * (the local address), which read the platform and pass it in. configEnv.ts writes profileOf's names out as literals
 * again (2026-12-18): a call is not folded in an export, so every bundle carried all three configs; the test holds the
 * two lists equal.
 *
 * The local API runs on the Mac at port 5190 (api configEnv.code.ts `httpPort`, PLAN §1.3; api/src/configs/hosts.ts
 * LOCAL). A phone cannot reach `localhost`, so the host is worked out instead of hardcoded, first match wins:
 *   1. EXPO_PUBLIC_API_URL      -- full URL, set by hand to override everything
 *   2. web: the page's own host (same as naTerenuSrv's configEnv.code.ts)
 *   3. Metro's host             -- the coding build is a dev client, so its JS
 *                                  comes from Metro on the Mac: that IP IS the Mac
 *   4. extra.devApiHost         -- the Mac's LAN IP, written by app.config.js at
 *                                  prebuild / Metro start (DEV_API_HOST overrides)
 *   5. localhost                -- iOS simulator
 * dev and prod have one fixed https address each (configEnv.dev.ts / .prod.ts), the web build's too.
 */

export const API_PORT = 5190;
/** The site (naTerenuWeb, Vite on 5974): the legal pages the sign-up form links. */
export const SITE_PORT = 5974;
/**
 * The clubs' console (naTerenuSrv's klub build, `npm run dev:klub` on 5975; task 75): "Otvori konzolu" for the board and
 * Obveze' links. Our admin's build (5973) is not the board's since task 75. A phone on the Wi-Fi needs `npm run dev:klub:lan`.
 */
export const KLUB_PORT = 5975;
/** The app's own web build on the Mac (Metro `npm run web`): what a local link points at. */
export const APP_WEB_PORT = 8095;

/** configEnv.ts' three profiles. */
export type AppProfile = 'code' | 'dev' | 'prod';

/**
 * EXPO_PUBLIC_APP_ENV -> the profile, as app.config.js picks its variant: production / prod, development / dev, and
 * everything else -- unset included -- coding. NODE_ENV is deliberately not consulted (Expo sets it itself).
 * THE RULE, tested; configEnv.ts does not call it but compares to the same names, word for word (the test reads both:
 * keep each `if` on one line, the names in this order).
 */
export const profileOf = (appEnv: string | undefined): AppProfile => {
    if (appEnv === 'production' || appEnv === 'prod') return 'prod';
    if (appEnv === 'development' || appEnv === 'dev') return 'dev';
    return 'code';
};

const isLoopback = (host: string) => host === 'localhost' || host === '127.0.0.1';

/** Host part of "192.168.18.11:8095" or "http://192.168.18.11:8095/index.bundle?...". */
export const hostOf = (value?: string | null): string | null => {
    if (!value) return null;
    const match = value.match(/^(?:[a-z]+:\/\/)?([^/:?]+)/i);
    return match ? match[1] : null;
};

/** What the code profile can see about where it runs (configEnv.code.ts reads the platform). */
export interface LocalApiSources {
    /** EXPO_PUBLIC_API_URL. */
    override?: string;
    /** The web build in a browser: the page's address (window.location); null on a phone. */
    page?: { protocol: string; hostname: string } | null;
    /** Metro's host as the dev client knows it (Constants.expoConfig.hostUri). */
    metroHostUri?: string | null;
    /** The bundle's URL (NativeModules.SourceCode.scriptURL), when hostUri says nothing. */
    scriptURL?: string | null;
    /** Android: a loopback Metro host means `adb reverse`, which forwards Metro's port only -- not the API's. */
    android: boolean;
    /** app.config.js' extra.devApiHost (the Mac's LAN IP). */
    devApiHost?: string | null;
}

export const localApiBaseUrl = (s: LocalApiSources): string => {
    if (s.override) return s.override;
    if (s.page) return `${s.page.protocol}//${s.page.hostname}:${API_PORT}`;
    const metroHost = hostOf(s.metroHostUri) ?? hostOf(s.scriptURL);
    // A loopback Metro host on Android: skip it there and use the LAN IP.
    if (metroHost && !(isLoopback(metroHost) && s.android)) return `http://${metroHost}:${API_PORT}`;
    if (s.devApiHost) return `http://${s.devApiHost}:${API_PORT}`;
    return `http://localhost:${API_PORT}`;
};

/** The site, and the app's web build, on the same machine as the API (links the phone opens). */
export const localUrl = (apiBaseUrl: string, port: number): string => `http://${hostOf(apiBaseUrl) ?? 'localhost'}:${port}`;
