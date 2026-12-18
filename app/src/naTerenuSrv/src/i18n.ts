import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// The console speaks Croatian first, English second (PLAN §5.1: staff screens, srv, the
// site and mails are hr + en). Two namespaces:
//   translation  the shared set (src/assets/i18n/<LANG>.json): the `errorcode.NNNNNN`
//                keys @library/providers/ApiClientProvider looks up to turn a numeric
//                API error into a sentence, and the shared auth strings
//   srv          this console's own screens (src/assets/i18n/srv/<LANG>.json), kept out
//                of the phone app's bundle
// i18n must be initialised before the first request goes out (main.tsx imports this
// module first). Both languages are bundled: two small files each.
import sharedHR from '@assets/i18n/HR.json';
import sharedEN from '@assets/i18n/EN.json';
import srvHR from '@assets/i18n/srv/HR.json';
import srvEN from '@assets/i18n/srv/EN.json';

export type ConsoleLang = 'hr' | 'en';
export const CONSOLE_LANGS: readonly ConsoleLang[] = ['hr', 'en'];

/** Users.LangID -> the console's language: 5 is Croatian, anything else English (as the API's mails). */
export const LANG_CODE_MAP: Record<number, ConsoleLang> = { 1: 'en', 5: 'hr' };
export const langOfLangID = (langID: number | null | undefined): ConsoleLang => (langID === 5 ? 'hr' : 'en');

const STORAGE_KEY = 'naterenusrv_lang';

const stored = (): ConsoleLang => {
    try {
        const v = window.localStorage.getItem(STORAGE_KEY);
        return v === 'en' ? 'en' : 'hr';
    } catch {
        return 'hr';
    }
};

void i18n
    .use(initReactI18next)
    .init({
        resources: {
            hr: { translation: sharedHR, srv: srvHR },
            en: { translation: sharedEN, srv: srvEN },
        },
        lng: stored(),
        fallbackLng: 'hr',
        ns: ['translation', 'srv'],
        defaultNS: 'translation',
        interpolation: { escapeValue: false },
    });

if (typeof document !== 'undefined') document.documentElement.lang = i18n.language;

/** Switch the console's language and remember it on this browser. */
export const loadLanguage = async (code: string): Promise<void> => {
    const lang: ConsoleLang = code === 'en' ? 'en' : 'hr';
    try { window.localStorage.setItem(STORAGE_KEY, lang); } catch { /* private mode */ }
    await i18n.changeLanguage(lang);
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
};

/** The locale for dates and numbers: hr-HR or en-GB (day-first, 24 h). */
export const dateLocale = (): string => (i18n.language === 'en' ? 'en-GB' : 'hr-HR');

export default i18n;
