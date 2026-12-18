/**
 * The phone's language -> the app's (task 35; utils/deviceLanguage.ts): what a fresh install or a signed-out phone
 * shows before anybody chooses (PLAN §9 question 23: hr and en). Croatian for hr and the languages a Croatian speaker
 * reads (bs, sr, sh, cnr), English for everything else; in a browser the reader's own list (navigator.languages) comes
 * first, on a phone the device's locale; the LangID the app's default setting gets is the API's (LANG). After sign-in
 * the account's own LangID wins (App.tsx: LANG_CODE_MAP, i18n.changeLanguage) -- these rules hold only until then.
 * Written against the rule, not the reader: task 36 moves the reading to expo-localization and keeps these as they are.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LANG } from '../../../../../api/src/common/misc/languages';
import i18n, { LANG_CODE_MAP } from '../../i18n/i18n';
import { appLangOf, deviceLangID, deviceLanguage, LANG_ID_OF, pickDeviceLanguage } from '../deviceLanguage';

describe('appLangOf: one language tag', () => {
    it('Croatian and the languages a Croatian speaker reads', () => {
        for (const tag of ['hr', 'hr-HR', 'hr-BA', 'HR', 'bs', 'bs-BA', 'sr', 'sr-Latn-RS', 'sr_Latn_ME', 'sr-Cyrl', 'sh', 'cnr', 'cnr-ME']) {
            assert.equal(appLangOf(tag), 'hr', tag);
        }
    });

    it('everything else is English, nothing too', () => {
        for (const tag of ['en', 'en-GB', 'en-US', 'de-AT', 'sl-SI', 'mk-MK', 'hu-HU', 'it-IT', 'pl-PL', 'srb', 'hrv', 'x-hr', '', null, undefined]) {
            assert.equal(appLangOf(tag), 'en', String(tag));
        }
    });

    it('only the first part counts: the region, a script, Android\'s underscore', () => {
        assert.equal(appLangOf('hr_HR'), 'hr');
        assert.equal(appLangOf('en_HR'), 'en', 'English in Croatia is English');
        assert.equal(appLangOf('hr-GB'), 'hr');
    });
});

describe('pickDeviceLanguage: where the tag comes from', () => {
    it('in a browser the reader\'s own list comes first, its first entry only', () => {
        assert.equal(pickDeviceLanguage({ web: true, browserLanguages: ['hr-HR', 'en-US'], deviceLocale: 'en-US' }), 'hr');
        assert.equal(pickDeviceLanguage({ web: true, browserLanguages: ['en-GB', 'hr'], deviceLocale: 'hr-HR' }), 'en');
        assert.equal(pickDeviceLanguage({ web: true, browserLanguages: [], browserLanguage: 'hr', deviceLocale: 'en-US' }), 'hr', 'no list: navigator.language');
        assert.equal(pickDeviceLanguage({ web: true, browserLanguages: null, browserLanguage: null, deviceLocale: 'sr-RS' }), 'hr', 'then the locale');
    });

    it('on a phone the device\'s locale; a browser\'s list (none there anyway) is not read', () => {
        assert.equal(pickDeviceLanguage({ web: false, deviceLocale: 'hr-HR', browserLanguages: ['en-US'] }), 'hr');
        assert.equal(pickDeviceLanguage({ web: false, deviceLocale: 'de-DE', browserLanguages: ['hr'] }), 'en');
        assert.equal(pickDeviceLanguage({ web: false, deviceLocale: '', browserLanguage: 'hr' }), 'hr', 'no locale: navigator.language');
    });

    it('nothing at all: English', () => {
        assert.equal(pickDeviceLanguage({ web: false }), 'en');
        assert.equal(pickDeviceLanguage({ web: true }), 'en');
    });

    it('deviceLanguage() reads where it runs: here, Node -- no document, so the device\'s locale', () => {
        const locale = Intl.DateTimeFormat().resolvedOptions().locale;
        assert.equal(deviceLanguage(), pickDeviceLanguage({ web: false, deviceLocale: locale }));
        assert.equal(deviceLangID(), LANG_ID_OF[deviceLanguage()]);
    });
});

describe('the two languages, as the API and the app number them', () => {
    it('LANG_ID_OF is the API\'s LANG (UserSettings.LangID: 1 EN, 5 HR)', () => {
        assert.deepEqual(LANG_ID_OF, { en: LANG.en, hr: LANG.hr });
    });

    it('App.tsx\'s LANG_CODE_MAP turns each back into its language', () => {
        for (const [lang, id] of Object.entries(LANG_ID_OF)) assert.equal(LANG_CODE_MAP[id], lang);
        assert.deepEqual(Object.keys(LANG_CODE_MAP).map(Number).sort(), Object.values(LANG_ID_OF).sort());
    });

    it('i18n starts in the device\'s language, with both loaded and English behind them', () => {
        assert.equal(i18n.language, deviceLanguage());
        assert.ok(i18n.hasResourceBundle('hr', 'app') && i18n.hasResourceBundle('en', 'app'));
        assert.deepEqual(i18n.options.fallbackLng, ['en']);
    });
});
