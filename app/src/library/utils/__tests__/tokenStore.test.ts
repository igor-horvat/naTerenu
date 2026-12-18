/**
 * The login and the device id on the phone (utils/tokenStore.ts, task 36 = weAndMe's task 36 and
 * eventDrawMe's task 18, as tempoLab's account.test.ts): the store over a fake expo-secure-store
 * and a fake AsyncStorage. A phone keeps both in the keychain with tempoLab's options and never
 * writes the login to AsyncStorage; a login a build before task 36 left in AsyncStorage is moved
 * over at the first start, so whoever was signed in stays signed in; a keychain that refuses, or a
 * binary without one, keeps the login for the run; the web build keeps AsyncStorage (the
 * browser's localStorage) under the same keys as before. Last, the sources: nothing else names the
 * token key or loads expo-secure-store, AuthProvider writes no login to AsyncStorage, the socket
 * takes its token from the login state, and react-native-keychain is gone.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

import type { AuthTokens } from '../../types';
import { createTokenStore, DEVICE_ID_KEY, parseTokens, TOKEN_KEY, type SecureStoreOptions } from '../tokenStore';

/** Stands for expo-secure-store's AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY (a number from the native module). */
const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 6;
const OPTIONS: SecureStoreOptions = { keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

const LOGIN: AuthTokens = { accessToken: 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySUQiOjd9.one', refreshToken: 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySUQiOjd9.one', expiresAt: Date.UTC(2026, 10, 20, 12) };
const RENEWED: AuthTokens = { accessToken: 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySUQiOjd9.two', refreshToken: 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySUQiOjd9.two', expiresAt: Date.UTC(2026, 10, 20, 20) };

/** expo-secure-store over a Map; `refuseReads` / `refuseWrites` make it throw as a refusing keychain does. */
function fakeKeychain(initial: Record<string, string> = {}) {
    const items = new Map(Object.entries(initial));
    const calls: { op: 'get' | 'set' | 'delete'; key: string; options?: SecureStoreOptions }[] = [];
    const keychain = {
        items,
        calls,
        refuseReads: false,
        refuseWrites: false,
        AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
        async getItemAsync(key: string, options?: SecureStoreOptions) {
            calls.push({ op: 'get', key, options });
            if (keychain.refuseReads) throw new Error('Could not decrypt the value');
            return items.get(key) ?? null;
        },
        async setItemAsync(key: string, value: string, options?: SecureStoreOptions) {
            calls.push({ op: 'set', key, options });
            if (keychain.refuseWrites) throw new Error('errSecInteractionNotAllowed');
            items.set(key, value);
        },
        async deleteItemAsync(key: string, options?: SecureStoreOptions) {
            calls.push({ op: 'delete', key, options });
            if (keychain.refuseWrites) throw new Error('errSecInteractionNotAllowed');
            items.delete(key);
        },
    };
    return keychain;
}

/** AsyncStorage over a Map; `written` lists every key setItem was given. */
function fakeAsyncStorage(initial: Record<string, string> = {}) {
    const items = new Map(Object.entries(initial));
    const written: string[] = [];
    return {
        items,
        written,
        async getItem(key: string) { return items.get(key) ?? null; },
        async setItem(key: string, value: string) { written.push(key); items.set(key, value); },
        async removeItem(key: string) { items.delete(key); },
    };
}

/** A phone: the keychain plus AsyncStorage. `start()` is the app starting (again): a new store over the same disks. */
function phone(opts: { keychain?: Record<string, string>; storage?: Record<string, string>; secure?: boolean } = {}) {
    const keychain = fakeKeychain(opts.keychain);
    const storage = fakeAsyncStorage(opts.storage);
    const warnings: string[] = [];
    const start = () => createTokenStore({ web: false, secure: opts.secure === false ? null : keychain, storage, warn: (m) => { warnings.push(m); } });
    return { keychain, storage, warnings, start };
}

const stored = (raw: string | null | undefined) => parseTokens(raw ?? null);

describe('a login on a phone (utils/tokenStore.ts)', () => {
    it('is written to the keychain, this phone only after the first unlock, and read at the next start', async () => {
        const p = phone();
        const store = p.start();
        assert.equal(await store.load(), null);
        await store.save(LOGIN);
        assert.deepEqual(stored(p.keychain.items.get(TOKEN_KEY)), LOGIN);
        assert.ok(p.keychain.calls.length > 0);
        for (const c of p.keychain.calls) assert.deepEqual(c.options, OPTIONS, `${c.op} ${c.key}`);
        assert.deepEqual(await store.load(), LOGIN);

        const again = p.start();
        assert.deepEqual(await again.load(), LOGIN);
        await again.save(RENEWED);
        assert.deepEqual(await again.load(), RENEWED);
        assert.deepEqual(await p.start().load(), RENEWED);

        assert.deepEqual(p.storage.written, [], 'nothing written to AsyncStorage');
        assert.equal(p.storage.items.size, 0);
        assert.deepEqual(p.warnings, []);
    });

    it('signing out deletes it from the keychain', async () => {
        const p = phone({ keychain: { [TOKEN_KEY]: JSON.stringify(LOGIN) } });
        const store = p.start();
        assert.deepEqual(await store.load(), LOGIN);
        await store.save(null);
        assert.equal(p.keychain.items.has(TOKEN_KEY), false);
        assert.equal(await store.load(), null);
        assert.equal(await p.start().load(), null);
    });

    it('is read from the keychain once per start', async () => {
        const p = phone({ keychain: { [TOKEN_KEY]: JSON.stringify(LOGIN) } });
        const store = p.start();
        await Promise.all([store.load(), store.load()]);
        await store.load();
        assert.equal(p.keychain.calls.filter((c) => c.op === 'get' && c.key === TOKEN_KEY).length, 1);
    });

    it('a keychain that refuses the write: the login lasts until the app closes, and never goes to AsyncStorage', async () => {
        const p = phone();
        p.keychain.refuseWrites = true;
        const store = p.start();
        await store.save(LOGIN);
        assert.deepEqual(await store.load(), LOGIN);
        assert.deepEqual(p.storage.written, []);
        assert.equal(await p.start().load(), null);
        assert.ok(p.warnings.some((w) => w.includes('until the app closes')));
    });

    it('a keychain read that fails counts as no login (the next sign-in writes over it)', async () => {
        const p = phone({ keychain: { [TOKEN_KEY]: 'not readable any more' } });
        p.keychain.refuseReads = true;
        const store = p.start();
        assert.equal(await store.load(), null);
        p.keychain.refuseReads = false;
        await store.save(LOGIN);
        assert.deepEqual(stored(p.keychain.items.get(TOKEN_KEY)), LOGIN);
    });

    it('anything that is not a login is no login', () => {
        for (const raw of [null, '', 'not json', 'null', '{}', '{"accessToken":""}', '{"accessToken":"x"}', '{"accessToken":1,"expiresAt":1}']) {
            assert.equal(parseTokens(raw), null, String(raw));
        }
        // Without a refresh token (there is none apart from the access token): the same one.
        assert.deepEqual(parseTokens('{"accessToken":"x","expiresAt":5}'), { accessToken: 'x', refreshToken: 'x', expiresAt: 5 });
    });
});

describe('the move from AsyncStorage (a login from before task 36)', () => {
    it('the first start moves it into the keychain and deletes it from AsyncStorage: still signed in', async () => {
        const p = phone({ storage: { [TOKEN_KEY]: JSON.stringify(LOGIN), 'user-settings': '{"state":{}}' } });
        const store = p.start();
        assert.deepEqual(await store.load(), LOGIN);
        assert.deepEqual(stored(p.keychain.items.get(TOKEN_KEY)), LOGIN);
        assert.equal(p.storage.items.has(TOKEN_KEY), false);
        assert.equal(p.storage.items.get('user-settings'), '{"state":{}}', 'nothing else touched');
        assert.ok(p.keychain.calls.filter((c) => c.op === 'set').every((c) => c.options?.keychainAccessible === AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY));

        assert.deepEqual(await p.start().load(), LOGIN);
        assert.deepEqual(p.storage.written, []);
    });

    it('a login the keychain already has wins; the old copy is deleted', async () => {
        const p = phone({ keychain: { [TOKEN_KEY]: JSON.stringify(RENEWED) }, storage: { [TOKEN_KEY]: JSON.stringify(LOGIN) } });
        assert.deepEqual(await p.start().load(), RENEWED);
        assert.deepEqual(stored(p.keychain.items.get(TOKEN_KEY)), RENEWED);
        assert.equal(p.storage.items.has(TOKEN_KEY), false);
    });

    it('an old copy that is no login is deleted', async () => {
        const p = phone({ storage: { [TOKEN_KEY]: '{"broken"' } });
        assert.equal(await p.start().load(), null);
        assert.equal(p.storage.items.has(TOKEN_KEY), false);
        assert.equal(p.keychain.items.has(TOKEN_KEY), false);
    });

    it('a keychain that refuses: used for this run and left in place, so the next start moves it', async () => {
        const p = phone({ storage: { [TOKEN_KEY]: JSON.stringify(LOGIN) } });
        p.keychain.refuseWrites = true;
        assert.deepEqual(await p.start().load(), LOGIN);
        assert.equal(p.storage.items.get(TOKEN_KEY), JSON.stringify(LOGIN));
        assert.deepEqual(p.storage.written, []);

        p.keychain.refuseWrites = false;
        assert.deepEqual(await p.start().load(), LOGIN);
        assert.deepEqual(stored(p.keychain.items.get(TOKEN_KEY)), LOGIN);
        assert.equal(p.storage.items.has(TOKEN_KEY), false);
    });

    it('a sign-in during the move is kept, not the moved login', async () => {
        const p = phone({ storage: { [TOKEN_KEY]: JSON.stringify(LOGIN) } });
        const store = p.start();
        const loading = store.load();
        await store.save(RENEWED);
        assert.deepEqual(await loading, LOGIN, 'a read begun before the sign-in answers what was kept then');
        assert.deepEqual(await store.load(), RENEWED);
        assert.deepEqual(await p.start().load(), RENEWED);
        assert.deepEqual(stored(p.keychain.items.get(TOKEN_KEY)), RENEWED);
        assert.equal(p.storage.items.has(TOKEN_KEY), false);
    });

    it('a sign-in before any read still moves the old copy out, then keeps the new login', async () => {
        const p = phone({ storage: { [TOKEN_KEY]: JSON.stringify(LOGIN) } });
        const store = p.start();
        await store.save(RENEWED);
        assert.equal(p.storage.items.has(TOKEN_KEY), false);
        assert.deepEqual(stored(p.keychain.items.get(TOKEN_KEY)), RENEWED);
        assert.deepEqual(await store.load(), RENEWED);
        assert.deepEqual(await p.start().load(), RENEWED);
        assert.deepEqual(p.storage.written, []);
    });

    it('a binary without ExpoSecureStore (an update on an older build): used, left in place, never written; sign-out deletes it', async () => {
        const p = phone({ secure: false, storage: { [TOKEN_KEY]: JSON.stringify(LOGIN) } });
        const store = p.start();
        assert.deepEqual(await store.load(), LOGIN);
        await store.save(RENEWED);
        assert.deepEqual(await store.load(), RENEWED, 'for this run');
        assert.deepEqual(p.storage.written, []);
        assert.equal(p.storage.items.get(TOKEN_KEY), JSON.stringify(LOGIN));
        assert.equal(p.keychain.calls.length, 0);

        await store.save(null);
        assert.equal(await store.load(), null);
        assert.equal(p.storage.items.has(TOKEN_KEY), false);
    });
});

describe('the web build', () => {
    it('the same keys as before task 36, the ones the site\'s privacy page names', () => {
        assert.equal(TOKEN_KEY, 'auth_tokens');
        assert.equal(DEVICE_ID_KEY, 'naterenu_device_id');
        for (const lang of ['hr', 'en']) {
            const page = readFileSync(join(__dirname, `../../../naTerenuWeb/src/locales/${lang}.json`), 'utf8');
            assert.ok(page.includes(`(${TOKEN_KEY}, `) && page.includes(`(${DEVICE_ID_KEY}, `), lang);
        }
    });

    it('keeps the login in AsyncStorage (the browser\'s localStorage), never in the keychain', async () => {
        const keychain = fakeKeychain();
        const storage = fakeAsyncStorage({ [TOKEN_KEY]: JSON.stringify(LOGIN) });
        const store = createTokenStore({ web: true, secure: keychain, storage, warn: () => undefined });
        assert.deepEqual(await store.load(), LOGIN);
        await store.save(RENEWED);
        assert.deepEqual(stored(storage.items.get(TOKEN_KEY)), RENEWED);
        // Read every time: another tab may have signed out.
        storage.items.delete(TOKEN_KEY);
        assert.equal(await store.load(), null);
        await store.save(LOGIN);
        await store.save(null);
        assert.equal(storage.items.has(TOKEN_KEY), false);

        assert.equal(await store.deviceId(async () => 'browser-1'), 'browser-1');
        assert.equal(storage.items.get(DEVICE_ID_KEY), 'browser-1');
        assert.equal(keychain.calls.length, 0);
    });
});

describe('the device id', () => {
    it('on a phone: the kept one (the key from before task 36), else made once and kept in the keychain', async () => {
        const kept = phone({ keychain: { [DEVICE_ID_KEY]: 'old-phone-id' } });
        let made = 0;
        const make = async () => { made += 1; return `made-${made}`; };
        assert.equal(await kept.start().deviceId(make), 'old-phone-id');
        assert.equal(made, 0);

        const fresh = phone();
        const store = fresh.start();
        const [a, b] = await Promise.all([store.deviceId(make), store.deviceId(make)]);
        assert.equal(a, 'made-1');
        assert.equal(b, 'made-1');
        assert.equal(made, 1);
        assert.equal(fresh.keychain.items.get(DEVICE_ID_KEY), 'made-1');
        assert.deepEqual(fresh.keychain.calls.find((c) => c.op === 'set')?.options, OPTIONS);
        assert.equal(await fresh.start().deviceId(make), 'made-1');
        assert.deepEqual(fresh.storage.written, []);
    });

    it('a failed make is tried again on the next call', async () => {
        const store = phone().start();
        await assert.rejects(store.deviceId(async () => { throw new Error('no id'); }));
        assert.equal(await store.deviceId(async () => 'second'), 'second');
    });
});

/** Every .ts / .tsx file under `dir`, without node_modules, native folders, builds and tests. */
function sources(dir: string): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', '__tests__', 'ios', 'android', 'dist', 'dist-update'].includes(entry.name) || entry.name.startsWith('.')) continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...sources(path));
        else if (/\.tsx?$/.test(entry.name)) out.push(path);
    }
    return out;
}

