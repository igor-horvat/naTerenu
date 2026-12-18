/**
 * The languages (PLAN §5.1), with the LangID numbering ported from weAndMe (mysql/defaultData:
 * 1 EN, 2 DE, 3 ES, 4 FR, 5 HR, 6 HU, 7 IT, 8 PO -- never renumber one side alone).
 *   * ACTIVE: Croatian (the default) and English (PLAN §5.1: hr and en everywhere).
 *   * Mails: Croatian and English only (user/templates/mailChrome.ts: 5 -> hr, any other -> en).
 */
export const LANG = { en: 1, hr: 5 } as const;

/** The LangIDs an account may have (Languages.Active = 1). */
export const ACTIVE_LANG_IDS: readonly number[] = [LANG.hr, LANG.en];

/** The default for a new account. */
export const DEFAULT_LANG_ID = LANG.hr;

/**
 * A form's locale ('hr', 'en-GB', 'HR') as a LangID; anything else (or nothing) is Croatian.
 * Sign-up and the invitation sign-up give the new account the language its form was shown in.
 */
export function langIDOfLocale(locale: unknown): number {
    if (typeof locale !== 'string') return DEFAULT_LANG_ID;
    const code = locale.trim().slice(0, 2).toLowerCase();
    return (LANG as Record<string, number>)[code] ?? DEFAULT_LANG_ID;
}
