/**
 * Task 47 (docs/LAYOUT-ONE-HAND.md §2 "A wide window", §6 question 20): utils/wideLayout.ts -- the window's width → the phone's
 * layout or one centred column of at most 600 pt -- and how the app follows it, read from the sources (they load React
 * Native): App.tsx's `AppColumn` round the whole app (the tab layer and every layer of the stack), the app's dialog over the
 * window, the old 680 px columns gone, the slip's barcode sized by the app's width.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

import { appMaxWidthOf, appWidthAt, COLUMN_WIDTH, PHONE_MAX_WIDTH, wideModeOf } from '../wideLayout';

const root = join(__dirname, '..', '..');
/** The code without its comments: a comment may name a width. */
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const filesIn = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((n) => {
    const p = join(root, dir, n);
    if (statSync(p).isDirectory()) return n === '__tests__' ? [] : filesIn(relative(root, p));
    return /\.tsx?$/.test(n) ? [relative(root, p)] : [];
});

describe('W1: the window\'s layout, by its width alone', () => {
    it('a phone, a phone\'s browser, a narrow window: the phone\'s layout, the whole window', () => {
        for (const width of [320, 375, 390, 393, 430, 600, 700]) {
            assert.equal(wideModeOf(width), 'phone', `${width}`);
            assert.equal(appMaxWidthOf(wideModeOf(width)), null, `${width}`);
            assert.equal(appWidthAt(width), width, `${width}`);
        }
        assert.equal(PHONE_MAX_WIDTH, 700);
    });

    it('a 768 pt iPad (native or its browser: the same rule by width): the centred 600 pt column', () => {
        assert.equal(wideModeOf(768), 'column');
        assert.equal(appMaxWidthOf('column'), 600);
        assert.equal(appWidthAt(768), 600);
        // An iPad mini (744) and the widest iPhone's browser in landscape (932) too.
        assert.equal(wideModeOf(744), 'column');
        assert.equal(wideModeOf(932), 'column');
    });

    it('a laptop at 1 024 and 1 280 pt: the same 600 pt column in the middle, the app\'s background either side', () => {
        for (const width of [1024, 1280, 1920]) {
            assert.equal(wideModeOf(width), 'column', `${width}`);
            assert.equal(appWidthAt(width), COLUMN_WIDTH, `${width}`);
        }
        assert.equal(COLUMN_WIDTH, 600);
        // What is left either side at 1 280: 340 pt.
        assert.equal((1280 - appWidthAt(1280)) / 2, 340);
        // Just over the line.
        assert.equal(wideModeOf(701), 'column');
        assert.equal(appWidthAt(701), 600);
    });

    it('a window not measured yet is the phone\'s', () => {
        for (const width of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(wideModeOf(width), 'phone', `${width}`);
    });

    it('a pushed screen on top changes nothing: the rule takes no screen, and the column holds the stack\'s layers (W2)', () => {
        assert.equal(wideModeOf.length, 1, 'the width alone');
        assert.equal(appWidthAt.length, 1);
    });
});

describe('W2: App.tsx draws the whole app in the column (the sources)', () => {
    const app = code('App.tsx');
    const column = app.slice(app.indexOf('function AppColumn('), app.indexOf('export default function App()'));

    it('AppColumn: the window\'s width → the column\'s width, the same tree at every width, the background outside', () => {
        assert.ok(column.length > 100, 'AppColumn');
        assert.match(column, /const \{ width \} = useWindowDimensions\(\);\s*const max = appMaxWidthOf\(wideModeOf\(width\)\);/);
        // No early return: a window made wider or narrower keeps every screen mounted (only the styles change).
        assert.equal((column.match(/\breturn\b/g) ?? []).length, 1, 'one tree');
        assert.match(column, /<View style=\{\[rootStyles\.window, \{ backgroundColor: colors\.appBackground \}\]\}>\s*<View style=\{\[rootStyles\.column, edges\]\}>\{children\}<\/View>/);
        assert.match(column, /const edges = max === null \? null : \{ maxWidth: max,/);
        assert.match(app, /window: \{ flex: 1, alignItems: 'center' \},/);
        // A sliding layer (a push, the swipe) stays inside the column.
        assert.match(app, /column: \{ flex: 1, width: '100%', overflow: 'hidden' \},/);
    });

    it('it holds the get-the-app bar and AppContent -- the tab layer and every layer of the stack --; the app\'s dialog is over the window', () => {
        assert.match(app, /<AppColumn>\s*(\{\}\s*)?<GetAppBar \/>\s*<View style=\{rootStyles\.root\}>\s*<AppContent \/>\s*<\/View>\s*<\/AppColumn>\s*(\{\}\s*)?<AppDialogHost \/>/);
        assert.equal((app.match(/<AppContent \/>/g) ?? []).length, 1);
        // AppContent draws the tab layer and the stack's layers in one view (A1 in __tests__/accessibility.test.ts): a
        // pushed screen is in the column with the tab under it.
        assert.match(app, /<SwipeBackScope live=\{!currentScreen\}>\{renderTabScreen\(activeTab\)\}<\/SwipeBackScope>/);
        assert.match(app, /\{navLayers\(visibleStack, isNavSwiping \? navSwipeTarget : null\)\.map\(\(layer\) => \(/);
    });

    it('the old 680 px columns gave way: Postavke, its pages, About, NOVOSTI and the blocks\' Page run the column\'s width', () => {
        // Since task 65 Postavke, its pages, About and NOVOSTI are drawn on components/Page: no sheet of their own pads the content.
        for (const f of ['screens/SettingsScreen/index.tsx', 'screens/AboutScreen/index.tsx', 'screens/AboutScreen/WhatsNewScreen.tsx']) {
            assert.match(code(f), /<Page\b/, f);
            assert.doesNotMatch(code(f), /<ScrollView\b/, f);
        }
        assert.doesNotMatch(code('screens/SettingsScreen/styles.ts'), /\bcontent:/);
        assert.doesNotMatch(code('components/Page/styles.ts'), /maxWidth/);
        for (const f of [...filesIn('screens'), ...filesIn('components')]) {
            assert.doesNotMatch(code(f), /maxWidth: 680\b|maxWidth: 720\b/, f);
        }
    });

    it('what is sized from the window takes the app\'s width: the slip\'s barcode', () => {
        // task 77: Zajednička uplatnica draws its barcode the same way; task 78: the membership card its QR code
        for (const f of ['screens/SlipScreen/index.tsx', 'screens/FamilySlipScreen/index.tsx', 'screens/CardsScreen/index.tsx']) {
            assert.match(code(f), /const width = appWidthAt\(useWindowDimensions\(\)\.width\);/, f);
        }
        // A full-screen Modal (the chat's photo viewer) covers the window and keeps the window's width.
        const users = [...filesIn('screens'), ...filesIn('components')].filter((f) => /\buseWindowDimensions\(|Dimensions\.get\(/.test(code(f))).sort();
        assert.deepEqual(users, ['components/SwipeBackWrapper/index.tsx', 'screens/CardsScreen/index.tsx', 'screens/FamilySlipScreen/index.tsx', 'screens/MessagesScreen/PhotoViewer.tsx', 'screens/SlipScreen/index.tsx']);
        assert.match(code('screens/MessagesScreen/PhotoViewer.tsx'), /<Modal\b/);
    });
});
