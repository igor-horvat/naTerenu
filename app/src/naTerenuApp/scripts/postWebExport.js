#!/usr/bin/env node
/**
 * Finishes a web export for one environment (task 06; naRedu's by way of mojaRunda's). Run by the build:*:web scripts
 * right after `expo export --platform web --clear`:
 *
 *   node scripts/postWebExport.js <coding|development|production> [distDir]
 *
 *   0. (first) the bundle talks to this environment's API and no other: Metro's cache once kept
 *      an older EXPO_PUBLIC_APP_ENV in naRedu, and a "development" export talked to production.
 *      The build scripts pass --clear for that; this checks the result.
 *   1. robots: production keeps the page indexable (the template's noindex line is taken out)
 *      but its robots.txt lets crawlers into the clubs' sign-up forms (/k/) only; coding and
 *      development keep noindex and a robots.txt that refuses everything. .htaccess adds the
 *      X-Robots-Tag header on the dev host and on everything but /k/.
 *   2. .well-known/: apple-app-site-association and assetlinks.json for "open in the app"
 *      (/k/*, /p/*), from appLinks.js -- development and production only. Warns while
 *      the ids (../naTerenuWeb/appLinks.json) are still placeholders.
 *   3. checks that the SPA rewrite (.htaccess, from public/) made it into the export.
 *
 * Fails (exit 1) rather than leave a build that would be wrong on its host.
 */
const fs = require('fs');
const path = require('path');
const appLinks = require('../appLinks');

const ENVS = { coding: 'coding', code: 'coding', development: 'development', dev: 'development', production: 'production', prod: 'production' };
const env = ENVS[process.argv[2]];
const dist = path.resolve(__dirname, '..', process.argv[3] || 'dist');

const fail = (msg) => {
    console.error(`postWebExport: ERROR: ${msg}`);
    process.exit(1);
};

if (!env) fail(`usage: node scripts/postWebExport.js <coding|development|production> [distDir] (got '${process.argv[2] || ''}')`);
if (!fs.existsSync(path.join(dist, 'index.html'))) fail(`${dist}/index.html is missing -- run expo export first.`);

// ── 0. the API the bundle talks to ───────────────────────────────────────────
const apiUrlOf = (file) => {
    const src = fs.readFileSync(path.resolve(__dirname, '..', 'environment', file), 'utf8');
    const m = src.match(/baseUrl:\s*'([^']+)'/);
    if (!m) fail(`no baseUrl in environment/${file}`);
    return m[1];
};
const apiUrls = { development: apiUrlOf('configEnv.dev.ts'), production: apiUrlOf('configEnv.prod.ts') };
const jsDir = path.join(dist, '_expo', 'static', 'js', 'web');
const bundle = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
for (const [profile, url] of Object.entries(apiUrls)) {
    const found = bundle.includes(`'${url}'`) || bundle.includes(`"${url}"`);
    if (profile === env && !found) fail(`the ${env} bundle does not contain its API (${url}) -- rebuild with --clear.`);
    if (profile !== env && found) fail(`the ${env} bundle talks to the ${profile} API (${url}) -- rebuild with --clear.`);
}

// ── 1. robots ────────────────────────────────────────────────────────────────
const NOINDEX = /[ \t]*<meta name="robots" content="noindex, nofollow"\s*\/?>\n?/;
const indexPath = path.join(dist, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
if (!NOINDEX.test(html)) fail('index.html has no noindex line -- public/index.html was changed; put the line back.');
if (env === 'production') {
    html = html.replace(NOINDEX, '');
    fs.writeFileSync(indexPath, html);
}
const robots = env === 'production'
    ? [
        'User-agent: *',
        // Only the clubs' sign-up forms are for anybody; the rest is one person's account.
        // The pages to be found are the site's (naterenu.app, /k/<slug>).
        'Allow: /k/',
        'Disallow: /',
        '',
    ].join('\n')
    : 'User-agent: *\nDisallow: /\n';
fs.writeFileSync(path.join(dist, 'robots.txt'), robots);

// ── 2. .well-known (universal links / App Links) ─────────────────────────────
const variant = appLinks.variantFor(env);
if (variant) {
    const wellKnown = path.join(dist, '.well-known');
    fs.mkdirSync(wellKnown, { recursive: true });
    const comments = { '/k/': "a club's sign-up form", '/p/': 'a claim code from a club\'s letter' };
    const aasa = {
        applinks: {
            details: [{
                appIDs: [`${appLinks.appleTeamId}.${variant.bundleId}`],
                components: appLinks.pathPrefixes.map((p) => ({ '/': `${p}*`, comment: comments[p] || '' })),
            }],
        },
    };
    const assetlinks = [{
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
            namespace: 'android_app',
            package_name: variant.bundleId,
            sha256_cert_fingerprints: variant.androidSha256,
        },
    }];
    fs.writeFileSync(path.join(wellKnown, 'apple-app-site-association'), JSON.stringify(aasa, null, 2) + '\n');
    fs.writeFileSync(path.join(wellKnown, 'assetlinks.json'), JSON.stringify(assetlinks, null, 2) + '\n');
    const left = appLinks.placeholdersIn(variant);
    if (left.length) {
        console.warn(`postWebExport: WARNING: ../naTerenuWeb/appLinks.json still has placeholders (${left.join(', ')}): ` +
            '/k/ and /p/ links open the web app, not the phone app, until they are filled in.');
    }
}

// ── 3. the SPA rewrite ───────────────────────────────────────────────────────
if (!fs.existsSync(path.join(dist, '.htaccess'))) {
    fail('dist/.htaccess is missing -- it should be copied from public/.htaccess by expo export.');
}

console.log(`postWebExport: ${env} -> ${dist} (robots ${env === 'production' ? 'indexable' : 'noindex'}` +
    `${variant ? `, .well-known for ${variant.host}` : ''})`);
