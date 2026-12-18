/**
 * The links the app opens (task 35; utils/appLinks.ts parseAppLink over navigation/webRoutes.ts, used by
 * hooks/useAppLinks.ts; PLAN §1.5): a club's sign-up form /k/<slug>/upis (and /k/<slug>), a claim code /p/<code> --
 * PRINTED ON THE CLUBS' LETTERS --, and an invitation /invite/<token> through the app's own scheme. Only this
 * environment's app host (https), or in the code profile any host on the app's web port; only the prefixes the app
 * claims (appLinks.js: the universal links / App Links). And the other sides agree: the hosts are hosts.ts', the
 * universal-link prefixes are what the parser takes, the schemes are app.config.js' and the site's "Otvori aplikaciju",
 * the API's letters and the site's club page build links the app takes. The web build reads the same paths.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { HOSTS_DEV, HOSTS_PROD } from '../../../../../api/src/configs/hosts';
import { configEnvDev } from '../../environment/configEnv.dev';
import { configEnvProd } from '../../environment/configEnv.prod';
import { localUrl, APP_WEB_PORT } from '../../environment/localApi';
import { parsePath, screenForPath } from '../../navigation/webRoutes';
import { parseAppLink } from '../appLinks';

const APP = join(__dirname, '..', '..');
const REPO = join(APP, '..', '..', '..');
const read = (rel: string) => readFileSync(join(REPO, rel), 'utf8');

const CODE = localUrl('http://192.168.18.11:5190', APP_WEB_PORT); // the code profile on the Mac's LAN address
const DEV = configEnvDev.web.appUrl;
const PROD = configEnvProd.web.appUrl;
const TOKEN = '3f2b8c1e-9a4d-4c7e-b1f0-2d6e8a9c0b13';
const signup = (slug: string) => ({ kind: 'screen', screen: { screen: 'signup', slug } });
const claim = (code: string) => ({ kind: 'screen', screen: { screen: 'claim', code } });

describe('a club\'s sign-up form: /k/<slug>/upis', () => {
    it('on this environment\'s app host, in every profile', () => {
        for (const app of [CODE, DEV, PROD]) {
            assert.deepEqual(parseAppLink(`${app}/k/nk-primjer/upis`, app), signup('nk-primjer'), app);
            assert.deepEqual(parseAppLink(`${app}/k/nk-primjer`, app), signup('nk-primjer'), `${app}: /k/<slug> alone opens the form too`);
        }
    });

    it('the slug as the API allows it (3-60, lower case, digits, single dashes); its case does not matter', () => {
        assert.deepEqual(parseAppLink(`${PROD}/k/NK-Primjer/upis`, PROD), signup('nk-primjer'));
        assert.deepEqual(parseAppLink(`${PROD}/k/hnk-1912/upis/`, PROD), signup('hnk-1912'), 'a trailing slash');
        assert.deepEqual(parseAppLink(`${PROD}/k/nk-primjer/upis?utm=letter#top`, PROD), signup('nk-primjer'), 'a query and a fragment');
        for (const bad of ['nk', 'nk--primjer', '-nk', 'nk_primjer', 'nk%20primjer', 'x'.repeat(61)]) {
            assert.equal(parseAppLink(`${PROD}/k/${bad}/upis`, PROD), null, bad);
        }
        assert.equal(parseAppLink(`${PROD}/k/nk-primjer/clanovi`, PROD), null, 'another page of the club');
    });
});

describe('a claim code: /p/<code> (printed on the clubs\' letters)', () => {
    it('as printed (XXXXX-XXXXX) and as typed (no dash, lower case): kept as given, the form normalises it', () => {
        assert.deepEqual(parseAppLink(`${PROD}/p/K7M2P-XQ4RT`, PROD), claim('K7M2P-XQ4RT'));
        assert.deepEqual(parseAppLink(`${DEV}/p/k7m2pxq4rt`, DEV), claim('k7m2pxq4rt'));
        assert.deepEqual(parseAppLink(`${CODE}/p/K7M2P-XQ4RT`, CODE), claim('K7M2P-XQ4RT'));
    });

    it('only the letters\' alphabet (no 0 O 1 I L), ten symbols', () => {
        for (const bad of ['K7M2P-XQ4R', 'K7M2P-XQ4RTT', 'K0M2P-XQ4RT', 'KOM2P-XQ4RT', 'K1M2P-XQ4RT', 'KIM2P-XQ4RT', 'KLM2P-XQ4RT', 'K7M2P--XQ4RT', 'K7M2P_XQ4RT']) {
            assert.equal(parseAppLink(`${PROD}/p/${bad}`, PROD), null, bad);
        }
    });

    it('the API prints its letters\' QR as the app host + /p/ (api/src/configs/configEnv.*.ts claimLink)', () => {
        assert.match(read('api/src/configs/configEnv.prod.ts'), /claimLink: `https:\/\/\$\{H\.app\}\/p\/`,/);
        assert.match(read('api/src/configs/configEnv.dev.ts'), /claimLink: `https:\/\/\$\{H\.app\}\/p\/`,/);
        assert.match(read('api/src/configs/configEnv.code.ts'), /claimLink: `\$\{LOCAL\.app\}\/p\/`,/);
        assert.deepEqual(parseAppLink(`https://${HOSTS_PROD.app}/p/K7M2P-XQ4RT`, PROD), claim('K7M2P-XQ4RT'));
    });
});

describe('an invitation: <scheme>://invite/<token>', () => {
    it('each variant\'s scheme, the token as a UUID (kept in lower case)', () => {
        for (const scheme of ['naterenu', 'naterenudev', 'naterenucode']) {
            assert.deepEqual(parseAppLink(`${scheme}://invite/${TOKEN}`, PROD), { kind: 'invite', token: TOKEN }, scheme);
        }
        assert.deepEqual(parseAppLink(`naterenu://invite/${TOKEN.toUpperCase()}`, PROD), { kind: 'invite', token: TOKEN });
        assert.deepEqual(parseAppLink(`NATERENU://Invite/${TOKEN}`, PROD), { kind: 'invite', token: TOKEN }, 'the scheme and the word in any case');
        for (const bad of ['', 'abc', TOKEN.slice(0, 35), `${TOKEN}0`]) assert.equal(parseAppLink(`naterenu://invite/${bad}`, PROD), null, bad);
    });

    it('the https /invite page is the SITE\'s, not the app\'s: never taken from a link', () => {
        assert.equal(parseAppLink(`https://${HOSTS_PROD.web}/invite/${TOKEN}`, PROD), null);
        assert.equal(parseAppLink(`${PROD}/invite/${TOKEN}`, PROD), null);
    });

    it('the scheme opens the form and the claim too (naterenu://k/…, naterenu://p/…)', () => {
        assert.deepEqual(parseAppLink('naterenudev://k/nk-primjer/upis', DEV), signup('nk-primjer'));
        assert.deepEqual(parseAppLink('naterenucode://p/K7M2P-XQ4RT', CODE), claim('K7M2P-XQ4RT'));
        assert.equal(parseAppLink('naterenu://klub/grupe/3', PROD), null);
        assert.equal(parseAppLink('weandme://invite/' + TOKEN, PROD), null, 'another app\'s scheme');
    });
});

describe('whose host', () => {
    it('dev and prod: exactly this environment\'s app host, https only', () => {
        assert.equal(parseAppLink(`${DEV}/k/nk-primjer/upis`, PROD), null, 'a dev link in the prod app');
        assert.equal(parseAppLink(`${PROD}/k/nk-primjer/upis`, DEV), null, 'a prod link in the dev app');
        assert.equal(parseAppLink(`http://${HOSTS_PROD.app}/k/nk-primjer/upis`, PROD), null, 'http');
        assert.equal(parseAppLink('https://evil.example/k/nk-primjer/upis', PROD), null);
        assert.equal(parseAppLink(`https://${HOSTS_PROD.web}/k/nk-primjer/upis`, PROD), null, 'the site\'s host');
        assert.deepEqual(parseAppLink(`https://APP.NATERENU.APP/p/K7M2P-XQ4RT`, PROD), claim('K7M2P-XQ4RT'), 'a host in capitals');
    });

    it('code: any host on the app\'s web port (the Mac\'s LAN address changes), no other port', () => {
        assert.deepEqual(parseAppLink('http://localhost:8095/k/nk-primjer/upis', CODE), signup('nk-primjer'));
        assert.deepEqual(parseAppLink('http://10.0.0.7:8095/p/K7M2P-XQ4RT', CODE), claim('K7M2P-XQ4RT'));
        assert.equal(parseAppLink('http://192.168.18.11:4975/p/K7M2P-XQ4RT', CODE), null);
    });

    it('only /k/ and /p/ are taken from a link; the rest of the app\'s addresses stay in the browser', () => {
        for (const path of ['/', '/klub', '/djeca/3', '/obavijest/5', '/prijava', '/raspored', '/klub/evidencija/7/2026-11-20']) {
            assert.equal(parseAppLink(`${PROD}${path}`, PROD), null, path);
        }
        for (const junk of [null, undefined, '', 'nk-primjer', '/k/nk-primjer/upis', 'mailto:info@naterenu.app', 'https://']) {
            assert.equal(parseAppLink(junk, PROD), null, String(junk));
        }
    });
});

describe('the other sides agree', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const appLinks = require(join(APP, 'appLinks.js')) as { pathPrefixes: string[]; variants: Record<string, { host: string; bundleId: string }> };

    it('appLinks.js claims /k/ and /p/ on hosts.ts\' app hosts, which are configEnv\'s', () => {
        assert.deepEqual(appLinks.pathPrefixes, ['/k/', '/p/']);
        assert.equal(appLinks.variants.development.host, HOSTS_DEV.app);
        assert.equal(appLinks.variants.production.host, HOSTS_PROD.app);
        assert.equal(new URL(DEV).host, HOSTS_DEV.app);
        assert.equal(new URL(PROD).host, HOSTS_PROD.app);
    });

    it('app.config.js gives each variant the scheme the site\'s "Otvori aplikaciju" opens', () => {
        const src = read('app/src/naTerenuApp/app.config.js');
        const schemeOf = (variant: string) => new RegExp(`\\b${variant}:\\s*\\{[^}]*scheme: '([a-z]+)'`).exec(src)?.[1];
        const site = (f: string) => /appScheme: '([a-z]+)'/.exec(read(`app/src/naTerenuWeb/src/environment/configEnv.${f}.ts`))?.[1];
        assert.equal(schemeOf('coding'), site('code'));
        assert.equal(schemeOf('development'), site('dev'));
        assert.equal(schemeOf('production'), site('prod'));
        for (const s of [schemeOf('coding'), schemeOf('development'), schemeOf('production')]) {
            assert.deepEqual(parseAppLink(`${String(s)}://invite/${TOKEN}`, PROD), { kind: 'invite', token: TOKEN }, String(s));
        }
    });

    it('the site\'s club page links its form as <app>/k/<slug>/upis (ClubPageScreen)', () => {
        assert.ok(read('app/src/naTerenuWeb/src/screens/club/ClubPageScreen.tsx').includes('appWebLink(`k/${club.Slug}/upis`)'));
    });

    it('the web build reads the same addresses (navigation/webRoutes.ts), the form and the claim over Početna', () => {
        assert.deepEqual(screenForPath('/k/nk-primjer/upis'), { screen: 'signup', slug: 'nk-primjer' });
        assert.deepEqual(parsePath('/p/K7M2P-XQ4RT'), { mode: 'moje', tab: 'home', stack: [{ screen: 'claim', code: 'K7M2P-XQ4RT' }] });
        assert.deepEqual(parsePath('/k/nk-primjer'), { mode: 'moje', tab: 'home', stack: [{ screen: 'signup', slug: 'nk-primjer' }] });
    });

    it('useAppLinks passes this build\'s app host', () => {
        assert.match(read('app/src/naTerenuApp/hooks/useAppLinks.ts'), /parseAppLink\(url, configEnv\(\)\.web\.appUrl\)/);
    });
});
