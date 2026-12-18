// appLinks.js -- "open in the app" for the app host's links (PLAN §1.5; task 06, naRedu's by
// way of mojaRunda's).
//
// The club's sign-up form is a web link, https://<app host>/k/<slug>/upis, and the claim code
// on a club's letter is https://<app host>/p/<code>. With the phone app installed, iOS
// (universal links) and Android (App Links) open them in the app instead of the browser -- but
// only when BOTH sides agree:
//   - the app claims the host: app.config.js turns this file into ios.associatedDomains
//     (applinks:<host>) and an Android intent filter with autoVerify for https://<host>/k/…
//     and /p/…;
//   - the host vouches for the app: scripts/postWebExport.js writes
//     dist/.well-known/apple-app-site-association and dist/.well-known/assetlinks.json from this
//     file, and the web app's deploy puts them on the app host.
// Without the app, or before the ids are real, the link simply opens the web app -- which is
// fine: everything works there too.
//
// Only dev and prod: the local `.code` build has no public host (its team, NXRVYNS26A, is the paid
// one since 2026-11: it could sign Associated Domains, there is just nothing to claim).
//
// THE IDS ARE THE SITE'S FILE, ../naTerenuWeb/appLinks.json (task 04): ONE place for the owner
// to fill in -- the paid Apple Team ID (NXRVYNS26A, filled in 2026-12-09) and the Android SHA-256
// fingerprints per profile (ORDERTODO.md; still placeholders until the first Android store build). The site serves its own pair for /invite/* with the same ids.
// A change there reaches a phone only with a new build (dev / prod), and the app host only with
// a new web export.
//
// The hosts are api/src/configs/hosts.ts `app` (PLAN §1.5). The bundle ids are app.config.js's
// (`baseId`, com.staronaut.naterenu since task 34) and hosts.ts `APP_IDS`: keep them alike
// (api/src/configs/hosts.spec.ts checks). Keep the paths in step with
// navigation/webRoutes.ts (/k/:slug/upis, /p/:code). /p/ is printed on the clubs' letters.

const ids = require('../naTerenuWeb/appLinks.json');

const PLACEHOLDER = /PLACEHOLDER/;

module.exports = {
    appleTeamId: ids.appleTeamId,

    /** Path prefixes the app opens: a club's sign-up form, a claim code. The rest stays in the browser. */
    pathPrefixes: ['/k/', '/p/'],

    variants: {
        development: {
            host: 'app.dev.naterenu.app',
            bundleId: 'com.staronaut.naterenu.dev',
            androidSha256: ids.androidSha256.development,
        },
        production: {
            host: 'app.naterenu.app',
            bundleId: 'com.staronaut.naterenu',
            androidSha256: ids.androidSha256.production,
        },
    },

    /** The variant for an EXPO_PUBLIC_APP_ENV value, or null (coding: no app links). */
    variantFor(env) {
        if (env === 'production' || env === 'prod') return this.variants.production;
        if (env === 'development' || env === 'dev') return this.variants.development;
        return null;
    },

    /** Which ids of a variant are still placeholders (scripts/postWebExport.js warns). */
    placeholdersIn(variant) {
        const left = [];
        if (PLACEHOLDER.test(this.appleTeamId)) left.push('appleTeamId');
        if (variant.androidSha256.some((f) => PLACEHOLDER.test(f))) left.push('androidSha256');
        return left;
    },
};
