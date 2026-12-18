/**
 * A building block's tone (task 46 = weAndMe's task 51, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md R10, "colour
 * comes with a word"): green says "Plaćeno", amber "Uskoro istječe", red "Duguje", and never without the word. So a tone is
 * never a colour alone: it is a kind and the word it colours (`Toned`), and components/Tile draws the word as the tile's
 * value in the tone's colour, components/Row a value in it.
 *
 * The kinds, with this app's colours (the library's `ThemeColors`, stylesheets/shared.ts; the same values as weAndMe's):
 * - `good`, `warn`, `bad`: the word in `success`, `warning`, `danger` on the tile's or row's `surface`;
 * - `alert`, the problem tile (docs/LAYOUT-ONE-HAND.md §2): the whole tile on `dangerSurface`, its words in `danger`;
 * - `notice`, the amber tile: the whole tile on `warningSurface`, its words in `warning` (a medical certificate running
 *   out, "⚠ Ažurirajte uskoro", a missing consent).
 *
 * Each word reads at 4.5 : 1 or more on what it is drawn on, in light and in dark (utils/__tests__/tone.test.ts). Light
 * `warning` was #e65100 (3.8 : 1 on white) until task 46 and is #a33c00 (6.6 : 1) now; the fills keep theirs
 * (`warningFill` #e65100, `warningFillOf`).
 *
 * Two words' colours more, for the blocks and for every word in a screen's styles (task 46, docs/LAYOUT-ONE-HAND.md §7.1
 * found 7): `linkColor`, the blue of a link or a secondary button's words, and `warningFillOf`, `warning` where it is a
 * fill. Pure, the colours by their names.
 */
import type { AppColors, ThemeMode } from '../stylesheets/shared';

export type ToneKind = 'good' | 'warn' | 'bad' | 'alert' | 'notice';

export const TONE_KINDS: readonly ToneKind[] = ['good', 'warn', 'bad', 'alert', 'notice'];

/** A tone and the word it colours ("Plaćeno", "Duguje"): the word is required, R10. */
export interface Toned {
    kind: ToneKind;
    word: string;
}

type ColorName = keyof AppColors;

/** The word's colour. */
export const TONE_TEXT: Record<ToneKind, ColorName> = { good: 'success', warn: 'warning', bad: 'danger', alert: 'danger', notice: 'warning' };

/** What the word is drawn on: the tile's or the row's surface, the problem tile's own, the amber tile's own. */
export const TONE_SURFACE: Record<ToneKind, ColorName> = {
    good: 'surface', warn: 'surface', bad: 'surface', alert: 'dangerSurface', notice: 'warningSurface',
};

/** The two kinds that colour the whole tile (its label and its context too), not only its word. */
export const SURFACE_TONES: readonly ToneKind[] = ['alert', 'notice'];

/** The tone's colours in a palette. */
export const toneColors = (c: AppColors, kind: ToneKind) => ({ text: c[TONE_TEXT[kind]], surface: c[TONE_SURFACE[kind]] });

/** A tone only when it has its word: an empty word draws no colour at all (R10). */
export const toneOf = (t: Toned | null | undefined): Toned | null => (t && t.word.trim() ? t : null);

/**
 * Blue words: a link, a secondary button's words, a chosen row's ✓, an arrow. `primary` is a fill (the buttons, "Klub"
 * mode's tab bar and the Klub card on Početna, white on it 5.7 : 1 in light, 5.2 in dark) and only 3.4 : 1 as words on
 * dark's `surface`; `primaryBright` is a fill too (a dot, a border) and only 3.8 : 1 as words on white. So words take light
 * `primary` (#1565c0, 5.7 : 1) and dark `primaryBright` (#7aabff, 7.6 : 1), and both names keep their values (weAndMe's
 * choice, task 51). A sheet gets the mode as `useThemedStyles`' second argument:
 * `makeStyles = (c: AppColors, mode: ThemeMode) => …`.
 */
export const LINK_TEXT: Record<ThemeMode, ColorName> = { light: 'primary', dark: 'primaryBright' };

export const linkColor = (c: AppColors, mode: ThemeMode): string => c[LINK_TEXT[mode]];

/**
 * `warning` where it is a fill (a card's stripe, a border), at the value it had before task 46 gave its words a darker
 * shade: light `warningFill` (#e65100, what light `warning` was), dark `warning` (#f5a524, unchanged).
 */
export const WARNING_FILL: Record<ThemeMode, ColorName> = { light: 'warningFill', dark: 'warning' };

export const warningFillOf = (c: AppColors, mode: ThemeMode): string => c[WARNING_FILL[mode]];

/**
 * A person's colour comes with the person's name (R10; docs/LAYOUT-ONE-HAND.md §7.1 found 7: "a person's colour on an event,
 * hidden name with one person picked"): a tile with a person's stripe (components/Tile `person`) keeps its label when the
 * label or one of its other words already names the person, else reads "<name> · <label>" (drawn upper case).
 */
export function personLabel(name: string, label: string, others: readonly (string | null | undefined)[] = []): string {
    const who = name.trim();
    if (!who) return label;
    const said = [label, ...others].some((w) => !!w && w.toLocaleLowerCase().includes(who.toLocaleLowerCase()));
    return said ? label : `${who} · ${label}`;
}
