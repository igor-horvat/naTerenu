/**
 * Every public host the API knows, in ONE place (PLAN §1.5).
 *
 * The domain is naterenu.app (registered 2026-12-09 at Namecheap; its Route 53 zone answers; PLAN
 * §1.5). Moving a host is a change here -- and on the server: the Apache vhosts, the
 * certificates and each home's .env (docs/RUNBOOK-environments.md) -- and nowhere else in the
 * code: the profiles build their CORS origins, cookie domains, mailed links and Swagger URL
 * from these.
 *
 *   api    the API behind Apache (this process listens on 127.0.0.1)
 *   app    the app's web build (`expo export --platform web`): the club's sign-up form
 *          (/k/<slug>/upis), the claim code (/p/<code>), and the whole app in a browser.
 *          PRINTED LETTERS WITH A CLAIM CODE POINT HERE: never change it once they exist.
 *   admin  our console (naTerenuSrv's staff build, dist/): our admin and the platform only
 *   klub   the clubs' console (naTerenuSrv's klub build, dist-klub/; task 75): a club's board (the
 *          president, the treasurer, the secretary) and the club's screens. Every link mailed to a
 *          board points here (fixLinks.klubLink)
 *   web    the site (naTerenuWeb): landing, a club's page (/k/<slug>), the slip by link
 *          (/u/<token>), legal texts, and every mailed link (/verifyemail/<uuid>,
 *          /newpassword/<uuid>, /invite/<token>)
 *   webAliases  more names of the site (www.)
 *
 * Links already mailed or printed keep the old host: when a host moves, the old one has to
 * keep answering (a redirect) until those links have expired.
 */
export interface IPublicHosts {
    api: string;
    app: string;
    admin: string;
    klub: string;
    web: string;
    webAliases: string[];
}

export const HOSTS_PROD: IPublicHosts = {
    api:        'api.naterenu.app',
    app:        'app.naterenu.app',
    admin:      'admin.naterenu.app',
    klub:       'klub.naterenu.app',
    web:        'naterenu.app',
    webAliases: ['www.naterenu.app'],
};

export const HOSTS_DEV: IPublicHosts = {
    api:        'api.dev.naterenu.app',
    app:        'app.dev.naterenu.app',
    admin:      'admin.dev.naterenu.app',
    klub:       'klub.dev.naterenu.app',
    web:        'dev.naterenu.app',
    webAliases: [],
};

/**
 * The local profile (PLAN §1.3; ~/_mycode/_docs/PORTS.txt, the naTerenu rows): the API on
 * 5190, the app on Metro 8095 (also `npm run web`) and its web build's preview on 4975, srv
 * (our admin's build) on 5973 (Vite) / 4973 (preview), klub (the clubs' build of the same
 * console, task 75) on 5975 / 4976, the site on 5974 / 4974.
 */
export const LOCAL = {
    api:        'http://localhost:5190',
    app:        'http://localhost:8095',
    appPreview: 'http://localhost:4975',
    srv:        'http://localhost:5973',
    srvPreview: 'http://localhost:4973',
    klub:       'http://localhost:5975',
    klubPreview: 'http://localhost:4976',
    web:        'http://localhost:5974',
    webPreview: 'http://localhost:4974',
} as const;

/** The site locally: every mailed link lands here (the Vite dev server). */
export const WEB_LOCAL = LOCAL.web;

/**
 * The app's identity (PLAN §1.2): the bundle id / Android package per profile (.dev, .code:
 * suffixes ported from weAndMe), decided 2026-11-19 (PLAN §8 decision 13; hr.naterenu.app until task 34)
 * and permanent after the first store build. The same strings are the app's app.config.js `baseId`,
 * appLinks.js and getTheApp.ts, and the site's vite.config.ts (hosts.spec.ts holds the five together).
 * The URL scheme is still a placeholder until the name is checked.
 */
export const APP_IDS = {
    prod: 'com.staronaut.naterenu',
    dev:  'com.staronaut.naterenu.dev',
    code: 'com.staronaut.naterenu.code',
} as const;
export const APP_SCHEME = 'naterenu';
