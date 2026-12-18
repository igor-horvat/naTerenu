/**
 * Task 41: the stack's layers (utils/navLayers.ts). A list keeps its place when you come back from
 * an item: every entry of navStack is its own layer, keyed so that a push, a pop and a replaced top
 * leave the keys of the entries under it alone (React keeps those screens mounted). Exactly one
 * layer is live, the top. A swipe back reveals the real screen under the top, and the pop at the end
 * of the swipe lands on that same layer, which stays where it is. The file is free of this app's
 * screen names, so the other apps copy it as it is; App.tsx draws the stack through it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { MOUNTED, navLayerKey, navLayers, type NavLayer } from '../navLayers';

// Screens as in an app's navStack; deliberately not this app's NavScreen, as in the apps that copy the file.
type S = { screen: string; id?: number };
const A: S = { screen: 'a' };
const B: S = { screen: 'b' };
const C: S = { screen: 'c', id: 1 };
const D: S = { screen: 'd' };

const keys = (layers: NavLayer<S>[]) => layers.map((l) => l.key);
const live = (layers: NavLayer<S>[]) => layers.filter((l) => l.live);
/** A stack of n distinct entries. */
const stackOf = (n: number): S[] => Array.from({ length: n }, (_, i) => ({ screen: 'x', id: i }));

describe('navLayers: the keys survive', () => {
    it('one layer per entry, bottom first, keyed by place and content', () => {
        const layers = navLayers([A, B, C]);
        assert.deepEqual(keys(layers), ['0:{"screen":"a"}', '1:{"screen":"b"}', '2:{"screen":"c","id":1}']);
        assert.deepEqual(layers.map((l) => l.index), [0, 1, 2]);
        assert.deepEqual(layers.map((l) => l.screen), [A, B, C]);
    });

    it('a push keeps the keys of every entry under it', () => {
        const before = keys(navLayers([A, B]));
        const after = keys(navLayers([A, B, C]));
        assert.deepEqual(after.slice(0, 2), before);
        assert.equal(after.length, 3);
        assert.ok(!before.includes(after[2]));
    });

    it('a pop keeps the keys of every entry left', () => {
        const before = keys(navLayers([A, B, C]));
        const after = keys(navLayers([A, B]));
        assert.deepEqual(after, before.slice(0, 2));
    });

    it('a replaced top is a new layer; the entries under it keep their keys', () => {
        const before = keys(navLayers([A, B, C]));
        const after = keys(navLayers([A, B, D]));
        assert.deepEqual(after.slice(0, 2), before.slice(0, 2));
        assert.notEqual(after[2], before[2]);
    });

    it('the same screen with other params, or at another place, is another layer', () => {
        assert.notEqual(navLayerKey(1, { screen: 'c', id: 1 }), navLayerKey(1, { screen: 'c', id: 2 }));
        assert.notEqual(navLayerKey(1, B), navLayerKey(2, B));
        // An index and its article are two entries of one screen: two layers, the index untouched.
        const index = { screen: 'help' };
        const article = { screen: 'help', id: 3 };
        assert.deepEqual(keys(navLayers([index, article])).slice(0, 1), keys(navLayers([index])));
    });

    it('a param left undefined keys as one never given (JSON drops it)', () => {
        assert.equal(navLayerKey(0, { screen: 'c', id: undefined }), navLayerKey(0, { screen: 'c' }));
    });

    it('the same entry twice in the stack still has two keys', () => {
        const layers = navLayers([A, B, A]);
        assert.equal(new Set(keys(layers)).size, 3);
    });
});

describe('navLayers: live, visible, mounted', () => {
    it('no stack, no layers', () => {
        assert.deepEqual(navLayers([]), []);
        assert.deepEqual(navLayers([], A), []);
    });

    it('exactly one layer is live, the top, and it is drawn last', () => {
        for (let n = 1; n <= 8; n++) {
            const layers = navLayers(stackOf(n));
            assert.equal(live(layers).length, 1, `n=${n}`);
            assert.equal(layers[layers.length - 1].live, true);
            assert.equal(layers[layers.length - 1].index, n - 1);
        }
    });

    it('the top and the one under it are drawn; deeper ones are mounted but hidden', () => {
        const layers = navLayers([A, B, C, D]);
        assert.deepEqual(layers.map((l) => l.visible), [false, false, true, true]);
        assert.deepEqual(navLayers([A]).map((l) => l.visible), [true]);
    });

    it(`the top ${MOUNTED} entries are mounted; a deeper one comes back with the key it had`, () => {
        assert.equal(MOUNTED, 5);
        const eight = stackOf(8);
        const layers = navLayers(eight);
        assert.equal(layers.length, MOUNTED);
        assert.deepEqual(layers.map((l) => l.index), [3, 4, 5, 6, 7]);
        // Popped down to five, the bottom ones are drawn again under the same keys as in a stack of five.
        const popped = navLayers(eight.slice(0, 5));
        assert.deepEqual(keys(popped), keys(navLayers(stackOf(5))));
        assert.equal(navLayers(eight, null, 2).length, 2);
        // Never fewer than the top.
        assert.equal(navLayers(eight, null, 0).length, 1);
    });

    it('at rest the top slides (a push slides it in) and nothing else does', () => {
        const layers = navLayers([A, B, C]);
        assert.deepEqual(layers.map((l) => l.slides), [false, false, true]);
    });
});

