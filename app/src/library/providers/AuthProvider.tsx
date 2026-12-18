import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
// Imported, never require()d (task 44, weAndMe's 50): Metro may give a require() i18next's CommonJS build and an import
// its ESM one, two instances, and only the app's (i18n/i18n.ts, an import) is started. ErrorHandlerProvider, imported
// just below, loads it at the top too. The app's __tests__/tsconfigPaths.test.ts holds it.
import i18n from 'i18next';
import { ApiClientContext } from './ApiClientProvider';
import { StorageContext } from './StorageProvider';
import { ErrorHandlerContext } from './ErrorHandlerProvider';
import { User, ApiResponse, AuthTokens } from '../types';
import { getDeviceInfo } from '../utils/deviceInfo';
// The login lives only in the token store (task 36, weAndMe's): the keychain on a phone,
// AsyncStorage (the browser's localStorage) on the web build.
import { tokenStore } from '../utils/appTokenStore';
// When the login is renewed (task 38, eventDrawMe's 23): pure, tested in utils/__tests__/sessionRenewal.test.ts.
import { decodeJwtPayload, endsSession, keepsRenewal, renewalDue } from '../utils/sessionRenewal';

// Every screen needs the API — there is no offline mode, and so no offline session
// window — so a lapsed token always means "back to the login screen".

interface AuthContextType {
    user: User | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    /**
     * The current access token, null while signed out: the login state the realtime socket
     * follows (App.tsx), renewed with the token. Requests get theirs from ApiClientProvider.
     */
    accessToken: string | null;
    login: (email: string, password: string) => Promise<ApiResponse<User>>;
    register: (userData: { email: string; password: string; name: string; phone?: string; acceptPrivacy: boolean; acceptTerms: boolean; locale?: string }) => Promise<ApiResponse<User>>;
    logout: () => Promise<void>;
    refreshUser: () => Promise<void>;
    refreshToken: () => Promise<ApiResponse<AuthTokens>>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
    children: ReactNode;
}

const USER_KEY = 'current_user';

/** Fallback token lifetime when the JWT carries no readable `exp`. */
const DEFAULT_TOKEN_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** How often a mounted, authenticated app re-checks whether the token needs renewing. */
const REFRESH_CHECK_INTERVAL_MS = 15 * 60 * 1000;

/** The mounted AuthProvider's answer to a 401 (task 43, weAndMe's 45); null while none is mounted. */
let unauthorizedHandler: ((code: string | undefined, token: string) => void) | null = null;

/**
 * ApiConfig.onUnauthorized for the app (App.tsx passes it): a 401 to a call sent with `token`.
 * The API client sits above AuthProvider (AllProviders), so it reaches the session through here.
 * The session ends if `token` is still the stored login (utils/sessionRenewal.ts `endsSession`).
 */
export const reportUnauthorized = (code: string | undefined, token: string): void => {
    unauthorizedHandler?.(code, token);
};

/** Shape of the row returned by GET /api/v1/user/profile/me (subset we need here). */
interface ProfileRow {
    Name?: string | null;
    Surname?: string | null;
    Email?: string | null;
    ProfilePicture?: string | null;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
    const apiClientContext = useContext(ApiClientContext);
    const storageContext = useContext(StorageContext);
    const errorHandlerContext = useContext(ErrorHandlerContext);

    if (!apiClientContext || !storageContext || !errorHandlerContext) {
        throw new Error('AuthProvider must be used within ApiClientProvider, StorageProvider, and ErrorHandlerProvider');
    }

    const { post, get: apiGet, delete: apiDelete, setAuthToken, removeAuthToken, appName } = apiClientContext;
    const { save, get, remove } = storageContext;
    const { handleAuthError } = errorHandlerContext;

    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [accessToken, setAccessToken] = useState<string | null>(null);

    useEffect(() => {
        checkAuthStatus();
    }, []);

    // The login: kept by the token store (never in AsyncStorage on a phone), handed to the API
    // client for every request and to the login state for the socket.
    const saveTokens = async (tokens: AuthTokens): Promise<void> => {
        try {
            await tokenStore.save(tokens);
            setAuthToken(tokens.accessToken);
            setAccessToken(tokens.accessToken);
        } catch (error) {
            handleAuthError(error, 'saveTokens');
            throw error; // Re-throw so caller knows it failed
        }
    };

