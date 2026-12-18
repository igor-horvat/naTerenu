// app.config.js — dynamic config that varies bundle ID and display name
// per build profile. EAS sets EXPO_PUBLIC_APP_ENV via eas.json's `env` block;
// locally, package.json scripts set it as an inline env var.
//
// Three side-by-side variants (PLAN §1.2):
//   coding      → com.staronaut.naterenu.code   (local dev client, Metro on 8095)
//   development → com.staronaut.naterenu.dev    (TestFlight / internal testing)
//   production  → com.staronaut.naterenu        (App Store, Google Play)
// The bundle id (the same string is the Android package) was hr.naterenu.app until task 34
// (2026-11-20): every public app with no App Store Connect record moves to com.staronaut.<app>
// before its first store build (the owner, 2026-11-19, ~/_mycode/_docs/BUILD-SCHEMA.md §4; PLAN
// §8 decision 13). It never changes after the first store build.
//
// Ported from weAndMe's app.config.js by way of mojaRunda's (2026-11-11, task 05); push as naRedu restored it.
//
// EAS (task 28, 2026-11-13; busLine 0.4.6 and weAndMe task 24 are the model): ONE EAS PROJECT
// PER ENVIRONMENT, in the EAS_PROJECTS table below -- `dev` (Na Terenu Dev: TestFlight / internal
// testing) first, `prod` (the stores) only when development is finished. Never one project for
// both: a prod build must never load a dev bundle. THE DEV ONE EXISTS SINCE 2026-12-11
// (@staronauts-team/naterenu-app-dev); prod's id is still empty, so the production variant has
// updates OFF, no update URL and no projectId (push tokens, services/pushNotifications.ts, need
// one: until then that variant asks for none). Both projects
// belong to the Expo team `staronauts-team` (task 34; BUILD-SCHEMA.md §4): the table's `owner`
// and app.json's `"owner"`, so `eas init` creates them there and never under a personal account.
//
// Creating one is the owner's (PLAN §10 step 14; PUBLISHNEWdev.md › C, "When the dev / prod EAS
// project is created"), once per environment, in this directory, signed in to an Expo account
// that is a member of `staronauts-team`, WITH THE ENV SET so eas-cli reads that variant's slug:
//     EXPO_PUBLIC_APP_ENV=development npx eas init       (later EXPO_PUBLIC_APP_ENV=production)
// `eas init` creates the project on expo.dev and then CANNOT write its id into this dynamic
// config (eas-cli 23: it tries app.json, sees this file override extra.eas.projectId, rolls
// app.json back and stops with "set extra.eas.projectId in app.config.js"). Copy the id it
// printed into EAS_PROJECTS.<env>.projectId by hand: that one line turns on the projectId and
// EAS Update for that environment, with nothing else to edit. Never `eas update:configure`: it
// writes ONE static `updates.url` into app.json, for every variant.
//
// Universal links / App Links for the app host's /k/<slug>/upis (a club's sign-up form) and
// /p/<code> (a claim code) (task 06): appLinks.js, with the Team ID and fingerprints as
// placeholders (the site's appLinks.json). Development and production only.

const os = require('os');
const appLinks = require('./appLinks');

// The Mac's LAN IPv4 (en0 first, else any non-internal one), recorded as
// `extra.devApiHost` for the coding profile's API URL (configEnv.code.ts). This
// file runs on every prebuild AND every Metro start, so the address is the one
// the Mac has right now. DEV_API_HOST overrides it.
const lanIPv4 = () => {
    const nets = os.networkInterfaces();
    const names = ['en0', ...Object.keys(nets).filter((n) => n !== 'en0')];
    for (const name of names) {
        for (const net of nets[name] || []) {
            const v4 = net.family === 'IPv4' || net.family === 4;
            if (v4 && !net.internal) return net.address;
        }
    }
    return null;
};

