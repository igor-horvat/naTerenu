import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { describe, it } from 'node:test';

/**
 * Task 45: weAndMe's task 49 G1 (`~/_mycode/weAndMe/app/src/weAndMeApp/stores/__tests__/navigationProps.test.ts`, from tempoLab's
 * tasks 89 and 90). Only App.tsx's AppContent moves through the app (pushes, pops, switches tabs). A screen gets what it may open
 * as callbacks in its props (`onClose`, `onOpenX`, its params; a tab's `ScreenNavigationProps`), and a screen's part, or a
 * component only screens use, gets its callbacks from the screen. Read from the sources, so a new screen, part or component is
 * held to it as it is added.
 *
 * Fitted to this app:
 *   * Before task 45 the screens got ONE general opener, `onOpenScreen(NavScreen)`, and built the stack entry themselves. So a
 *     screen, part or component here also never names `NavScreen`, builds a `{ screen: '…' }` entry or takes `onOpenScreen`.
 *   * A component is a folder or a file beside them (`components/ChatLinks.tsx`, `CodeScanner.tsx` + `.web.tsx`).
 *   * The stack's names are not always the screens' (`klubGroup` draws RosterScreen): OTHER_NAME says which, and why.
 *   * Danas (the "Klub" tab) is ☰ › Termini too; Poruke is the tab of both modes.
 *   * The web's history (`navigation/webHistory.ts`) is navigation itself, as AppContent is: the browser's back button and
 *     address bar move through the app from the outside.
 *
 * Also what AppContent does with them: one `renderNavScreen` case per `NavScreen` member, with no `default` (a member added to
 * the union and forgotten in the switch would open blank; now the type checker says so), every pushed screen drawn with
 * `onClose={popScreen}`, and every `<WhatIsRow` given its `onOpenWhatIs` and `onOpenHelp` (the HelpLinks it replaced went with
 * Postavke' two, task 65).
 */
const root = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
/** The code without its comments: a comment may name the store or an action. */
const code = (rel: string) => read(rel).replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function filesIn(dir: string): string[] {
    const abs = join(root, dir);
    if (!existsSync(abs)) return [];
    return readdirSync(abs).flatMap((n) => {
        const rel = `${dir}/${n}`;
        if (n === '__tests__' || n === 'node_modules' || n === 'ios' || n === 'android') return [];
        if (statSync(join(root, rel)).isDirectory()) return filesIn(rel);
        return /\.tsx?$/.test(n) ? [rel] : [];
    });
}

/** The relative imports of a file, as paths from the app's root (`components/Row`, `utils/fees` …). */
function importsOf(rel: string): string[] {
    const src = read(rel);
    const specs = [...src.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*|^import\s+)'(\.{1,2}\/[^']*)'/gm)].map((m) => m[1]);
    return specs.map((s) => relative(root, normalize(join(root, dirname(rel), s))).split('\\').join('/'));
}
/** The component a path from the app's root is in, if any (a folder's name, or a file's without its extension). */
const componentOf = (path: string) => path.match(/^components\/(\w+)/)?.[1] ?? null;
const COMPONENT_ENTRIES = readdirSync(join(root, 'components')).filter((n) => n !== '__tests__');
const bareName = (n: string) => n.replace(/(\.web|\.native)?\.tsx?$/, '');
const COMPONENTS = [...new Set(COMPONENT_ENTRIES.map(bareName))].sort();
/** A component's files: its folder's, or the file(s) beside the folders (CodeScanner.tsx and CodeScanner.web.tsx). */
function componentFiles(c: string): string[] {
    if (statSync(join(root, 'components', COMPONENT_ENTRIES.find((n) => bareName(n) === c)!)).isDirectory()) return filesIn(`components/${c}`);
    return COMPONENT_ENTRIES.filter((n) => bareName(n) === c && /\.tsx?$/.test(n)).map((n) => `components/${n}`);
}