    const getTokens = async (): Promise<AuthTokens | null> => {
        try {
            return await tokenStore.load();
        } catch (error) {
            handleAuthError(error, 'getTokens');
            return null;
        }
    };

    const clearTokens = async (): Promise<void> => {
        try {
            await tokenStore.save(null);
        } catch (error) {
            handleAuthError(error, 'clearTokens');
        }
        removeAuthToken();
        setAccessToken(null);
    };

    // Save user
    const saveUser = async (user: User): Promise<void> => {
        try {
            await save(USER_KEY, user);
        } catch (error) {
            handleAuthError(error, 'saveUser');
        }
    };

    // Clear user
    const clearUser = async (): Promise<void> => {
        try {
            await remove(USER_KEY);
        } catch (error) {
            handleAuthError(error, 'clearUser');
        }
    };

    /**
     * Build a User from the token payload (id, companyRole) plus the profile endpoint
     * (name, email, avatar). This API has no /auth/me — identity is split between the
     * JWT claims and GET /user/profile/me.
     */
    const fetchUserFromApi = async (accessToken: string): Promise<User | null> => {
        const payload = decodeJwtPayload(accessToken);
        const id = payload?.userID !== undefined && payload.userID !== null ? String(payload.userID) : '';
        if (!id) return null;

        // Pass the token explicitly: on a cold start ApiClientProvider's authToken state
        // may not be populated yet (it overrides this header whenever it is).
        const response = await apiGet<ProfileRow | null>('/api/v1/user/profile/me', {
            Authorization: `Bearer ${accessToken}`,
        });
        if (!response.success || !response.data) return null;

        const row = response.data;
        const email = row.Email ?? '';
        const name = `${row.Name ?? ''} ${row.Surname ?? ''}`.trim();
        return {
            id,
            email,
            name: name || email,
            avatar: row.ProfilePicture ?? undefined,
        };
    };

    // Check auth status
    const checkAuthStatus = async () => {
        try {
            const tokens = await getTokens();
            if (!tokens) {
                setIsLoading(false);
                return;
            }

            const now = Date.now();

            if (tokens.expiresAt <= now) {
                // The server re-issues a token only from a token that still verifies
                // (see refreshToken), so a lapsed session has nothing to salvage —
                // go straight to the login screen.
                await clearTokens();
                await clearUser();
                setIsLoading(false);
                return;
            } else {
                setAuthToken(tokens.accessToken);
                setAccessToken(tokens.accessToken);
            }

            // Get current user
            const currentUser = await get<User>(USER_KEY);
            if (currentUser) {
                setUser(currentUser);
            } else {
                // No cached user (cache cleared, or tokens restored onto a fresh install) —
                // rebuild it from the API.
                const rebuilt = await fetchUserFromApi(tokens.accessToken);
                if (rebuilt) {
                    setUser(rebuilt);
                    await saveUser(rebuilt);
                }
            }

            // Every start renews a token an hour old (task 38: the phone's 30 days count
            // from the last open), after the user is set, so a refusal (the session was
            // ended elsewhere) signs out what was just restored.
            if (renewalDue(tokens, Date.now())) {
                void refreshToken();
            }
        } catch (error) {
            console.error('Auth check failed:', error);
        } finally {
            setIsLoading(false);
        }
    };

