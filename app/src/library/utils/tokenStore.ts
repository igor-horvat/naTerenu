/**
 * THE LOGIN TOKEN AND THE DEVICE ID ON THE PHONE (task 36; weAndMe's task 36 and eventDrawMe's
 * task 18, as tempoLab's account/tokenStore.ts): on iOS and Android in the keychain
 * (expo-secure-store: the iOS Keychain, Android's Keystore), this phone only and readable after
 * its first unlock; on the web build in AsyncStorage (the browser's localStorage, the same keys
 * as before). Nothing else reads or writes either: AuthProvider keeps the login through `load` /
 * `save`, utils/deviceInfo.ts the device id through `deviceId`, and the realtime socket gets the
 * token from AuthProvider (its `accessToken`, App.tsx), not from here.
 *
 * Pure: the platform's stores come in (utils/appTokenStore.ts passes the real ones), so the
 * tests run it over fakes (utils/__tests__/tokenStore.test.ts). weAndMe's copy also has `peek`,
 * for its background task; Na Terenu has none, so it is left out.
 *
 * Until task 36 a phone kept the login in AsyncStorage, as plain text (and a second copy in
 * react-native-keychain). The first `load` on a phone moves such a login into the keychain and
 * deletes it from AsyncStorage, so whoever was signed in stays signed in.
 */
import type { AuthTokens } from '../types';

/** The login (AuthTokens as JSON): the keychain's key on a phone; AsyncStorage's on the web, and on a phone before task 36. */
export const TOKEN_KEY = 'auth_tokens';
/**
 * This device's id for the API's UserDevices, made once: not a secret, kept beside the login. A
 * phone had it in the keychain before task 36 already (expo-secure-store, the same key), a browser
 * in localStorage (the same key: the site's privacy page names both).
 */
export const DEVICE_ID_KEY = 'naterenu_device_id';

/** The options expo-secure-store is given (`keychainAccessible` is iOS only). */
export interface SecureStoreOptions {
    keychainAccessible?: number;
}

/** What is used of expo-secure-store: the real module, or a test's fake. */
export interface SecureStoreLike {
    getItemAsync(key: string, options?: SecureStoreOptions): Promise<string | null>;
    setItemAsync(key: string, value: string, options?: SecureStoreOptions): Promise<void>;
    deleteItemAsync(key: string, options?: SecureStoreOptions): Promise<void>;
    readonly AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: number;
}

/** What is used of AsyncStorage. */
export interface KeyValueStore {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
}

export interface TokenStoreDeps {
    /** The web build (`Platform.OS === 'web'`): AsyncStorage only, as before task 36. */
    web: boolean;
    /** expo-secure-store; null when this binary has no ExpoSecureStore (an update over the air on an older build). */
    secure: SecureStoreLike | null;
    /** AsyncStorage: the web build's store, and where a phone kept the login before task 36. */
    storage: KeyValueStore;
    /** Where a refused read or write is reported; never with the value. */
    warn?: (message: string, error?: unknown) => void;
}

export interface TokenStore {
    /** The kept login, or null. On a phone the first call moves one AsyncStorage still holds into the keychain. */
    load(): Promise<AuthTokens | null>;
    /** Keeps a new login; null forgets it, on a phone in AsyncStorage too. */
    save(tokens: AuthTokens | null): Promise<void>;
    /** This phone's device id: the kept one, else `make()`'s, kept. */
    deviceId(make: () => Promise<string>): Promise<string>;
}

/** A kept login, checked: anything that does not look like one is no login. */
export function parseTokens(raw: string | null | undefined): AuthTokens | null {
    if (!raw) return null;
    try {
        const t = JSON.parse(raw) as Partial<AuthTokens> | null;
        if (!t || typeof t.accessToken !== 'string' || !t.accessToken || typeof t.expiresAt !== 'number') return null;
        // There is no separate refresh token (the API re-signs the access token): the same one.
        const refreshToken = typeof t.refreshToken === 'string' && t.refreshToken ? t.refreshToken : t.accessToken;
        return { accessToken: t.accessToken, refreshToken, expiresAt: t.expiresAt };
    } catch {
        return null;
    }
}

const defaultWarn = (message: string, error?: unknown): void => {
    console.warn(`[tokenStore] ${message}`, error instanceof Error ? error.message : (error ?? ''));
};

