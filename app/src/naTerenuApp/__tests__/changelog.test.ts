/**
 * What's new (task 35, as weAndMe's __tests__/changelog.test.ts; task 37 its keys and the update order): the app's
 * assets/changelog.json (Postavke › O aplikaciji › Verzija › NOVOSTI) and the console's naTerenuSrv/assets/changelog.json
 * (no screen shows it yet) -- the files `/changes` fills (ORDERTODO.md §2). The top entry is APPVERSION.txt's version, "version" is X.Y.Z
 * exactly (an update is { "version": "0.0.1", "update": 1 }, never "0.0.1 · update 1"), each version and each "update N"
 * of it is its own entry with its own key (library/utils/changelogView.ts `releaseKey`), an update sits right above the one
 * before it (update 1 right above its version), newest first, a real day each, and every entry says something: the app's
 * in both of its languages. And the version the version gate asks about (app.json, GET /check/version) is
 * APPVERSION.txt's, as `node bin/syncVersion.js` copies it everywhere.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { releaseKey } from '../../library/utils/changelogView';
import { compareVersions } from '../utils/versionGate';

const REPO = join(__dirname, '..', '..', '..', '..');
const read = (rel: string) => readFileSync(join(REPO, rel), 'utf8');
const APPVERSION = read('APPVERSION.txt').trim();

interface Entry { version: string; update?: number; date?: string; changes: unknown }
const entries = (rel: string): Entry[] => JSON.parse(read(rel)) as Entry[];

const APP = entries('app/src/naTerenuApp/assets/changelog.json');
const SRV = entries('app/src/naTerenuSrv/assets/changelog.json');
const BOTH: [string, Entry[]][] = [['the app', APP], ['the console', SRV]];

const realDay = (s: unknown): boolean => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(`${s}T12:00:00Z`);
    return d.toISOString().slice(0, 10) === s;
};
const label = (e: Entry) => (e.update ? `${e.version} update ${e.update}` : e.version);
const lines = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every((l) => typeof l === 'string' && l.trim() !== '');

describe('APPVERSION.txt is the one version', () => {
    it('a version as the API stores one', () => {
        assert.match(APPVERSION, /^\d+(\.\d+){0,3}$/);
    });

    it('app.json (what the version gate asks about) and every package syncVersion.js writes say it', () => {
        assert.equal((JSON.parse(read('app/src/naTerenuApp/app.json')) as { expo: { version: string } }).expo.version, APPVERSION, 'app.json');
        for (const rel of ['api/package.json', 'app/src/naTerenuApp/package.json', 'app/src/naTerenuSrv/package.json', 'app/src/naTerenuWeb/package.json']) {
            assert.equal((JSON.parse(read(rel)) as { version: string }).version, APPVERSION, rel);
        }
    });
});

for (const [who, list] of BOTH) {
    describe(`${who}'s changelog.json`, () => {
        it('the top entry is APPVERSION.txt\'s version', () => {
            assert.ok(list.length > 0, 'not empty');
            assert.equal(list[0].version, APPVERSION);
        });

        it('each version, and each update of it, appears once: a key per entry', () => {
            const seen = list.map(releaseKey);
            assert.deepEqual(seen, [...new Set(seen)]);
        });

        it('"version" is X.Y.Z exactly, also for an update (its number is "update")', () => {
            for (const e of list) assert.match(e.version, /^\d+\.\d+\.\d+$/, `${label(e)}: an update is { "version": "0.0.1", "update": 1 }, not "0.0.1 · update 1"`);
        });

        it('an update sits right above the one before it, update 1 right above its version', () => {
            for (let i = 0; i < list.length; i++) {
                const [e, next] = [list[i], list[i + 1]];
                if (e.update === undefined) continue;
                assert.ok(next?.version === e.version && (next.update ?? 0) === e.update - 1,
                    `${label(e)} must be followed by ${e.update === 1 ? e.version : `${e.version} update ${e.update - 1}`}, not ${next ? label(next) : 'nothing'}`);
            }
        });

        it('newest first: a higher version above, an update above its version\'s entry (and a higher update above a lower)', () => {
            for (let i = 1; i < list.length; i++) {
                const [a, b] = [list[i - 1], list[i]];
                const byVersion = compareVersions(a.version, b.version);
                assert.ok(byVersion > 0 || (byVersion === 0 && (a.update ?? 0) > (b.update ?? 0)), `${label(a)} above ${label(b)}`);
            }
        });

        it('a real day each, never later than the entry above it', () => {
            for (const e of list) assert.ok(realDay(e.date), `${label(e)}: ${String(e.date)}`);
            for (let i = 1; i < list.length; i++) assert.ok(String(list[i - 1].date) >= String(list[i].date), `${label(list[i - 1])} dated after ${label(list[i])}`);
        });

        it('an update is a whole number from 1', () => {
            for (const e of list) if (e.update !== undefined) assert.ok(Number.isInteger(e.update) && e.update >= 1, label(e));
        });
    });
}

describe('what each entry says', () => {
    it('the app: Croatian and English, the same entry in both (NOVOSTI: screens/AboutScreen/WhatsNewScreen)', () => {
        for (const e of APP) {
            const c = e.changes as Record<string, unknown>;
            assert.deepEqual(Object.keys(c).sort(), ['en', 'hr'], label(e));
            assert.ok(lines(c.hr) && lines(c.en), `${label(e)}: lines in both`);
            assert.equal((c.hr as string[]).length, (c.en as string[]).length, `${label(e)}: as many lines in each`);
        }
    });

    it('the console: one list of lines', () => {
        for (const e of SRV) assert.ok(lines(e.changes), label(e));
    });
});
