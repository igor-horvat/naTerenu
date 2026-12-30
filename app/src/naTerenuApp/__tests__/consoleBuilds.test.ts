/**
 * The console's two builds (task 75; PLAN §1.2, §2.5): one source, `app/src/naTerenuSrv`, built twice -- admin (ours,
 * admin.naterenu.app, VITE_CONSOLE unset = staff, dist/) and klub (the clubs' boards, klub.naterenu.app, VITE_CONSOLE=klub,
 * dist-klub/). The split is made at build time: what one build does not use must not reach its bundle. These are the rules a
 * source change could break without a typecheck noticing, read as text (the console is Vite, not this app: nothing of it is
 * imported but the library's OBLIGATION_FIX the phone app shares):
 * - VITE_CONSOLE is read in ONE place, `src/environment/console.ts`;
 * - the texts: klub gets the srv sections in `src/i18n.ts`' klubHR / klubEN lists (each `x: hr.x`, the same in both), every
 *   other section is in this test's STAFF_ONLY (a new section goes into one or the other), and every section a klub screen
 *   names is on klub's list;
 * - the two route tables: klub has the club's screens and `/app-only`, admin has ours and sends `/club`, `/club/*` and
 *   `/app-only` to klub (ToKlub); the menu's two tables likewise;
 * - every path the phone app opens on the console ("Otvori konzolu", Obveze' `OBLIGATION_FIX`) is a route of klub's table.
 * `api/src/configs/hosts.spec.ts` holds the hosts, the ports and the scripts; the builds themselves are checked by grepping
 * dist-klub/ and dist/ (UPUTE.md, ORDERTODO.md §3).
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

import { OBLIGATION_FIX, OBLIGATION_KIND_CODES, type ObligationRow } from '@library/services/obligationsService';

const SRV = join(__dirname, '..', '..', 'naTerenuSrv');
const read = (rel: string) => readFileSync(join(SRV, rel), 'utf8');
const json = (rel: string) => JSON.parse(readFileSync(join(__dirname, '..', '..', 'assets', 'i18n', 'srv', rel), 'utf8')) as Record<string, unknown>;

const filesUnder = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
});
const SOURCES = filesUnder(join(SRV, 'src')).map((f) => ({ rel: relative(SRV, f), src: readFileSync(f, 'utf8') }));

/** The sections only our screens use: never in the klub build. */
const STAFF_ONLY = [
    'adminList', 'adminDetail', 'users', 'home', 'userDetail', 'deletionRequests', 'notifications', 'mailLog', 'audit', 'auditTable',
    'system', 'jobsPanel', 'healthPanel', 'backupPanel', 'config', 'trendPanel', 'timeSeriesChart', 'announcements', 'logs', 'database',
    's3Sweep', 'reference', 'i18n', 'savedFilters', 'contractKind', 'contractStatus', 'adminClubs', 'contractsPlans', 'clubDetail', 'rno',
    'clubRequests', 'clubSupport', 'staffMenu', 'staffBrand', 'subscriptionsAdmin',
];

/** `const <name> = { a: hr.a, b: hr.b, ... };` in src/i18n.ts -> [[key, the namespace's member]]. */
const klubList = (name: string, ns: string): string[] => {
    const body = read('src/i18n.ts').match(new RegExp(`const ${name} = \\{([^}]*)\\};`))?.[1];
    assert.ok(body, `${name} in src/i18n.ts`);
    return body.split(',').map((p) => p.trim()).filter(Boolean).map((pair) => {
        const m = pair.match(/^(\w+): (\w+)\.(\w+)$/);
        assert.ok(m, `${name}: "${pair}" is "key: ${ns}.key"`);
        assert.equal(m[2], ns, `${name}.${m[1]} from ${ns}`);
        assert.equal(m[3], m[1], `${name}.${m[1]} is ${ns}.${m[1]}, not another section`);
        return m[1];
    });
};

/** A route table's paths: the text of `const <name> = ` up to the next top-level const. */
const tableOf = (name: string): string => {
    const src = read('src/router.tsx');
    const from = src.indexOf(`const ${name} = `);
    assert.ok(from >= 0, `${name} in src/router.tsx`);
    const next = src.indexOf('\nconst ', from + 1);
    const end = next < 0 ? src.indexOf('\nexport const router', from) : next;
    return src.slice(from, end);
};
const pathsOf = (table: string): string[] => [...table.matchAll(/path: '([^']+)'/g)].map((m) => m[1]);
const matches = (route: string, path: string): boolean =>
    new RegExp(`^${route.replace(/:\w+/g, '[^/]+').replace(/\*$/, '.*')}$`).test(path);

