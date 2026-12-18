import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
    plugins: [react()],

    resolve: {
        alias: {
            // Shared, React-Native-free modules from the monorepo library: the API
            // client, the error handler, the shared types and the thin service hooks.
            // Only deep-import RN-free modules from here — never the `@library`
            // barrel, which re-exports the React Native components and providers.
            '@library': here('../library'),
            '@assets': here('../assets'),
            // DATA ONLY: the Translations screen reads naTerenuWeb's locale JSON to
            // compare it (busLineSrv does the same). Plain JSON with no imports --
            // nothing executable may come through here.
            '@web': here('../naTerenuWeb'),
            '@': here('./src'),

            // Force shared runtime deps to resolve from THIS app's node_modules.
            // Two reasons, both about ../library being outside our root:
            //   - src/library/node_modules has its own `react` (for the RN apps), so
            //     without this the library files would bundle a second React copy and
            //     hooks would blow up. metro.config.js pins React the same way for
            //     the same reason.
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
        port: 5973,
        strictPort: true,
        // Loopback only by default. `npm run dev:lan` passes --host to bind every
        // interface so phones and other machines on the LAN can reach it; that is
        // opt-in rather than the default so the dev server is not exposed to the
        // whole network unless asked for.
        fs: {
            // ../library, ../assets and naTerenuWeb's locales live outside this project
            // root, so Vite's dev server has to be told it may read them.
            allow: [here('.'), here('../library'), here('../assets'), here('../naTerenuWeb/src/locales')],
        },
    },

    preview: {
        port: 4973,
        strictPort: true,
    },

    define: {
        // Login sends this as AppVersion and the API compares it against the
        // `min_required_version_srv` row in AppConfig (the console's own floor,
        // selected by the AppName: 'srv' the login sends alongside it).
        __APP_VERSION__: JSON.stringify(pkg.version),
    },

    build: {
        outDir: 'dist',
        sourcemap: true,
    },
});
