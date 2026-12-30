/**
 * The API's address per variant and on the web (task 35, as tempoLab's environment/__tests__/configEnv.test.ts):
 * EXPO_PUBLIC_APP_ENV picks the same profile as app.config.js picks its variant (unset or unknown = coding); dev and
 * prod talk to their own https hosts -- api/src/configs/hosts.ts' (PLAN §1.5) -- on a phone and in a browser alike;
 * the code profile finds the Mac: the page's host in a browser, Metro's host on a phone (never a loopback on Android:
 * `adb reverse` forwards Metro's port only), the LAN IP app.config.js wrote, else localhost -- always on the API's
 * port; the site, the console and the app's web build on the same machine.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { HOSTS_DEV, HOSTS_PROD, LOCAL } from '../../../../../api/src/configs/hosts';
import appJson from '../../app.json';
import { configEnvDev } from '../configEnv.dev';
import { configEnvProd } from '../configEnv.prod';
import { API_PORT, APP_WEB_PORT, hostOf, KLUB_PORT, localApiBaseUrl, localUrl, profileOf, SITE_PORT, type AppProfile } from '../localApi';

const ENV_DIR = join(__dirname, '..');
const APP = join(ENV_DIR, '..');
const portOf = (url: string) => new URL(url).port;

/** app.config.js evaluated for one EXPO_PUBLIC_APP_ENV (it reads process.env; put back after). */
function appConfigFor(appEnv: string | undefined): { ios: { bundleIdentifier: string }; scheme: string } {
    const saved = process.env.EXPO_PUBLIC_APP_ENV;
    if (appEnv === undefined) delete process.env.EXPO_PUBLIC_APP_ENV; else process.env.EXPO_PUBLIC_APP_ENV = appEnv;
    try {
        const make = require(join(APP, 'app.config.js')) as (ctx: { config: unknown }) => { ios: { bundleIdentifier: string }; scheme: string };
        return make({ config: JSON.parse(JSON.stringify(appJson.expo)) });
    } finally {
        if (saved === undefined) delete process.env.EXPO_PUBLIC_APP_ENV; else process.env.EXPO_PUBLIC_APP_ENV = saved;
    }
}
const SUFFIX: Record<AppProfile, string> = { code: '.code', dev: '.dev', prod: '' };

