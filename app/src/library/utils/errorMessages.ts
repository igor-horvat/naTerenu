import i18n from 'i18next';

import { isPresentableMessage, type ErrorMessageKind, type ErrorTexts } from './apiErrors';

/**
 * Generic, user-facing failure texts.
 *
 * Anything shown to a user when a request fails goes through here. Technical detail -
 * the request URL, host, port, status line, timeout value, stack trace or raw response
 * body - stays in the console logs and never reaches the screen. The mapping itself is
 * the pure apiErrors.ts (task 35, myMails'); this file gives it the app's texts.
 */
export type { ErrorMessageKind };
export { isPresentableMessage };

/** English fallbacks, used only before i18n has initialised. */
const ERROR_FALLBACK: Record<ErrorMessageKind, string> = {
    generic: 'Something went wrong. Please try again.',
    network: 'No connection to the server. Please check your internet connection and try again.',
    timeout: 'The request took too long. Please try again.',
    server: 'The service is temporarily unavailable. Please try again later.',
    offline: 'Offline mode is on. Turn it off in Settings to sync and make changes.',
};

export const translateError = (kind: ErrorMessageKind): string => {
    const key = `errors.${kind}`;
    return i18n.exists(key) ? (i18n.t(key) as string) : ERROR_FALLBACK[kind];
};

/**
 * The API's code as the app's sentence, or null when the locale has none. A refusal that names something carries
 * `params` in its body (the API's CodedException): they fill the `{{…}}` of the app's own text.
 */
export const translateErrorCode = (code: string, params?: Record<string, string> | null): string | null => {
    if (!/^\d+$/.test(code)) return null;
    const key = `errorcode.${code}`;
    return i18n.exists(key) ? (i18n.t(key, { ...(params ?? {}), interpolation: { escapeValue: false } }) as string) : null;
};

/** The texts the API client's error mapping (apiErrors.ts) shows. */
export const appErrorTexts: ErrorTexts = { message: translateError, errorCode: translateErrorCode };