/** The tabs (renderTabScreen): each takes AppContent's screenProps. */
const TAB_ROOTS = ['GroupsTabScreen', 'HomeScreen', 'KlubTodayScreen', 'MessagesScreen', 'ScheduleScreen', 'YouScreen'];
/** Danas (the "Klub" tab, variant 'today') is ☰ › Termini too (variant 'list', the stack's `klubEvents`; task 16). */
const ALSO_PUSHED = ['KlubTodayScreen'];
/** Every screen: one folder each, or a file beside the screen that opens it (About's WhatsNewScreen.tsx). */
const SCREEN_FOLDERS = readdirSync(join(root, 'screens')).filter((n) => /^\w+Screen$/.test(n));
const BESIDE = SCREEN_FOLDERS.flatMap((d) => readdirSync(join(root, 'screens', d))
    .filter((n) => /^\w+Screen\.tsx$/.test(n)).map((n) => [n.replace(/\.tsx$/, ''), `screens/${d}/${n}`] as const));
const SCREENS = [...SCREEN_FOLDERS, ...BESIDE.map(([s]) => s)].sort();
/** A screen's own file: its folder's index, or the file beside another's. */
const screenFile = (s: string) => BESIDE.find(([b]) => b === s)?.[1] ?? `screens/${s}/index.tsx`;
/** The screen a file under screens/ belongs to. */
const screenOfFile = (f: string) => BESIDE.find(([, file]) => file === f)?.[0] ?? f.split('/')[1];
/** The ones the stack draws, in AppContent's renderNavScreen. */
const PUSHED = SCREENS.filter((s) => !TAB_ROOTS.includes(s) || ALSO_PUSHED.includes(s));

/**
 * The stack's members whose name is not their screen's (the rest: `clubRequest` is ClubRequestScreen, `whatsnew` WhatsNewScreen,
 * letters' case aside).
 */
const OTHER_NAME: Record<string, string> = {
    // "Klub" mode's ☰ › Popis grupe, a group's roster, ☰ › Članovi and a member's page: the addresses' names (/klub/grupe/<id>,
    // /klub/clanovi/<id>; task 08), the screens' are what they show.
    klubGroups: 'GroupsScreen',
    klubGroup: 'RosterScreen',
    klubMembers: 'MemberSearchScreen',
    klubMember: 'MemberScreen',
    // ☰ › Termini is Danas' screen as a list (task 16).
    klubEvents: 'KlubTodayScreen',
    // One sign-up request is the list's screen with its id (task 11); `klubSignups` is the list.
    klubSignup: 'KlubSignupsScreen',
    // One occurrence's attendance sheet (task 17).
    attendance: 'AttendanceSheetScreen',
    // Prijava / Registracija (the library's AuthScreen inside).
    auth: 'SignInScreen',
};
const screenOfMember = (n: string) => OTHER_NAME[n] ?? PUSHED.find((p) => p.replace(/Screen$/, '').toLowerCase() === n.toLowerCase());

/** Every file of every screen: its own file and its parts (styles, cards, rows). */
const screenFiles = filesIn('screens');
/** The rest of the app's code, App.tsx, the store itself and the web's history aside (MACHINERY). */
const MACHINERY = ['stores/useAppNavigationStore.ts', 'navigation/webHistory.ts'];
const otherFiles = ['hooks', 'stores', 'utils', 'services', 'providers', 'navigation', 'environment', 'i18n', 'assets', 'stylesheets']
    .flatMap(filesIn).filter((f) => !MACHINERY.includes(f));
/** Components a file outside screens/ and components/ imports (App.tsx's: the swipe's scope, the outbox runner, "get the app"). */
const SHARED = [...new Set([...otherFiles, ...MACHINERY, 'App.tsx'].flatMap(importsOf).map(componentOf).filter((c): c is string => c !== null))].sort();
/** The components the screens reach through their imports, a component's own imports followed too. */
/**
 * Task 46's one-hand blocks no screen draws yet (docs/LAYOUT-ONE-HAND.md §7.4: tasks 47–65 use them): read and held as the
 * screens' own components are. A step that draws one takes it off this list (the test says so).
 */
