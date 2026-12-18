import type { LocalizationLike } from './deviceLanguage';

/**
 * The web build's (and Node's, for the tests) side of `phoneLocales.native.ts` (task 36): no
 * phone, so no expo-localization. deviceLanguage() then reads the browser itself, as before task
 * 36: navigator.languages first (the reader's own list), Intl's default, navigator.language.
 */
export const phoneLocalization = (): LocalizationLike | null => null;
