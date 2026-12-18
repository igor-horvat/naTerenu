import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { appColors, darkColors, lightColors, palettes } from '../shared';
import before from './palettesBefore.json';

/**
 * Task 44 (weAndMe's task 49 G3, after tempoLab's task 94, `stylesheets/__tests__/shared.test.ts`): the palettes hold their
 * values. `palettesBefore.json` is every colour of both modes as `shared.ts` had them on 2026-11-23 (56 names × 2),
 * written once from the file and never edited, so a sweep over `shared.ts` can't change one by accident.
 *
 * - A colour changed on purpose: change it here too, in the same change, as an entry in CHANGED (the JSON stays).
 * - A rename keeps its value: the old name → the new one in RENAMED (the library's `ThemeColors` renamed with it).
 */
const RENAMED: Record<string, string> = {};
/**
 * Task 46 (weAndMe's task 51; docs/LAYOUT-ONE-HAND.md §7.1, found 7; utils/__tests__/tone.test.ts measures them): three light
 * colours that are only words read under 4.5 : 1 and got weAndMe's darker shades. `warning` #e65100 (3.8 : 1 on white) is
 * #a33c00 (6.6 : 1), its fills keep #e65100 (`warningFill`, utils/tone.ts `warningFillOf`); `notice` #f57f17 (2.7 : 1) and
 * `accentOrange` #c2610a (4.2 : 1) are drawn nowhere in this app yet. `primary` and `primaryBright` are fills too, so they
 * keep their values and their words take utils/tone.ts `linkColor`.
 * Task 47 (weAndMe's task 52; components/AppFooterNav): light `headerTextMuted`, the tab bar's grey labels, #8a91a1 (3.2 : 1 on
 * the white bar) is #646b7a (5.4 : 1); it is drawn nowhere else.
 */
const CHANGED: Partial<Record<'light' | 'dark', Record<string, string>>> = {
    light: { warning: '#a33c00', notice: '#965500', accentOrange: '#9c4f09', headerTextMuted: '#646b7a' },
};
const MODES = ['light', 'dark'] as const;

/** The library's ThemeColors is an interface (no values): its names, read from the file. */
const themeSrc = readFileSync(join(__dirname, '../../../library/stylesheets/theme.ts'), 'utf8');
const themeBody = themeSrc.slice(themeSrc.indexOf('export interface ThemeColors'), themeSrc.indexOf('export type Palettes'));
const THEME_NAMES = new Set([...themeBody.matchAll(/^\s+([A-Za-z0-9]+): string;/gm)].map((m) => m[1]));

describe('the palettes (stylesheets/shared.ts) hold their values (task 44, weAndMe\'s 49 G3, tempoLab\'s 94)', () => {
    it('the record is that day\'s file: 56 names in each mode, the same names in both', () => {
        assert.equal(Object.keys(before.light).length, 56);
        assert.deepEqual(Object.keys(before.dark).sort(), Object.keys(before.light).sort());
        assert.equal(THEME_NAMES.size, 56, 'the library\'s ThemeColors');
    });

    for (const mode of MODES) {
        it(`every colour of ${mode} has its value from palettesBefore.json, under its new name if renamed`, () => {
            const now = palettes[mode] as unknown as Record<string, string>;
            for (const [key, value] of Object.entries(before[mode]) as [string, string][]) {
                const name = RENAMED[key] ?? key;
                const want = CHANGED[mode]?.[name] ?? value;
                assert.equal(now[name], want, `${mode}.${key}${name !== key ? ` (now ${name})` : ''}`);
            }
        });

        it(`${mode} has no other colour, and none of the old names`, () => {
            const expected = Object.keys(before[mode]).map((k) => RENAMED[k] ?? k).sort();
            assert.deepEqual(Object.keys(palettes[mode]).sort(), expected);
            for (const old of Object.keys(RENAMED)) assert.ok(!(old in palettes[mode]), `${mode} still has ${old}`);
            for (const name of Object.keys(CHANGED[mode] ?? {})) assert.ok(expected.includes(name), `CHANGED.${mode}.${name} is a colour`);
        });
    }

    it('names only what the library\'s ThemeColors has', () => {
        for (const mode of MODES) assert.deepEqual(Object.keys(palettes[mode]).sort(), [...THEME_NAMES].sort(), mode);
        for (const to of Object.values(RENAMED)) assert.ok(THEME_NAMES.has(to), `${to} is not one of ThemeColors' names`);
    });

    it('palettes is lightColors and darkColors, and the legacy appColors is light with primarySoft = primarySurface', () => {
        assert.equal(palettes.light, lightColors);
        assert.equal(palettes.dark, darkColors);
        assert.deepEqual(appColors, { ...lightColors, primarySoft: lightColors.primarySurface });
    });
});