    // Login
    const login = async (email: string, password: string): Promise<ApiResponse<User>> => {
        // Nothing about the credentials, the device or the response is logged here:
        // this used to print the e-mail, the device info and the whole login
        // response -- token included -- to the device log, in release builds too.
        setIsLoading(true);
        let loggedInUser: User | null = null;
        try {
            // Get device information
            const deviceInfo = await getDeviceInfo();
            // Prepare login payload matching API structure
            // AppName tells the API which app's min_required_version row to compare
            // AppVersion against — the apps release independently, so there is no one
            // global floor that fits them all. Left off when the host app configured
            // no appName; the API then falls back to the global row.
            const loginPayload = {
                Email: email,
                Password: password,
                DeviceId: deviceInfo.deviceId,
                DeviceInfo: deviceInfo.deviceInfo,
                AppVersion: deviceInfo.appVersion,
                ...(appName ? { AppName: appName } : {}),
            };

            // Make POST request to /api/v1/login
            // API returns: { Token, UserID, Email, Name, Surname, ... }
            // Make POST request to the backend login API route.
            // The API base URL (including backend IP address) should be set in apiConfig.baseUrl,
            // so post('/api/v1/login', ...) will use the configured backend base URL.
            // If you need to change the backend IP, update apiConfig.baseUrl in your provider setup.
            const response = await post<any>('/api/v1/login', loginPayload);
            
            if (response.success && response.data) {
                const apiData = response.data;
                
                // Validate Token exists
                if (!apiData.Token || typeof apiData.Token !== 'string') {
                    setIsLoading(false);
                    return { success: false, error: 'Invalid token received from server' };
                }
                
                // Transform API response to User format.
                //
                // `loggedInUser` exists because this local shadows the `user` STATE
                // variable, and the success return at the end of the function is
                // outside this block — so it used to hand back the state, which is
                // still null on a first login (setUser has not committed yet).
                const user: User = {
                    id: String(apiData.UserID || apiData.UserId || ''),
                    email: apiData.Email || '',
                    name: `${apiData.Name || ''} ${apiData.Surname || ''}`.trim() || apiData.Email || '',
                    avatar: undefined, // API doesn't provide avatar
                };
                
                // Validate user data
                if (!user.id || !user.email) {
                    setIsLoading(false);
                    return { success: false, error: 'Invalid user data received from server' };
                }
                
                // Decode JWT to get expiration (basic decode without verification)
                let expiresAt = Date.now() + DEFAULT_TOKEN_LIFETIME_MS;
                const payload = decodeJwtPayload(apiData.Token);
                if (payload) {
                    if (typeof payload.exp === 'number') {
                        expiresAt = payload.exp * 1000; // seconds -> ms
                    }
                } else {
                    console.warn('Could not decode token expiration, using default 24 hours');
                }

                // Transform to AuthTokens format
                const tokens: AuthTokens = {
                    accessToken: apiData.Token,
                    refreshToken: apiData.Token, // API doesn't provide separate refresh token, use same token
                    expiresAt: expiresAt,
                };
                
                
                await saveTokens(tokens);
                await saveUser(user);
                setUser(user);
                loggedInUser = user;

                // Soft "update available soon" warning surfaced by the server when the current
                // min_required_version expiration is within 30 days.
                // Not on the web: a reload there already gets the newest build, and there is
                // no store to open.
                if (apiData.versionExpireWarning === true && Platform.OS !== 'web') {
                    try {
                        // require lazily to avoid a circular i18n import in some build pipelines
                        // (i18next is imported at the top: a require() of it could be a second instance)
                        // eslint-disable-next-line @typescript-eslint/no-var-requires
                        const { Alert, Linking, Platform } = require('react-native');
                        // eslint-disable-next-line @typescript-eslint/no-var-requires
                        const Application = require('expo-application');
                        const t = (k: string) => i18n.t(k);
                        Alert.alert(
                            t('auth.updateSoonTitle'),
                            t('auth.updateSoonMsg'),
                            [
                                { text: 'OK', style: 'cancel' },
                                {
                                    text: t('auth.openStore'),
                                    onPress: () => {
                                        const id = Application.applicationId;
                                        if (Platform.OS === 'android' && id) {
                                            Linking.openURL(`market://details?id=${id}`).catch(() => {
                                                Linking.openURL(`https://play.google.com/store/apps/details?id=${id}`);
                                            });
                                        } else {
                                            Linking.openURL('https://apps.apple.com/');
                                        }
                                    },
                                },
                            ],
                        );
                    } catch (e) {
                        console.warn('[Auth] failed to show versionExpireWarning:', e);
                    }
                }
            } else {
                setIsLoading(false);
                return { success: false, error: response.error || 'Login failed', errorCode: response.errorCode };
            }

            setIsLoading(false);
            return { success: true, data: loggedInUser ?? undefined };
        } catch (error) {
            setIsLoading(false);
            return handleAuthError(error, 'login');
        }
    };

