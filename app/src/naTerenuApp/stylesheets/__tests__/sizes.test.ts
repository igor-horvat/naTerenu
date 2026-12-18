import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    DEFAULT_SIZE_STEP, FONT_SCALES, FONTS, fontAt, fontScaleOf, GAP, gapAt, HEADER_PADDING, headerPaddingAt, headerRoundAt, headerSizesAt,
    heightAt, HEIGHTS, MIN_TARGET, MIN_TEXT, SIZE_STEPS, sizesAt, tabBarHeightAt, toSizeStep,
} from '../sizes';

/**
 * Task 46 (weAndMe's task 51, TempoLab's task 109): the one-hand sizes (~/_mycode/_docs/ONE-HAND-DESIGN.md R4) and the Size
 * setting's steps (docs/LAYOUT-ONE-HAND.md §7.2): R4's table at Srednja, the floors (44 pt for a target, 11 pt for text) at
 * Manja and Veća, §7.2's steps, and the factors Postavke › Prikaz has had since the port (Veličina teksta until task 46).
 */
const R4 = {
    heights: { tile: 76, row: 56, bottomButton: 50, roundButton: 44, segment: 44, choice: 58, stepper: 50, tabItem: 52 },
    gap: 10,
    fonts: { tileValue: 24, pageValue: 32, body: 16, second: 15, tileLabel: 13, tabLabel: 12, tabIcon: 24, question: 23, choice: 17, stepperValue: 28 },
};

const app = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(app, rel), 'utf8');
const code = (rel: string) => read(rel).replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** How the library's `scaleFonts` scales a sheet's `fontSize` (checked against its source below). */
const sheetFont = (size: number, factor: number) => Math.round(size * factor * 2) / 2;