describe('VITE_CONSOLE (task 75)', () => {
    it('is read in one place, src/environment/console.ts (its type in vite-env.d.ts)', () => {
        const readers = SOURCES.filter((f) => f.src.includes('VITE_CONSOLE')).map((f) => f.rel).sort();
        assert.deepEqual(readers, ['src/environment/console.ts', 'src/vite-env.d.ts']);
        assert.match(read('src/environment/console.ts'), /export const IS_KLUB: boolean = import\.meta\.env\.VITE_CONSOLE === 'klub';/);
    });
});

describe("the texts: klub gets the club's sections only", () => {
    const hrKlub = klubList('klubHR', 'hr');
    const enKlub = klubList('klubEN', 'en');
    const sections = Object.keys(json('HR.json'));

    it('klubHR and klubEN list the same sections, each once', () => {
        assert.deepEqual(enKlub, hrKlub);
        assert.equal(new Set(hrKlub).size, hrKlub.length);
    });

    it("every srv section is klub's or STAFF_ONLY, never both (a new section goes into one of them)", () => {
        assert.deepEqual(Object.keys(json('EN.json')), sections, 'HR = EN sections');
        assert.deepEqual(hrKlub.filter((s) => STAFF_ONLY.includes(s)), [], 'on both lists');
        assert.deepEqual(sections.filter((s) => !hrKlub.includes(s) && !STAFF_ONLY.includes(s)), [], 'on neither list');
        assert.deepEqual([...hrKlub, ...STAFF_ONLY].filter((s) => !sections.includes(s)), [], 'listed but not in the file');
    });

    it('a section name is a plain identifier, never a reserved word (the bundler gives `import` no named export)', () => {
        const reserved = new Set(['import', 'export', 'default', 'class', 'function', 'delete', 'new', 'in', 'for', 'if', 'do', 'var', 'const', 'let',
            'return', 'switch', 'case', 'this', 'void', 'with', 'yield', 'enum', 'await', 'super', 'try', 'catch', 'finally', 'throw', 'while', 'break',
            'continue', 'typeof', 'instanceof', 'debugger', 'extends', 'static', 'null', 'true', 'false']);
        for (const s of sections) {
            assert.match(s, /^[A-Za-z_$][\w$]*$/, s);
            assert.ok(!reserved.has(s), s);
        }
    });

    it("every section a klub screen names is on klub's list (screens/club, screens/auth, the shared components and providers)", () => {
        const staffFiles = /^src\/(screens\/admin\/|screens\/[A-Za-z0-9]+\.tsx$|components\/AppShell\/staffSearch\.ts$|components\/ToKlub\.tsx$|services\/(adminService|clubsAdminService|subscriptionsAdminService)\.ts$|hooks\/useAdmin(List|Detail)\.ts$|components\/(AuditTable|BackupPanel|HealthPanel|JobsPanel|TrendPanel|TimeSeriesChart|SavedFilters)\.tsx$)/;
        // Named in a shared file only behind `IS_KLUB ? … : …` (or the staff table): our build's brand, menu and login words.
        const guarded = new Set(['staffBrand', 'staffMenu']);
        const missing: string[] = [];
        for (const { rel, src } of SOURCES) {
            if (staffFiles.test(rel)) continue;
            for (const m of src.matchAll(/\bt\(\s*[`'"](?:srv:)?([A-Za-z]\w*)\.|i18n\.t\(\s*[`'"]srv:([A-Za-z]\w*)\./g)) {
                const section = m[1] ?? m[2];
                if (!hrKlub.includes(section) && !guarded.has(section) && sections.includes(section)) missing.push(`${rel}: ${section}`);
            }
        }
        assert.deepEqual([...new Set(missing)], []);
    });

    it('our build keeps the whole file (Prijevodi compares it); klub never reads it whole', () => {
        const src = read('src/i18n.ts');
        assert.match(src, /srv: IS_KLUB \? klubHR : srvHR/);
        assert.match(src, /srv: IS_KLUB \? klubEN : srvEN/);
        // A module-level `new Set(...)` (or any call) over the texts survives the bundler's tree shaking in klub, with every file it reads.
        assert.doesNotMatch(read('src/screens/I18nScreen.tsx'), /^const \w+ = new Set\(/m);
        // A dynamic import() keeps its chunk in klub too (the staff table is dead code there): our screens are static imports.
        assert.doesNotMatch(read('src/router.tsx'), /\b(lazy|import)\(\s*\(?\)?\s*=?>?\s*import\(|\blazy\(/);
    });
});

describe('the two route tables and menus', () => {
    const klub = pathsOf(tableOf('klubRoutes'));
    const staff = pathsOf(tableOf('staffRoutes'));
    const signIn = pathsOf(tableOf('signInRoutes'));

    it("klub: the sign-in, /app-only and the club's screens; nothing of ours", () => {
        assert.deepEqual(signIn, ['/login', '/forgotpassword']);
        assert.ok(klub.includes('/app-only'));
        assert.deepEqual(klub.filter((p) => p !== '/app-only' && !p.startsWith('/club/')), []);
        assert.match(tableOf('klubRoutes'), /\.\.\.signInRoutes\(\)/);
        assert.match(tableOf('klubRoutes'), /<RequireAudience audience="club" \/>/);
        assert.doesNotMatch(tableOf('klubRoutes'), /audience="(ourAdmin|platform)"/);
    });

    it('admin: ours, and /club, /club/* and /app-only go to klub with the same path and query', () => {
        const toKlub = [...tableOf('staffRoutes').matchAll(/\{ path: '([^']+)', element: <ToKlub \/> \}/g)].map((m) => m[1]);
        assert.deepEqual(toKlub, ['/club', '/club/*', '/app-only']);
        assert.deepEqual(staff.filter((p) => !toKlub.includes(p) && (p.startsWith('/club') || p === '/app-only')), []);
        assert.match(tableOf('staffRoutes'), /\.\.\.signInRoutes\(\)/);
        assert.doesNotMatch(tableOf('staffRoutes'), /audience="club"/);
        const toKlubSrc = read('src/components/ToKlub.tsx');
        assert.ok(toKlubSrc.includes('const target = `${config.consoles.klub}${location.pathname}${location.search}${location.hash}`;'));
        assert.match(toKlubSrc, /window\.location\.replace\(target\)/);
        assert.match(read('src/router.tsx'), /createBrowserRouter\(IS_KLUB \? klubRoutes\(\) : staffRoutes\(\)\)/);
    });

    it("the menu: klub's table only the club's entries, ours none of them; the landing path by the build", () => {
        const menu = read('src/navigation/menu.ts');
        const block = (name: string) => menu.slice(menu.indexOf(`const ${name}`), menu.indexOf('];', menu.indexOf(`const ${name}`)));
        const audiences = (name: string) => [...new Set([...block(name).matchAll(/audience: '(\w+)'/g)].map((m) => m[1]))].sort();
        assert.deepEqual(audiences('KLUB_MENU'), ['club']);
        assert.deepEqual(audiences('STAFF_MENU'), ['ourAdmin', 'platform']);
        assert.match(menu, /export const MENU[^=]*= IS_KLUB \? KLUB_MENU : STAFF_MENU;/);
        assert.match(menu, /if \(IS_KLUB\) return access\.club \? '\/club\/overview' : '\/login';/);
        // Every club entry's path is a route of klub's table.
        for (const m of block('KLUB_MENU').matchAll(/path: '([^']+)'/g)) {
            assert.ok(klub.some((r) => matches(r, m[1])) || /task: \d+/.test(block('KLUB_MENU')), `menu ${m[1]} is a klub route`);
        }
    });

    it("every path the phone app opens is a route of klub's (Obveze' OBLIGATION_FIX, Otvori konzolu's landing)", () => {
        const row = (MemberID: number | null) => ({ MemberID } as ObligationRow);
        const opened = new Set<string>(['/club/overview']);
        for (const kind of OBLIGATION_KIND_CODES) {
            for (const r of [row(42), row(null)]) {
                const path = OBLIGATION_FIX[kind].srv(r);
                if (path) opened.add(path);
            }
        }
        for (const path of opened) assert.ok(klub.some((r) => matches(r, path)), `${path} on klub`);
        assert.ok(opened.size >= 9, 'the fix paths were read');
    });
});

describe('who gets in, by the build (AuthProvider, RequireConsole, ClubProvider)', () => {
    it('klub refuses our admin on no board (the way to admin) and an account in no club; admin refuses a board (the way to klub) and revokes the new session', () => {
        const auth = read('src/providers/AuthProvider.tsx');
        assert.match(auth, /if \(IS_KLUB \|\| !isAdminRole\(role\)\)/);
        assert.match(auth, /!onBoard && isAdminRole\(role\)\) return refuse\(\{[^}]*klubBrand\.oursGoAdmin[^}]*goTo: 'staff'/);
        assert.match(auth, /if \(onBoard\) return refuse\(\{[^}]*staffBrand\.boardGoKlub[^}]*goTo: 'klub'/);
        assert.match(auth, /post\('\/api\/v1\/user\/sessions\/current\/revoke'/);
        const club = read('src/providers/ClubProvider.tsx');
        assert.match(club, /ourAdmin: !IS_KLUB && /);
        assert.match(club, /platform: !IS_KLUB && /);
        assert.match(club, /club: IS_KLUB && /);
    });
});
