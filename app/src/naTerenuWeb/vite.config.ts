import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';

// Import-free modules of the site, read here for what is decided outside the bundle: the name
// (index.html) and the production address (canonical links, robots.txt, the sitemap).
import { BRAND_NAME } from './src/site';
import { configEnvProd } from './src/environment/configEnv.prod';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

type Profile = 'coding' | 'development' | 'production';

// The same reading of VITE_APP_ENV as src/environment/index.ts, for the parts of the
// build that differ per profile and have to be decided here, outside the bundle.
const profileOf = (raw: string | undefined): Profile => {
    if (raw === 'production' || raw === 'prod') return 'production';
    if (raw === 'development' || raw === 'dev') return 'development';
    return 'coding';
};

interface AppLinksConfig {
    appleTeamId: string;
    androidSha256: Record<Profile, string[]>;
}

/**
 * The files that let /invite/<token> open the installed app instead of this site
 * (task 04: the site serves them for /invite/* only; the app host serves its own for
 * /k/* and /p/*, PLAN §1.5, tasks 05-06). Written into dist/.well-known/ as
 * apple-app-site-association and assetlinks.json; public/.htaccess serves them as JSON.
 *
 * The bundle id follows the profile the way the API's hosts.ts APP_IDS does:
 * com.staronaut.naterenu, .dev, .code (hr.naterenu.app until task 34). The Team ID and the fingerprints are in appLinks.json,
 * PLACEHOLDERS until filled in (a placeholder ships as-is: the app then simply does not
 * open, and the page shows in the browser).
 */
const appLinkFiles = (profile: Profile): Plugin => {
    const links = JSON.parse(readFileSync(new URL('./appLinks.json', import.meta.url), 'utf-8')) as AppLinksConfig;
    const suffix = profile === 'production' ? '' : profile === 'development' ? '.dev' : '.code';
    const bundleId = `com.staronaut.naterenu${suffix}`;

    const aasa = {
        applinks: {
            details: [{
                appIDs: [`${links.appleTeamId}.${bundleId}`],
                components: [{ '/': '/invite/*' }],
            }],
        },
    };
    const assetlinks = [{
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
            namespace: 'android_app',
            package_name: bundleId,
            sha256_cert_fingerprints: links.androidSha256[profile],
        },
    }];

    return {
        name: 'naterenu-app-link-files',
        apply: 'build',
        generateBundle() {
            this.emitFile({ type: 'asset', fileName: '.well-known/apple-app-site-association', source: `${JSON.stringify(aasa, null, 4)}\n` });
            this.emitFile({ type: 'asset', fileName: '.well-known/assetlinks.json', source: `${JSON.stringify(assetlinks, null, 4)}\n` });
        },
    };
};

/**
 * robots.txt per profile: production lets the public pages be indexed and keeps the
 * token pages out; every other profile (dev.naterenu.app, a local build) disallows
 * everything. Emitted here rather than kept in public/ so a dev build can never ship
 * the production file.
 */
const robotsFile = (profile: Profile): Plugin => ({
    name: 'naterenu-robots',
    apply: 'build',
    generateBundle() {
        const source = profile === 'production'
            ? [
                'User-agent: *',
                'Allow: /',
                '',
                '# Token pages: one person\'s link, never indexed (PLAN §2.6). The pages and',
                '# .htaccess also send noindex.',
                'Disallow: /verifyemail/',
                'Disallow: /newpassword/',
                'Disallow: /invite/',
                'Disallow: /u/',
                '',
                `Sitemap: ${configEnvProd.siteUrl}/sitemap.xml`,
                '',
            ].join('\n')
            : 'User-agent: *\nDisallow: /\n';
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source });
    },
});

/**
 * Every profile but production carries <meta name="robots" content="noindex"> in its
 * HTML, so a dev build is never indexed (PLAN §2.6: noindex on the dev host). The token
 * pages add their own at runtime in every profile (useSiteMeta), and .htaccess sends the
 * X-Robots-Tag header for them and for the whole dev host.
 */
const noindexOutsideProduction = (profile: Profile): Plugin => ({
    name: 'naterenu-noindex-outside-production',
    transformIndexHtml(html) {
        if (profile === 'production') return html;
        return html.replace('<meta charset="UTF-8" />', '<meta charset="UTF-8" />\n    <meta name="robots" content="noindex, nofollow" />');
    },
});

/**
 * The X-Robots-Tag header public/.htaccess sends for the token pages, sent by the local
 * servers too (`vite` on 5974, `vite preview` on 4974), so a cold load of /u/<token> or
 * /invite/<token> answers here the way it does on Apache. Keep the paths in step with
 * .htaccess's `RewriteRule ^(invite|verifyemail|newpassword|u)(/|$)`.
 */
