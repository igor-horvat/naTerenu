/**
 * What's new (task 37; library/utils/changelogView.ts, weAndMe's after tempoLab's changelogView.test.ts): a version and
 * each of its over-the-air updates are separate entries of assets/changelog.json -- the label in the app's words (HR and
 * EN: "v0.1.0, ažuriranje 2"), a key per entry, "Ova verzija" only on the first entry with the app's version, the lines
 * in the reader's language. The files themselves are held to that shape by naTerenuApp/__tests__/changelog.test.ts.
 * Then the app's NOVOSTI reads through it (screens/AboutScreen/WhatsNewScreen, as text; task 39 moved it out of Postavke).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import i18next from 'i18next';

import EN from '../../../assets/i18n/app/EN.json';
import HR from '../../../assets/i18n/app/HR.json';
import {
    APP_UPDATE_KEY, appChangesIn, currentRelease, releaseKey, releaseLabel, type AppChanges, type Release,
} from '../changelogView';

// As the app's i18n/i18n.ts: no escaping, v4 JSON; the app's namespace.
const i18n = i18next.createInstance();
i18n.init({
    lng: 'en', fallbackLng: false, ns: ['app'], defaultNS: 'app',
    resources: { en: { app: EN }, hr: { app: HR } },
    interpolation: { escapeValue: false }, compatibilityJSON: 'v4', initAsync: false,
});
const tOf = (lng: string) => {
    const t = i18n.getFixedT(lng, 'app');
    return (key: string, vars?: Record<string, unknown>) => String(t(key, vars));
};
const tEn = tOf('en');
const tHr = tOf('hr');

const lines = (x: string): AppChanges => ({ hr: [`hr ${x}`], en: [`en ${x}`] });
const list: Release<AppChanges>[] = [
    { version: '0.1.0', update: 2, date: '2026-12-03', changes: lines('c') },
    { version: '0.1.0', update: 1, date: '2026-12-02', changes: lines('b') },
    { version: '0.1.0', date: '2026-12-01', changes: lines('a') },
    { version: '0.0.1', date: '2026-11-11', changes: lines('x') },
];

describe('What\'s new: a version and its updates, each its own entry', () => {
    it('the label: "0.1.0 update 2" (hr "0.1.0, ažuriranje 2"), the version alone without an update', () => {
        assert.equal(releaseLabel(tEn, list[0]), '0.1.0 update 2');
        assert.equal(releaseLabel(tHr, list[0]), '0.1.0, ažuriranje 2');
        assert.equal(releaseLabel(tHr, list[1]), '0.1.0, ažuriranje 1');
        assert.equal(releaseLabel(tEn, list[2]), '0.1.0');
        assert.equal(releaseLabel(tHr, list[3]), '0.0.1');
    });

    it('both languages: the key is there, with the version and the number in it', () => {
        for (const t of [tEn, tHr]) {
            const label = releaseLabel(t, { version: '0.1.0', update: 7 });
            assert.ok(label.includes('0.1.0') && label.includes('7'), label);
            assert.ok(!label.includes('{{') && label !== APP_UPDATE_KEY, `${APP_UPDATE_KEY} missing or not filled in ("${label}")`);
        }
    });

    it('a key per entry; the current one is the first with the app\'s version (the newest update)', () => {
        assert.deepEqual(list.map(releaseKey), ['0.1.0-2', '0.1.0-1', '0.1.0-0', '0.0.1-0']);
        assert.equal(currentRelease(list, '0.1.0'), 0);
        assert.equal(currentRelease(list, '0.0.1'), 3);
        assert.equal(currentRelease(list, '0.2.0'), -1);
        assert.equal(currentRelease(list, undefined), -1);
        assert.equal(currentRelease(list, null), -1);
        assert.equal(currentRelease(list, ''), -1);
    });

    it('the lines in the reader\'s language: hr in Croatian, English for any other', () => {
        assert.deepEqual(appChangesIn(list[0].changes, 'hr'), ['hr c']);
        assert.deepEqual(appChangesIn(list[0].changes, 'en'), ['en c']);
        assert.deepEqual(appChangesIn(list[0].changes, 'de'), ['en c']);
        assert.deepEqual(appChangesIn(list[0].changes, undefined), ['en c']);
    });
});

describe('the app\'s NOVOSTI reads through it (screens/AboutScreen/WhatsNewScreen, as text; Postavke\' sheet until task 39)', () => {
    const screen = readFileSync(join(__dirname, '..', '..', '..', 'naTerenuApp', 'screens', 'AboutScreen', 'WhatsNewScreen.tsx'), 'utf8');

    it('the title, the key, "Ova verzija" and the lines come from changelogView', () => {
        assert.match(screen, /from '@library\/utils\/changelogView';/);
        assert.match(screen, /const currentChangelog = currentRelease\(changelogEntries, settings\.appVersion\);/);
        assert.match(screen, /key=\{releaseKey\(entry\)\}/);
        assert.match(screen, /v\{releaseLabel\(t, entry\)\}/);
        assert.match(screen, /const isCurrent = idx === currentChangelog;/);
        assert.match(screen, /appChangesIn\(entry\.changes, i18n\.language\)/);
    });
});
