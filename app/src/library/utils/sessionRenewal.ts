/**
 * When the phone renews its login (task 38, eventDrawMe's task 23 -- the same file; the API's side: api/CLAUDE.md
 * "Sessions").
 *
 * The API gives the app ONE token of 30 days (AppName `naterenu`: the phone app and its web build), and
 * GET /refresh/token re-signs it for 30 more while it still verifies. So the app renews at every open: once the token
 * is an hour old (`RENEW_AFTER_MS`), the next start or return to the foreground renews it, and so does the 15-minute
 * timer while the app is in use. After any open the token has at least 30 days less an hour left: a phone opened once
 * in 29 days stays signed in, one left for 31 days signs in again. Until task 38 it renewed only in the token's last
 * hour, which with 8-hour tokens meant: not opened for 8 hours, sign in again.
 *
 * When the session ends (task 43 = weAndMe's task 45, from tempoLab's account code): `endsSession` is asked on every
 * 401 (a renewal refused, or any other call: signed out from another device, our admin's "sign out everywhere", a
 * password changed or reset, an erase), `keepsRenewal` before a renewed token is saved. AuthProvider calls both.
 *
 * Pure (no React Native), so `npm test` runs it: __tests__/sessionRenewal.test.ts.
 */

/** Renew a token once it is this old: at most one renewal per hour of use. */
export const RENEW_AFTER_MS = 60 * 60 * 1000;
/** Renew whatever its age once it has less than this left (a short token, an old API). */
export const RENEW_BEFORE_END_MS = 60 * 60 * 1000;

/**
 * A JWT's payload, NOT verified (the server does that): the app reads `exp`, `iat` and `userID` for its own
 * bookkeeping. null when it cannot be read.
 */
export const decodeJwtPayload = (token: string): Record<string, any> | null => {
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return null;
        // base64url -> base64
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        let json: string;
        if (typeof atob !== 'undefined') {
            // web / Hermes with atob
            json = decodeURIComponent(
                atob(base64)
                    .split('')
                    .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                    .join(''),
            );
        } else if (typeof (globalThis as any).Buffer !== 'undefined') {
            // Through globalThis: Node's Buffer is not declared for RN or the browser apps.
            json = (globalThis as any).Buffer.from(base64, 'base64').toString('utf-8');
        } else {
            return null;
        }
        return JSON.parse(json);
    } catch (e) {
        console.warn('Could not decode JWT payload:', e);
        return null;
    }
};

/**
 * Should the app renew this login now? Never once it has expired (nothing is left to renew with: the login screen);
 * always in its last hour; otherwise once it is an hour old. A token whose `iat` cannot be read is renewed only in its
 * last hour, as before.
 */
export function renewalDue(tokens: { accessToken: string; expiresAt: number }, nowMs: number): boolean {
    if (tokens.expiresAt <= nowMs) return false;
    if (tokens.expiresAt - nowMs <= RENEW_BEFORE_END_MS) return true;
    const iat = decodeJwtPayload(tokens.accessToken)?.iat;
    return typeof iat === 'number' && nowMs - iat * 1000 >= RENEW_AFTER_MS;
}

/**
 * A renewal refused with one of these means the session is over: signed out from another device, the password
 * changed or reset elsewhere, our admin's "sign out everywhere", the account erased, the token expired (the API
 * answers all of them 4002 on purpose; 4001 = no token). The app then forgets the login, as it does with an expired
 * one. Anything else (offline, offline mode, a timeout, a 5xx, maintenance) changes nothing: the next open tries again.
 */
export const sessionEndedBy = (errorCode: string | undefined): boolean => errorCode === '4001' || errorCode === '4002';

/**
 * End the session on this answer? A 4001 / 4002 to a call made with `sentToken` ends it at once, whichever call it was
 * (task 43, weAndMe's 45): until then the app stayed "signed in" with every call failing until its next renewal, up to
 * about 1 h 15 min. Only if `sentToken` is still the stored login (`storedToken`): an old call that answers after a
 * sign-out and a new sign-in must not sign the new one out, and once signed out there is nothing left to end.
 */
export const endsSession = (errorCode: string | undefined, sentToken: string | null | undefined, storedToken: string | null | undefined): boolean =>
    sessionEndedBy(errorCode) && !!sentToken && sentToken === storedToken;

/**
 * Keep the token a renewal brought? Only if the login it renewed (`renewedToken`) is still the stored one (task 43,
 * weAndMe's 45). Signed out while it was on its way (the stored login gone), or signed in again (another token):
 * dropped. Saving it anyway put a sign-out made offline back in the keychain, and the next cold start was signed in
 * again.
 */
export const keepsRenewal = (renewedToken: string, storedToken: string | null | undefined): boolean =>
    !!renewedToken && renewedToken === storedToken;
