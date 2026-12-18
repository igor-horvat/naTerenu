import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { deviceLanguage } from '../utils/deviceLanguage';

// The SHARED set (namespace 'translation', src/assets/i18n/<LANG>.json): what the library
// reads (sign-in, sign-up, errors, maintenance, the update gate) and `errorcode.*`, the API's
// codes as sentences. Shared with the console and the site.
import hr from '../../assets/i18n/HR.json';
import en from '../../assets/i18n/EN.json';

// The app's own screens, both modes (namespace 'app', src/assets/i18n/app/). Kept out of the
// shared files so the console and the site never bundle them.
import appHr from '../../assets/i18n/app/HR.json';
import appEn from '../../assets/i18n/app/EN.json';

// The 'help' namespace: ☰ › Pomoć (screens/HelpScreen, assets/helpContent.ts). Eagerly
// imported like the rest, because the articles have to work offline without a first visit.
import helpHr from '../../assets/i18n/help/HR.json';
import helpEn from '../../assets/i18n/help/EN.json';

/** The API's Languages ids (UserSettings.LangID) -> the app's language (PLAN §9 question 23: hr, en). */
export const LANG_CODE_MAP: Record<number, string> = {
    1: 'en',
    5: 'hr',
};

i18n
    .use(initReactI18next)
    .init({
        resources: {
            hr: { translation: hr, app: appHr, help: helpHr },
            en: { translation: en, app: appEn, help: helpEn },
        },
        // The phone's language until an account's own setting arrives (App.tsx).
        lng: deviceLanguage(),
        fallbackLng: 'en',
        // The app's screens ask 'app' (or 'help') by name; useTranslation() with no name is
        // 'app' too, and a key that is not there -- the library's auth.*, errors.*,
        // errorcode.* -- is looked up in the shared 'translation' set.
        ns: ['app', 'translation', 'help'],
        defaultNS: 'app',
        fallbackNS: 'translation',
        interpolation: {
            escapeValue: false,
        },
        compatibilityJSON: 'v4',
    });

export default i18n;