    // Register
    const register = async (userData: { email: string; password: string; name: string; phone?: string; acceptPrivacy: boolean; acceptTerms: boolean; locale?: string }): Promise<ApiResponse<User>> => {
        setIsLoading(true);
        try {
            const nameParts = userData.name.trim().split(/\s+/);
            const payload: Record<string, string | boolean> = {
                Email: userData.email,
                Password: userData.password,
                Name: nameParts[0] ?? '',
                Surname: nameParts.slice(1).join(' ') ?? '',
                // Consent (DB 22): the two ticks. The API records the PUBLISHED
                // versions itself -- no version is sent from here.
                AcceptPrivacy: userData.acceptPrivacy,
                AcceptTerms: userData.acceptTerms,
                Locale: (userData.locale ?? '').slice(0, 5),
                AppName: appName ?? '',
            };
            if (userData.phone) payload['Phone'] = userData.phone;
            const response = await post<boolean>('/api/v1/user/signup', payload);

            setIsLoading(false);
            if (response.success) {
                // Backend returns true — for email signup this means verification email sent.
                // For phone signup it also returns true (activated immediately) but phone login handles auth.
                return { success: true };
            } else {
                return { success: false, error: response.error || 'Registration failed' };
            }
        } catch (error) {
            setIsLoading(false);
            return handleAuthError(error, 'register');
        }
    };

    // Logout
    const logout = async (): Promise<void> => {
        setIsLoading(true);
        try {
            // The push token goes BEFORE the session does (as naRedu restored push): the
            // DELETE has to be authenticated, and clearAllAppData below wipes the stored
            // token. Done afterwards it would go out with no Authorization header and
            // nothing to send, the server would keep the row, and a signed-out phone would
            // keep receiving the old account's notifications. Capped at a few seconds, so
            // signing out never waits on a bad network. The console has its own
            // AuthProvider and never comes here.
            try {
                // eslint-disable-next-line @typescript-eslint/no-var-requires
                const { unregisterPushTokenForLogout } = require('../../naTerenuApp/utils/unregisterPushToken');
                await unregisterPushTokenForLogout(apiDelete);
            } catch { /* best-effort: the sign-out goes ahead */ }
            // Tell the server this session is over (DB 21), so a copy of the token stops
            // working too. Best effort and short: offline, or a server that does not
            // answer within 3 s, must not hold up signing out on this device.
            try {
                await Promise.race([
                    post('/api/v1/user/sessions/current/revoke', {}),
                    new Promise((resolve) => setTimeout(resolve, 3000)),
                ]);
            } catch { /* signing out locally goes ahead regardless */ }
            // Clear auth first so any store re-persist that races the wipe can't ride an authed session.
            await clearTokens();
            await clearUser();
            // Purge EVERYTHING else: offline data, downloaded maps, caches, drafts, queued drives,
            // subscription, nav stack, settings. Centralised so logout and Settings→Clear Data agree.
            try {
                const { clearAllAppData } = require('../../naTerenuApp/utils/clearAllAppData');
                await (clearAllAppData as (o?: { keepAuth?: boolean }) => Promise<void>)({ keepAuth: false });
            } catch { /* ignore if unavailable */ }
            setUser(null);
        } finally {
            setIsLoading(false);
        }
    };

    // The session is over: back to the sign-in, as a lapsed token is at a cold start. Only
    // the login goes (what clearAllAppData keeps at a sign-out stays too: the attendance
    // outbox's unsent taps go out after the next sign-in, as they did after an expired one).
    const endSession = async (): Promise<void> => {
        await clearTokens();
        await clearUser();
        setUser(null);
    };

    // A 4001 / 4002 to a call sent with `token`, a renewal or any other (task 43, weAndMe's 45):
    // the session ends at once, but only if `token` is still the stored login -- not a sign-in
    // made since.
    const endSessionFor = async (code: string | undefined, token: string): Promise<void> => {
        const current = await getTokens();
        if (endsSession(code, token, current?.accessToken)) await endSession();
    };
    const endSessionForRef = useRef(endSessionFor);
    endSessionForRef.current = endSessionFor;
    useEffect(() => {
        const handler = (code: string | undefined, token: string) => { void endSessionForRef.current(code, token); };
        unauthorizedHandler = handler;
        return () => {
            if (unauthorizedHandler === handler) unauthorizedHandler = null;
        };
    }, []);