const TOKEN_PATHS = /^\/(invite|verifyemail|newpassword|u)(\/|$)/;
const noindexHeaderLocally = (): Plugin => {
    const middleware: Connect.NextHandleFunction = (req, res, next) => {
        if (TOKEN_PATHS.test((req.url ?? '').split('?')[0])) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        next();
    };
    return {
        name: 'naterenu-noindex-header-locally',
        configureServer(server) { server.middlewares.use(middleware); },
        configurePreviewServer(server) { server.middlewares.use(middleware); },
    };
};

/**
 * index.html says %BRAND% and %SITE_URL% (the title, the description, the canonical and
 * hreflang links, the JSON-LD): the name comes from src/site.ts and the address from the
 * production config, so neither is typed a second time. Runs in dev and in the build.
 */
const brandAndHost = (): Plugin => ({
    name: 'naterenu-brand-and-host',
    transformIndexHtml(html) {
        return html.replaceAll('%BRAND%', BRAND_NAME).replaceAll('%SITE_URL%', configEnvProd.siteUrl);
    },
});

/**
 * sitemap.xml: the public pages of the production site (a dev build is noindex and gets none).
 * A club's page /k/<slug> (task 11) is public but not listed here: the list is fixed at build time and the
 * clubs are not known then; a page is reached by its link. Never a token page.
 */
const SITEMAP_PATHS = ['/', '/terms', '/privacy', '/cookies', '/dpa'];
const sitemapFile = (profile: Profile): Plugin => ({
    name: 'naterenu-sitemap',
    apply: 'build',
    generateBundle() {
        if (profile !== 'production') return;
        const urls = SITEMAP_PATHS.map((p) => `    <url><loc>${configEnvProd.siteUrl}${p}</loc></url>`).join('\n');
        const source = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source });
    },
});

const profile = profileOf(process.env.VITE_APP_ENV);

export default defineConfig({
    plugins: [react(), brandAndHost(), appLinkFiles(profile), robotsFile(profile), sitemapFile(profile), noindexOutsideProduction(profile), noindexHeaderLocally()],

    resolve: {
        alias: {
            // Shared, React-Native-free modules from the library: the API client, the
            // error handler, the shared types, the legal versions and the thin service
            // hooks. Only deep-import RN-free modules from here -- never the `@library`
            // barrel, which re-exports the React Native components and providers.
            '@library': here('../library'),
            // The shared locale files. This site keeps its own copy in src/locales/,
            // and reaches into @assets only for the `errorcode.*` section the link
            // pages need -- see src/i18n.ts.
            '@assets': here('../assets'),
            '@': here('./src'),

            // Force shared runtime deps to resolve from THIS app's node_modules.
            //   - src/library/node_modules has its own `react` (for the RN app), so
            //     without this the library files would bundle a second React copy and
            //     hooks would blow up.
            //   - src/library/node_modules has NO `i18next`, so ApiClientProvider and
            //     errorMessages.ts cannot resolve it from where they sit at all.
            // Keys are matched exactly or as a `<key>/` prefix, so `react` does not
            // swallow `react-dom` / `react-i18next`, and `react/jsx-runtime` still works.
            react: here('./node_modules/react'),
            'react-dom': here('./node_modules/react-dom'),
            i18next: here('./node_modules/i18next'),
            'react-i18next': here('./node_modules/react-i18next'),
        },
        dedupe: ['react', 'react-dom', 'i18next', 'react-i18next'],
    },

    server: {
        // PLAN §1.3 / ~/_mycode/_docs/PORTS.txt: 5974 dev, 4974 preview (5973 / 4973 are
        // the console's, and both run at once). strictPort so a clash fails loudly
        // instead of moving to a port the API's CORS list does not know. The API's code
        // profile mails every link to http://localhost:5974 (api/src/configs/hosts.ts).
        port: 5974,
        strictPort: true,
        fs: {
            // ../library and ../assets live outside this project root, so Vite's dev
            // server has to be told it may read them.
            allow: [here('.'), here('../library'), here('../assets')],
        },
    },

    preview: {
        port: 4974,
        strictPort: true,
    },

    define: {
        // Shown in the footer. Not a version gate here: the API checks AppVersion on
        // POST /login only, and this site never signs anyone in (environment/index.ts).
        __APP_VERSION__: JSON.stringify(pkg.version),
    },

    build: {
        outDir: 'dist',
        sourcemap: true,
    },
});
