#!/usr/bin/env node

/**
 * The guard in front of `npm run update:dev` / `update:prod` (PUBLISHNEWdev.md › B), run before
 * `eas update`:
 *     node scripts/require-eas-update.js development   (or production)
 *
 * The name every public app shares (eventDrawMe's, weAndMe's; ~/_mycode/_docs/BUILD-SCHEMA.md §6).
 * Until task 34 Na Terenu's was scripts/requireOtaProject.js (task 28); this keeps the checks of
 * both, and adds the ones only the other had:
 *   - both: the variant is the argument (exit 2 without one), never whatever the shell holds;
 *     a project id and `updates.enabled` with a URL;
 *   - from eventDrawMe's / mojaRunda's: the config is read through `expo/config`, exactly as
 *     eas-cli reads it (app.json, then app.config.js); the URL must be THAT project's
 *     (https://u.expo.dev/<projectId>); the runtime version must be the fingerprint;
 *   - from requireOtaProject.js: the owner (an Expo account / team; `staronauts-team`, task 34)
 *     must be named, so eas-cli never falls back to whatever account it is signed in to; the
 *     project, URL and runtime are printed, and the version the update will carry.
 *
 * Exit 0 = go on, exit 1 = stopped (nothing was bundled, uploaded or asked of expo.dev), exit 2 =
 * called wrongly. Uploads nothing, asks no server.
 *
 * Why not leave it to `eas update`: with an empty project id it does not stop by itself. It
 * offers to CREATE an EAS project named after the variant's slug ("Would you like to
 * automatically create an EAS project for @<account>/naterenu-app-dev?"), one "yes" away from a
 * project made by the wrong command; its own "Cannot automatically write to dynamic config"
 * refusal only comes after that (eas-cli 23.2.0). A project is created on purpose, by the owner,
 * with `eas init` and the environment set (app.config.js, the top; PUBLISHNEWdev.md › C, "When
 * the dev / prod EAS project is created"), never as a side effect of publishing.
 */

const path = require('path');

const ENVS = ['development', 'production'];
const env = process.argv[2];

const stop = (why, code = 1) => {
    console.error(`\n✖ No EAS Update for ${env || '(no environment given)'}: ${why}`);
    console.error('  Nothing was bundled or uploaded. See PUBLISHNEWdev.md › B (a fix over the air)');
    console.error('  and › C (when the dev / prod EAS project is created).\n');
    process.exit(code);
};

if (!ENVS.includes(env)) {
    stop('usage: node scripts/require-eas-update.js development|production. Publish with '
        + '`npm run update:dev` or `npm run update:prod`, never a bare `eas update`.', 2);
}

// The variant is the argument, whatever the shell holds: the npm script then runs
// `EXPO_PUBLIC_APP_ENV=<the same> eas update`, so both read the same config. app.config.js reads
// the variable when it is called, not when it is loaded.
process.env.EXPO_PUBLIC_APP_ENV = env;
const { getConfig } = require('expo/config');
const { exp } = getConfig(path.join(__dirname, '..'), { skipSDKVersionRequirement: true });

const projectId = (exp.extra && exp.extra.eas && exp.extra.eas.projectId) || '';
const updates = exp.updates || {};
const url = updates.url;
const key = env === 'production' ? 'prod' : 'dev';

if (!projectId) {
    stop(`${exp.name} has no EAS project yet (app.config.js › EAS_PROJECTS.${key}.projectId is `
        + `empty, slug ${exp.slug}: the ${key} EAS project does not exist yet), so its builds have `
        + 'updates off and there is nothing to publish to.');
}
if (updates.enabled !== true || !url) {
    stop(`this variant (${exp.name}) has updates off and no update URL.`);
}
if (url !== `https://u.expo.dev/${projectId}`) {
    stop(`the update URL ${url} is not the project's (${projectId}).`);
}
if (!exp.runtimeVersion || exp.runtimeVersion.policy !== 'fingerprint') {
    stop('the runtime version is not the fingerprint (app.config.js gives it with the update URL).');
}
if (!exp.owner) {
    stop('no "owner" (app.json, EAS_PROJECTS): eas-cli would use whatever account it is signed in to.');
}

const bundleId = (exp.ios && exp.ios.bundleIdentifier) || (exp.android && exp.android.package);
console.log(`✓ EAS Update: ${exp.name} (${bundleId}) -> ${url}`);
console.log(`  project @${exp.owner}/${exp.slug} (${projectId}), runtime ${JSON.stringify(exp.runtimeVersion)}`);
// The app reads its version from the app.json inside its JS bundle (Settings, GET /check/version,
// the update gate), so the update reports THIS version on every phone that takes it.
console.log(`  The update will say it is version ${exp.version} (app.json): that must be the store build's version on expo.dev, not a bumped APPVERSION.txt.`);
