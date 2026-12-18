/**
 * Where the phone's language is read (task 36; utils/deviceLanguage.ts, utils/phoneLocales{.native,}.ts): on a phone
 * through expo-localization's getLocales(), as eventDrawMe and weAndMe read it, and on the web from the browser as
 * before. The rule itself (hr and the languages a Croatian speaker reads -> hr, else en; the browser's own list first;
 * the account's setting after sign-in) is task 35's deviceLanguage.test.ts, unchanged: here it is fed what
 * expo-localization gives (a fake module: React Native does not load under Node), then the sources are held to it.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

import { appLangOf, deviceLanguage, phoneLanguageTags, pickDeviceLanguage, type LocalizationLike } from '../deviceLanguage';
import { phoneLocalization } from '../phoneLocales';

/** expo-localization's getLocales() over a list of tags; `throws` makes it fail as a broken module would. */
const fakeLocalization = (tags: (string | null)[], throws = false): LocalizationLike => ({
    getLocales: () => {
        if (throws) throw new Error('Cannot find native module ExpoLocalization');
        return tags.map((languageTag) => ({ languageTag }));
    },
});

/** What deviceLanguage() decides on a phone whose expo-localization gives these tags (no document there). */
const onPhone = (tags: (string | null)[]) => pickDeviceLanguage({ web: false, deviceLocale: phoneLanguageTags(fakeLocalization(tags))[0] ?? '' });

describe('phoneLanguageTags: expo-localization\'s answer', () => {
    it('the phone\'s languages as tags, best first', () => {
        assert.deepEqual(phoneLanguageTags(fakeLocalization(['hr-HR', 'en-US'])), ['hr-HR', 'en-US']);
    });

    it('no module, a module that throws, empty tags: nothing (deviceLanguage() then reads Intl\'s default)', () => {
        assert.deepEqual(phoneLanguageTags(null), []);
        assert.deepEqual(phoneLanguageTags(fakeLocalization(['hr-HR'], true)), []);
        assert.deepEqual(phoneLanguageTags(fakeLocalization([null, '', 'en-GB'])), ['en-GB']);
    });
});

describe('a phone, through expo-localization, by task 35\'s rule', () => {
    it('a phone in English starts in English, in Croatia too', () => {
        assert.equal(onPhone(['en-US']), 'en');
        assert.equal(onPhone(['en-HR', 'hr-HR']), 'en');
    });

    it('a phone in Croatian, or in a language a Croatian speaker reads, starts in Croatian', () => {
        for (const tag of ['hr-HR', 'hr', 'bs-BA', 'sr-Latn-RS', 'cnr-ME']) assert.equal(onPhone([tag]), 'hr', tag);
    });

    it('only the first language counts (Na Terenu\'s rule, not eventDrawMe\'s "first one the app speaks")', () => {
        assert.equal(onPhone(['de-AT', 'hr-HR']), 'en');
        assert.equal(onPhone(['sl-SI', 'hr-HR']), 'en');
        assert.equal(onPhone(['hr-HR', 'en-US']), 'hr');
    });

    it('nothing from the module: English', () => {
        assert.equal(onPhone([]), 'en');
    });
});

describe('the web build and Node: phoneLocales.ts', () => {
    it('has no expo-localization, so deviceLanguage() reads as before task 36', () => {
        assert.equal(phoneLocalization(), null);
        const locale = Intl.DateTimeFormat().resolvedOptions().locale;
        assert.equal(deviceLanguage(), appLangOf(locale));
    });
});

/** Every .ts / .tsx file of the app and the library, without node_modules, native folders, builds and tests. */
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
    const app = join(__dirname, '../..');
    const read = (path: string) => readFileSync(join(app, path), 'utf8');

    it('a phone reads expo-localization, only where the build has its native module', () => {
        const native = read('utils/phoneLocales.native.ts');
        assert.match(native, /if \(requireOptionalNativeModule\('ExpoLocalization'\)\) \{/);
        assert.match(native, /require\('expo-localization'\)/);
        assert.doesNotMatch(native, /^import .*expo-localization/m, 'never a static import: a build without the module would crash at start');
        assert.doesNotMatch(read('utils/phoneLocales.ts'), /expo-localization['"]/);
    });

    it('deviceLanguage() takes the phone\'s first language before Intl\'s default, and imports no React Native', () => {
        const dl = read('utils/deviceLanguage.ts');
        assert.match(dl, /let deviceLocale = phoneLanguageTags\(phoneLocalization\(\)\)\[0\] \?\? '';\n {4}if \(!deviceLocale\) \{/);
        assert.match(dl, /import \{ phoneLocalization \} from '\.\/phoneLocales';/);
        assert.doesNotMatch(dl, /from 'react-native'|from 'expo/);
    });

    it('nothing else loads expo-localization; it is a dependency with its plugin', () => {
        const library = join(app, '../library');
        for (const file of [...sources(app), ...sources(library)]) {
            if (file.endsWith('utils/phoneLocales.native.ts')) continue;
            assert.doesNotMatch(readFileSync(file, 'utf8'), /['"]expo-localization['"]/, relative(app, file));
        }
        assert.ok(JSON.parse(read('package.json')).dependencies['expo-localization']);
        assert.ok((JSON.parse(read('app.json')).expo.plugins as unknown[]).includes('expo-localization'));
    });
});
