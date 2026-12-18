import { IEnvConfigToken } from '../../configs/configEnv.interface';

/**
 * HOW LONG A SIGN-IN LASTS, PER APP (task 38, 2026-11-20; eventDrawMe's task 23, the same file apart from
 * the app's name; api/CLAUDE.md "Sessions").
 *
 * The phone app stays signed in while it is opened at least once in 30 days; the console and the site keep
 * their 8 hours. One token, as before: the lifetime is picked by the token's own `app` claim, which the
 * sign-in writes from the normalised AppName and every renewal copies (GET /refresh/token re-signs the
 * presented claims), so a renewed phone token gets 30 more days and a renewed console token 8 more hours.
 * A token with no `app` claim (minted before this, or by a client that sends no AppName) gets the short one.
 *
 * The values are the same in every app on this platform (eventDrawMe, tempoLab, weAndMe, Na Terenu, ...);
 * only the phone app's AppName is each app's own.
 */

/**
 * The AppName whose sign-in is long-lived: Na Terenu's app, on iOS, Android AND its web build (PLAN §1: the
 * web app is the same app and sends the same AppName, `naterenu`; common/misc/appVersion.ts APP_NAMES).
 * eventDrawMe's is 'app'.
 */
export const LONG_SESSION_APP = 'naterenu';

/**
 * The longest a token can live, in days, as UsersRecentlyErasedGet hard-codes it (`INTERVAL 31 DAY`): an
 * erased account's tokens must be refused for as long as any of them can verify, also after a restart.
 * sessionLifetime.spec.ts holds every profile to it.
 */
export const ERASED_LOOKBACK_DAYS = 31;

type Lifetimes = Pick<IEnvConfigToken, 'tokenExpiresIn' | 'appTokenExpiresIn'>;

/** The access token's `expiresIn` for these claims: the phone app's when `app` is LONG_SESSION_APP. */
export function accessTokenExpiresIn(conf: Lifetimes, claims: unknown): string {
    const app = (claims as { app?: unknown } | null | undefined)?.app;
    // `||`: a config without the key (an older .ts, a test stand-in) keeps the short one.
    return app === LONG_SESSION_APP ? (conf.appTokenExpiresIn || conf.tokenExpiresIn) : conf.tokenExpiresIn;
}
