import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import ts from 'typescript';

/**
 * Task 44 (weAndMe's task 50 item 4, after tempoLab's task 93): `tsconfig.json`'s `paths` are read by three tools, not
 * one: the type checker, Metro (Expo's `tsconfigPaths`, on by default; turning it off in app.json would change the
 * fingerprint) and tsx (`npm test`). The four package entries (i18next, react-i18next, socket.io-client,
 * react-native-svg) name this app's package folders.
 *
 * - weAndMe points each at a `.jsx` that does not exist: the type checker still reads the declarations, while Metro and
 *   tsx resolve the package as usual and Metro takes its ESM build instead of its CommonJS `main`. That works there
 *   because weAndMe's library has no node_modules of its own for the four.
 * - Na Terenu's library has them (its devDependencies: the library's own `tsc`), so "as usual" from a library file is
 *   `../library/node_modules`: a second copy. Tried on 2026-11-23 (the iOS export, development): 1271 modules → 1588,
 *   with i18next three times (the app's ESM, the library's ESM and CommonJS), react-i18next twice, socket.io and
 *   react-native-svg from the library's copies; the library's i18next is never started, so its texts would show their
 *   keys. `npm test` still passed, so only this test says so. The entries stay, and send every import to the app's copy.
 * - THE OWNER, 2026-11-24 (task 44): keep the four entries as they are. The library lists i18next, react-i18next,
 *   socket.io-client and react-native-svg as its own devDependencies, so weAndMe 50's entries do not fit here.
 * - So this test holds: the entries as they are, why (the library's copies), and that nothing `require()`s the four
 *   (Metro may give a `require()` another build than an `import`: two instances). If the library ever stops listing
 *   them, the third case fails, and weAndMe's `.jsx` entries (its `__tests__/tsconfigPaths.test.ts`) would fit: a change
 *   for the owner to decide then, with a new iOS export count.
 */
const root = join(__dirname, '..');
const library = join(root, '..', 'library');
const read = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile);
const paths = (read.config as { compilerOptions: { paths: Record<string, string[]> } }).compilerOptions.paths;
const PACKAGES = ['i18next', 'react-i18next', 'react-native-svg', 'socket.io-client'];

/** The declaration file the type checker resolves a package to (tsc --traceResolution, 2026-11-23). */
const DECLARATIONS: Record<string, string> = {
    i18next: 'node_modules/i18next/index.d.ts',
    'react-i18next': 'node_modules/react-i18next/index.d.mts',
    'react-native-svg': 'node_modules/react-native-svg/lib/typescript/index.d.ts',
    'socket.io-client': 'node_modules/socket.io-client/build/esm/index.d.ts',
};

describe('tsconfig.json paths: one copy of the four packages for the type checker, Metro and tsx (task 44, weAndMe\'s 50)', () => {
    it('the four packages each name this app\'s package folder', () => {
        assert.equal(read.error, undefined);
        assert.deepEqual(Object.keys(paths).sort(), ['@library/*', ...PACKAGES].sort());
        assert.deepEqual(paths['@library/*'], ['../library/*']);
        for (const p of PACKAGES) {
            assert.deepEqual(paths[p], [`./node_modules/${p}`], p);
            assert.ok(statSync(join(root, 'node_modules', p)).isDirectory(), `node_modules/${p}`);
        }
    });

    it('the type checker resolves them to the app\'s declaration files, from the app and from the library', () => {
        const options = ts.parseJsonConfigFileContent(read.config, ts.sys, root).options;
        for (const from of [join(root, 'App.tsx'), join(library, 'providers', 'ApiClientProvider.tsx')]) {
            for (const p of PACKAGES) {
                const r = ts.resolveModuleName(p, from, options, ts.sys).resolvedModule;
                assert.equal(r && relative(root, r.resolvedFileName), DECLARATIONS[p], `${p} from ${relative(root, from)}`);
            }
        }
    });

    it('why they stay: the library imports the four and has its own copies, which Metro and tsx would otherwise take', () => {
        const imports: Record<string, string> = {
            i18next: 'providers/ErrorHandlerProvider.tsx',
            'react-i18next': 'screens/AuthScreen.tsx',
            'socket.io-client': 'providers/RealtimeProvider.tsx',
            'react-native-svg': 'components/EyeIcon/index.tsx',
        };
        for (const [p, file] of Object.entries(imports)) {
            assert.match(readFileSync(join(library, file), 'utf8'), new RegExp(`from '${p.replace(/\./g, '\\.')}'`), `${file} imports ${p}`);
            assert.ok(
                existsSync(join(library, 'node_modules', p, 'package.json')),
                `library/node_modules/${p} is gone: the reason the owner kept these entries (2026-11-24) no longer holds; ask before taking weAndMe's .jsx entries (its task 50)`,
            );
        }
    });

    it('the app and the library import them, never require() them (one build of each in the bundle)', () => {
        const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
            if (n === 'node_modules' || n === 'ios' || n === 'android' || n === 'dist' || n === 'dist-update' || n === '__tests__' || n.startsWith('.')) return [];
            const abs = join(dir, n);
            if (statSync(abs).isDirectory()) return walk(abs);
            return /\.(tsx?|js)$/.test(n) ? [abs] : [];
        });
        const files = [...walk(root), ...walk(library)];
        assert.ok(files.length > 300, `files read: ${files.length}`);
        const re = new RegExp(`\\brequire\\(\\s*['"](${PACKAGES.map((p) => p.replace(/\./g, '\\.')).join('|')})['"]\\s*\\)`);
        assert.ok(re.test("const i18n = require('i18next').default;"), 'the probe');
        const required = files.filter((f) => re.test(readFileSync(f, 'utf8'))).map((f) => relative(join(root, '..'), f));
        assert.deepEqual(required, [], 'import it at the top of the file instead');
        assert.match(readFileSync(join(library, 'providers', 'AuthProvider.tsx'), 'utf8'), /^import i18n from 'i18next';$/m);
    });
});