describe('navLayers: the swipe back', () => {
    it('an ordinary pop: the real screen under the top is revealed, the top slides out', () => {
        const layers = navLayers([A, B, C], B);
        assert.deepEqual(keys(layers), keys(navLayers([A, B, C])));
        assert.deepEqual(layers.map((l) => [l.visible, l.live, l.slides]), [
            [false, false, false], [true, false, false], [true, true, true],
        ]);
    });

    it('the pop at the end of the swipe lands on the same layer, which stays in place', () => {
        const during = navLayers([A, B, C], B);
        // popScreen() has run; the swipe is cleared a few frames later.
        const landed = navLayers([A, B], B);
        assert.equal(landed[1].key, during[1].key);
        assert.equal(landed[1].live, true);
        assert.equal(landed[1].slides, false, 'the destination must not jump to where the leaving screen was');
        assert.equal(live(landed).length, 1);
        // Cleared: the top slides again (for the next push or swipe).
        const cleared = navLayers([A, B]);
        assert.equal(cleared[1].key, during[1].key);
        assert.equal(cleared[1].slides, true);
    });

    it('a destination that replaces the top (a footer step) gets its layer under the top, keyed as it will be', () => {
        const during = navLayers([A], D);
        assert.deepEqual(keys(during), [navLayerKey(0, D), navLayerKey(0, A)]);
        assert.deepEqual(during.map((l) => [l.screen, l.visible, l.live, l.slides]), [
            [D, true, false, false], [A, true, true, true],
        ]);
        // Landed: the stack is [D]; its layer is the one drawn during the swipe, in place.
        const landed = navLayers([D], D);
        assert.deepEqual(keys(landed), [during[0].key]);
        assert.equal(landed[0].live, true);
        assert.equal(landed[0].slides, false);
        // With entries under the top, only the destination is shown under it.
        const deeper = navLayers([A, B], D);
        assert.deepEqual(deeper.map((l) => [l.key, l.visible]), [
            [navLayerKey(0, A), false], [navLayerKey(1, D), true], [navLayerKey(1, B), true],
        ]);
    });

    it('a swipe to the tab or root under the stack (no destination entry): the top slides out', () => {
        const layers = navLayers([A], null);
        assert.deepEqual(layers.map((l) => [l.live, l.slides]), [[true, true]]);
    });

    it('exactly one layer is live in every swipe state', () => {
        const cases: [S[], S | null][] = [
            [[A, B, C], B], [[A, B], B], [[A], D], [[D], D], [[A, B], D], [[A], null], [stackOf(8), null],
        ];
        for (const [stack, target] of cases) {
            assert.equal(live(navLayers(stack, target)).length, 1, JSON.stringify([stack, target]));
        }
    });
});

describe('navLayers: the sources', () => {
    const here = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');
    const src = here('..', 'navLayers.ts');
    const app = here('..', '..', 'App.tsx');
    const store = here('..', '..', 'stores', 'useAppNavigationStore.ts');

    it('imports nothing and names none of this app\'s screens, so other apps copy it unchanged', () => {
        assert.doesNotMatch(src, /^\s*import\s/m);
        const names = [...store.matchAll(/\{ screen: '(\w+)'/g)].map((m) => m[1]);
        assert.ok(names.length > 20, 'the screen names are read from the store');
        for (const name of names) assert.ok(!src.includes(`'${name}'`), `navLayers.ts names '${name}'`);
    });

    it('App.tsx draws the stack through it: one keyed layer per entry, the pinned destination passed while swiping', () => {
        // Na Terenu (task 40, its one change to weAndMe's file): App.tsx draws `visibleStack`, the stack as shown
        // (stores/useAppNavigationStore visibleNavStack: signed out, a private screen waiting for a sign-in is not drawn).
        assert.match(app, /navLayers\(visibleStack, isNavSwiping \? navSwipeTarget : null\)/);
        assert.match(app, /key=\{layer\.key\}/);
        assert.match(app, /<SwipeBackScope live=\{layer\.live\}>/);
        assert.match(app, /pointerEvents=\{layer\.live \? 'auto' : 'none'\}/);
        // The old copy of the screen under the top is gone.
        assert.doesNotMatch(app, /prevNavScreen/);
        assert.doesNotMatch(app, /renderNavScreen\(currentScreen\)/);
    });
});