describe('the sizes (stylesheets/sizes.ts, task 46 = weAndMe\'s 51)', () => {
    it('R4\'s table at Srednja (factor 1)', () => {
        assert.deepEqual(sizesAt(1), R4);
        assert.deepEqual({ heights: HEIGHTS, gap: GAP, fonts: FONTS }, R4);
        // Srednja is the default, and its factor is 1.
        assert.equal(DEFAULT_SIZE_STEP, 1);
        assert.equal(FONT_SCALES[DEFAULT_SIZE_STEP], 1);
    });

    it('§7.2\'s steps, Manja · Srednja · Veća', () => {
        const at = (name: keyof typeof HEIGHTS) => SIZE_STEPS.map((s) => heightAt(name, FONT_SCALES[s]));
        assert.deepEqual(at('tile'), [67, 76, 90]);
        assert.deepEqual(at('row'), [49, 56, 66]);
        assert.deepEqual(at('bottomButton'), [44, 50, 59]);
        assert.deepEqual(at('roundButton'), [44, 44, 52]);
        assert.deepEqual(at('segment'), [44, 44, 52]);
        assert.deepEqual(at('choice'), [51, 58, 68]);
        assert.deepEqual(at('stepper'), [44, 50, 59]);
        assert.deepEqual(at('tabItem'), [46, 52, 61]);
        assert.deepEqual(SIZE_STEPS.map((s) => gapAt(FONT_SCALES[s])), [9, 10, 12]);
        // §7.2's body text: 14 · 16 · 19 (a sheet's 16 through useThemedStyles).
        assert.deepEqual(SIZE_STEPS.map((s) => sheetFont(FONTS.body, FONT_SCALES[s])), [14, 16, 19]);
    });

    it('Manja (0.88): every target stays at 44 pt or more, every text at 11 pt or more', () => {
        const s = sizesAt(FONT_SCALES[0]);
        assert.deepEqual(s.heights, { tile: 67, row: 49, bottomButton: 44, roundButton: 44, segment: 44, choice: 51, stepper: 44, tabItem: 46 });
        assert.equal(s.gap, 9);
        assert.deepEqual(s.fonts, { tileValue: 21, pageValue: 28, body: 14, second: 13, tileLabel: 11.5, tabLabel: 11, tabIcon: 21, question: 20, choice: 15, stepperValue: 24.5 });
        // Without the floors the round button and the segment would be 38.7, the tab bar's labels 10.5.
        assert.ok(HEIGHTS.roundButton * FONT_SCALES[0] < MIN_TARGET);
        assert.equal(sheetFont(FONTS.tabLabel, FONT_SCALES[0]), 10.5);
        assert.equal(fontAt(FONTS.tabLabel, FONT_SCALES[0]), MIN_TEXT);
    });

    it('Veća (1.18): everything a step bigger, nothing held back', () => {
        const s = sizesAt(FONT_SCALES[2]);
        assert.deepEqual(s.heights, { tile: 90, row: 66, bottomButton: 59, roundButton: 52, segment: 52, choice: 68, stepper: 59, tabItem: 61 });
        assert.equal(s.gap, 12);
        assert.deepEqual(s.fonts, { tileValue: 28.5, pageValue: 38, body: 19, second: 17.5, tileLabel: 15.5, tabLabel: 14, tabIcon: 28.5, question: 27, choice: 20, stepperValue: 33 });
    });

    it('the floors hold at every step, and a sheet\'s font goes under 11 pt only for the tab bar\'s labels', () => {
        for (const step of SIZE_STEPS) {
            const f = FONT_SCALES[step];
            const s = sizesAt(f);
            for (const [k, v] of Object.entries(s.heights)) assert.ok(v >= MIN_TARGET, `${step} ${k} ${v}`);
            for (const [k, v] of Object.entries(s.fonts)) assert.ok(v >= MIN_TEXT, `${step} ${k} ${v}`);
            // Through useThemedStyles (no floor): only the tab labels need theirs from here (task 47).
            const under = Object.entries(FONTS).filter(([, v]) => sheetFont(v, f) < MIN_TEXT).map(([k]) => k);
            assert.deepEqual(under, step === 0 ? ['tabLabel'] : [], `step ${step}`);
            // Above the floor a text from here is the size the sheet would give it.
            for (const [k, v] of Object.entries(FONTS)) if (sheetFont(v, f) >= MIN_TEXT) assert.equal(s.fonts[k as keyof typeof FONTS], sheetFont(v, f), k);
        }
        // 12.5 pt, the shared sheets' small texts since task 46, is 11 at Manja: the floor.
        assert.equal(sheetFont(12.5, FONT_SCALES[0]), MIN_TEXT);
        assert.ok(sheetFont(12, FONT_SCALES[0]) < MIN_TEXT);
    });

    it('rounds as the library\'s scaleFonts does: half points, fontSize and lineHeight only', () => {
        const lib = readFileSync(join(app, '..', 'library', 'providers', 'ThemeProvider.tsx'), 'utf8');
        assert.match(lib, /next\.fontSize = Math\.round\(s\.fontSize \* scale \* 2\) \/ 2;/);
        assert.match(lib, /next\.lineHeight = Math\.round\(s\.lineHeight \* scale \* 2\) \/ 2;/);
        // It scales fontSize and lineHeight only: heights are this module's.
        assert.doesNotMatch(lib, /next\.(height|minHeight|padding)/);
    });

    it('the steps: Veličina teksta\'s factors, stored as 0 · 1 · 2; anything else is Srednja', () => {
        assert.deepEqual(FONT_SCALES, { 0: 0.88, 1: 1, 2: 1.18 });
        assert.deepEqual(SIZE_STEPS, [0, 1, 2]);
        for (const v of [0, 1, 2] as const) assert.equal(toSizeStep(v), v);
        for (const v of [undefined, null, 3, -1, '1', '2', 1.5, Number.NaN, {}]) assert.equal(toSizeStep(v), 1, String(v));
        assert.deepEqual([0, 1, 2, undefined, 3, '1'].map(fontScaleOf), [0.88, 1, 1.18, 1, 1, 1]);
        // A factor that is not one (0, NaN, negative) is taken as 1, never as a size of 0.
        assert.deepEqual(sizesAt(0), R4);
        assert.deepEqual(sizesAt(Number.NaN), R4);
        assert.deepEqual(sizesAt(-1), R4);
    });

    it('the provider takes the factor from here and still exports FONT_SCALES (no other repo\'s test reads its line)', () => {
        const provider = read('providers/ThemeProvider.tsx');
        assert.match(provider, /^import \{ fontScaleOf \} from '\.\.\/stylesheets\/sizes';$/m);
        assert.match(provider, /^export \{ FONT_SCALES \} from '\.\.\/stylesheets\/sizes';$/m);
        assert.match(provider, /const fontScale = fontScaleOf\(fontSizeID\);/);
        // No second copy of the factors: only this module defines them.
        assert.doesNotMatch(code('providers/ThemeProvider.tsx'), /0\.88/);
        // The stored setting it reads: the same store, the same default, the same reset at a sign-out (§6, 27).
        const store = code('stores/useUserSettingsStore.ts');
        assert.match(store, /FontSizeID: 1,/);
        assert.match(code('services/settingsService.ts'), /put<\{ FontSizeID: number \}>\('\/api\/v1\/user\/settings\/me\/font-size', \{ FontSizeID: fontSizeID \}\)/);
    });

    it('the header\'s round buttons stay 44 on a phone under 375 pt; the tab bar is a place and its padding', () => {
        assert.equal(headerRoundAt(1, 393), 44);
        assert.equal(headerRoundAt(1.18, 393), 52);
        assert.equal(headerRoundAt(1.18, 375), 52);
        assert.equal(headerRoundAt(1.18, 320), 44);
        assert.equal(headerRoundAt(0.88, 320), 44);
        assert.equal(tabBarHeightAt(1), 62);
        assert.equal(tabBarHeightAt(0.88), 56);
        assert.equal(tabBarHeightAt(1.18), 71);
    });

    it('a header is its 44 pt buttons and their padding at the step (54 · 56 · 66; 58 at Veća under 375 pt)', () => {
        assert.equal(HEADER_PADDING, 6);
        assert.deepEqual(SIZE_STEPS.map((s) => headerPaddingAt(FONT_SCALES[s])), [5, 6, 7]);
        assert.deepEqual(headerSizesAt(0.88, 393), { round: 44, padding: 5, bar: 54 });
        assert.deepEqual(headerSizesAt(1, 393), { round: 44, padding: 6, bar: 56 });
        assert.deepEqual(headerSizesAt(1.18, 393), { round: 52, padding: 7, bar: 66 });
        assert.deepEqual(headerSizesAt(1.18, 320), { round: 44, padding: 7, bar: 58 });
        for (const step of SIZE_STEPS) for (const w of [320, 375, 393, 430]) {
            const h = headerSizesAt(FONT_SCALES[step], w);
            assert.ok(h.round >= MIN_TARGET, `${step} ${w}`);
            assert.equal(h.bar, h.round + 2 * h.padding);
        }
        assert.deepEqual(headerSizesAt(Number.NaN, 393), headerSizesAt(1, 393));
    });

    it('hooks/useSizes.ts gives them at the theme\'s fontScale', () => {
        const hook = read('hooks/useSizes.ts');
        assert.match(hook, /const \{ fontScale \} = useTheme\(\);/);
        assert.match(hook, /useMemo\(\(\) => sizesAt\(fontScale\), \[fontScale\]\)/);
        assert.match(hook, /useMemo\(\(\) => headerSizesAt\(fontScale, width\), \[fontScale, width\]\)/);
    });
});
