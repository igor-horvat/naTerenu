// What the `fingerprint` runtime version (app.config.js, EAS Update) hashes. An update
// reaches a build only when the two fingerprints match. Ported from busLine 0.4.6 by way of
// weAndMe (task 28, 2026-11-13).
//
// The version strings are left out (ExpoConfigVersions: `version`, `ios.buildNumber`,
// `android.versionCode`): the version goes up with every release (APPVERSION.txt → app.json,
// scripts/sync-version.js) and EAS autoIncrement raises the build numbers, and with them in the
// hash every release would start a new runtime and cut every installed build off from the next
// update. They are not native code.
//
// Everything else stays in, the default: native modules, config plugins (plugins/ too), the
// resolved app config (app.config.js's output: the update URL, the bundle id, the plugins'
// options), eas.json, and the package.json `ios` / `android` scripts that contain `run` (the
// default skip below). So a change to any of them needs a store build before the next update
// can reach it.
const { SourceSkips } = require('expo/fingerprint');

/** @type {import('expo/fingerprint').Config} */
module.exports = {
    sourceSkips:
        SourceSkips.ExpoConfigVersions |
        SourceSkips.PackageJsonAndroidAndIosScriptsIfNotContainRun,
};
