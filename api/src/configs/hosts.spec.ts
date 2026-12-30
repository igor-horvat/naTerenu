import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import * as path from 'path';

import { APP_IDS, HOSTS_DEV, HOSTS_PROD, LOCAL } from './hosts';
import { configEnvCode } from './configEnv.code';
import { configEnvDev } from './configEnv.dev';
import { configEnvProd } from './configEnv.prod';
import { configEnvCode as configEnvExample } from './configEnv.example';

/**
 * THE BUNDLE ID IS WRITTEN IN FIVE PLACES (task 34; PLAN §1.2, §8 decision 13): the app's
 * app.config.js (`baseId`, + `.dev` / `.code`), its appLinks.js (the universal links' ids), its
 * getTheApp.ts (the Play link), the site's vite.config.ts (the .well-known files for /invite/*)
 * and APP_IDS here. A bundle id never changes after the first store build, so a copy left behind
 * would point a universal link or a store link at an app that does not exist. Read as text: the
 * files are the app's and the site's, not the API's.
 */
const REPO = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string): string => readFileSync(path.join(REPO, rel), 'utf-8');

describe('the bundle id (task 34)', () => {
    it('is com.staronaut.naterenu with .dev and .code', () => {
        expect(APP_IDS).toEqual({
            prod: 'com.staronaut.naterenu',
            dev: 'com.staronaut.naterenu.dev',
            code: 'com.staronaut.naterenu.code',
        });
    });

    it("is the app's app.config.js baseId, with the same suffixes", () => {
        const src = read('app/src/naTerenuApp/app.config.js');
        expect(src.match(/const baseId = '([^']+)';/)?.[1]).toBe(APP_IDS.prod);
        expect(src).toMatch(/development:\s*\{\s*suffix: '\.dev'/);
        expect(src).toMatch(/coding:\s*\{\s*suffix: '\.code'/);
        expect(src).toMatch(/production:\s*\{\s*suffix: ''/);
    });

    it("is the app's appLinks.js per variant", () => {
        const ids = [...read('app/src/naTerenuApp/appLinks.js').matchAll(/bundleId: '([^']+)'/g)].map((m) => m[1]);
        expect(ids).toEqual([APP_IDS.dev, APP_IDS.prod]);
    });

    it("is the Play link's package and the site's .well-known files'", () => {
        expect(read('app/src/naTerenuApp/utils/getTheApp.ts')).toContain(`details?id=${APP_IDS.prod}'`);
        expect(read('app/src/naTerenuWeb/vite.config.ts')).toContain(`const bundleId = \`${APP_IDS.prod}\${suffix}\`;`);
    });

    it('the old id is gone from all five', () => {
        for (const rel of [
            'app/src/naTerenuApp/app.config.js',
            'app/src/naTerenuApp/appLinks.js',
            'app/src/naTerenuApp/utils/getTheApp.ts',
            'app/src/naTerenuWeb/vite.config.ts',
            'api/src/configs/hosts.ts',
        ]) {
            // app.config.js names it once in its history line ("was hr.naterenu.app until task 34").
            const code = read(rel).split('\n').filter((l) => !/until task 34/.test(l)).join('\n');
            expect({ rel, old: code.includes('hr.naterenu.app') }).toEqual({ rel, old: false });
        }
    });
});

/**
 * THE CLUBS' CONSOLE HAS ITS OWN HOST (task 75; PLAN §1.5): klub.naterenu.app / klub.dev.naterenu.app, locally 5975 (Vite) and
 * 4976 (preview) -- a second build of naTerenuSrv, admin staying ours. Its origins are in every profile's CORS, every mail to a
 * club's board links there (fixLinks.klubLink), and the console's own copies (its configEnv.{dev,prod,code}.ts and package.json)
 * name the same hosts and ports.
 */
describe("the clubs' console (task 75)", () => {
    it('is klub. beside admin. on prod and dev, 5975 / 4976 locally', () => {
        expect(HOSTS_PROD.klub).toBe('klub.naterenu.app');
        expect(HOSTS_DEV.klub).toBe('klub.dev.naterenu.app');
        expect(HOSTS_PROD.admin).toBe('admin.naterenu.app');
        expect(HOSTS_DEV.admin).toBe('admin.dev.naterenu.app');
        expect(LOCAL.klub).toBe('http://localhost:5975');
        expect(LOCAL.klubPreview).toBe('http://localhost:4976');
    });

    it('both consoles are origins of every profile', () => {
        const origins = (list: (string | RegExp)[]) => list.filter((o): o is string => typeof o === 'string');
        expect(origins(configEnvDev.cors.accConAllowOrigin)).toEqual(expect.arrayContaining([`https://${HOSTS_DEV.admin}`, `https://${HOSTS_DEV.klub}`]));
        expect(origins(configEnvProd.cors.accConAllowOrigin)).toEqual(expect.arrayContaining([`https://${HOSTS_PROD.admin}`, `https://${HOSTS_PROD.klub}`]));
        expect(origins(configEnvCode.cors.accConAllowOrigin)).toEqual(expect.arrayContaining([LOCAL.srv, LOCAL.srvPreview, LOCAL.klub, LOCAL.klubPreview]));
        // A phone on the Wi-Fi reaches klub's ports too (the code profile's LAN patterns).
        const lan = configEnvCode.cors.accConAllowOrigin.filter((o): o is RegExp => o instanceof RegExp);
        for (const port of ['5975', '4976']) {
            expect(lan.some((r) => r.test(`http://192.168.1.20:${port}`))).toBe(true);
            expect(lan.some((r) => r.test(`http://10.0.0.7:${port}`))).toBe(true);
        }
    });

    it("a board's mail links to klub, never to admin", () => {
        expect(configEnvProd.fixLinks.klubLink).toBe(`https://${HOSTS_PROD.klub}`);
        expect(configEnvDev.fixLinks.klubLink).toBe(`https://${HOSTS_DEV.klub}`);
        expect(configEnvCode.fixLinks.klubLink).toBe(LOCAL.klub);
        expect(configEnvExample.fixLinks.klubLink).toBe(LOCAL.klub);
        for (const p of [configEnvProd, configEnvDev, configEnvCode, configEnvExample]) {
            // No trailing slash: background.step.ts and the approved request's button add the path.
            expect(p.fixLinks.klubLink.endsWith('/')).toBe(false);
            expect(JSON.stringify(p.fixLinks)).not.toContain('admin.');
        }
        expect(read('api/src/modules/core/background/background.step.ts')).toContain("?.klubLink ?? ''");
        expect(read('api/src/modules/core/clubs/clubsNotify.service.ts')).toContain("klubUrl: this.config.get<IEnvConfigFixLinks>('fixLinks')!.klubLink");
    });

    it("the console's builds name the same hosts and ports", () => {
        const srv = 'app/src/naTerenuSrv';
        for (const [file, H] of [['prod', HOSTS_PROD], ['dev', HOSTS_DEV]] as const) {
            const consoles = read(`${srv}/src/environment/configEnv.${file}.ts`).match(/consoles: \{([^}]*)\}/)?.[1] ?? '';
            expect(consoles).toContain(`staff: 'https://${H.admin}',`);
            expect(consoles).toContain(`klub: 'https://${H.klub}',`);
        }
        const port = (url: string) => url.split(':').pop();
        expect(read(`${srv}/src/environment/configEnv.code.ts`)).toContain(
            `staff: { vite: ${port(LOCAL.srv)}, preview: ${port(LOCAL.srvPreview)} }, klub: { vite: ${port(LOCAL.klub)}, preview: ${port(LOCAL.klubPreview)} }`);
        const scripts = (JSON.parse(read(`${srv}/package.json`)) as { scripts: Record<string, string> }).scripts;
        expect(scripts['dev:klub']).toContain(`VITE_CONSOLE=klub`);
        expect(scripts['dev:klub']).toContain(`--port ${port(LOCAL.klub)}`);
        expect(scripts['preview:klub']).toBe(`vite preview --outDir dist-klub --port ${port(LOCAL.klubPreview)}`);
        for (const env of ['code', 'dev', 'prod']) expect(scripts[`build:klub:${env}`]).toMatch(/VITE_CONSOLE=klub .*vite build --outDir dist-klub$/);
        // Our build's scripts stay as they were: no VITE_CONSOLE (unset = staff), dist/, 5973 / 4973 from vite.config.ts.
        for (const name of ['dev', 'build:code', 'build:dev', 'build:prod', 'preview']) expect(scripts[name]).not.toContain('VITE_CONSOLE');
        const vite = read(`${srv}/vite.config.ts`);
        expect(vite).toContain(`port: ${port(LOCAL.srv)},`);
        expect(vite).toContain(`port: ${port(LOCAL.srvPreview)},`);
    });
});
