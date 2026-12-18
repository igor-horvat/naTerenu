import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import * as path from 'path';

import { APP_IDS } from './hosts';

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
