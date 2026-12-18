import i18n from 'i18next';

/**
 * The locale to hand toLocaleDateString() / toLocaleTimeString(): the language the APP
 * is set to, which need not be the phone's (busLine, 2026-10-09 / 10-26). A Croatian
 * screen on an English phone gets "pet, 9. lis", not "Fri, Oct 9". Passing `undefined`
 * -- what most screens did -- means the phone's language.
 *
 * The app's language codes are i18next resource names, not all of them language tags:
 * 'po' is our Polish, but to Intl it is no language at all and falls back to the
 * device's -- Polish is 'pl'.
 *
 * Dates only. Numbers keep the phone's locale on purpose: the keyboard types the
 * phone's decimal separator, and a number shown with another one could not be typed
 * back (MeasurementsScreen/format.ts).
 *
 * The default i18next instance (the one i18n/i18n.ts initialises), so this imports no
 * locale file and works in the node-run model tests too ('en' there).
 */
export const dateLocale = (): string => {
    const lang = (i18n.language || 'en').toLowerCase();
    return lang === 'po' ? 'pl' : lang;
};
