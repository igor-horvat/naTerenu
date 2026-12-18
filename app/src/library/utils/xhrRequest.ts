/**
 * An upload of React Native's FormData through XMLHttpRequest instead of fetch.
 *
 * WHY (found 2026-11-22 on gFactorScore's first TestFlight build, 0.1.1: the profile photo
 * never reached the server; Na Terenu has the same client on the same Expo 57.0.33, task 42).
 * Expo 57 replaces the global `fetch` with its own `expo/fetch` on
 * iOS and Android (`expo/src/winter/runtime.native.ts`; not with `EXPO_PUBLIC_USE_RN_FETCH=1`),
 * and `expo/fetch` cannot send React Native's file part `{ uri, name, type }`: building the
 * body throws "Unsupported FormDataPart implementation" before a byte leaves the phone
 * (`expo/src/winter/fetch/convertFormData.ts`: "`uri` is not supported for React Native's
 * FormData"). That is every photo the Na Terenu app sends (`naTerenuApp/utils/pickAttachment.ts`:
 * the profile photo, a treasury bill, an announcement's and the chat's pictures). JSON requests are
 * not affected. React Native's own XMLHttpRequest, which Expo leaves in place, sends such a
 * part from its file (RCTNetworking reads the uri), as React Native uploads always did; Expo's
 * FormData patch keeps the parts as React Native's `getParts()` expects them.
 *
 * RN-free and DOM-free (the console and the site deep-import the API client): the
 * XMLHttpRequest comes in as `make`, a test passes a fake. Only a body with `getParts` (React
 * Native's FormData) goes this way; a browser's FormData has none and stays on fetch.
 *
 * Errors are shaped like fetch's, so `apiErrors.requestFailure` sorts them as before: no
 * connection -> TypeError "Network request failed" (NetworkError), aborted by the caller's
 * timer -> an AbortError (TimeoutError).
 */

/** React Native's FormData (it has `getParts`), not a browser's. */
export function isNativeFormData(body: unknown): boolean {
    return typeof body === 'object' && body !== null
        && typeof (body as { getParts?: unknown }).getParts === 'function';
}

/** The part of XMLHttpRequest used here. */
export interface XhrLike {
    open(method: string, url: string): void;
    setRequestHeader(name: string, value: string): void;
    send(body: unknown): void;
    abort(): void;
    getAllResponseHeaders(): string | null;
    readonly status: number;
    readonly responseText: string;
    onload: (() => void) | null;
    onerror: (() => void) | null;
    onabort: (() => void) | null;
}

/** The part of AbortSignal used here (the API client's timeout controller). */
export interface AbortSignalLike {
    readonly aborted: boolean;
    addEventListener(type: 'abort', listener: () => void): void;
}

/** What `handleResponse` reads of a fetch Response. */
export interface XhrResponse {
    ok: boolean;
    status: number;
    headers: { get(name: string): string | null };
    text(): Promise<string>;
    json(): Promise<unknown>;
}

/** `getAllResponseHeaders()` ("name: value" per line) as a lower-cased map. */
export function parseResponseHeaders(raw: string | null): Map<string, string> {
    const headers = new Map<string, string>();
    for (const line of (raw ?? '').split(/\r?\n/)) {
        const at = line.indexOf(':');
        if (at <= 0) { continue; }
        const name = line.slice(0, at).trim().toLowerCase();
        const value = line.slice(at + 1).trim();
        headers.set(name, headers.has(name) ? `${headers.get(name)}, ${value}` : value);
    }
    return headers;
}

const abortError = (): Error => {
    const e = new Error('The request was aborted');
    e.name = 'AbortError';
    return e;
};

/**
 * Send `body` as it is (React Native builds the multipart body and its boundary itself, so the
 * caller leaves Content-Type out) and answer like fetch: resolves for any HTTP status, rejects
 * only when no answer came.
 */
export function xhrRequest(
    make: () => XhrLike,
    request: { method: string; url: string; headers: Record<string, string>; body: unknown; signal?: AbortSignalLike },
): Promise<XhrResponse> {
    return new Promise<XhrResponse>((resolve, reject) => {
        if (request.signal?.aborted) { reject(abortError()); return; }
        const xhr = make();
        let settled = false;
        const fail = (error: Error) => { if (!settled) { settled = true; reject(error); } };

        xhr.onload = () => {
            if (settled) { return; }
            settled = true;
            const headers = parseResponseHeaders(xhr.getAllResponseHeaders());
            const text = xhr.responseText ?? '';
            resolve({
                ok: xhr.status >= 200 && xhr.status < 300,
                status: xhr.status,
                headers: { get: (name: string) => headers.get(name.toLowerCase()) ?? null },
                text: async () => text,
                json: async () => JSON.parse(text) as unknown,
            });
        };
        xhr.onerror = () => fail(new TypeError('Network request failed'));
        xhr.onabort = () => fail(abortError());
        request.signal?.addEventListener('abort', () => { if (!settled) { xhr.abort(); fail(abortError()); } });

        xhr.open(request.method, request.url);
        for (const [name, value] of Object.entries(request.headers)) {
            xhr.setRequestHeader(name, value);
        }
        xhr.send(request.body);
    });
}
