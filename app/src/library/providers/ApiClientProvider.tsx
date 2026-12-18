import React, { createContext, useContext, ReactNode, useMemo, useRef } from 'react';
import { ErrorHandlerContext } from './ErrorHandlerProvider';
import { ApiConfig, ApiResponse, AppName } from '../types';
import { appErrorTexts } from '../utils/errorMessages';
// The error mapping is pure and tested (utils/apiErrors.ts, task 35): what a caller and the user get for an answer
// that is not 2xx and for a request that got no answer.
import { failureResult, maintenanceMessage, offlineRefusal, requestFailure, responseResult } from '../utils/apiErrors';
import { isNativeFormData, xhrRequest, type XhrLike } from '../utils/xhrRequest';

/** The token each answer's request was sent with, for ApiConfig.onUnauthorized (task 43, weAndMe's 45). */
const sentTokens = new WeakMap<object, string>();

export interface RequestOptions {
    /** Override the default request timeout (ms). Use for slow endpoints like route saves. */
    timeoutMs?: number;
}

interface ApiClientContextType {
    get: <T = any>(endpoint: string, headers?: Record<string, string>, options?: RequestOptions) => Promise<ApiResponse<T>>;
    post: <T = any>(endpoint: string, data?: any, headers?: Record<string, string>, options?: RequestOptions) => Promise<ApiResponse<T>>;
    put: <T = any>(endpoint: string, data?: any, headers?: Record<string, string>, options?: RequestOptions) => Promise<ApiResponse<T>>;
    delete: <T = any>(endpoint: string, headers?: Record<string, string>, options?: RequestOptions) => Promise<ApiResponse<T>>;
    patch: <T = any>(endpoint: string, data?: any, headers?: Record<string, string>, options?: RequestOptions) => Promise<ApiResponse<T>>;
    upload: <T = any>(
        endpoint: string,
        file: { uri: string; type: string; name: string },
        additionalData?: Record<string, any>,
        headers?: Record<string, string>,
        options?: RequestOptions
    ) => Promise<ApiResponse<T>>;
    /**
     * Several files in ONE multipart request, each under `fieldName` (Messages' photos,
     * DB 50: a send of up to ten pictures is one message, so it is one request).
     */
    uploadFiles: <T = any>(
        endpoint: string,
        files: { uri: string; type: string; name: string }[],
        fieldName: string,
        additionalData?: Record<string, any>,
        headers?: Record<string, string>,
        options?: RequestOptions
    ) => Promise<ApiResponse<T>>;
    setAuthToken: (token: string) => void;
    removeAuthToken: () => void;
    /**
     * The Authorization header for a request the app makes WITHOUT this client — an
     * <Image> of a private file the API streams (note attachments, inventory
     * documents). Read at call time, like every request here; empty when signed out.
     */
    authHeaders: () => Record<string, string>;
    /**
     * Which app this bundle is, straight from ApiConfig. Consumers that talk to the
     * API's per-app version gate (login, /check/version) read it from here rather
     * than importing an app-specific environment module into shared code.
     */
    appName?: AppName;
}

export const ApiClientContext = createContext<ApiClientContextType | undefined>(undefined);

interface ApiClientProviderProps {
    children: ReactNode;
    config: ApiConfig;
}

