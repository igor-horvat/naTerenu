import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, normalize, relative } from 'node:path';
import { describe, it } from 'node:test';
import ts from 'typescript';

/**
 * Task 44 (weAndMe's task 49 G2, after tempoLab's task 97, `stores/__tests__/storeAreas.test.ts`): one store per area, and
 * no store imports another. What reaches across areas is a util or a hook (`utils/clearAllAppData.ts`,
 * `hooks/useVersionGate.ts`, `hooks/useAttendanceOutbox.ts`, `hooks/useRestartHold.ts` …) with `use<Name>Store.getState()`
 * or a selector, never a store, so no store can read another while its file loads and no two stores load each other.
 * Until this test the rule was kept by hand.
 *
 * Read with the TypeScript compiler's syntax tree, every kind of import: `import … from`, `import type`, `export … from`,
 * `import('…')` (a dynamic import or a type), `require('…')`, `import x = require('…')`. Any of them naming a
 * `use…Store` file in stores/ (`./useXStore`, `../stores/useXStore`) fails. There is no exception: the one store that
 * imported another, `useSavingStore` (the outbox, for the restart's hold), had its two readers moved to
 * `hooks/useRestartHold.ts` (the owner, 2026-11-24, task 44).
 */
const dir = join(__dirname, '..');
const appRoot = join(dir, '..');
const storeFiles = readdirSync(dir).filter((n) => /\.tsx?$/.test(n)).sort();

interface Reach { file: string; line: number; spec: string; how: string }

/** The path from the app's root a specifier in a file of stores/ names, if it is relative. */
const target = (spec: string) => (spec.startsWith('.') ? relative(appRoot, normalize(join(dir, spec))).split('\\').join('/') : null);
/** A store's file, with or without its extension. */
const isStore = (path: string | null) => path !== null && /^stores\/use\w+Store(\.tsx?)?$/.test(path);

/** Every import of a store in this source, of whatever kind. */
function storeImports(file: string, text: string): Reach[] {
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const out: Reach[] = [];
    const found = (node: ts.Node, lit: ts.Expression | undefined, how: string) => {
        if (!lit || !ts.isStringLiteralLike(lit)) return;
        if (!isStore(target(lit.text))) return;
        out.push({ file, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, spec: lit.text, how });
    };
    const visit = (n: ts.Node) => {
        if (ts.isImportDeclaration(n)) found(n, n.moduleSpecifier, n.importClause?.isTypeOnly ? 'import type' : 'import');
        else if (ts.isExportDeclaration(n)) found(n, n.moduleSpecifier, 'export from');
        else if (ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference)) found(n, n.moduleReference.expression, 'import = require');
        else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument)) found(n, n.argument.literal as ts.Expression, 'import() type');
        else if (ts.isCallExpression(n)) {
            if (n.expression.kind === ts.SyntaxKind.ImportKeyword) found(n, n.arguments[0], 'import()');
            else if (ts.isIdentifier(n.expression) && n.expression.text === 'require') found(n, n.arguments[0], 'require');
        }
        ts.forEachChild(n, visit);
    };
    visit(sf);
    return out;
}

describe('no store imports another (task 44, weAndMe\'s 49 G2, tempoLab\'s 97)', () => {
    it('reads every store in stores/', () => {
        const stores = storeFiles.filter((f) => /^use\w+Store\.ts$/.test(f));
        assert.ok(stores.length >= 24, `${stores.length} stores`);
        // Each is one area: one zustand store named after its file.
        for (const f of stores) {
            const name = f.replace(/\.ts$/, '');
            assert.match(readFileSync(join(dir, f), 'utf8'), new RegExp(`export const ${name} = create<`), f);
        }
        // The one other file there is the stores' storage, which any store may import.
        assert.deepEqual(storeFiles.filter((f) => !stores.includes(f)), ['persistStorage.ts']);
    });

    it('none of them imports a store, in any way', () => {
        const all = storeFiles.flatMap((f) => storeImports(f, readFileSync(join(dir, f), 'utf8')));
        assert.deepEqual(all.map((r) => `${r.file}:${r.line} ${r.how} '${r.spec}'`), []);
    });

    it('the restart\'s hold reads both stores from a hook, not from the saving store (task 44)', () => {
        const hook = readFileSync(join(appRoot, 'hooks', 'useRestartHold.ts'), 'utf8');
        assert.match(hook, /^export const restartHoldNow = \(\): RestartHold => \{$/m);
        assert.match(hook, /^export function useRestartHold\(\): RestartHold \{$/m);
        const saving = readFileSync(join(dir, 'useSavingStore.ts'), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        assert.doesNotMatch(saving, /restartHoldNow|useRestartHold|useAttendanceOutboxStore/);
    });

    it('knows an import of a store when it sees one', () => {
        const seen = (src: string) => storeImports('useAStore.ts', src).map((r) => r.how);
        assert.deepEqual(seen("import { useBStore } from './useBStore';"), ['import']);
        assert.deepEqual(seen("import type { B } from './useBStore';"), ['import type']);
        assert.deepEqual(seen("import { useBStore } from '../stores/useBStore';"), ['import']);
        assert.deepEqual(seen("import './useBStore.ts';"), ['import']);
        assert.deepEqual(seen("export { useBStore } from './useBStore';"), ['export from']);
        assert.deepEqual(seen("const go = async () => (await import('./useBStore')).useBStore;"), ['import()']);
        assert.deepEqual(seen("const b = require('./useBStore');"), ['require']);
        assert.deepEqual(seen("import b = require('./useBStore');"), ['import = require']);
        assert.deepEqual(seen("type B = import('./useBStore').BState;"), ['import() type']);
        // Not a store: the stores' storage, a util, a hook, a package.
        assert.deepEqual(seen([
            "import { persistJSONStorage } from './persistStorage';",
            "import { addTap } from '../utils/attendanceOutbox';",
            "import { useThing } from '../hooks/useThingStore';",
            "import { create } from 'zustand';",
            "type S = import('@library/services/attendanceService').AttendanceSheet;",
        ].join('\n')), []);
    });
});