export function createTokenStore({ web, secure: secureModule, storage, warn = defaultWarn }: TokenStoreDeps): TokenStore {
    const secure = web ? null : secureModule;
    /** This phone only (never in a backup restored onto another), readable after the first unlock. */
    const options: SecureStoreOptions = secure ? { keychainAccessible: secure.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY } : {};

    // A read that fails counts as nothing kept, as in tempoLab: a value Android can no longer
    // decrypt is then replaced by the next write instead of failing every start.
    const keychainGet = async (key: string): Promise<string | null> => {
        if (!secure) return null;
        try { return await secure.getItemAsync(key, options); } catch (e) { warn(`keychain read of ${key} failed`, e); return null; }
    };
    /** True once the keychain holds `value` (null: deleted). */
    const keychainSet = async (key: string, value: string | null): Promise<boolean> => {
        if (!secure) return false;
        try {
            if (value === null) await secure.deleteItemAsync(key, options);
            else await secure.setItemAsync(key, value, options);
            return true;
        } catch (e) {
            warn(`keychain ${value === null ? 'delete' : 'write'} of ${key} failed`, e);
            return false;
        }
    };
    const storageGet = async (key: string): Promise<string | null> => {
        try { return await storage.getItem(key); } catch (e) { warn(`storage read of ${key} failed`, e); return null; }
    };
    const storageSet = async (key: string, value: string | null): Promise<void> => {
        try {
            if (value === null) await storage.removeItem(key);
            else await storage.setItem(key, value);
        } catch (e) {
            warn(`storage ${value === null ? 'delete' : 'write'} of ${key} failed`, e);
        }
    };

    /**
     * The first read on a phone: the keychain's login, after moving one a build before task 36
     * left in AsyncStorage. Moved = written to the keychain, then deleted from AsyncStorage. A
     * keychain that refuses (or a binary without one) leaves it where it is for the next start to
     * move, and this run uses it; nothing new is ever written to AsyncStorage.
     */
    const firstPhoneRead = async (): Promise<string | null> => {
        const kept = await keychainGet(TOKEN_KEY);
        const old = await storageGet(TOKEN_KEY);
        if (old === null) return kept;
        if (kept === null && parseTokens(old)) {
            if (await keychainSet(TOKEN_KEY, old)) await storageSet(TOKEN_KEY, null);
            return old;
        }
        // The keychain already has a login (the newer one), or the old copy is no login: gone.
        await storageSet(TOKEN_KEY, null);
        return kept;
    };

    // The phone's login as kept (JSON), read once: nothing else writes the keychain's copy. Also
    // what this run uses when the keychain refuses a write: the login then lasts until the app
    // closes. `undefined` until the first read.
    let current: string | null | undefined;
    let firstRead: Promise<string | null> | null = null;
    let device: Promise<string> | null = null;

    return {
        async load() {
            // The web reads its storage every time, as before: another tab may have signed out.
            if (web) return parseTokens(await storageGet(TOKEN_KEY));
            if (current === undefined) {
                firstRead ??= firstPhoneRead();
                const raw = await firstRead;
                // A save while the first read ran has the newer login.
                if (current === undefined) current = raw;
            }
            return parseTokens(current);
        },

        async save(tokens) {
            const value = tokens ? JSON.stringify(tokens) : null;
            if (web) {
                await storageSet(TOKEN_KEY, value);
                return;
            }
            // After the move (started here if no load came first, so no old copy outlives this
            // run), which would otherwise write the old login over this one.
            firstRead ??= firstPhoneRead();
            await firstRead;
            current = value;
            const kept = await keychainSet(TOKEN_KEY, value);
            if (value !== null && !kept) warn('the login is kept only until the app closes');
            // Signing out leaves no copy anywhere: one a failed move left in AsyncStorage included.
            if (value === null) await storageSet(TOKEN_KEY, null);
        },

        deviceId(make) {
            device ??= (async () => {
                const kept = web ? await storageGet(DEVICE_ID_KEY) : await keychainGet(DEVICE_ID_KEY);
                if (kept) return kept;
                const id = await make();
                if (web) await storageSet(DEVICE_ID_KEY, id);
                else await keychainSet(DEVICE_ID_KEY, id);
                return id;
            })().catch((e: unknown) => {
                device = null;
                throw e;
            });
            return device;
        },
    };
}