// Task 47: RoundButton is drawn by the headers (AppHeaderNav, ScreenHeader) and GetAppBar now, so it came off the list.
// Task 48: Početna and Izbornik draw Tile, MoreGroup and WhatIsRow, so those came off it too.
// Task 49: Termin draws Ask (Vrati termin, Obriši termin), Facts and PageAnswer (Raspored's week too).
// Task 53: the event form draws DateStep and TimeStep (Moj profil trenera's dates DateStep too): none waits any more.
const WAITING: string[] = [];
const reachedFrom = (seeds: string[], known: string[] = []) => {
    const seen = new Set<string>(known);
    const queue = [...seeds];
    while (queue.length) {
        for (const c of importsOf(queue.shift()!).map(componentOf)) {
            if (!c || seen.has(c)) continue;
            seen.add(c);
            queue.push(...componentFiles(c));
        }
    }
    return [...seen].sort();
};
/** What the screens draw, and what that draws. */
const REACHED_BY_SCREENS = reachedFrom(screenFiles);
const REACHED = reachedFrom([...screenFiles, ...WAITING.flatMap(componentFiles)], WAITING);
/** "The components only screens use": reached from a screen, imported by nothing else. */
const SCREENS_ONLY = REACHED.filter((c) => !SHARED.includes(c));
const uiFiles = [...screenFiles, ...SCREENS_ONLY.flatMap(componentFiles)];
/** Everything else, the components App.tsx shares: none of it moves either, but where it says. */
const restFiles = [...otherFiles, ...SHARED.flatMap(componentFiles)];

/**
 * The files that may use the navigation store, each for its own fields only, and why (the task's rules 3 and 4: weAndMe's
 * exceptions, for the same reasons, and what a screen remembers). A screen or a component not named here takes its navigation
 * as props.
 */
const ALLOWED: Record<string, string[]> = {
    // Obavijesti sets the 🔔's unread count once it has read the list; the count is kept in the store, not navigation.
    'screens/AlertsScreen/index.tsx': ['setUnreadNotificationsCount'],
    // ☰'s grid opens the screen its row names (navigation/appTabs.ts MOJE_MENU / KLUB_MENU `screen`), as weAndMe's Menu grid
    // does; the count beside its Obavijesti row is the unread count, not navigation.
    'screens/YouScreen/index.tsx': ['pushScreen', 'unreadNotificationsCount'],
    // The 🔔's unread count.
    'components/AppHeaderNav/index.tsx': ['unreadNotificationsCount'],
};
/** The rest of the code that may use it: the alerts poll's count, and sign-out's reset to Početna. */
const ALLOWED_REST: Record<string, string[]> = {
    'hooks/useNotificationPolling.ts': ['setUnreadNotificationsCount'],
    'utils/clearAllAppData.ts': ['clearNavStack', 'setActiveTab', 'setUnreadNotificationsCount'],
};