describe('the sources (task 36)', () => {
    const library = join(__dirname, '../..');
    const app = join(library, '../naTerenuApp');
    const files = [...sources(library), ...sources(app)];
    const name = (file: string) => relative(join(library, '..'), file);
    const read = (path: string) => readFileSync(path, 'utf8');

    it('only the token store names the token key; only its real stores load expo-secure-store', () => {
        for (const must of ['library/providers/AuthProvider.tsx', 'library/providers/RealtimeProvider.tsx', 'library/providers/ApiClientProvider.tsx',
            'library/providers/StorageProvider.tsx', 'library/utils/deviceInfo.ts', 'naTerenuApp/App.tsx', 'naTerenuApp/utils/clearAllAppData.ts']) {
            assert.ok(files.some((f) => name(f) === must), `scanned: ${must}`);
        }
        const keyAllowed = new Set(['library/utils/tokenStore.ts']);
        const secureStoreAllowed = new Set(['library/utils/appTokenStore.ts']);
        for (const file of files) {
            const text = read(file);
            if (!keyAllowed.has(name(file))) assert.doesNotMatch(text, /['"]auth_tokens['"]/, name(file));
            if (!secureStoreAllowed.has(name(file))) assert.doesNotMatch(text, /['"]expo-secure-store['"]/, name(file));
        }
    });

    it('AuthProvider keeps the login only through the token store, never in AsyncStorage itself', () => {
        const auth = read(join(library, 'providers/AuthProvider.tsx'));
        assert.doesNotMatch(auth, /async-storage/, 'imports no AsyncStorage');
        assert.match(auth, /from '\.\.\/utils\/appTokenStore'/);
        assert.match(auth, /tokenStore\.save\(tokens\)/);
        assert.match(auth, /tokenStore\.save\(null\)/);
        assert.match(auth, /tokenStore\.load\(\)/);
        const device = read(join(library, 'utils/deviceInfo.ts'));
        assert.match(device, /tokenStore\.deviceId\(makeDeviceId\)/);
        assert.doesNotMatch(device, /getItem|setItem|SecureStore/, 'the browser\'s id too goes through the token store (AsyncStorage = localStorage there)');
    });

    it('the socket takes its token from the login state, never from storage', () => {
        const realtime = read(join(library, 'providers/RealtimeProvider.tsx'));
        assert.doesNotMatch(realtime, /from ['"][^'"]*(async-storage|tokenStore|appTokenStore|expo-secure-store)['"]/, 'imports no store');
        assert.match(realtime, /token: string \| null;/);
        const appTsx = read(join(app, 'App.tsx'));
        assert.match(appTsx, /token=\{isAuthenticated && !isOffline \? accessToken : null\}/);
    });

    it('a sign-out\'s sweep keeps this browser\'s device id; "Clear Data" also the web build\'s login', () => {
        const clear = read(join(app, 'utils/clearAllAppData.ts'));
        assert.match(clear, /import \{ DEVICE_ID_KEY, TOKEN_KEY \} from '@library\/utils\/tokenStore'/);
        assert.match(clear, /const ALWAYS_KEPT = \[DEVICE_ID_KEY, /);
        assert.match(clear, /new Set\(\[\.\.\.ALWAYS_KEPT, TOKEN_KEY, /);
    });

    it('react-native-keychain is gone: no import, no dependency, no plugin, not in a lockfile', () => {
        for (const file of [...files, join(library, 'package.json'), join(app, 'package.json'), join(app, 'app.json')]) {
            assert.doesNotMatch(read(file), /['"]react-native-keychain['"]/, name(file));
        }
        const locks = [join(library, 'pnpm-lock.yaml'), join(app, 'pnpm-lock.yaml')].filter((f) => existsSync(f));
        assert.equal(locks.length, 2);
        for (const file of locks) assert.doesNotMatch(read(file), /react-native-keychain/, name(file));
    });
});
