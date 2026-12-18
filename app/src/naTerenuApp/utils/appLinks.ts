import { screenForPath } from '../navigation/webRoutes';
import type { NavScreen } from '../stores/useAppNavigationStore';

/**
 * What a Na Terenu link points at, from its text (PLAN §1.5):
 *
 *   a club's sign-up form   https://<app host>/k/<slug>/upis     (app.naterenu.app, app.dev.…; in
 *                           the code profile any host on the app's web port)
 *                           naterenu[dev|code]://k/<slug>/upis   (the app's own scheme)
 *   a claim code            https://<app host>/p/<code>          (the club's letter, task 10)
 *   an invitation           naterenu[dev|code]://invite/<token>  (the site's /invite page, "Otvori
 *                           aplikaciju": a club role, a guardian link, a child's own account)
 *
 * The https links open the installed app through universal links / App Links (appLinks.js,
 * task 06); the web build reads the same paths from its address. Which path is which screen
 * is navigation/webRoutes.ts, the one table; only /k/ and /p/ are taken from a link (the
 * prefixes the app claims). Anything else is not ours.
 *
 * Pure (task 35, utils/__tests__/appLinks.test.ts): the caller passes this build's app host,
 * `configEnv().web.appUrl` (hooks/useAppLinks.ts).
 */
export type AppLink =
    | { kind: 'invite'; token: string }
    | { kind: 'screen'; screen: NavScreen };

const SCHEMES = ['naterenu', 'naterenudev', 'naterenucode'];
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** "https://h:1/a/b?x" -> { scheme, host, port, path: ['a', 'b'] } without a URL polyfill. */
const split = (text: string): { scheme: string; host: string; port: string; path: string[] } | null => {
    const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/i.exec(text.trim());
    if (!m) return null;
    const [hostPart, port = ''] = m[2].split(':');
    return { scheme: m[1].toLowerCase(), host: hostPart, port, path: m[3].split('/').filter(Boolean) };
};

const screenLink = (path: string[]): AppLink | null => {
    if (path[0] !== 'k' && path[0] !== 'p') return null;
    const screen = screenForPath('/' + path.join('/'));
    return screen ? { kind: 'screen', screen } : null;
};

export const parseAppLink = (text: string | null | undefined, appUrl: string): AppLink | null => {
    if (!text) return null;
    const u = split(text);
    if (!u) return null;
    if (SCHEMES.includes(u.scheme)) {
        // A scheme link has its first part where a host would be: naterenu://invite/<token>.
        const path = [u.host, ...u.path];
        if (path[0].toLowerCase() === 'invite') {
            return path[1] && UUID.test(path[1]) ? { kind: 'invite', token: path[1].toLowerCase() } : null;
        }
        return screenLink(path);
    }
    if (u.scheme !== 'https' && u.scheme !== 'http') return null;
    const app = split(appUrl);
    if (!app) return null;
    // The code profile: any host on the app's web port (the Mac's LAN address changes);
    // dev and prod: exactly the app host of this environment, https only.
    const ours = app.scheme === 'http' ? u.port === app.port : (u.scheme === 'https' && u.host.toLowerCase() === app.host.toLowerCase());
    // Invitations live on the site, not on the app host.
    return ours ? screenLink(u.path) : null;
};