module.exports = ({ config }) => {
    // NODE_ENV is not consulted: Expo sets it to `development` for the dev
    // server, which would silently stamp the `.dev` bundle ID on a local run.
    // Every npm script and every EAS profile sets EXPO_PUBLIC_APP_ENV explicitly,
    // so the fallback below only fires when the bundler or `expo prebuild` is
    // invoked by hand. That fallback is `coding`, matching configEnv.ts's default
    // branch: a release build that lost its env block carries a `.code` bundle ID
    // and is rejected, rather than shipping pointed at a laptop on the LAN.
    const env = process.env.EXPO_PUBLIC_APP_ENV || 'coding';

    // The scheme matches what the site's invitation page opens (naTerenuWeb,
    // "Otvori aplikaciju": naterenu[dev|code]://).
    const variants = {
        coding:      { suffix: '.code', name: 'Na Terenu Code', scheme: 'naterenucode' },
        code:        { suffix: '.code', name: 'Na Terenu Code', scheme: 'naterenucode' },
        development: { suffix: '.dev',  name: 'Na Terenu Dev',  scheme: 'naterenudev'  },
        dev:         { suffix: '.dev',  name: 'Na Terenu Dev',  scheme: 'naterenudev'  },
        production:  { suffix: '',      name: 'Na Terenu',      scheme: 'naterenu'     },
        prod:        { suffix: '',      name: 'Na Terenu',      scheme: 'naterenu'     },
    };

    const variant = variants[env] || variants.coding;
    const baseId = 'com.staronaut.naterenu';
    const isCoding = variant === variants.coding || variant === variants.code;

    // Signing team for LOCAL builds (`npm run ios:device`), so `prebuild --clean`
    // does not wipe the team picked in Xcode. Only the `.code` variant: the
    // TestFlight / App Store variants are signed by EAS with the paid team.
    // NXRVYNS26A is the PAID team (Apple Developer Program) of igor.ihorvat@gmail.com
    // -- the same id the free Personal Team had; ~/_mycode/_docs/MIGRATION-PLAN.md D1,
    // answered 2026-11-02; this note said "free" until 2026-12-09. EAS signs the
    // store variants with it too (eas.json `submit.*.ios.appleTeamId`, the site's
    // appLinks.json). APPLE_TEAM_ID overrides it.
    const localTeamId = process.env.APPLE_TEAM_ID || 'NXRVYNS26A';

    // Push notifications (expo-notifications), as naRedu restored them. Its config
    // plugin writes the iOS `aps-environment` entitlement, which a free Personal Team
    // cannot sign. So the local `.code` build goes without the plugin unless PUSH=1
    // (the team above is paid, so PUSH=1 can sign it; left opt-in so a cable build
    // stays as it was); the TestFlight / store variants
    // always have it. The same flag reaches the app as `extra.push`: without it
    // services/pushNotifications.ts asks for no permission and registers no token, and
    // the Alerts list still works through the socket and polling.
    const push = !isCoding || process.env.PUSH === '1';

    // Where an iPhone gets a newer build of THIS variant, for the "Update" buttons
    // (library/utils/storeLink.ts). Android needs nothing here: the Play listing is
    // found by the package name.
    //   iosAppId    the App Store Connect "Apple ID" of the variant's app record -- none
    //               exists yet (the owner creates them), so null: the App Store's front
    //               page, or the server's store_url_ios when set.
    //   testflight  true while the variant reaches people through TestFlight only.
    const iosStore = {
        coding:      { iosAppId: null, testflight: false },
        code:        { iosAppId: null, testflight: false },
        development: { iosAppId: '6848823202', testflight: true  },
        dev:         { iosAppId: '6848823202', testflight: true  },
        production:  { iosAppId: null, testflight: false },
        prod:        { iosAppId: null, testflight: false },
    };

    // Plain HTTP to the laptop's API (the LAN address, environment/configEnv.code.ts)
    // for the LOCAL variant only. dev and prod talk to https:// hosts only.
    const infoPlist = { ...(config.ios && config.ios.infoPlist) };
    delete infoPlist.NSAppTransportSecurity;
    if (isCoding) {
        infoPlist.NSAppTransportSecurity = {
            NSAllowsLocalNetworking: true,
            NSExceptionDomains: {
                localhost: { NSExceptionAllowsInsecureHTTPLoads: true },
            },
        };
    }

    // EAS PROJECTS (task 28). Each environment has its own project on expo.dev, with its own
    // builds, credentials, push identity and updates:
    //   projectId  '' until the project exists; then the id `eas init` printed (see the top).
    //   slug       the project's slug. NOT a free local string like `name` or `scheme`: eas-cli
    //              hard-throws when the slug disagrees with the project the id names, so each
    //              pair goes together and must equal what `eas project:info` reports. It is set
    //              here BEFORE `eas init`, which creates the project under it.
    //   owner      the Expo team `staronauts-team` for both (task 34; BUILD-SCHEMA.md §4: every
    //              public app), set BEFORE `eas init`, which creates the project under it. Like
    //              the slug, not a free local string: eas-cli hard-throws when the config's owner
    //              disagrees with the project's, and without an owner it would use whatever
    //              account it is signed in to. app.json's `"owner"` says the same (checked below).
    const EAS_PROJECTS = {
        dev:  { owner: 'staronauts-team', slug: 'naterenu-app-dev', projectId: '26e5f2cd-5118-4d58-a712-b71909c8e452' },
        prod: { owner: 'staronauts-team', slug: 'naterenu-app',     projectId: '' },
    };
    // The project follows the BUNDLE ID: the bare com.staronaut.naterenu is prod, every suffixed one
    // dev (.dev, and .code: the local dev client and `eas build --profile coding`). An unknown env
    // falls back to `coding` above, so to dev too. The prod variant NEVER takes the dev project,
    // not even while its own id is empty: it then has no project at all.
    //
    // `eas build` (and `eas credentials` after its profile prompt) read this file with the build
    // profile's env (eas.json). `eas submit` and every `eas update:*` DO NOT: they use the shell's
    // env (eas-cli submit.js: "this command doesn't make use of env when getting the project
    // config"), and with none they resolve `coding`, so the dev project. Hence the `submit:*` and
    // `update:*` scripts in package.json set EXPO_PUBLIC_APP_ENV themselves.
    const easProject = variant.suffix === '' ? EAS_PROJECTS.prod : EAS_PROJECTS.dev;
    // app.json's `"owner"` is what an `eas` command sees if it ever reads the static file; this
    // table is what every build and update uses. One value in two places, so a hand edit of one
    // alone stops here instead of creating a project somewhere else (task 34, as mojaRunda's).
    if (config.owner && config.owner !== easProject.owner) {
        throw new Error(
            `app.config.js: app.json has "owner": "${config.owner}", EAS_PROJECTS says `
            + `"${easProject.owner}". Make them the same.`,
        );
    }

    // EAS Update (over-the-air JS updates; busLine 0.4.6, here task 28). A variant gets an
    // updates URL only when (1) its env name is exactly `development` / `dev` / `production` /
    // `prod` AND (2) its project's id is filled in. Every other case gets `updates.enabled false`
    // and NO URL: `coding` (also the fallback for an unset variable), any unknown string, and a
    // store variant whose project does not exist yet -- today, production. So a bare `eas
    // update`, which reads this file with the shell's env, has no update URL to publish to and
    // stops (it cannot write one into this file). While a project's id is empty, eas-cli would
    // first OFFER TO CREATE a project: answer no. Publish only with `npm run update:dev` /
    // `update:prod`, whose guard (scripts/require-eas-update.js) stops before eas-cli starts while
    // the variant has no URL (PUBLISHNEWdev.md › B; ORDERTODO.md › "A fix over the air").
    //
    // The URL is the variant's OWN project's: a prod build asks the prod project, never the dev
    // one (a dev bundle talks to the dev API). The channel (`development` / `production`) is not
    // set here: eas.json's build profile writes it into the build.
    //
    // runtimeVersion `fingerprint`: an update reaches only builds whose native side hashes the
    // same (fingerprint.config.js leaves the version strings out, so a version bump alone does
    // not cut installed builds off). A new native module, config plugin, permission, or a change
    // to this file's output changes the hash, and such a change needs a store build.
    //
    // checkAutomatically ON_ERROR_RECOVERY: the native side does not check at launch;
    // hooks/useOtaUpdateCheck does, and skips offline mode. A downloaded update starts at the
    // next cold start, never mid-session.
    const otaEnvs = ['development', 'dev', 'production', 'prod'];
    const ota = otaEnvs.includes(env) && easProject.projectId !== '';

    // "Open in the app" (appLinks.js): the app claims its host for /k/ and /p/; the host's
    // .well-known files (scripts/postWebExport.js) vouch for the app. Not the coding variant.
    const linkVariant = appLinks.variantFor(env);
    const iosLinks = linkVariant ? { associatedDomains: [`applinks:${linkVariant.host}`] } : {};
    const androidLinks = linkVariant ? {
        intentFilters: [{
            action: 'VIEW',
            autoVerify: true,
            data: appLinks.pathPrefixes.map((pathPrefix) => ({ scheme: 'https', host: linkVariant.host, pathPrefix })),
            category: ['BROWSABLE', 'DEFAULT'],
        }],
    } : {};

    return {
        ...config,
        name: variant.name,
        scheme: variant.scheme,
        // Locally the slug's only visible effect is the dev client's `exp+<slug>://` scheme in the
        // native manifests; every `eas` command checks it against the project (above).
        slug: easProject.slug,
        owner: easProject.owner,
        ...(ota
            ? {
                runtimeVersion: { policy: 'fingerprint' },
                updates: {
                    enabled: true,
                    url: `https://u.expo.dev/${easProject.projectId}`,
                    checkAutomatically: 'ON_ERROR_RECOVERY',
                    fallbackToCacheTimeout: 0,
                },
            }
            : { updates: { enabled: false } }),
        ios: {
            ...config.ios,
            bundleIdentifier: `${baseId}${variant.suffix}`,
            infoPlist,
            ...(isCoding ? { appleTeamId: localTeamId } : {}),
            ...iosLinks,
        },
        android: {
            ...config.android,
            package: `${baseId}${variant.suffix}`,
            ...androidLinks,
        },
        plugins: [
            ...(config.plugins || []),
            ...(push ? [['expo-notifications', {
                icon: './assets/notification-icon.png',
                color: '#1F8A4C',
                androidMode: 'default',
            }]] : []),
        ],
        // push, store and devApiHost are worked out here, per variant, and belong ONLY here: an
        // `eas` command that writes this file's evaluated `extra` back into app.json (weAndMe's
        // `eas init` did) would put a static copy into every variant, the Mac's LAN address into
        // the dev and prod builds too, and into the fingerprint. Take such keys out of app.json.
        extra: {
            ...config.extra,
            // The variant's project (EAS_PROJECTS), whatever app.json says: '' until it exists.
            eas: { ...(config.extra && config.extra.eas), projectId: easProject.projectId },
            push,
            store: iosStore[env] || iosStore.coding,
            ...(isCoding ? { devApiHost: process.env.DEV_API_HOST || lanIPv4() } : {}),
        },
    };
};