describe('the profile (configEnv.ts) is app.config.js\'s variant', () => {
    it('production / prod, development / dev; everything else, unset included, coding', () => {
        const cases: [string | undefined, AppProfile][] = [
            ['production', 'prod'], ['prod', 'prod'], ['development', 'dev'], ['dev', 'dev'], ['coding', 'code'], ['code', 'code'],
            [undefined, 'code'], ['', 'code'], ['staging', 'code'], ['Production', 'code'], ['test', 'code'],
        ];
        for (const [appEnv, profile] of cases) assert.equal(profileOf(appEnv), profile, String(appEnv));
    });

    it('the same names give the same variant in app.config.js (its bundle id\'s suffix)', () => {
        for (const appEnv of [undefined, 'coding', 'code', 'development', 'dev', 'production', 'prod', 'staging']) {
            assert.equal(appConfigFor(appEnv).ios.bundleIdentifier, `com.staronaut.naterenu${SUFFIX[profileOf(appEnv)]}`, String(appEnv));
        }
    });

    // configEnv.ts cannot load under Node (configEnv.code.ts loads expo-constants and react-native), so its pick is read as
    // text. It writes profileOf's names out as literal comparisons, never a call: an export folds them (Expo inlines
    // EXPO_PUBLIC_APP_ENV) and a bundle keeps only its own config -- scripts/postWebExport.js refuses a web bundle with
    // another's hosts, which every bundle had while configEnv.ts called profileOf (2026-12-18, ORDERTODO §37 item 3).
    const namesIn = (src: string, re: RegExp): Record<string, string[]> => {
        const out: Record<string, string[]> = {};
        for (const m of src.matchAll(re)) out[m[2].toLowerCase()] = [...m[1].matchAll(/appEnv === '([^']+)'/g)].map((n) => n[1]);
        return out;
    };

    it('configEnv.ts compares EXPO_PUBLIC_APP_ENV to profileOf\'s own names, word for word: never NODE_ENV', () => {
        const src = readFileSync(join(ENV_DIR, 'configEnv.ts'), 'utf8').replace(/\/\/.*$/gm, '');
        const rule = readFileSync(join(ENV_DIR, 'localApi.ts'), 'utf8').replace(/\/\/.*$/gm, '');
        assert.match(src, /const appEnv = process\.env\.EXPO_PUBLIC_APP_ENV;/);
        const picks = namesIn(src, /if \(((?:appEnv === '[^']+'(?: \|\| )?)+)\) \{\s*console\.log\([^)]*\);\s*resolved = configEnv(Prod|Dev);/g);
        const names = namesIn(rule, /if \(((?:appEnv === '[^']+'(?: \|\| )?)+)\) return '(prod|dev)';/g);
        assert.deepEqual(names, { prod: ['production', 'prod'], dev: ['development', 'dev'] }, 'profileOf as the first test has it');
        assert.deepEqual(picks, names, 'configEnv.ts: the same names, in the same order, for the same config');
        assert.match(src, /\} else \{\s*console\.log\([^;]*\);\s*resolved = configEnvCode;\s*\}/, 'anything else is the code config');
        assert.ok(!/profileOf|localApi/.test(src), 'no call: a call is not folded, and every bundle carried all three configs');
        assert.ok(!/process\.env\.(NODE_ENV|APP_ENV)\b/.test(src), 'NODE_ENV and the bare APP_ENV are not read');
        assert.equal((src.match(/process\.env\./g) ?? []).length, 2, 'EXPO_PUBLIC_APP_ENV read once for the pick, once for the log line');
    });
});

describe('dev and prod: their own https hosts, on a phone and in a browser', () => {
    it('the API, the app\'s web build, the site and the clubs\' console are hosts.ts\' (PLAN §1.5; klub since task 75)', () => {
        for (const [cfg, hosts, name] of [[configEnvDev, HOSTS_DEV, 'dev'], [configEnvProd, HOSTS_PROD, 'prod']] as const) {
            assert.equal(cfg.api.baseUrl, `https://${hosts.api}`, `${name} api`);
            assert.equal(cfg.web.appUrl, `https://${hosts.app}`, `${name} app`);
            assert.equal(cfg.web.siteUrl, `https://${hosts.web}`, `${name} site`);
            assert.equal(cfg.web.srvUrl, `https://${hosts.klub}`, `${name} console: the clubs' build, never our admin's`);
            assert.notEqual(cfg.web.srvUrl, `https://${hosts.admin}`, `${name} console`);
        }
        assert.notEqual(configEnvDev.api.baseUrl, configEnvProd.api.baseUrl, 'prod never talks to dev');
    });

    it('their files read no platform and no variable: one address wherever the build runs (the web build too)', () => {
        for (const f of ['configEnv.dev.ts', 'configEnv.prod.ts']) {
            const src = readFileSync(join(ENV_DIR, f), 'utf8');
            assert.deepEqual([...src.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]), ['./configEnv.interface'], f);
            assert.ok(!/process\.env|window|Platform/.test(src), f);
        }
    });
});

describe('the code profile finds the Mac (localApiBaseUrl)', () => {
    const phone = { android: false };

    it('the ports are the local profile\'s (hosts.ts LOCAL): API 5190, site 5974, the clubs\' console 5975, the app\'s web build 8095', () => {
        assert.equal(String(API_PORT), portOf(LOCAL.api));
        assert.equal(String(SITE_PORT), portOf(LOCAL.web));
        assert.equal(String(KLUB_PORT), portOf(LOCAL.klub));
        assert.equal(String(APP_WEB_PORT), portOf(LOCAL.app));
    });

    it('EXPO_PUBLIC_API_URL wins over everything; empty is no override', () => {
        assert.equal(localApiBaseUrl({ ...phone, override: 'http://10.0.0.9:5199', metroHostUri: '192.168.18.11:8095' }), 'http://10.0.0.9:5199');
        assert.equal(localApiBaseUrl({ ...phone, override: '', metroHostUri: '192.168.18.11:8095' }), 'http://192.168.18.11:5190');
    });

    it('on the web: the page\'s own host and scheme, the API\'s port (a laptop on the LAN reaches the Mac it loaded from)', () => {
        assert.equal(localApiBaseUrl({ ...phone, page: { protocol: 'http:', hostname: 'localhost' } }), 'http://localhost:5190');
        assert.equal(localApiBaseUrl({ ...phone, page: { protocol: 'http:', hostname: '192.168.18.11' }, devApiHost: '10.1.1.1' }), 'http://192.168.18.11:5190');
        assert.equal(localApiBaseUrl({ ...phone, page: { protocol: 'https:', hostname: 'mac.local' } }), 'https://mac.local:5190');
    });

    it('on a phone: Metro\'s host (hostUri, else the bundle\'s URL), then the LAN IP, then localhost', () => {
        assert.equal(localApiBaseUrl({ ...phone, metroHostUri: '192.168.18.11:8095' }), 'http://192.168.18.11:5190');
        assert.equal(localApiBaseUrl({ ...phone, scriptURL: 'http://192.168.18.12:8095/index.bundle?platform=ios&dev=true' }), 'http://192.168.18.12:5190');
        assert.equal(localApiBaseUrl({ ...phone, metroHostUri: '192.168.18.11:8095', scriptURL: 'http://10.0.0.1:8095/x' }), 'http://192.168.18.11:5190');
        assert.equal(localApiBaseUrl({ ...phone, devApiHost: '192.168.18.40' }), 'http://192.168.18.40:5190');
        assert.equal(localApiBaseUrl(phone), 'http://localhost:5190', 'the iOS simulator');
        assert.equal(localApiBaseUrl({ ...phone, metroHostUri: 'localhost:8095', devApiHost: '192.168.18.40' }), 'http://localhost:5190', 'iOS: loopback is the Mac');
    });

    it('Android over `adb reverse`: a loopback Metro host is skipped (only Metro\'s port is forwarded)', () => {
        const android = { android: true, devApiHost: '192.168.18.40' };
        assert.equal(localApiBaseUrl({ ...android, metroHostUri: 'localhost:8095' }), 'http://192.168.18.40:5190');
        assert.equal(localApiBaseUrl({ ...android, metroHostUri: '127.0.0.1:8095' }), 'http://192.168.18.40:5190');
        assert.equal(localApiBaseUrl({ android: true, metroHostUri: 'localhost:8095' }), 'http://localhost:5190');
        assert.equal(localApiBaseUrl({ ...android, metroHostUri: '192.168.18.11:8095' }), 'http://192.168.18.11:5190', 'Wi-Fi: Metro\'s host');
    });

    it('the site, the console and the app\'s web build: the same machine as the API', () => {
        assert.equal(localUrl('http://192.168.18.11:5190', SITE_PORT), 'http://192.168.18.11:5974');
        assert.equal(localUrl('http://localhost:5190', APP_WEB_PORT), 'http://localhost:8095');
        assert.equal(localUrl('https://mac.local:5190', KLUB_PORT), 'http://mac.local:5975');
        assert.equal(hostOf('http://192.168.18.11:8095/index.bundle?x'), '192.168.18.11');
        assert.equal(hostOf('192.168.18.11:8095'), '192.168.18.11');
        assert.equal(hostOf(''), null);
        assert.equal(hostOf(null), null);
    });

    it('configEnv.code.ts reads the platform and passes it in: on the web nothing native is read', () => {
        const src = readFileSync(join(ENV_DIR, 'configEnv.code.ts'), 'utf8');
        assert.match(src, /override: process\.env\.EXPO_PUBLIC_API_URL,/, 'the literal Expo inlines');
        assert.match(src, /page: browser \? window\.location : null,/);
        assert.match(src, /metroHostUri: browser \? null : Constants\.expoConfig\?\.hostUri,/);
        assert.match(src, /android: Platform\.OS === 'android',/);
        for (const k of ['siteUrl: localUrl(API_BASE_URL, SITE_PORT)', 'appUrl: localUrl(API_BASE_URL, APP_WEB_PORT)', 'srvUrl: localUrl(API_BASE_URL, KLUB_PORT)']) assert.ok(src.includes(k), k);
    });
});