/** What moves through the app: AppContent's alone (not a file's name in a path, nor an i18n key). */
const MOVING = ['pushScreen', 'popScreen', 'setActiveTab', 'clearNavStack', 'replaceNavStack'];
/** The store's other actions: a dialog AppContent draws, the sign-in screen's form (the web's /prijava | /registracija), the count. */
const NOT_MOVING = ['setShowLogoutQuestion', 'setAuthView', 'setUnreadNotificationsCount'];
const MOVES = new RegExp(`\\b(${MOVING.join('|')})\\b(?![.'/])`, 'g');
/** The store itself, not its file's name in an import path (NavScreen and its helpers may come from it). */
const STORE = /\buseAppNavigationStore\b(?!['/])/g;
/** This app's own way of moving from a screen, before task 45: a general opener and the stack entry built in the screen. */
const BUILDS_ENTRY = /\bNavScreen\b|\{\s*screen:\s*'|\bonOpenScreen\b/g;

/**
 * The fields a file takes from the store, each use one of `useAppNavigationStore((s) => …s.field…)`,
 * `useAppNavigationStore.getState().field` or `const { field, … } = useAppNavigationStore();`; null when a use is none
 * of them (the whole store handed on, a selector that returns it, a setState or a subscribe).
 */
function storeFields(src: string): string[] | null {
    const fields: string[] = [];
    // Without its import, every use is one of the three.
    const body = src.replace(/^import \{[^}]*\} from '[./]+stores\/useAppNavigationStore';$/gm, '');
    for (const m of body.matchAll(STORE)) {
        const before = body.slice(0, m.index);
        const after = body.slice(m.index + m[0].length);
        const got = after.match(/^\.getState\(\)\.(\w+)/);
        if (got) { fields.push(got[1]); continue; }
        if (after.startsWith('();')) {
            const names = before.match(/const \{([^}]*)\} = $/)?.[1];
            if (!names) return null;
            fields.push(...names.split(',').map((n) => n.split(':')[0].trim()).filter(Boolean));
            continue;
        }
        if (!after.startsWith('((')) return null;
        // The selector: up to its closing bracket.
        let depth = 0, end = 0;
        for (; end < after.length; end++) {
            if (after[end] === '(') depth++;
            else if (after[end] === ')' && --depth === 0) break;
        }
        const sel = after.slice(1, end);
        const param = sel.match(/^\((\w+)\) =>/)?.[1];
        if (!param) return null;
        const read = [...sel.matchAll(new RegExp(`\\b${param}\\.(\\w+)`, 'g'))].map((x) => x[1]);
        if (!read.length) return null;
        fields.push(...read);
    }
    return fields;
}

/** The JSX element `<Name …/>` (or `<Name …>`) from where it starts: up to the first `>` that is not an arrow's `=>`. */
const element = (src: string, at: number) => src.slice(at, at + src.slice(at).search(/(?<!=)\/?>/) + 2);

/** Every file's moves and store use against its list. */
function holds(files: string[], allowed: Record<string, string[]>) {
    for (const f of files) {
        const src = code(f);
        const own = allowed[f] ?? [];
        const moves = [...src.matchAll(MOVES)].map((m) => m[1]).filter((m) => !own.includes(m));
        assert.deepEqual(moves, [], `${f} moves through the app`);
        const uses = [...src.matchAll(STORE)].length;
        if (!allowed[f]) {
            assert.equal(uses, 0, `${f} reaches for the navigation store`);
            continue;
        }
        const imports = [...src.matchAll(/^import \{[^}]*\buseAppNavigationStore\b[^}]*\} from '[./]+stores\/useAppNavigationStore';$/gm)].length;
        assert.equal(imports, 1, `${f} imports the store once`);
        const fields = storeFields(src);
        assert.ok(fields, `${f}: every use of the store is a selector, a getState() or a destructuring of its own fields`);
        assert.ok(fields.length > 0, `${f} still uses what its list says`);
        for (const r of fields) assert.ok(own.includes(r), `${f} takes ${r} from the navigation store`);
    }
}

