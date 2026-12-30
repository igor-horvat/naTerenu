import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiClientContext } from '@library/providers/ApiClientProvider';
import type { ApiResponse, AuthTokens } from '@library/types';
import { getDeviceInfo } from '@/utils/deviceInfo';
import { clearReauth } from '@/utils/reauth';
import i18n from '@/i18n';
import { isBoardOf, type MyClubs } from '@library/services/clubsService';
import { IS_KLUB, type ConsoleKind } from '@/environment/console';

// Web counterpart of @library/providers/AuthProvider, which is AsyncStorage +
// Keychain + expo-device and therefore native-only.
//
// Two things make this materially different from the mobile one, not just a port:
//
//  1. THE CONSOLE'S GATE (Na Terenu, task 03; by the build since task 75,
//     environment/console.ts). A club role is per (user, club), never in the token, and
//     POST /login authenticates anyone with valid credentials, so authorisation is a
//     separate step, GET /clubs with the new token:
//
//       account                            klub (the clubs')            admin (ours)
//       president, treasurer, secretary    in                           refused, link to klub
//       coach, team manager (no board)     in, lands on /app-only       refused, /app-only's words
//       ours (Role <= 1), on no board      refused, link to admin       in
//       ours and on a board                in, only their own clubs     in, without the club menu
//       parent, player                     refused, today's words       refused, today's words
//
//     Every refusal revokes the session it just made on the server and stores nothing.
//     The API stays the real boundary: these only decide what a browser is shown.
//
//  2. NO TOKEN REFRESH. The API only issues a refresh token when
//     cookie.useSecretCookie is true, and it is false in every profile
//     (the API/src/configs/configEnv.{code,dev}.ts). There is nothing to
//     refresh with, so an expired token means re-login. The mobile provider's
//     refresh path is dead code in practice; not carrying it over keeps this honest.

// Users.Role: 0 = admin, 1 = admin-area login, 2 = regular user.
// See the API/docs/ROLEGUIDE.md. The API's RolesGuard applies the same
// boundary to @Roles('admin') endpoints, so the client gate and the server gate
// agree — this one only exists to fail fast with a readable message.
const ADMIN_ROLE_MAX = 1;

export const isAdminRole = (role: number | null | undefined): boolean =>
    typeof role === 'number' && Number.isFinite(role) && role <= ADMIN_ROLE_MAX;

/** Our admin (PLAN §2.1): Users.Role 0 exactly. Clubs, their status, plans and contracts are theirs (the procs check 0). */
export const isOurAdminRole = (role: number | null | undefined): boolean => role === 0;

const TOKEN_KEY = 'naterenusrv_auth_tokens';
const USER_KEY = 'naterenusrv_auth_user';

// 8h matches the API's access-token expiry; only used if `exp` can't be read.
const DEFAULT_SESSION_MS = 8 * 60 * 60 * 1000;

/**
 * Sign out after this long without a pointer, a key or a scroll (busLineSrv's rule).
 *
 * WHAT THIS PROTECTS. It closes the likely hole: an unlocked console left open on a
 * desk, in a product where a few clicks erase an account or close the platform. It is
 * a real sign-out on the server too (see `logout`): the session is revoked, so a copy
 * of the token taken earlier stops working with it.
 *
 * Thirty minutes against an eight-hour token: long enough to read a ticket and come
 * back with a coffee, short enough that the screen is not still logged in after
 * lunch.
 */
const IDLE_LIMIT_MS = 30 * 60 * 1000;

/** How long the warning is on screen before the sign-out actually happens. */
const IDLE_WARNING_MS = 60 * 1000;

/**
 * Activity is sampled, not counted. A mousemove handler that wrote state on every
 * event would re-render the tree hundreds of times a minute to learn one fact; this
 * writes a timestamp and the timer reads it.
 */
