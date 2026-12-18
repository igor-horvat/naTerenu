/**
 * Task 44 (weAndMe's task 46, from tempoLab's tasks 88, 91 and 98, ~/_mycode/tempoLab/docs/LEVEL-UP-weAndMe.md §5): what
 * tempoLab's stack and headers do for VoiceOver and Reduce Motion, here.
 * - A1: the stack's top layer, and only it, has VoiceOver's way back (the two-finger scrub, `onAccessibilityEscape`).
 * - A2: with Reduce Motion a push does not slide in and a swipe's finish does not animate (`utils/reduceMotion.ts`,
 *   run here over a fake `AccessibilityInfo`; App.tsx and SwipeBackWrapper read from their sources).
 * - A3: the tab under a pushed screen is hidden from VoiceOver like a covered layer.
 * - A4 was not ported (this app's `AppHeaderNav` had the role and the label already): held here as it is; since task 47 its
 *   buttons are `RoundButton`s (the role is the block's, the label the action's, the testID `header-<key>`).
 * - A5: the footer is a tab list, every item a tab with `selected` (Na Terenu has no pinned shortcuts).
 * - A6: `ScreenHeader`'s `text` action took `accessibilityLabel` and `selected`; since task 47 every action has a testID
 *   `header-action-<id>` and a glyph is a `RoundButton`; since task 66 the glyph (`icon`) is the only kind (nothing drew the rest).
 * - A8 (task 47, docs/LAYOUT-ONE-HAND.md §2 "A wide window"): Esc on the web is Natrag, in Back's order, through AppContent's
 *   `accessibilityBack`.
 * - A9 (task 48): a tab root's inner level (Početna's notice pages, Treba vas, Klubovi i članstva) has VoiceOver's way back
 *   of its own: the tab layer has no `onAccessibilityEscape` (A1), so the level's view carries it, and the swipe, Android's
 *   back and Esc reach it through `goUpSwipeBackLevel`.
 * App.tsx and the components load React Native, so they cannot run under Node: they are read, as tempoLab's
 * `stores/__tests__/navigationProps.test.ts` reads its `onAccessibilityEscape`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { KLUB_TABS, MOJE_TABS } from '../navigation/appTabs';
import { reduceMotion, watchReduceMotion, type ReduceMotionSource } from '../utils/reduceMotion';

const root = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
/** The code without its comments: a comment may name what is checked. */
const code = (rel: string) => read(rel).replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const count = (src: string, re: RegExp) => (src.match(re) ?? []).length;
/** Each `<Name …>` opening tag of a source, read to the `>` that closes it (not the one of an `=>` inside `{…}`). */
function openingTags(src: string, name: string): string[] {
    const tags: string[] = [];
    const re = new RegExp(`<${name.replace(/\./g, '\\.')}\\b`, 'g');
    for (let m = re.exec(src); m; m = re.exec(src)) {
        let depth = 0;
        let i = m.index + m[0].length;
        for (; i < src.length; i++) {
            if (src[i] === '{') depth++;
            else if (src[i] === '}') depth--;
            else if (src[i] === '>' && depth === 0) break;
        }
        tags.push(src.slice(m.index, i + 1));
    }
    return tags;
}

