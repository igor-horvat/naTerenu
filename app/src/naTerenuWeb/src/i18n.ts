import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// This site's own copy (src/locales/), NOT the shared src/assets/i18n files: a landing
// page and four legal texts are text the app and the console never show, and putting
// them in the shared set would ship them in the phone bundle.
//
// Croatian first (task 04: the site in hr and en): hr is bundled and is the
// fallback; en is its own chunk, fetched only when asked for.
//
// The one thing this site needs from the shared files is the `errorcode.*` section:
// @library/providers/ApiClientProvider looks up `errorcode.NNNNNN` to turn a numeric API
// error into a sentence, and only the link pages (verify, new password, invitation) can
// produce one. It is loaded on demand -- see ensureErrorCodes() -- so the landing page
// never pays for it.
import hr from './locales/hr.json';
import { BRAND_NAME } from './site';

export type SiteLang = 'hr' | 'en';

/** Language code -> its own name, for the picker. */
export const LANGUAGES: ReadonlyArray<{ code: SiteLang; label: string }> = [
    { code: 'hr', label: 'HR' },
    { code: 'en', label: 'EN' },
];

const STORAGE_KEY = 'naterenuweb_lang';

const LAZY_COPY: Record<string, () => Promise<{ default: Record<string, unknown> }>> = {
    en: () => import('./locales/en.json'),
};

// The shared locales, for their `errorcode` section only (merged at runtime).
const LAZY_ERRORCODES: Record<SiteLang, () => Promise<{ default: Record<string, unknown> }>> = {
    hr: () => import('@assets/i18n/HR.json'),
    en: () => import('@assets/i18n/EN.json'),
};

const isKnown = (code: string | null | undefined): code is SiteLang => code === 'hr' || code === 'en';

/** Browsers whose language reads Croatian well enough get Croatian. */
const CROATIAN_READERS = new Set(['hr', 'bs', 'sr', 'sh', 'cnr']);

/**
 * Which language to open in. Explicit beats remembered beats the browser:
 *   1. ?lang=hr in the URL -- what an hreflang link or a shared URL carries
 *   2. a previous choice in this browser (the HR | EN switch)
 *   3. the browser's language: Croatian (or a close one) -> hr, anything else -> en
 *   4. Croatian
 */
export const detectLanguage = (): SiteLang => {
    if (typeof window === 'undefined') return 'hr';

    const fromQuery = new URLSearchParams(window.location.search).get('lang');
    if (isKnown(fromQuery)) return fromQuery;

    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (isKnown(stored)) return stored;
    } catch { /* private mode, ignore */ }

    const nav = (window.navigator.language || '').slice(0, 3).replace('-', '').toLowerCase();
    if (!nav) return 'hr';
    return CROATIAN_READERS.has(nav) || CROATIAN_READERS.has(nav.slice(0, 2)) ? 'hr' : 'en';
};

/** Dates on the site: hr-HR or en-GB (as the console's dateLocale()). */
export const dateLocale = (): string => (i18n.language === 'en' ? 'en-GB' : 'hr-HR');

void i18n
    .use(initReactI18next)
    .init({
        resources: {
            hr: { translation: hr },
        },
        lng: 'hr',
        // A missing or still-loading English key degrades to Croatian, never a raw key.
        fallbackLng: 'hr',
        interpolation: {
            escapeValue: false,
            // The texts say {{brand}}, never the name: it is not checked yet (src/site.ts).
            defaultVariables: { brand: BRAND_NAME },
        },
    });

/**
 * Fetch a locale chunk and switch to it. `remember` stores it as this browser's choice: only the
 * HR | EN switch does that. The first load (detected, or ?lang=) does not, so a browser whose
 * language was guessed is guessed again next time rather than pinned.
 */
export const loadLanguage = async (code: string, remember = true): Promise<void> => {
    if (!isKnown(code)) return;

    if (!i18n.hasResourceBundle(code, 'translation')) {
        const loader = LAZY_COPY[code];
        if (loader) {
            const module = await loader();
            i18n.addResourceBundle(code, 'translation', module.default, true, true);
        }
    }

    await i18n.changeLanguage(code);

    if (remember) {
        try {
            window.localStorage.setItem(STORAGE_KEY, code);
        } catch { /* ignore */ }
    }

    document.documentElement.lang = code;
    // A link page that already loaded its error texts needs them in the new language too.
    if (errorCodesWanted) void ensureErrorCodes();
};

/**
 * Merge the shared `errorcode.*` section for the active language. Called by the pages
 * that can show an API error; everything else on the site is static. Only that section
 * is merged: the rest of the shared file is the app's text.
 */
const errorCodesLoaded = new Set<string>();
let errorCodesWanted = false;

export const ensureErrorCodes = async (): Promise<void> => {
    errorCodesWanted = true;
    // Tracked per language rather than by probing a key: i18n.exists() would answer from
    // the fallback bundle and skip the fetch for the new language.
    const code: SiteLang = isKnown(i18n.language) ? i18n.language : 'hr';
    if (errorCodesLoaded.has(code)) return;
    errorCodesLoaded.add(code);

    try {
        const module = await LAZY_ERRORCODES[code]();
        const errorcode = (module.default as { errorcode?: Record<string, unknown> }).errorcode;
        if (errorcode) {
            i18n.addResourceBundle(code, 'translation', { errorcode }, true, true);
        }
    } catch {
        // A failed chunk must not take the page down: without it an API error shows the
        // generic sentence instead of the code's own, a degradation, not a breakage.
        errorCodesLoaded.delete(code);
    }
};

export default i18n;