const IDLE_EVENTS = ['mousedown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

export interface AdminUser {
    userID: number;
    email: string;
    name: string;
    surname: string;
    role: number;
    langID: number | null;
    themeID: number | null;
}

/**
 * The sign-in's answer. A refusal may name where this account belongs (task 75): `goTo` the other console (the login screen
 * links to it), `appOnly` a coach or a team manager on admin (the login screen says /app-only's words).
 */
export type LoginResult = ApiResponse<AdminUser> & { goTo?: ConsoleKind; appOnly?: boolean };

interface AuthContextType {
    user: AdminUser | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    login: (email: string, password: string) => Promise<LoginResult>;
    logout: () => void;
    /** Warning the API attached to a successful login (e.g. password about to expire). */
    loginNotice: string | null;
    /** Seconds until an idle sign-out, or null when nobody is being warned. */
    idleWarning: number | null;
    /** "I am still here" — dismisses the warning and restarts the idle clock. */
    staySignedIn: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Read `exp` out of the JWT payload so the session dies exactly when the token
// does. Purely informational — the API is the authority; this only decides when to
// stop sending a token we already know is stale.
const decodeTokenExpiry = (token: string): number | null => {
    try {
        const payload = token.split('.')[1];
        if (!payload) return null;
        const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
        const exp = (JSON.parse(json) as { exp?: number }).exp;
        return typeof exp === 'number' ? exp * 1000 : null;
    } catch {
        return null;
    }
};

const readStored = <T,>(key: string): T | null => {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : null;
    } catch {
        return null;
    }
};

const writeStored = (key: string, value: unknown): void => {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch { /* private mode / quota — session just won't survive a reload */ }
};

const clearStored = (): void => {
    try {
        window.localStorage.removeItem(TOKEN_KEY);
        window.localStorage.removeItem(USER_KEY);
    } catch { /* ignore */ }
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const apiClientContext = useContext(ApiClientContext);
    if (!apiClientContext) {
        throw new Error('AuthProvider must be used within an ApiClientProvider');
    }
    const { get, post, setAuthToken, removeAuthToken } = apiClientContext;

    const [user, setUser] = useState<AdminUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loginNotice, setLoginNotice] = useState<string | null>(null);
    const [idleWarning, setIdleWarning] = useState<number | null>(null);

    const logout = useCallback(() => {
        // Tell the server first (POST /user/sessions/current/revoke), so a copy of the
        // token taken earlier -- a shared machine, an extension, a request copied out of
        // devtools -- stops working too instead of living out its eight hours.
        //
        // The token is read from storage and sent EXPLICITLY, because the lines below
        // forget it before the request has gone. Fire and forget: signing out never
        // waits on the network, and a failed revoke (offline) leaves the old behaviour
        // -- the token simply expires. An expired token is not sent at all: the timer
        // below calls this at expiry.
        const tokens = readStored<AuthTokens>(TOKEN_KEY);
        if (tokens?.accessToken && tokens.expiresAt > Date.now()) {
            void post(
                '/api/v1/user/sessions/current/revoke', {},
                { Authorization: `Bearer ${tokens.accessToken}` },
                { timeoutMs: 5000 },
            );
        }
        // A live password-confirmation window must not outlast the session it was
        // granted in — the next person at this keyboard is not the one who typed it.
        clearReauth();
        clearStored();
        removeAuthToken();
        setUser(null);
        setLoginNotice(null);
    }, [post, removeAuthToken]);

    // Restore a session on load. No API round-trip: the stored token either has
    // life left in it or it doesn't, and the first real request will 401 if the
    // server disagrees.
    useEffect(() => {
        const tokens = readStored<AuthTokens>(TOKEN_KEY);
        const stored = readStored<AdminUser>(USER_KEY);

        if (!tokens?.accessToken || tokens.expiresAt <= Date.now()) {
            if (tokens) clearStored();
            setIsLoading(false);
            return;
        }

        // A stored session carries no claim the API trusts: the club part re-reads
        // GET /clubs (ClubProvider, RequireConsole) and the admin endpoints check the
        // role on every call.
        if (!stored) {
            clearStored();
            setIsLoading(false);
            return;
        }

        setAuthToken(tokens.accessToken);
        setUser(stored);
        setIsLoading(false);
        // setAuthToken is recreated each render by ApiClientProvider; this effect is
        // a one-shot restore, so it deliberately does not depend on it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Expire the session in place, so a tab left open overnight lands on /login
    // instead of firing doomed requests.
    useEffect(() => {
        if (!user) return;
        const tokens = readStored<AuthTokens>(TOKEN_KEY);
        if (!tokens) return;

        const msLeft = tokens.expiresAt - Date.now();
        if (msLeft <= 0) {
            logout();
            return;
        }
        // setTimeout saturates above ~24.8 days; the cap keeps it well inside that.
        const timer = window.setTimeout(logout, Math.min(msLeft, DEFAULT_SESSION_MS));
        return () => window.clearTimeout(timer);
    }, [user, logout]);

    // Idle sign-out. See IDLE_LIMIT_MS for what this does and does not protect.
    //
    // The warning matters as much as the timeout: signing somebody out mid-sentence
    // with no notice is how a console teaches people to keep a second tab open, or to
    // pick a longer timeout and never think about it again.
    useEffect(() => {
        if (!user) return;

        const lastActive = { at: Date.now() };
        const touch = () => {
            lastActive.at = Date.now();
            // Only clears a warning that is showing; the common path writes nothing.
            setIdleWarning((w) => (w === null ? w : null));
        };

        IDLE_EVENTS.forEach((e) => window.addEventListener(e, touch, { passive: true }));
        // A tab brought back to the front counts as activity, which is what stops a
        // background tab from signing the foreground one out.
        const onVisible = () => { if (document.visibilityState === 'visible') touch(); };
        document.addEventListener('visibilitychange', onVisible);

        const timer = window.setInterval(() => {
            const idleFor = Date.now() - lastActive.at;
            if (idleFor >= IDLE_LIMIT_MS) {
                setIdleWarning(null);
                logout();
                setLoginNotice(i18n.t('srv:shell.idleSignedOut'));
                return;
            }
            if (idleFor >= IDLE_LIMIT_MS - IDLE_WARNING_MS) {
                setIdleWarning(Math.ceil((IDLE_LIMIT_MS - idleFor) / 1000));
            }
        }, 5000);

        return () => {
            IDLE_EVENTS.forEach((e) => window.removeEventListener(e, touch));
            document.removeEventListener('visibilitychange', onVisible);
            window.clearInterval(timer);
        };
    }, [user, logout]);

    /**
     * Dismisses the warning. It dispatches a real event rather than poking the timer
     * directly, so the one listener above stays the single definition of "active" —
     * two ways to reset the clock is how one of them drifts.
     */
    const staySignedIn = useCallback(() => {
        setIdleWarning(null);
        window.dispatchEvent(new Event('mousedown'));
    }, []);

    const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
        setIsLoading(true);
        setLoginNotice(null);
        try {
            const device = getDeviceInfo();
            // AppName picks the console's own AppConfig.min_required_version_srv row.
            // Without it the API compares this build's version against the global floor,
            // which tracks the phone app and is always ahead of the console's version
            // line — that is what used to fail every login here with 4035.
            const response = await post<Record<string, any>>('/api/v1/login', {
                Email: email.trim(),
                Password: password,
                DeviceId: device.deviceId,
                DeviceInfo: device.deviceInfo,
                AppVersion: device.appVersion,
                AppName: 'srv',
            });

            if (!response.success || !response.data) {
                return { success: false, error: response.error, errorCode: response.errorCode };
            }

            const data = response.data;
            if (!data.Token || typeof data.Token !== 'string') {
                return { success: false, error: i18n.t('srv:shell.noToken') };
            }

            const role = Number(data.Role);

            // THE GATE (the table at the top). Credentials were fine; may this account be here, in THIS build? GET /clubs
            // with the new token sent explicitly -- nothing is handed to the API client yet. A refusal revokes the session
            // it just made and stores nothing.
            const auth = { Authorization: `Bearer ${data.Token}` };
            const refuse = (result: LoginResult): LoginResult => {
                void post('/api/v1/user/sessions/current/revoke', {}, auth, { timeoutMs: 5000 });
                return result;
            };
            if (IS_KLUB || !isAdminRole(role)) {
                const mine = await get<MyClubs>('/api/v1/clubs', auth);
                if (!mine.success) return refuse({ success: false, error: mine.error ?? i18n.t('common.error', { ns: 'srv' }) });
                const clubs = mine.data?.clubs ?? [];
                const onBoard = clubs.some(isBoardOf);
                if (IS_KLUB) {
                    // A board role: in (our admin too, for those clubs). A coach / team manager: in, RequireConsole sends
                    // them to /app-only. Our admin on no board: refused, to admin. Anybody else: today's words.
                    if (!onBoard && isAdminRole(role)) return refuse({ success: false, error: i18n.t('srv:klubBrand.oursGoAdmin'), goTo: 'staff' });
                    if (clubs.length === 0) return refuse({ success: false, error: i18n.t('srv:shell.notAllowed') });
                } else {
                    // Ours only: a board goes to klub, a coach / team manager reads /app-only's words, anybody else today's.
                    if (onBoard) return refuse({ success: false, error: i18n.t('srv:staffBrand.boardGoKlub'), goTo: 'klub' });
                    if (clubs.length > 0) return refuse({ success: false, error: i18n.t('srv:appOnly.body'), appOnly: true });
                    return refuse({ success: false, error: i18n.t('srv:shell.notAllowed') });
                }
            }

            const authUser: AdminUser = {
                userID: Number(data.UserID ?? 0),
                email: String(data.Email ?? email),
                name: String(data.Name ?? ''),
                surname: String(data.Surname ?? ''),
                role,
                langID: data.LangID != null ? Number(data.LangID) : null,
                themeID: data.ThemeID != null ? Number(data.ThemeID) : null,
            };

            const tokens: AuthTokens = {
                accessToken: data.Token,
                refreshToken: '', // never issued: cookie.useSecretCookie is false
                expiresAt: decodeTokenExpiry(data.Token) ?? Date.now() + DEFAULT_SESSION_MS,
            };

            // A proof is bound to the session it was issued in; one left over from
            // before this sign-in would only be refused. Start clean.
            clearReauth();
            writeStored(TOKEN_KEY, tokens);
            writeStored(USER_KEY, authUser);
            setAuthToken(tokens.accessToken);
            setUser(authUser);

            // e.g. 3000 "password expires soon" or 3002 "app version expires soon".
            if (typeof data.Message === 'string' && data.Message.trim()) {
                setLoginNotice(data.Message);
            }

            return { success: true, data: authUser };
        } finally {
            setIsLoading(false);
        }
    }, [get, post, setAuthToken]);

    const value = useMemo<AuthContextType>(() => ({
        user,
        isLoading,
        isAuthenticated: user !== null,
        login,
        logout,
        loginNotice,
        idleWarning,
        staySignedIn,
    }), [user, isLoading, login, logout, loginNotice, idleWarning, staySignedIn]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