export const ApiClientProvider: React.FC<ApiClientProviderProps> = ({ 
    children, 
    config 
}) => {
    const errorHandlerContext = useContext(ErrorHandlerContext);
    // Without an ErrorHandlerProvider: the same mapping, unlogged (it used to echo the error's own
    // message, which for an unknown error could be the raw fetch text).
    const handleApiError = errorHandlerContext?.handleApiError || ((error: any) => failureResult(error, appErrorTexts));

    // Default headers with auth token support
    const defaultHeaders = useMemo(() => ({
        'Content-Type': 'application/json',
        ...config.headers,
    }), [config.headers]);

    /**
     * The auth token lives in a ref, and ONLY in a ref.
     *
     * `makeRequest` is a plain function rebuilt on every render, so reading a STATE
     * value binds whatever token existed in the render that produced the copy of
     * `get`/`post` a caller is holding. A caller that memoises its fetch
     * (`useCallback(..., [])` -- the usual cure for "useApiClient() returns new
     * functions every render, so my effect loops") then keeps sending the token
     * from before login, or from before the last refresh, for as long as its
     * component stays mounted: 401s on some calls while fresh closures in the same
     * burst get 200. The sibling project chased exactly that.
     *
     * A ref has one current value whichever render's closure asks. Nothing renders
     * off the token, so state bought nothing but the stale copies.
     */
    const authTokenRef = useRef<string | null>(null);

    // Set authorization header
    const setAuthToken = (token: string) => {
        authTokenRef.current = token;
    };

    // Remove authorization header
    const removeAuthToken = () => {
        authTokenRef.current = null;
    };

    // Make request helper
    const makeRequest = async (
        method: string,
        endpoint: string,
        data?: any,
        customHeaders?: Record<string, string>,
        options?: RequestOptions,
    ): Promise<Response> => {
        const url = `${config.baseUrl}${endpoint}`;
        // Offline mode refuses before anything is sent, so a request never half-leaves
        // the phone. Thrown like the network errors below, and named so the error
        // handler can say "offline mode is on" rather than "no connection".
        if (config.shouldBlockRequest?.(method, endpoint)) {
            console.log(`[ApiClient] ${method} ${url} refused: offline mode`);
            throw offlineRefusal(appErrorTexts);
        }
        // Method and URL only -- NEVER the body. It carried the password of every
        // sign-in, sign-up and password change into the device's system log
        // (logcat / os_log), in release builds too.
        console.log(`[ApiClient] ${method} ${url}`);
        const headers: Record<string, string> = {
            ...defaultHeaders,
            ...customHeaders,
        };

        // Add the auth token, read at SEND time (see authTokenRef). An explicit
        // Authorization in customHeaders wins: AuthProvider's profile fetch and
        // refreshToken read the token straight from storage and mean that one.
        const currentToken = authTokenRef.current;
        if (currentToken && !headers['Authorization']) {
            headers['Authorization'] = `Bearer ${currentToken}`;
        }

        const requestConfig: RequestInit = {
            method,
            headers,
        };

        if (data && method !== 'GET') {
            if (data instanceof FormData) {
                // Remove Content-Type for FormData to let the browser set it
                delete headers['Content-Type'];
                requestConfig.body = data;
            } else {
                requestConfig.body = JSON.stringify(data);
            }
        }

        const controller = new AbortController();
        const timeoutMs = options?.timeoutMs ?? config.timeout ?? 10000;
        const timeoutId = setTimeout(() => {
            console.warn(`[ApiClient] Aborting request after ${timeoutMs}ms timeout for ${url}`);
            try {
                controller.abort();
            } catch (e) {
                // Ignore abort errors
            }
        }, timeoutMs);
        requestConfig.signal = controller.signal;

        const startTime = Date.now();
        try {
            console.log(`[ApiClient] Starting ${method} request to ${url}...`);
            // React Native's FormData (a photo: `{ uri, name, type }`) goes through
            // XMLHttpRequest: on iOS / Android the global fetch is Expo's expo/fetch, which
            // throws "Unsupported FormDataPart implementation" for such a part before
            // sending anything (utils/xhrRequest.ts says why; task 42). Everything else uses fetch.
            const response = isNativeFormData(requestConfig.body)
                ? await xhrRequest(() => new XMLHttpRequest() as unknown as XhrLike, {
                    method, url, headers, body: requestConfig.body, signal: controller.signal,
                }) as unknown as Response
                : await fetch(url, requestConfig);
            const duration = Date.now() - startTime;
            clearTimeout(timeoutId);
            console.log(`[ApiClient] Response status: ${response.status} for ${method} ${url} (took ${duration}ms)`);
            const sentToken = /^Bearer (.+)$/.exec(headers['Authorization'] ?? '')?.[1];
            if (sentToken) sentTokens.set(response, sentToken);
            return response;
        } catch (error: any) {
            clearTimeout(timeoutId);
            console.error(`[ApiClient] Request failed for ${method} ${url}:`, error);
            
            // Thrown errors are surfaced to the user, so their `message` must stay generic -
            // no URLs, hosts or timings. Technical detail goes to `detail` (logs only): a timeout
            // (our own abort), a network failure (RN's and the browsers' wordings), anything else.
            // The mapping is utils/apiErrors.ts' requestFailure (pure, tested).
            const failure = requestFailure(error, { method, url, timeoutMs }, appErrorTexts);
            if (failure.name === 'TimeoutError') console.warn(`[ApiClient] Request timed out after ${timeoutMs}ms for ${url}`);
            if (failure.name === 'NetworkError') console.error(`[ApiClient] Network error - check if server is running at ${url}`);
            throw failure;
        }
    };

    // Handle response helper
    const handleResponse = async <T,>(response: Response): Promise<ApiResponse<T>> => {
        const contentType = response.headers.get('content-type');
        const isJson = contentType && contentType.includes('application/json');

        let responseData: any;
        if (isJson) {
            // A JSON content-type with an empty body (e.g. 204 No Content, or an
            // empty 200) makes response.json() throw "Unexpected end of input".
            // Read as text first and only parse when there's something to parse.
            const text = await response.text();
            responseData = text ? JSON.parse(text) : null;
        } else {
            responseData = await response.text();
        }

        // Maintenance (DB 23): a 503 whose message is the operator's own words.
        const maintenance = maintenanceMessage(response.status, responseData);
        if (maintenance !== null) config.onMaintenance?.(maintenance);
        else if (!response.ok) console.error(`[ApiClient] HTTP ${response.status}`, responseData);
        // Success, or the error text the user reads: utils/apiErrors.ts' responseResult (pure, tested).
        const result = responseResult<T>(response.status, responseData, appErrorTexts);
        // A 401 (4001 / 4002: the session is over on the server) to a call that carried a
        // token, whichever call: AuthProvider ends the session if that token is still its
        // login (task 43, weAndMe's 45). The caller still gets its error.
        const sentToken = sentTokens.get(response);
        if (response.status === 401 && sentToken) config.onUnauthorized?.(result.errorCode, sentToken);
        return result;
    };

    // GET request
    const get = async <T = any>(endpoint: string, headers?: Record<string, string>, options?: RequestOptions): Promise<ApiResponse<T>> => {
        try {
            const response = await makeRequest('GET', endpoint, undefined, headers, options);
            return await handleResponse<T>(response);
        } catch (error) {
            // nothing came back from the API: the caller may tell "not sent" from a refusal
            return { ...handleApiError(error, 'GET', endpoint), unreachable: true };
        }
    };

    // POST request
    const post = async <T = any>(
        endpoint: string,
        data?: any,
        headers?: Record<string, string>,
        options?: RequestOptions,
    ): Promise<ApiResponse<T>> => {
        try {
            const response = await makeRequest('POST', endpoint, data, headers, options);
            return await handleResponse<T>(response);
        } catch (error) {
            // nothing came back from the API: the caller may tell "not sent" from a refusal
            return { ...handleApiError(error, 'POST', endpoint), unreachable: true };
        }
    };

    // PUT request
    const put = async <T = any>(
        endpoint: string,
        data?: any,
        headers?: Record<string, string>,
        options?: RequestOptions,
    ): Promise<ApiResponse<T>> => {
        try {
            const response = await makeRequest('PUT', endpoint, data, headers, options);
            return await handleResponse<T>(response);
        } catch (error) {
            // nothing came back from the API: the caller may tell "not sent" from a refusal
            return { ...handleApiError(error, 'PUT', endpoint), unreachable: true };
        }
    };

    // DELETE request
    const deleteRequest = async <T = any>(endpoint: string, headers?: Record<string, string>, options?: RequestOptions): Promise<ApiResponse<T>> => {
        try {
            const response = await makeRequest('DELETE', endpoint, undefined, headers, options);
            return await handleResponse<T>(response);
        } catch (error) {
            // nothing came back from the API: the caller may tell "not sent" from a refusal
            return { ...handleApiError(error, 'DELETE', endpoint), unreachable: true };
        }
    };

    // PATCH request
    const patch = async <T = any>(
        endpoint: string,
        data?: any,
        headers?: Record<string, string>,
        options?: RequestOptions,
    ): Promise<ApiResponse<T>> => {
        try {
            const response = await makeRequest('PATCH', endpoint, data, headers, options);
            return await handleResponse<T>(response);
        } catch (error) {
            // nothing came back from the API: the caller may tell "not sent" from a refusal
            return { ...handleApiError(error, 'PATCH', endpoint), unreachable: true };
        }
    };

    // Upload file
    const upload = async <T = any>(
        endpoint: string,
        file: { uri: string; type: string; name: string },
        additionalData?: Record<string, any>,
        headers?: Record<string, string>,
        options?: RequestOptions,
    ): Promise<ApiResponse<T>> => {
        try {
            const formData = new FormData();
            formData.append('file', file as any);

            if (additionalData) {
                Object.keys(additionalData).forEach(key => {
                    formData.append(key, additionalData[key]);
                });
            }

            const response = await makeRequest('POST', endpoint, formData, {
                ...headers,
            }, options);

            return await handleResponse<T>(response);
        } catch (error) {
            // nothing came back from the API: the caller may tell "not sent" from a refusal
            return { ...handleApiError(error, 'UPLOAD', endpoint), unreachable: true };
        }
    };

    const uploadFiles = async <T = any>(
        endpoint: string,
        files: { uri: string; type: string; name: string }[],
        fieldName: string,
        additionalData?: Record<string, any>,
        headers?: Record<string, string>,
        options?: RequestOptions,
    ): Promise<ApiResponse<T>> => {
        try {
            const formData = new FormData();
            files.forEach((file) => { formData.append(fieldName, file as any); });
            if (additionalData) {
                Object.keys(additionalData).forEach(key => {
                    formData.append(key, additionalData[key]);
                });
            }
            const response = await makeRequest('POST', endpoint, formData, { ...headers }, options);
            return await handleResponse<T>(response);
        } catch (error) {
            // nothing came back from the API: the caller may tell "not sent" from a refusal
            return { ...handleApiError(error, 'UPLOAD', endpoint), unreachable: true };
        }
    };

    const authHeaders = (): Record<string, string> =>
        (authTokenRef.current ? { Authorization: `Bearer ${authTokenRef.current}` } : {});

    /**
     * A write, counted from its start until its answer is read (ApiConfig.onWriteChange; task 37, weAndMe's):
     * the phone app's restart into an over-the-air update waits while one is in flight. Reads are not counted.
     */
    const counted = <F extends (...args: any[]) => Promise<any>>(fn: F): F =>
        (async (...args: any[]) => {
            config.onWriteChange?.(1);
            try {
                return await fn(...args);
            } finally {
                config.onWriteChange?.(-1);
            }
        }) as F;

    const value: ApiClientContextType = {
        get,
        post: counted(post),
        put: counted(put),
        delete: counted(deleteRequest),
        patch: counted(patch),
        upload: counted(upload),
        uploadFiles: counted(uploadFiles),
        setAuthToken,
        removeAuthToken,
        authHeaders,
        appName: config.appName,
    };

    return (
        <ApiClientContext.Provider value={value}>
            {children}
        </ApiClientContext.Provider>
    );
};

export const useApiClient = (): ApiClientContextType => {
    const context = useContext(ApiClientContext);
    if (context === undefined) {
        throw new Error('useApiClient must be used within an ApiClientProvider');
    }
    return context;
};