/** The app's own texts (`app:` keys), in both languages. */
const LOCALES = ['HR', 'EN'];
const locale = (l: string): Record<string, unknown> => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${l}.json`), 'utf8'));
const lookup = (tree: Record<string, unknown>, key: string): unknown =>
    key.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), tree);

/** `AccessibilityInfo` as utils/reduceMotion.ts reads it: the first answer waits for `answer()`, `change()` is the event. */
function fakeAccessibility() {
    let resolve: (on: boolean) => void = () => {};
    let reject: (e: Error) => void = () => {};
    const handlers = new Set<(on: boolean) => void>();
    const fake = {
        asked: 0,
        source: {
            isReduceMotionEnabled: () => {
                fake.asked++;
                return new Promise<boolean>((res, rej) => { resolve = res; reject = rej; });
            },
            addEventListener: (event: 'reduceMotionChanged', handler: (on: boolean) => void) => {
                assert.equal(event, 'reduceMotionChanged');
                handlers.add(handler);
                return { remove: () => { handlers.delete(handler); } };
            },
        } satisfies ReduceMotionSource,
        listeners: () => handlers.size,
        /** The first answer arrives (a microtask later, as a promise's `then`). */
        answer: async (on: boolean) => { resolve(on); await new Promise((r) => setImmediate(r)); },
        fail: async () => { reject(new Error('no AccessibilityInfo')); await new Promise((r) => setImmediate(r)); },
        change: (on: boolean) => { for (const h of handlers) h(on); },
    };
    return fake;
}

/** Puts the module's value back to off: it is one value for the app, shared by the cases. */
function resetToOff() {
    const f = fakeAccessibility();
    const stop = watchReduceMotion(f.source);
    f.change(false);
    stop();
    assert.equal(reduceMotion(), false);
}

describe('A2: Reduce Motion, utils/reduceMotion.ts', () => {
    it('off until the phone answers, then the answer; asks once and listens once', async () => {
        resetToOff();
        const f = fakeAccessibility();
        const stop = watchReduceMotion(f.source);
        assert.equal(f.asked, 1);
        assert.equal(f.listeners(), 1);
        assert.equal(reduceMotion(), false, 'nothing heard yet: the slides run as before');
        await f.answer(true);
        assert.equal(reduceMotion(), true);
        stop();
        assert.equal(f.listeners(), 0, 'the cleanup removes the listener');
    });

    it('follows the setting while the app runs (Settings › Accessibility › Motion, and back)', async () => {
        resetToOff();
        const f = fakeAccessibility();
        const stop = watchReduceMotion(f.source);
        await f.answer(false);
        assert.equal(reduceMotion(), false);
        f.change(true);
        assert.equal(reduceMotion(), true);
        f.change(false);
        assert.equal(reduceMotion(), false);
        stop();
    });

    it('a change heard before the first answer is newer than that answer', async () => {
        resetToOff();
        const f = fakeAccessibility();
        const stop = watchReduceMotion(f.source);
        f.change(true);
        await f.answer(false);
        assert.equal(reduceMotion(), true);
        stop();
    });

    it('after the cleanup a late answer and a change are not heard', async () => {
        resetToOff();
        const f = fakeAccessibility();
        const stop = watchReduceMotion(f.source);
        stop();
        await f.answer(true);
        f.change(true);
        assert.equal(reduceMotion(), false);
    });

    it('a failed ask leaves it off, and rejects nothing unhandled', async () => {
        resetToOff();
        const f = fakeAccessibility();
        const stop = watchReduceMotion(f.source);
        await f.fail();
        assert.equal(reduceMotion(), false);
        f.change(true);
        assert.equal(reduceMotion(), true, 'the event still counts');
        stop();
    });

    it('the file imports nothing (React Native is handed in by App.tsx)', () => {
        assert.doesNotMatch(code('utils/reduceMotion.ts'), /^\s*import\s/m);
    });
});

describe('A2: the stack reads Reduce Motion (App.tsx, components/SwipeBackWrapper)', () => {
    const app = code('App.tsx');

    it('App.tsx starts the one subscription in a mount effect, with React Native\'s AccessibilityInfo', () => {
        assert.match(app, /import \{ reduceMotion, watchReduceMotion \} from '\.\/utils\/reduceMotion';/);
        assert.match(app, /import \{[^}]*\bAccessibilityInfo\b[^}]*\} from 'react-native';/);
        assert.match(app, /useEffect\(\(\) => watchReduceMotion\(AccessibilityInfo\), \[\]\);/);
        assert.equal(count(app, /watchReduceMotion\(/g), 1);
    });

    it('a swipe\'s finish goes through settle(), which with Reduce Motion is there at once and hands off as the animation would', () => {
        assert.match(app, /const settle = \(value: Animated\.Value, to: number, done\?: \(\) => void\) => \{\s*if \(reduceMotion\(\)\) \{\s*value\.stopAnimation\(\);\s*value\.setValue\(to\);\s*done\?\.\(\);\s*\} else if \(to === 0\) \{\s*Animated\.spring\(value,[^\n]*\.start\(\(\) => done\?\.\(\)\);\s*\} else \{\s*Animated\.timing\(value,[^\n]*\.start\(\(\) => done\?\.\(\)\);\s*\}\s*\};/);
        // The release: a pop and a tab step slide off (then hand off), a cancelled one springs back; the terminate springs both back.
        assert.match(app, /if \(shouldComplete\) settle\(swipeXRef\.current, SCREEN_WIDTH, \(\) => goBackNav\.current\(\)\);\s*else settle\(swipeXRef\.current, 0, clearNavSwipe\);/);
        assert.match(app, /if \(shouldComplete\) settle\(tabSwipeX, SCREEN_WIDTH, \(\) => goBackTab\.current\(\)\);\s*else settle\(tabSwipeX, 0, clearTabSwipe\);/);
        assert.match(app, /onPanResponderTerminate: \(\) => \{[^]*?settle\(swipeXRef\.current, 0\);\s*settle\(tabSwipeX, 0\);/);
    });

    it('a push slides in only without Reduce Motion', () => {
        assert.match(app, /if \(reduceMotion\(\)\) \{\s*x\.stopAnimation\(\);\s*x\.setValue\(0\);\s*\} else \{\s*x\.setValue\(SCREEN_WIDTH\);\s*Animated\.timing\(x, \{ toValue: 0, duration: 250, useNativeDriver: true \}\)\.start\(\);\s*\}/);
    });

    it('App.tsx runs no other Animated.timing / Animated.spring: a new one goes through settle() or reads reduceMotion()', () => {
        // settle's spring and timing, and the push's slide-in.
        assert.equal(count(app, /Animated\.(timing|spring)\(/g), 3, 'App.tsx: a new slide must read reduceMotion() (task 44)');
    });

    it('SwipeBackWrapper\'s inner level (the same swipe, one level up) reads it too, both ways', () => {
        const w = code('components/SwipeBackWrapper/index.tsx');
        assert.match(w, /import \{ reduceMotion \} from '\.\.\/\.\.\/utils\/reduceMotion';/);
        // Back in place (a cancelled swipe, or a back step that left the level open).
        assert.match(w, /if \(reduceMotion\(\)\) \{\s*translateX\.stopAnimation\(\);\s*translateX\.setValue\(0\);\s*setSwiping\(false\);\s*return;\s*\}\s*Animated\.spring\(translateX/);
        // Off to the right, then the same back step.
        assert.match(w, /if \(reduceMotion\(\)\) \{\s*translateX\.stopAnimation\(\);\s*translateX\.setValue\(SCREEN_WIDTH\);\s*done\(\);\s*return;\s*\}\s*Animated\.timing\(translateX, \{ toValue: SCREEN_WIDTH, duration: 180, useNativeDriver: true \}\)\s*\.start\(done\);/);
        assert.equal(count(w, /Animated\.(timing|spring)\(/g), 2);
    });
});

describe('A1, A3: VoiceOver and the stack (App.tsx)', () => {
    const app = code('App.tsx');
    const views = openingTags(app, 'Animated.View');
    /** The stack's layer: the Animated.View navLayers' map draws for each entry. */
    const layer = views.find((v) => v.includes('key={layer.key}')) ?? '';
    /** The tab's own view: the Animated.View that follows tabSwipeX. */
    const tab = views.find((v) => v.includes('translateX: tabSwipeX')) ?? '';

    it('the top layer, and only it, has the two-finger scrub; no other view in App.tsx has one', () => {
        assert.match(app, /\{navLayers\(visibleStack, isNavSwiping \? navSwipeTarget : null\)\.map\(\(layer\) => \(\s*<Animated\.View\s+key=\{layer\.key\}/);
        assert.match(layer, /onAccessibilityEscape=\{layer\.live \? accessibilityBack : undefined\}/);
        assert.equal(count(app, /onAccessibilityEscape=/g), 1, 'not the tab, not a pre-rendered swipe destination');
    });

    it('A9: a tab root\'s inner level has its own scrub (Početna\'s pages): the tab layer has none', () => {
        const home = code('screens/HomeScreen/index.tsx');
        assert.match(home, /<SwipeBackWrapper parent=\{homeLevel\} onBack=\{closePage\}>\s*\{page \? <View style=\{styles\.container\} onAccessibilityEscape=\{closePage\}>/);
        assert.equal(count(home, /onAccessibilityEscape=/g), 1);
        // Task 50: Danas' Što čeka upravu, the same way.
        const today = code('screens/KlubTodayScreen/index.tsx');
        assert.match(today, /<SwipeBackWrapper parent=\{todayLevel\} onBack=\{closePage\}>\s*\{page \? <View style=\{styles\.container\} onAccessibilityEscape=\{closePage\}>/);
        assert.equal(count(today, /onAccessibilityEscape=/g), 1, 'Termini is a pushed page: App\'s top layer carries its Z');
    });

    it('A9, task 54: Poruke\' levels (a thread, the message\'s page and what is over it, Nova poruka, Koji klub?) carry the scrub, one level up', () => {
        const messages = code('screens/MessagesScreen/index.tsx');
        assert.match(messages, /<SwipeBackWrapper parent=\{listLevel\} onBack=\{backToList\}>\s*\{overList \? <View style=\{styles\.container\} onAccessibilityEscape=\{\(\) => \{ goUpSwipeBackLevel\(\); \}\}>\{overList\}<\/View> : null\}/);
        assert.equal(count(messages, /onAccessibilityEscape=/g), 1, 'the asking pages carry their own (components/Ask)');
        // The thread's Back asks with a draft; the levels over it go back one at a time (utils/messageActions.ts).
        assert.match(messages, /<SwipeBackWrapper parent=\{threadView\} onBack=\{subBack\}>\{subLevel\}<\/SwipeBackWrapper>/);
        assert.match(messages, /<SwipeBackWrapper parent=\{messageLevel\(m, levels\[i\]\)\} onBack=\{\(\) => toStep\(levels\[i\]\)\}>/);
    });

    it('the scrub does what the screen\'s Back does: an open inner level goes up one level, else the screen pops -- never the lone sign-in screen', () => {
        assert.match(app, /const accessibilityBack = \(\) => \{\s*if \(goUpSwipeBackLevel\(\)\) return;\s*if \(navStackRef\.current\.length > 0\) popScreen\(\);\s*\};/);
        // What Back may pop: the screens shown, but never the sign-in screen when it is all there is (as the swipe and Android's back).
        assert.match(app, /navStackRef\.current = visibleStack\.length === 1 && visibleStack\[0\]\.screen === 'auth' \? \[\] : visibleStack;/);
    });

    it('a covered layer is hidden from VoiceOver / TalkBack, as before', () => {
        assert.match(layer, /accessibilityElementsHidden=\{!layer\.live\}/);
        assert.match(layer, /importantForAccessibility=\{layer\.live \? 'auto' : 'no-hide-descendants'\}/);
    });

    it('the tab under a pushed screen is hidden the same way, and read again once nothing is pushed', () => {
        assert.ok(tab, 'the tab\'s view: the Animated.View that follows tabSwipeX');
        const inside = app.slice(app.indexOf(tab) + tab.length).trimStart();
        assert.ok(inside.startsWith('<SwipeBackScope live={!currentScreen}>{renderTabScreen(activeTab)}</SwipeBackScope>'), 'it draws the tab');
        assert.match(tab, /accessibilityElementsHidden=\{!!currentScreen\}/);
        assert.match(tab, /importantForAccessibility=\{currentScreen \? 'no-hide-descendants' : 'auto'\}/);
    });
});

describe('A4 (already so here): the header\'s buttons (components/AppHeaderNav)', () => {
    it('one button for every action, with its role and its action\'s name (task 47: a RoundButton each)', () => {
        const header = code('components/AppHeaderNav/index.tsx');
        assert.equal(openingTags(header, 'TouchableOpacity').length + openingTags(header, 'Pressable').length, 0, 'no button of its own');
        const buttons = openingTags(header, 'RoundButton');
        assert.equal(buttons.length, 1, 'one for every action');
        assert.match(buttons[0], /label=\{action\.label\}/);
        assert.match(buttons[0], /testID=\{`header-\$\{action\.key\}`\}/);
        // The block's own: one Pressable, a button, its label with the badge's words (task 46, A7 below).
        const round = code('components/RoundButton/index.tsx');
        assert.match(round, /accessibilityRole="button"/);
        assert.match(round, /accessibilityLabel=\{said\}/);
        // The title is the screen's heading, not a button.
        assert.match(header, /accessibilityRole="header"/);
    });
});

describe('A5: the footer is a tab list (components/AppFooterNav)', () => {
    const footer = code('components/AppFooterNav/index.tsx');

    it('the bar is a tablist; every item a tab, the open one selected, with its name', () => {
        assert.equal(count(footer, /accessibilityRole="tablist"/g), 1);
        const items = openingTags(footer, 'TouchableOpacity');
        assert.equal(items.length, 1);
        assert.match(items[0], /accessibilityRole="tab"/);
        assert.match(items[0], /accessibilityState=\{\{ selected: isActive \}\}/);
        assert.match(items[0], /accessibilityLabel=\{label\}/);
        assert.match(footer, /const label = t\(tab\.labelKey\);/);
        assert.doesNotMatch(footer, /accessibilityRole="button"/, 'no item is a button: Na Terenu has no pinned shortcuts');
    });

    it('every tab of both footers ("Moje" and "Klub") has its name in HR and EN', () => {
        const keys = [...new Set([...MOJE_TABS, ...KLUB_TABS].map((tab) => tab.labelKey))];
        assert.ok(keys.length >= 6);
        for (const l of LOCALES) {
            const tree = locale(l);
            for (const k of keys) {
                assert.match(k, /^app:/, k);
                const v = lookup(tree, k.slice('app:'.length));
                assert.ok(typeof v === 'string' && v.trim() !== '', `${l}.json: ${k} missing or empty`);
            }
        }
    });
});

describe('A6: the buttons in ScreenHeader (components/ScreenHeader)', () => {
    const sh = code('components/ScreenHeader/index.tsx');

    it('task 66: the glyph is the only right-hand kind; the word that could be a switch (`text`), +, Save and ⚙️ went', () => {
        assert.match(sh, /export type HeaderAction = \{ kind: 'icon'; icon: string; accessibilityLabel: string; onPress: \(\) => void; disabled\?: boolean; id\?: string; testID\?: string \};/);
        assert.doesNotMatch(sh, /kind: '(add|save|settings|text)'/);
    });

    it('every button in the bar has a role and a name', () => {
        const pressables = openingTags(sh, 'Pressable');
        assert.equal(pressables.length, 1, 'Back');
        assert.match(pressables[0], /accessibilityRole="button"/);
        assert.match(pressables[0], /accessibilityLabel=\{back\.label\}/);
        // A glyph: the RoundButton block (a button, its label).
        const rounds = openingTags(sh, 'RoundButton');
        assert.equal(rounds.length, 1, 'a glyph');
        assert.match(rounds[0], /label=\{a\.accessibilityLabel\}/);
    });

    it('task 47: every action has its testID, header-action-<id> (`icon` without one); Back keeps header-back', () => {
        // Task 54: an icon may keep the name a script found it by since before (a conversation's ⓘ is `chat-info`), else the same.
        assert.match(openingTags(sh, 'RoundButton')[0], /testID=\{a\.testID \?\? `header-action-\$\{a\.id \?\? a\.kind\}`\}/);
        assert.match(sh, /testID="header-back"/);
    });
});

describe('Every stack layer slides on its own value (App.tsx; myMails 0.3.3)', () => {
    it('no shared swipeX: each layer follows its own key\'s value, never behind a condition', () => {
        // myMails 0.3.2 on the iPhone (2026-12-07): two deep, a swipe back showed the page under the stack and nothing
        // took a tap until a second swipe. One shared swipeX went from layer to layer; a push set it to SCREEN_WIDTH
        // before the covered screen had let go of it, the native driver moved that screen's view, and under Fabric a
        // view that lets go of a value stays where it was put. The web build has no native driver, so the rule is
        // checked here, in the source.
        const app = code('App.tsx');
        assert.doesNotMatch(app, /\bswipeX\b/, 'no shared value (swipeXRef is the value the swipe in flight drags)');
        assert.match(app, /const layerX = useRef\(new Map<string, Animated\.Value>\(\)\)\.current;/);
        assert.match(app, /\{ transform: \[\{ translateX: xOf\(layer\.key, layer\.live && slideIn \? SCREEN_WIDTH : 0\) \}\] \}/,
            'every layer, always, on the value of its own key; a pushed top starts off to the right');
        assert.doesNotMatch(app, /layer\.slides/, 'a pinned layer needs no switch: its own value never left 0');
        assert.match(app, /const x = topX\(\) \?\? swipeXRef\.current;\s*swipeXRef\.current = x;/, 'the grant takes the top\'s value');
        assert.match(app, /const x = topX\(\);/, 'a push slides the new top\'s value in');
        assert.match(app, /for \(const key of \[\.\.\.layerX\.keys\(\)\]\) if \(!kept\.has\(key\)\) layerX\.delete\(key\);/,
            'a key that left the stack drops its value');
    });
});

describe('A7: the one-hand blocks (task 46, weAndMe\'s task 51): one target each, a role and one label, nothing animates', () => {
    const BLOCKS = ['Tile', 'Row', 'BottomButton', 'RoundButton', 'Segment', 'Stepper', 'Choice', 'DateStep', 'TimeStep', 'MoreGroup',
        'Facts', 'PageAnswer', 'WhatIsRow', 'Ask', 'Page'];
    const src = (b: string) => code(`components/${b}/index.tsx`);

    it('no block animates (a new animation must read reduceMotion(), as App.tsx\'s do)', () => {
        for (const b of BLOCKS) assert.doesNotMatch(src(b), /\bAnimated\b|LayoutAnimation|useAnimatedStyle/, b);
    });

    it('each target is one Pressable with its role and one label VoiceOver reads; its state in aria-* (the web build reads only those)', () => {
        const roles: Record<string, string[]> = {
            Tile: ['"button"'], Row: ["toggle ? 'switch' : external ? 'link' : 'button'"], BottomButton: ['"button"'], RoundButton: ['"button"'],
            Segment: ['"tab"'], Stepper: ['"button"'], Choice: ['"button"'],
        };
        for (const [b, want] of Object.entries(roles)) {
            const tags = openingTags(src(b), 'Pressable');
            assert.equal(tags.length, 1, `${b}: one Pressable (a part drawn per item)`);
            for (const r of want) assert.ok(tags[0].includes(`accessibilityRole=${r.startsWith('"') ? r : `{${r}}`}`), `${b}: role ${r}`);
            assert.match(tags[0], /accessibilityLabel=\{/, `${b}: its label`);
            assert.doesNotMatch(tags[0], /accessibilityState=/, `${b}: aria-* for its state`);
            // Nothing inside a target takes a touch of its own.
            assert.doesNotMatch(src(b).replace(tags[0], ''), /<(Pressable|TouchableOpacity)\b[^>]*onPress/, `${b}: a second target`);
        }
        assert.match(openingTags(src('Row'), 'Pressable')[0], /aria-checked=\{toggle \? toggle\.on : undefined\}/);
        assert.match(openingTags(src('Segment'), 'Pressable')[0], /aria-selected=\{on\}/);
        assert.match(openingTags(src('Choice'), 'Pressable')[0], /aria-selected=\{!!chosen\}/);
        // The Stepper's value is one adjustable element; its − and + are for the finger only.
        assert.match(src('Stepper'), /accessibilityRole="adjustable"/);
        assert.match(src('Segment'), /accessibilityRole="tablist"/);
    });

    it('an asking page\'s way out is VoiceOver\'s Z too', () => {
        assert.match(src('Ask'), /onAccessibilityEscape=\{wayOut\.onPress\}/);
    });
});

describe('A8: Esc on the web is Natrag (task 47, docs/LAYOUT-ONE-HAND.md §2 "A wide window", App.tsx)', () => {
    const app = code('App.tsx');
    const effect = app.slice(app.indexOf('const escBlockedRef = useRef(false);'), app.indexOf("document.addEventListener('keydown', onKey);") + 60);

    it('one keydown listener, on the web only, added and removed with AppContent', () => {
        assert.ok(effect.length > 100, 'the Esc effect');
        assert.match(effect, /if \(Platform\.OS !== 'web' \|\| typeof document === 'undefined'\) return;/);
        assert.equal(count(app, /addEventListener\('keydown'/g), 1);
        assert.match(app, /document\.removeEventListener\('keydown', onKey\);/);
    });

    it('Escape alone (no modifier, not taken by a field) goes back in Back\'s order: a library sub-modal, then accessibilityBack', () => {
        assert.match(effect, /if \(e\.key !== 'Escape' \|\| e\.defaultPrevented \|\| e\.altKey \|\| e\.ctrlKey \|\| e\.metaKey \|\| e\.shiftKey\) return;/);
        assert.match(effect, /if \(isAnySwipeBackViewActive\(\)\) \{\s*dismissTopSwipeBackView\(\);\s*return;\s*\}\s*escBackRef\.current\(\);/);
        // The same as VoiceOver's scrub (A1): an open inner level goes up one level, else the top screen pops, never the lone
        // sign-in screen; nothing on a tab (no tabPrev, unlike Android's back and the edge swipe).
        assert.match(app, /const escBackRef = useRef\(accessibilityBack\);\s*escBackRef\.current = accessibilityBack;/);
        assert.doesNotMatch(effect, /tabPrev|prevTabNow|setActiveTab/);
    });

    it('Tab moves through what is drawn: a covered layer (the tab under a pushed screen, a stack layer under the top) is inert on the web', () => {
        assert.match(app, /const inertOnWeb = \(on: boolean\) => \(node: unknown\) => \{\s*if \(Platform\.OS !== 'web' \|\| !node/);
        assert.match(app, /\(node as unknown as \{ inert: boolean \}\)\.inert = on;/);
        const views = openingTags(app, 'Animated.View');
        const tab = views.find((v) => v.includes('translateX: tabSwipeX')) ?? '';
        const layer = views.find((v) => v.includes('key={layer.key}')) ?? '';
        assert.match(tab, /ref=\{inertOnWeb\(!!currentScreen\)\}/);
        assert.match(layer, /ref=\{inertOnWeb\(!layer\.live\)\}/);
        assert.equal(count(app, /inertOnWeb\(/g), 2, 'its two layers');
    });

    it('nothing while a question is up that is answered with its buttons: the app\'s dialog, the sign-out question, maintenance, the gate', () => {
        assert.match(effect, /subscribeAppDialogs\(\(queue\) => \{ dialogOpen = queue\.length > 0; \}\)/);
        assert.match(effect, /if \(dialogOpen \|\| escBlockedRef\.current\) return;/);
        assert.match(app, /escBlockedRef\.current = \(isLoading && !startedRef\.current\) \|\| !!maintenanceMessage \|\| \(updateRequired && !isOffline\)\s*\|\| \(isAuthenticated && showLogoutQuestion\);/);
        // Set before the first early return (the start's spinner), so it is right whatever AppContent draws.
        assert.ok(app.indexOf('escBlockedRef.current = (') < app.indexOf('if (isLoading && !startedRef.current) {'));
    });
});
