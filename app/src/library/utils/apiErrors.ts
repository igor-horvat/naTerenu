import type { ApiResponse } from '../types';

/**
 * The API client's error mapping (task 35, myMails' apiErrors.ts with Na Terenu's own rules): what a caller of `get` /
 * `post` / … gets back, and what the user reads, for an answer that is not 2xx and for a request that got no answer at
 * all. Moved here unchanged from ApiClientProvider (`handleResponse`, `makeRequest`'s catch, `translateErrorCode`,
 * `errorParams`) and ErrorHandlerProvider (`handleApiError`), so `npm test` can run it: pure, no React, no i18next -- the
 * texts come in as `ErrorTexts` (the app's are errorMessages.ts' `appErrorTexts`). Tested by
 * `utils/__tests__/apiErrors.test.ts`.
 *
 * The rule throughout: whatever reaches the screen never carries the request URL, a host, a status line, a timeout
 * value, a stack trace or a raw response body. Those go to `detail` (logs only).
 */

/** Each is `errors.<kind>` in every locale (`__tests__/apiErrors.test.ts` checks HR and EN). */
export const ERROR_MESSAGE_KINDS = ['generic', 'network', 'timeout', 'server', 'offline'] as const;
export type ErrorMessageKind = (typeof ERROR_MESSAGE_KINDS)[number];

/** The texts the mapping shows: `errors.<kind>`, and `errorcode.<code>` when the locale has it. */
export interface ErrorTexts {
    message: (kind: ErrorMessageKind) => string;
    /**
     * The translation of the API's numeric code ("117001"), or null when the locale has none. `params` fill the
     * `{{…}}` of the text: a refusal that names something carries them in its body (the API's CodedException).
     */
    errorCode: (code: string, params?: Record<string, string> | null) => string | null;
}

/**
 * Server-supplied text is only shown when it reads as a message meant for a user -
 * not a stack trace, an HTML error page or a framework default like
 * "Cannot GET /api/v1/find/routes/12".
 */
export const isPresentableMessage = (message: any): message is string =>
    typeof message === 'string'
    && message.trim().length > 0
    && message.length <= 200
    && !/^(Cannot|<|\{|\[)/.test(message.trim())
    && !/https?:\/\/|\/api\/v\d/i.test(message);

/** The `params` of an error body: an object of strings (numbers as strings) only, else null. */
export const errorParams = (body: any): Record<string, string> | null => {
    const p = body && typeof body === 'object' ? body.params : null;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(p)) if (typeof v === 'string' || typeof v === 'number') out[k] = String(v);
    return out;
};

/** What the client throws when no answer came: `message` is shown, `detail` only logged. */
export interface ClientError {
    name: string;
    message: string;
    detail?: string;
    toString: () => string;
}

/**
 * A plain object, not `new Error`: the Error constructor ran into React Native's DOMException
 * polyfill conflict. `toString` gives the message, as an Error's would.
 */
export const clientError = (name: string, message: string, detail?: string): ClientError => {
    const e: ClientError = { name, message, toString: () => e.message };
    if (detail !== undefined) e.detail = detail;
    return e;
};

/**
 * Offline mode refused the request before anything was sent (ApiConfig.shouldBlockRequest). Named so the error
 * handler can say "offline mode is on" rather than "no connection".
 */
export const offlineRefusal = (texts: Pick<ErrorTexts, 'message'>): ClientError =>
    clientError('OfflineError', texts.message('offline'));

/**
 * `fetch` threw (no answer): a timeout (our own abort), a network failure, or anything else. The thrown error's own
 * message is never shown; it goes to `detail`. React Native says 'Network request failed'; browsers 'Failed to fetch'
 * (Chrome), 'Load failed' (Safari), 'NetworkError when attempting to fetch resource' (Firefox).
 */
export function requestFailure(
    error: any,
    request: { method: string; url: string; timeoutMs: number },
    texts: Pick<ErrorTexts, 'message'>,
): ClientError {
    const { method, url, timeoutMs } = request;
    if (error?.name === 'AbortError' || error?.message?.includes('aborted') || error?.message?.includes('timeout')) {
        return clientError('TimeoutError', texts.message('timeout'), `Request timeout after ${timeoutMs}ms for ${method} ${url}`);
    }
    if (error?.message?.includes('Network request failed') || error?.message?.includes('Failed to connect')
        || error?.message?.includes('Failed to fetch') || error?.message?.includes('Load failed') || error?.message?.includes('NetworkError when attempting')) {
        return clientError('NetworkError', texts.message('network'), `Unable to connect to ${url}`);
    }
    return clientError(error?.name || 'ApiError', texts.message('generic'), error?.message || String(error));
}

/**
 * Maintenance (DB 23): a 503 whose message is the operator's own words (not a numeric code). The client hands it to
 * `ApiConfig.onMaintenance` and shows it as it is. Null for anything else.
 */
export function maintenanceMessage(status: number, body: any): string | null {
    const rawMessage = body?.message;
    if (status !== 503 || typeof rawMessage !== 'string' || rawMessage.trim() === '' || /^\d+$/.test(rawMessage)) return null;
    return rawMessage;
}

/**
 * An answer, its body already read (JSON parsed, or the text; null when empty). 2xx is success with the body as
 * `data`. A maintenance 503: the operator's words. Otherwise the error text is, in this order: the translation of the
 * API's numeric code (`{ message: "117001" }`, with its `params`; also returned as `errorCode`); for a 4xx, the API's
 * `descMessage` or `message` if it reads as a sentence for a user (a code the locale has not: the bare code, which
 * reveals nothing and is what support looks up); else a generic text (5xx: the "service unavailable" one). The body
 * stays in `data` for callers that look at it.
 */
export function responseResult<T = any>(status: number, body: any, texts: ErrorTexts): ApiResponse<T> {
    if (status >= 200 && status < 300) {
        return { success: true, data: body };
    }
    const maintenance = maintenanceMessage(status, body);
    if (maintenance !== null) return { success: false, error: maintenance, data: body };
    const rawMessage = body?.message;
    const errorCode = typeof rawMessage === 'string' && /^\d+$/.test(rawMessage) ? rawMessage : undefined;
    const translated = errorCode ? texts.errorCode(errorCode, errorParams(body)) : null;
    // Fall back to a generic message rather than echoing a raw body: 5xx pages and
    // framework defaults expose the URL and other internals to the user.
    const fallback = status >= 500 ? texts.message('server') : texts.message('generic');
    const serverMessage = status < 500
        ? [body?.descMessage, rawMessage].find(isPresentableMessage)
        : undefined;
    return {
        success: false,
        error: translated || serverMessage || fallback,
        errorCode,
        data: body,
    };
}

/**
 * A request that threw (requestFailure's error, the offline refusal, or anything else) -> what the caller gets
 * (ErrorHandlerProvider.handleApiError). Only a translated generic text. The client adds `unreachable: true`: nothing
 * came back from the API, so the caller may tell "not sent" from a refusal (task 17's attendance outbox).
 */
export function failureResult(error: any, texts: Pick<ErrorTexts, 'message'>): ApiResponse {
    if (error?.name === 'NetworkError' || (error?.name === 'TypeError' && error?.message?.includes('Network request failed'))) {
        return { success: false, error: texts.message('network') };
    }
    if (error?.name === 'OfflineError') {
        return { success: false, error: texts.message('offline') };
    }
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
        return { success: false, error: texts.message('timeout') };
    }
    return { success: false, error: texts.message('generic') };
}
