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
// module first). Both languages are bundled.
//
// THE TWO BUILDS' TEXTS (task 75, environment/console.ts). Ours (admin) takes the whole srv
// file: the Prijevodi screen shows every text anyway. The clubs' build (klub) takes ONLY ITS
// SECTIONS, read one by one below, so the bundler leaves our screens' sections out of it
// (users, system, database, rno, clubDetail, staffMenu ...: they are not in dist-klub/).
// They are spelled out per language on purpose: a JSON module's namespace handed to a
// function, or read with a computed key, is kept whole. A new section of the clubs'
// screens goes into BOTH lists (naTerenuApp's __tests__/consoleBuilds.test.ts holds them to
// the file); a section only our screens use goes into neither. A section's name must be a
// plain identifier that is not a reserved word (the bundler gives `import` no named export:
// that section is `membersImport` since task 75).
import sharedHR from '@assets/i18n/HR.json';
import sharedEN from '@assets/i18n/EN.json';
import srvHR from '@assets/i18n/srv/HR.json';
import srvEN from '@assets/i18n/srv/EN.json';
import * as hr from '@assets/i18n/srv/HR.json';
import * as en from '@assets/i18n/srv/EN.json';
import { IS_KLUB } from '@/environment/console';

const klubHR = {
    common: hr.common, actionButton: hr.actionButton, login: hr.login, klubBrand: hr.klubBrand,
    forgotPassword: hr.forgotPassword, dataTable: hr.dataTable, idleWarning: hr.idleWarning, maintenanceBar: hr.maintenanceBar,
    envBanner: hr.envBanner, shell: hr.shell, menu: hr.menu, clubStatus: hr.clubStatus, clubCommon: hr.clubCommon,
    placeholder: hr.placeholder, appOnly: hr.appOnly, roles: hr.roles, legalForm: hr.legalForm, bookkeeping: hr.bookkeeping,
    plans: hr.plans, clubSettings: hr.clubSettings, checklist: hr.checklist, structure: hr.structure, sports: hr.sports,
    features: hr.features, members: hr.members, claims: hr.claims, membersImport: hr.membersImport,
    groupsScreen: hr.groupsScreen, signup: hr.signup, consents: hr.consents, fees: hr.fees, statements: hr.statements,
    dunning: hr.dunning, calendar: hr.calendar, attendance: hr.attendance, clubAnn: hr.clubAnn, medical: hr.medical,
    sensitiveLog: hr.sensitiveLog, uprava: hr.uprava, coaches: hr.coaches, background: hr.background, treasury: hr.treasury,
    glas: hr.glas, obligations: hr.obligations, overview: hr.overview, clubExit: hr.clubExit, courts: hr.courts,
    bookings: hr.bookings, lessons: hr.lessons, ladders: hr.ladders, tournaments: hr.tournaments, cards: hr.cards,
    matches: hr.matches, votes: hr.votes, volunteers: hr.volunteers, clubPlan: hr.clubPlan,
};
const klubEN = {
    common: en.common, actionButton: en.actionButton, login: en.login, klubBrand: en.klubBrand,
    forgotPassword: en.forgotPassword, dataTable: en.dataTable, idleWarning: en.idleWarning, maintenanceBar: en.maintenanceBar,
    envBanner: en.envBanner, shell: en.shell, menu: en.menu, clubStatus: en.clubStatus, clubCommon: en.clubCommon,
    placeholder: en.placeholder, appOnly: en.appOnly, roles: en.roles, legalForm: en.legalForm, bookkeeping: en.bookkeeping,
    plans: en.plans, clubSettings: en.clubSettings, checklist: en.checklist, structure: en.structure, sports: en.sports,
    features: en.features, members: en.members, claims: en.claims, membersImport: en.membersImport,
    groupsScreen: en.groupsScreen, signup: en.signup, consents: en.consents, fees: en.fees, statements: en.statements,
    dunning: en.dunning, calendar: en.calendar, attendance: en.attendance, clubAnn: en.clubAnn, medical: en.medical,
    sensitiveLog: en.sensitiveLog, uprava: en.uprava, coaches: en.coaches, background: en.background, treasury: en.treasury,
    glas: en.glas, obligations: en.obligations, overview: en.overview, clubExit: en.clubExit, courts: en.courts,
    bookings: en.bookings, lessons: en.lessons, ladders: en.ladders, tournaments: en.tournaments, cards: en.cards,
    matches: en.matches, votes: en.votes, volunteers: en.volunteers, clubPlan: en.clubPlan,
};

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
            hr: { translation: sharedHR, srv: IS_KLUB ? klubHR : srvHR },
            en: { translation: sharedEN, srv: IS_KLUB ? klubEN : srvEN },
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
