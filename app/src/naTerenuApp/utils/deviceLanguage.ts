/**
 * The phone's (or the browser's) language as one of the app's two (PLAN §9 question 23: hr
 * and en). Croatian also for the languages a Croatian speaker reads (bs, sr, sh, cnr);
 * everything else English. Used before anybody has chosen one: a fresh install, a signed-out
 * phone; after sign-in the account's own setting wins (stores/useUserSettingsStore, LangID).
 *
 * The rule is pure (`appLangOf`, `pickDeviceLanguage`; task 35, tested by
 * utils/__tests__/deviceLanguage.test.ts); `deviceLanguage()` only reads where it runs. No React
 * Native import: the web build is the one with a `document` (react-native-web in a browser); a
 * phone's JS has none.
 *
 * Where it reads (task 36): on a phone `expo-localization`'s `getLocales()` (utils/phoneLocales.native.ts),
 * its first language as the device's locale -- as eventDrawMe and weAndMe read it; on the web, as
 * before, the browser's navigator.languages. Intl's default only where neither answers (a dev client
 * built before task 36, Node's tests).
 */
import { phoneLocalization } from './phoneLocales';

export type AppLang = 'hr' | 'en';

/** The API's Languages ids (api/src/common/misc/languages.ts). */
export const LANG_ID_OF: Record<AppLang, number> = { en: 1, hr: 5 };

/** The languages a Croatian speaker reads: the app shows them Croatian. */
const CROATIAN_READERS = ['hr', 'bs', 'sr', 'sh', 'cnr'];

/** One language tag ('hr-HR', 'sr_Latn_RS', 'EN') -> the app's language: only its first part counts. */
export const appLangOf = (tag: string | null | undefined): AppLang => {
    const base = (tag ?? '').toLowerCase().split(/[-_]/)[0];
    return CROATIAN_READERS.includes(base) ? 'hr' : 'en';
};

/** What `deviceLanguage()` reads, as the place it runs gives it. */
export interface LanguageSources {
    /** The web build in a browser. */
    web: boolean;
    /** The browser's language list (navigator.languages), most preferred first. */
    browserLanguages?: readonly string[] | null;
    /** navigator.language. */
    browserLanguage?: string | null;
    /** The device's own locale (Intl's default: Hermes and every browser have it). */
    deviceLocale?: string | null;
}

/**
 * The language to start in. In a browser the reader's own preference comes first: navigator.languages is
 * the browser's language list, while Intl's default is the browser's UI locale. Then the device's locale,
 * then navigator.language; nothing at all is English.
 */
export const pickDeviceLanguage = (s: LanguageSources): AppLang => {
    let tag = '';
    if (s.web) tag = s.browserLanguages?.[0] ?? s.browserLanguage ?? '';
    if (!tag) tag = s.deviceLocale ?? '';
    if (!tag) tag = s.browserLanguage ?? '';
    return appLangOf(tag);
};

/** What is used of expo-localization: the real module (utils/phoneLocales.native.ts), or a test's fake. */
export interface LocalizationLike {
    getLocales(): readonly { languageTag?: string | null }[];
}

/** The phone's languages as BCP 47 tags, best first; [] when there is no module or it cannot read them. */
export const phoneLanguageTags = (localization: LocalizationLike | null): string[] => {
    if (!localization) return [];
    try {
        return localization.getLocales().map((l) => l.languageTag ?? '').filter((tag) => tag !== '');
    } catch {
        return [];
    }
};

/** Read now, not cached: after a sign-out the phone may have changed language since the start. */
export const deviceLanguage = (): AppLang => {
    const nav = typeof navigator !== 'undefined' ? (navigator as { languages?: readonly string[]; language?: string }) : undefined;
    // The phone's first language (expo-localization); Intl's default where there is none.
    let deviceLocale = phoneLanguageTags(phoneLocalization())[0] ?? '';
    if (!deviceLocale) {
        try {
            deviceLocale = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
        } catch { /* no Intl: English below */ }
    }
    return pickDeviceLanguage({
        web: typeof document !== 'undefined',
        browserLanguages: nav?.languages,
        browserLanguage: nav?.language,
        deviceLocale,
    });
};

export const deviceLangID = (): number => LANG_ID_OF[deviceLanguage()];
