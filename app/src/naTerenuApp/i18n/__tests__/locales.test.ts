/**
 * The locales, from `npm test` (task 35; eventDrawMe's locales test, with the {{variables}} weAndMe's update strings are
 * held to): HR and EN have THE SAME KEYS and, key by key, THE SAME {{variables}} -- in every set the app loads (the
 * shared `translation`, `app`, `help`; i18n/i18n.ts), the console's (`srv` + the shared one; naTerenuSrv/src/i18n.ts), the
 * site's own (naTerenuWeb/src/locales) and the native permission texts (app.json › locales). No text is empty. Then
 * app/bin/CheckI18nKeys.sh --all: the same sets again plus the code scan (every key the app, the console and the site name
 * exists in both languages). A missing key, or a {{name}} lost in one language, fails here.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { promisify } from 'node:util';

const run = promisify(execFile);
const SRC = join(__dirname, '..', '..', '..');
const BIN = join(SRC, '..', 'bin');

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
/** 'a.b.c' -> the value; an array's items are 'a.b.0', 'a.b.1' (help's steps, the site's points). */
function flatten(v: Json, prefix = '', out: Record<string, Json> = {}): Record<string, Json> {
    if (v !== null && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}.${k}` : k, out);
        if (Array.isArray(v) && v.length === 0) out[prefix] = v;
    } else {
        out[prefix] = v;
    }
    return out;
}
const load = (rel: string) => flatten(JSON.parse(readFileSync(join(SRC, rel), 'utf8')) as Json);
/** The {{name}} placeholders of a text, sorted, once each ({{n, number}} counts as n). */
const varsOf = (s: Json): string[] => (typeof s === 'string' ? [...new Set([...s.matchAll(/\{\{\s*([^}\s,]+)/g)].map((m) => m[1]))].sort() : []);

const SETS: { name: string; hr: string; en: string }[] = [
    { name: 'shared (translation: the library, errorcode; the app and the console)', hr: 'assets/i18n/HR.json', en: 'assets/i18n/EN.json' },
    { name: 'app (the app\'s screens, both modes)', hr: 'assets/i18n/app/HR.json', en: 'assets/i18n/app/EN.json' },
    { name: 'help (the app\'s How to)', hr: 'assets/i18n/help/HR.json', en: 'assets/i18n/help/EN.json' },
    { name: 'srv (the console\'s screens)', hr: 'assets/i18n/srv/HR.json', en: 'assets/i18n/srv/EN.json' },
    { name: 'the site\'s own', hr: 'naTerenuWeb/src/locales/hr.json', en: 'naTerenuWeb/src/locales/en.json' },
    { name: 'the native permission texts (app.json › locales)', hr: 'naTerenuApp/locales/hr.json', en: 'naTerenuApp/locales/en.json' },
];

describe('HR and EN, set by set', () => {
    for (const set of SETS) {
        describe(set.name, () => {
            const hr = load(set.hr);
            const en = load(set.en);

            it('the same keys', () => {
                const onlyHr = Object.keys(hr).filter((k) => !(k in en));
                const onlyEn = Object.keys(en).filter((k) => !(k in hr));
                assert.deepEqual({ onlyHr, onlyEn }, { onlyHr: [], onlyEn: [] });
                assert.ok(Object.keys(hr).length > 0, 'not empty');
            });

            it('the same {{variables}} in each text', () => {
                const differ = Object.keys(hr).filter((k) => k in en && varsOf(hr[k]).join(',') !== varsOf(en[k]).join(','))
                    .map((k) => `${k}: HR {{${varsOf(hr[k]).join('}} {{')}}} EN {{${varsOf(en[k]).join('}} {{')}}}`);
                assert.deepEqual(differ, []);
            });

            it('every text is a non-empty string', () => {
                const bad = [...Object.entries(hr).map(([k, v]) => [`HR ${k}`, v] as const), ...Object.entries(en).map(([k, v]) => [`EN ${k}`, v] as const)]
                    .filter(([, v]) => typeof v !== 'string' || v.trim() === '').map(([k]) => k);
                assert.deepEqual(bad, []);
            });
        });
    }

    it('the app and the console load exactly these files (i18n/i18n.ts, naTerenuSrv/src/i18n.ts)', () => {
        const app = readFileSync(join(SRC, 'naTerenuApp', 'i18n', 'i18n.ts'), 'utf8');
        for (const f of ['i18n/HR.json', 'i18n/EN.json', 'i18n/app/HR.json', 'i18n/app/EN.json', 'i18n/help/HR.json', 'i18n/help/EN.json']) assert.ok(app.includes(`assets/${f}'`), `app: ${f}`);
        const srv = readFileSync(join(SRC, 'naTerenuSrv', 'src', 'i18n.ts'), 'utf8');
        for (const f of ['i18n/HR.json', 'i18n/EN.json', 'i18n/srv/HR.json', 'i18n/srv/EN.json']) assert.ok(srv.includes(`@assets/${f}'`), `console: ${f}`);
        const appJson = JSON.parse(readFileSync(join(SRC, 'naTerenuApp', 'app.json'), 'utf8')) as { expo: { locales: Record<string, string> } };
        assert.deepEqual(appJson.expo.locales, { hr: './locales/hr.json', en: './locales/en.json' });
    });
});

describe('bin/CheckI18nKeys.sh --all', () => {
    it('every set, and every key the app, the console and the site name, in both languages', async () => {
        try {
            const { stdout } = await run('bash', [join(BIN, 'CheckI18nKeys.sh'), '--all'], { maxBuffer: 16 * 1024 * 1024 });
            assert.match(stdout, /OK: every key the code names exists in every language of its set\./);
        } catch (e) {
            const { stdout = '', stderr = '', code } = e as { stdout?: string; stderr?: string; code?: number };
            assert.fail(`CheckI18nKeys.sh --all exited ${String(code)}:\n${`${stdout}\n${stderr}`.trim().split('\n').slice(-60).join('\n')}`);
        }
    });
});
