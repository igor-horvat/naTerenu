#!/usr/bin/env node

/**
 * One version for everything: APPVERSION.txt (repo root) is the only place it is
 * typed. This copies it into
 *
 *   api/package.json
 *   app/src/naTerenuApp/package.json and app.json (expo.version)
 *   app/src/naTerenuSrv/package.json
 *   app/src/naTerenuWeb/package.json
 *
 * Only "version" fields, never code: the API's Swagger document and GET /health read
 * api/package.json at runtime (apiPackageVersion in api/src/_globals/globals.controller.ts;
 * task 30, as weAndMe's).
 *
 * The app, the console and the site are OPTIONAL until the build tasks create them: a
 * missing one is skipped with a note; the API is required. Ported from weAndMe.
 *
 * The files are edited as text, not re-serialised, so their indentation (4 spaces
 * in api/, 2 in app/) is left alone. Runs by itself before every app, console,
 * website and API build; by hand: node bin/syncVersion.js
 */

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const version = fs.readFileSync(path.join(root, 'APPVERSION.txt'), 'utf8').trim();

if (!/^\d+\.\d+\.\d+$/.test(version)) {
    console.error(`❌ APPVERSION.txt must hold x.y.z, found "${version}"`);
    process.exit(1);
}

// [file, how many leading "version" fields belong to the project itself, required]
// No lockfile here: pnpm-lock.yaml holds no project version.
const targets = [
    ['api/package.json', 1, true],
    ['app/src/naTerenuApp/package.json', 1, false],
    ['app/src/naTerenuApp/app.json', 1, false],
    ['app/src/naTerenuSrv/package.json', 1, false],
    ['app/src/naTerenuWeb/package.json', 1, false],
];

let failed = false;
for (const [rel, count, required] of targets) {
    const file = path.join(root, rel);
    if (!fs.existsSync(file)) {
        if (required) {
            console.error(`❌ ${rel} not found`);
            failed = true;
        } else {
            console.log(`·  ${rel} not there yet, skipped`);
        }
        continue;
    }
    const before = fs.readFileSync(file, 'utf8');
    let left = count;
    let old = null;
    const after = before.replace(/("version":\s*")([^"]*)(")/g, (match, a, v, b) => {
        if (left === 0) return match;
        left--;
        old = old ?? v;
        return a + version + b;
    });
    if (left !== 0) {
        console.error(`❌ ${rel}: expected ${count} "version" field(s)`);
        failed = true;
        continue;
    }
    if (after !== before) {
        fs.writeFileSync(file, after);
        console.log(`✅ ${rel}: ${old} → ${version}`);
    }
}

if (failed) process.exit(1);
console.log(`✅ version ${version} everywhere`);