describe('screens take their navigation as props (task 45, weAndMe\'s 49 G1, tempoLab\'s 89 and 90)', () => {
    it('reads every screen, its parts and the components only screens use (found from the imports)', () => {
        // Task 46: SizeScreen (Postavke › Prikaz › Veličina) and WhatIsScreen (Što je ovo?); task 48: PersonPickScreen (Za koga?);
        // task 66: SoonScreen and SoonTabScreen went (unreachable placeholders); task 70: BookCourtScreen (Rezerviraj teren),
        // BookingScreen (Rezervacija) and KlubCourtsScreen ("Klub" ☰ › Tereni); task 72: LessonsScreen ("Moje" ☰ › Privatni sati),
        // LessonScreen (one lesson) and KlubLessonsScreen ("Klub" ☰ › Privatni sati).
        assert.equal(SCREENS.length, 73, SCREENS.join(', ')); // task 83: VolunteeringScreen, VolunteerActionScreen; task 80: VotesScreen, VoteScreen; task 73: LadderScreen, ChallengeScreen, KlubLadderScreen; task 74: TournamentsScreen, TournamentMatchScreen, KlubTournamentsScreen; task 77: FamilySlipScreen, KlubCashFamilyScreen; task 78: CardsScreen; task 79: TeamMatchScreen, KlubMatchesScreen
        assert.deepEqual(BESIDE, [['WhatsNewScreen', 'screens/AboutScreen/WhatsNewScreen.tsx']]);
        for (const s of SCREENS) assert.ok(existsSync(join(root, screenFile(s))), s);
        for (const s of TAB_ROOTS) assert.ok(SCREENS.includes(s), s);
        assert.equal(PUSHED.length, 68); // task 83: volunteering, volunteerAction; task 80: votes, vote; task 77: familySlip, klubCashFamily; task 78: cards; task 79: teamMatch, klubMatches
        assert.ok(screenFiles.length > SCREENS.length, 'the screens\' own parts are read too');
        // App.tsx's own: the swipe's scope and levels (shared with the screens), the attendance outbox's runner, "get the app";
        // and utils/rosterView.ts takes RosterStatusIcons' `RosterStatus` type (utils/medical.ts did until task 66). Shared ones are held with the rest of the code.
        assert.deepEqual(SHARED, ['AttendanceOutboxRunner', 'GetAppBar', 'RosterStatusIcons', 'SwipeBackWrapper']);
        assert.deepEqual([...new Set([...REACHED, ...SHARED])].sort(), COMPONENTS, 'every component is reached from a screen or App.tsx');
        // Task 46: the blocks waiting for their steps are drawn by no screen yet; the one a step draws comes off WAITING.
        assert.deepEqual(WAITING.filter((c) => REACHED_BY_SCREENS.includes(c)), [], 'drawn by a screen now: take it off WAITING');
        for (const c of WAITING) assert.ok(COMPONENTS.includes(c), c);
        for (const c of ['AppFooterNav', 'AppHeaderNav', 'ChatLinks', 'ChildOverview', 'KlubBar', 'ScreenHeader']) {
            assert.ok(SCREENS_ONLY.includes(c), c);
        }
        assert.deepEqual(componentFiles('CodeScanner'), ['components/CodeScanner.tsx', 'components/CodeScanner.web.tsx']);
        // Nothing is read twice, nothing left out.
        const all = [...uiFiles, ...restFiles];
        assert.equal(new Set(all).size, all.length);
        for (const c of COMPONENTS) for (const f of componentFiles(c)) assert.ok(all.includes(f), f);
        for (const f of ['hooks/useClubs.ts', 'hooks/useAppLinks.ts', 'utils/clearAllAppData.ts', 'navigation/appTabs.ts']) assert.ok(restFiles.includes(f), f);
    });

    it('the moving actions are the store\'s, each named here as moving or not', () => {
        const store = code('stores/useAppNavigationStore.ts');
        const state = store.slice(store.indexOf('interface AppNavigationState'), store.indexOf('export const useAppNavigationStore'));
        const actions = [...state.matchAll(/^\s+(\w+): \(/gm)].map((m) => m[1]).sort();
        assert.deepEqual(actions, [...MOVING, ...NOT_MOVING].sort());
    });

    it('no screen, part or component moves through the app, nor reaches for the store, but where it is allowed', () => {
        holds(uiFiles, ALLOWED);
        for (const f of Object.keys(ALLOWED)) assert.ok(uiFiles.includes(f), `${f} is read`);
    });

    it('nor does any of them take a general opener or build a stack entry (this app\'s onOpenScreen, gone in task 45)', () => {
        for (const f of uiFiles) {
            assert.deepEqual([...code(f).matchAll(BUILDS_ENTRY)].map((m) => m[0]), [], `${f} opens screens by their stack entry`);
        }
    });

    it('nor does the rest of the code (hooks, utils, stores …), but the alerts\' poll and sign-out', () => {
        holds(restFiles, ALLOWED_REST);
        for (const f of Object.keys(ALLOWED_REST)) assert.ok(restFiles.includes(f), `${f} is read`);
        // The mode's switch (hooks/useClubs) sets the mode; the stack and the tab are AppContent's openMode, handed in.
        const clubs = code('hooks/useClubs.ts');
        assert.match(clubs, /export type OpenMode = \(mode: AppMode\) => void;/);
        assert.equal([...clubs.matchAll(/\bopen\('(klub|moje)'\);/g)].length, 2);
        assert.match(code('App.tsx'), /const openMode = useCallback\(\(m: AppMode\) => \{\s*clearNavStack\(\);\s*setActiveTab\(firstTab\(m\)\);\s*\}/);
    });

    it('the web\'s history is the one other file that moves, and only as the browser asks', () => {
        const web = code('navigation/webHistory.ts');
        assert.equal([...web.matchAll(MOVES)].length, 0, 'it calls no action: it sets the snapshot the history entry holds');
        assert.deepEqual([...web.matchAll(/useAppNavigationStore\.setState\(\{([^}]*)\}\)/g)].map((m) => m[1].trim()),
            ["activeTab: snap.tab, navStack: snap.stack, authView: snap.authView ?? 'login'"]);
        assert.match(web, /useAppNavigationStore\.subscribe\(queueSync\);/);
        // Nothing else writes the store or listens to it, but App.tsx.
        for (const f of [...uiFiles, ...restFiles]) assert.doesNotMatch(code(f), /useAppNavigationStore\.(setState|subscribe)\(/, f);
    });

    it('knows each way of using the store when it sees one', () => {
        const imp = "import { useAppNavigationStore } from '../../stores/useAppNavigationStore';\n";
        assert.deepEqual(storeFields(`${imp}const n = useAppNavigationStore((s) => s.unreadNotificationsCount);`), ['unreadNotificationsCount']);
        assert.deepEqual(storeFields(`${imp}const open = () => useAppNavigationStore.getState().pushScreen(x);`), ['pushScreen']);
        assert.deepEqual(storeFields(`${imp}    const { setUnreadNotificationsCount, navStack: s } = useAppNavigationStore();`), ['setUnreadNotificationsCount', 'navStack']);
        assert.equal(storeFields(`${imp}const all = useAppNavigationStore();`), null);
        assert.equal(storeFields(`${imp}const all = useAppNavigationStore((s) => s);`), null);
        assert.equal(storeFields(`${imp}hand(useAppNavigationStore);`), null);
        assert.equal(storeFields(`${imp}useAppNavigationStore.setState({ navStack: [] });`), null);
        assert.deepEqual([..."onClose={popScreen} t('pushScreen.x') from './popScreen';".matchAll(MOVES)].map((m) => m[1]), ['popScreen']);
        assert.deepEqual([..."onOpenScreen={x} ({ screen: 'clubs' }) (s: NavScreen) screenFile".matchAll(BUILDS_ENTRY)].map((m) => m[0]),
            ['onOpenScreen', "{ screen: '", 'NavScreen']);
    });

    it('the tabs take AppContent\'s screenProps, every callback of it required', () => {
        const app = code('App.tsx');
        const tabs = app.slice(app.indexOf('const renderTabScreen'), app.indexOf('return (', app.indexOf('const renderTabScreen')));
        for (const s of TAB_ROOTS) {
            assert.match(tabs, new RegExp(`return <${s} \\{\\.\\.\\.screenProps\\} activeTab=\\{tab\\}( variant="today")? />;`), s);
            assert.match(code(screenFile(s)), /\bScreenNavigationProps\b/, s);
        }
        // Task 66: one case per tab and no `default` (SoonTabScreen and TAB_PLACEHOLDERS went), so a tab with no case is a type error.
        assert.match(tabs, /^const renderTabScreen = \(tab: TabName\): React\.ReactElement \| null => \{/);
        assert.doesNotMatch(tabs, /\bdefault\s*:/);
        assert.deepEqual([...tabs.matchAll(/\bcase '(\w+)':/g)].map((m) => m[1]).sort(), ['clubMessages', 'groups', 'home', 'messages', 'schedule', 'today', 'you']);
        assert.match(app, /const screenProps: ScreenNavigationProps = \{/, 'typed, so a callback left out is a type error');
        const types = code('navigation/types.ts');
        const props = types.slice(types.indexOf('export interface ScreenNavigationProps'));
        assert.doesNotMatch(props, /^\s+\w+\?:/m, 'no callback is optional');
        // Each of its callbacks is in screenProps.
        const names = [...props.matchAll(/^\s+(\w+): /gm)].map((m) => m[1]);
        assert.ok(names.length >= 25, names.join(', '));
        const given = app.slice(app.indexOf('const screenProps: ScreenNavigationProps = {'), app.indexOf('const renderNavScreen'));
        for (const n of names) assert.match(given, new RegExp(`^\\s+${n}[,:]`, 'm'), n);
    });

    it('renderNavScreen: one case per NavScreen member, no default, every pushed screen drawn with onClose={popScreen}', () => {
        const app = code('App.tsx');
        const nav = app.slice(app.indexOf('const renderNavScreen'), app.indexOf('const renderTabScreen'));
        // The type checker sees a forgotten member: the switch has no default, and the function says what it returns.
        assert.match(nav, /^const renderNavScreen = \(s: NavScreen \| null\): React\.ReactElement \| null => \{\n\s+if \(!s\) return null;\n\s+switch \(s\.screen\) \{/);
        assert.doesNotMatch(nav, /\bdefault\s*:/);
        const store = code('stores/useAppNavigationStore.ts');
        const union = store.slice(store.indexOf('export type NavScreen'), store.indexOf('const PUBLIC_SCREENS'));
        const names = [...union.matchAll(/\| \{ screen: '(\w+)'/g)].map((m) => m[1]);
        assert.equal(names.length, 69); // task 83: volunteering, volunteerAction; task 80: votes, vote; task 70: bookCourt, booking, klubCourts; task 72: lessons, lesson, klubLessons; task 73: ladder, challenge, klubLadder; task 74: tournaments, tournamentMatch, klubTournaments; task 77: familySlip, klubCashFamily; task 78: cards; task 79: teamMatch, klubMatches
        for (const n of Object.keys(OTHER_NAME)) assert.ok(names.includes(n), `OTHER_NAME's ${n} is a member`);
        const cases = [...nav.matchAll(/\bcase '(\w+)':/g)].map((m) => m[1]);
        assert.deepEqual([...cases].sort(), [...names].sort(), 'one case each');
        const drawn = new Set<string>();
        for (const n of names) {
            const at = nav.indexOf(`case '${n}':`);
            const next = nav.indexOf('case \'', at + 1);
            const body = nav.slice(at, next < 0 ? undefined : next);
            const s = screenOfMember(n);
            assert.ok(s && PUSHED.includes(s), `${n}: its screen`);
            assert.match(body, /^case '\w+':\s+return/, `${n} returns at once`);
            assert.deepEqual([...body.matchAll(/<(\w+Screen)\b/g)].map((m) => m[1]), [s], `case '${n}' draws ${s} and nothing else`);
            drawn.add(s);
            // The sign-in screen has Natrag only with the sign-up form under it: alone, it is all there is.
            if (n === 'auth') assert.match(body, /onClose=\{visibleStack\.length > 1 \? popScreen : undefined\}/);
            else assert.match(element(body, body.indexOf(`<${s}`)), /\bonClose=\{popScreen\}/, `${s}: ${element(body, body.indexOf(`<${s}`))}`);
        }
        assert.deepEqual([...drawn].sort(), [...PUSHED].sort(), 'every pushed screen is drawn');
        assert.match(app, /\{renderNavScreen\(layer\.screen\)\}/);
    });

    it('every <WhatIsRow is given its onOpenWhatIs and onOpenHelp, and every screen that draws one gets them from AppContent', () => {
        const app = code('App.tsx');
        const nav = app.slice(app.indexOf('const renderNavScreen'), app.indexOf('const renderTabScreen'));
        const withRow = new Set<string>();
        let rows = 0;
        for (const f of uiFiles) {
            const src = code(f);
            for (const m of src.matchAll(/<WhatIsRow\b/g)) {
                rows++;
                // Up to its own `/>` (its texts may hold a `>`: `rows.length > 0`).
                const tag = src.slice(m.index, src.indexOf('/>', m.index) + 2);
                assert.match(tag, /\bonOpenHelp=\{/, `${f}: a WhatIsRow without its onOpenHelp`);
                assert.match(tag, /\bonOpenWhatIs=\{/, `${f}: a WhatIsRow without its onOpenWhatIs`);
                if (f.startsWith('screens/')) withRow.add(screenOfFile(f));
            }
        }
        // Task 65: the last two HelpLinks (Postavke' offline card, Obriši račun) became Što je ovo? rows; HelpLink went (task 59
        // moved Moja djeca's).
        assert.ok(rows >= 2, `${rows} WhatIsRows`);
        assert.ok(withRow.has('SettingsScreen'));
        assert.doesNotMatch(uiFiles.map(code).join('\n'), /<HelpLink\b/);
        assert.match(app, /const onOpenHelp = \(articleId\?: HelpArticleID\) => pushScreen\(\{ screen: 'help', articleId \}\);/);
        assert.match(app.slice(app.indexOf('const screenProps')), /^\s+onOpenHelp,$/m, 'screenProps has it');
        for (const s of withRow) {
            if (TAB_ROOTS.includes(s)) continue;
            const at = nav.indexOf(`<${s}`);
            assert.ok(at >= 0, s);
            assert.match(element(nav, at), /\bonOpenHelp=\{/, `${s} is drawn without onOpenHelp`);
            assert.match(element(nav, at), /\bonOpenWhatIs=\{/, `${s} is drawn without onOpenWhatIs`);
        }
    });
});
