#!/usr/bin/env node

/**
 * The version is typed only in APPVERSION.txt at the repo root.
 * This runs bin/syncVersion.js there, which writes it into this app's
 * package.json and app.json (and the API's, console's and website's).
 * Called before every prebuild / EAS build: npm run sync-version
 */

require('../../../../bin/syncVersion.js');