    // Refresh token
    //
    // GET /refresh/token re-signs the *presented* token behind AuthGuard: there is no
    // separate long-lived refresh token (login returns one token, stored as both), so a
    // refresh only works while the current token still verifies. Once it has expired the
    // only path is a fresh login — we short-circuit instead of firing a doomed request.
    // The token of the app and its web build lasts 30 days and every renewal gives 30 more
    // (task 38; the API's api/CLAUDE.md "Sessions"); when to renew is utils/sessionRenewal.ts.
    // One renewal at a time: a start and a return to the foreground share it.
    const renewing = useRef<Promise<ApiResponse<AuthTokens>> | null>(null);
    const refreshToken = (): Promise<ApiResponse<AuthTokens>> => {
        if (!renewing.current) {
            renewing.current = renewToken().finally(() => { renewing.current = null; });
        }
        return renewing.current;
    };
    const renewToken = async (): Promise<ApiResponse<AuthTokens>> => {
        try {
            const tokens = await getTokens();
            if (!tokens) {
                return { success: false, error: 'No token available' };
            }
            if (tokens.expiresAt <= Date.now()) {
                return { success: false, error: 'Session expired' };
            }

            const response = await apiGet<string>('/api/v1/refresh/token', {
                Authorization: `Bearer ${tokens.accessToken}`,
            });

            // The endpoint returns the bare token as a JSON string.
            const newToken = typeof response.data === 'string'
                ? response.data.trim().replace(/^"|"$/g, '')
                : '';
            if (!response.success || !newToken) {
                // 4001 / 4002: the API says this session is over -- signed out from
                // another device, the password changed or reset, our admin's "sign out
                // everywhere", the account erased. Until task 38 the phone found out only
                // when its token ran out (8 hours); with 30 days it signs out here, at the
                // next open. Only if the token asked about is still the stored one (not a
                // sign-in made meanwhile). Offline, offline mode, a timeout or a server error
                // change nothing: the next open tries again. (The client's onUnauthorized
                // hears the same 401; ending the session twice is harmless.)
                await endSessionFor(response.errorCode, tokens.accessToken);
                return { success: false, error: response.error || 'Token refresh failed' };
            }

            // Signed out (or in again) while the renewal was on its way (task 43, weAndMe's 45):
            // its token is dropped. Saved anyway, a sign-out made offline came back at the next
            // cold start.
            const current = await getTokens();
            if (!keepsRenewal(tokens.accessToken, current?.accessToken)) {
                return { success: false, error: 'Signed out meanwhile' };
            }

            const payload = decodeJwtPayload(newToken);
            const refreshed: AuthTokens = {
                accessToken: newToken,
                refreshToken: newToken,
                expiresAt: typeof payload?.exp === 'number'
                    ? payload.exp * 1000
                    : Date.now() + DEFAULT_TOKEN_LIFETIME_MS,
            };
            await saveTokens(refreshed);
            return { success: true, data: refreshed };
        } catch (error) {
            return handleAuthError(error, 'refreshToken');
        }
    };

    // Refresh user
    const refreshUser = async (): Promise<void> => {
        try {
            const tokens = await getTokens();
            if (!tokens) return;
            const fresh = await fetchUserFromApi(tokens.accessToken);
            if (fresh) {
                setUser(fresh);
                await saveUser(fresh);
            }
        } catch (error) {
            console.error('Refresh user failed:', error);
        }
    };

    // A token can only be renewed while it is still valid, so the app renews at every
    // open rather than react to a 401: at a cold start (checkAuthStatus), on every return
    // to the foreground and every 15 minutes while it is in use (task 38). A token that ran
    // out while the app sat in the background goes to the sign-in, as at a cold start. On
    // the web build AppState follows the tab's visibility (react-native-web), so a tab
    // brought back renews too; a reload is a cold start. (A 401 on any call also ends the
    // session, task 43: reportUnauthorized above.)
    const isAuthed = !!user;
    useEffect(() => {
        if (!isAuthed) return;
        const tick = async () => {
            const tokens = await getTokens();
            if (!tokens) return;
            if (tokens.expiresAt <= Date.now()) {
                await endSession();
            } else if (renewalDue(tokens, Date.now())) {
                void refreshToken();
            }
        };
        const timer = setInterval(() => { void tick(); }, REFRESH_CHECK_INTERVAL_MS);
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') void tick();
        });
        return () => {
            clearInterval(timer);
            sub.remove();
        };
    }, [isAuthed]);

    const value: AuthContextType = {
        user,
        isLoading,
        isAuthenticated: !!user,
        accessToken,
        login,
        register,
        logout,
        refreshUser,
        refreshToken,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
