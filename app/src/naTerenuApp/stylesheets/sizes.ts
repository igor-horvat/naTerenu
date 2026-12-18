/**
 * The one-hand sizes (task 46 = weAndMe's task 51, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md R4,
 * docs/LAYOUT-ONE-HAND.md §7.2): the building blocks' heights, gap and type scale at Srednja, and the Size setting's three
 * steps.
 *
 * Postavke › Prikaz › Veličina is the Text size ("Veličina teksta") this app has had since its port (weAndMe's DB 23):
 * `useUserSettingsStore`'s `FontSizeID` (0 · 1 · 2, saved on the account by `services/settingsService.ts` `saveFontSize`),
 * turned into a factor here (`FONT_SCALES`, which lived in providers/ThemeProvider.tsx until task 46; it re-exports it) and
 * handed to the library's `ThemeProvider` as `fontScale`. The library's `useThemedStyles` multiplies every `fontSize` and
 * `lineHeight` of a sheet by it, so a block writes its fonts in its `makeStyles` at their Srednja size (`FONTS`) and never
 * scales them itself: **never scale a font twice**. Heights and gaps are not scaled by the library, so a block takes them
 * from `sizesAt` (hooks/useSizes.ts, at `useTheme().fontScale`).
 *
 * Floors at every step (§7.2): no target under 44 pt (Apple's), no text under 11 pt. The library's `scaleFonts` has no
 * floor, so a text that would go under 11 pt at Manja (the tab bar's 12 pt labels: 10.5) takes its size from
 * `sizesAt(…).fonts`, outside `makeStyles`, and is not scaled again.
 *
 * Pure: no React Native, so it runs under Node (stylesheets/__tests__/sizes.test.ts). weAndMe's module, with the header's
 * helpers its task 52 added (Na Terenu's task 47 uses them).
 */

/** Postavke › Prikaz › Veličina, as stored (`UserSettings.FontSizeID`): Manja · Srednja · Veća. */
export type SizeStep = 0 | 1 | 2;

export const SIZE_STEPS: readonly SizeStep[] = [0, 1, 2];

/** Srednja (the owner, 2026-11-28: "srednje je dobro"); a new account's FontSizeID, and the one after a sign-out. */
export const DEFAULT_SIZE_STEP: SizeStep = 1;

/** `UserSettings.FontSizeID` → the factor every text size (and, since task 46, every block's height) is multiplied by. */
export const FONT_SCALES: Record<SizeStep, number> = { 0: 0.88, 1: 1, 2: 1.18 };

/** A stored value as a step: anything but 0, 1 or 2 (nothing stored yet, an older copy, a string) is Srednja. */
export const toSizeStep = (v: unknown): SizeStep => (v === 0 || v === 1 || v === 2 ? v : DEFAULT_SIZE_STEP);

/** The factor of a stored step. */
export const fontScaleOf = (v: unknown): number => FONT_SCALES[toSizeStep(v)];

/** The smallest target at any step (Apple: 44 × 44 pt). */
export const MIN_TARGET = 44;

/** The smallest text at any step. */
export const MIN_TEXT = 11;

/** Every target's height at Srednja (R4): each is at least `MIN_TARGET` at every step. */
export const HEIGHTS = {
    /** A tile (Android for Cars' 76 dp). */
    tile: 76,
    /** A list row, the whole row the target. */
    row: 56,
    /** The full-width button at the bottom (and `BottomButton`'s `inCard` placement). */
    bottomButton: 50,
    /** The round header buttons (task 47) and a RoundButton anywhere. */
    roundButton: 44,
    /** A segmented control. */
    segment: 44,
    /** A one-question page's big buttons (R9). */
    choice: 58,
    /** A stepper's − and + (and DateStep's, TimeStep's). */
    stepper: 50,
    /** A place on the tab bar (task 47). */
    tabItem: 52,
} as const;

export type HeightName = keyof typeof HEIGHTS;

/** The space between two targets at Srednja (R4: at least 10 pt). It scales, and has no floor. */
export const GAP = 10;

/** The type scale at Srednja (R4), the sizes a block writes in its `makeStyles`. */
export const FONTS = {
    /** A tile's main value, bold. */
    tileValue: 24,
    /** A page's main value (PageAnswer). */
    pageValue: 32,
    /** Body text and row titles. */
    body: 16,
    /** A row's or a tile's second line. */
    second: 15,
    /** A tile's label, semibold, upper case (also the Više group's). */
    tileLabel: 13,
    /** The tab bar's labels: the smallest text, and the only one under 13 pt. */
    tabLabel: 12,
    /** The tab bar's glyphs. */
    tabIcon: 24,
    /** What R4 does not name (TempoLab's mockup): a one-question page's question, */
    question: 23,
    /** a Choice's label, */
    choice: 17,
    /** a Stepper's value. */
    stepperValue: 28,
} as const;

export type FontName = keyof typeof FONTS;

/** The blocks' corners: a tile's, a Choice's and a Stepper's; a row's and a button's. They do not scale. */
export const CORNERS = { large: 18, small: 14 } as const;

/** The drawn switch of a switch row (components/Row `toggle`): a picture beside its word, not a target of its own. */
export const SWITCH_TRACK = { width: 44, height: 26 } as const;

/** A person's stripe on a tile (components/Tile `stripe`): its width; the person's name is always in the tile's words. */
export const STRIPE_WIDTH = 6;

export interface Sizes {
    heights: Record<HeightName, number>;
    gap: number;
    fonts: Record<FontName, number>;
}

const factorOf = (factor: number) => (Number.isFinite(factor) && factor > 0 ? factor : 1);

/** A target's height at `factor`: whole points, never under 44. */
export const heightAt = (name: HeightName, factor: number): number => Math.max(MIN_TARGET, Math.round(HEIGHTS[name] * factorOf(factor)));

/** The gap at `factor`, in whole points. */
export const gapAt = (factor: number): number => Math.round(GAP * factorOf(factor));

/**
 * A text size at `factor`, rounded to half points as the library's `scaleFonts` rounds them, never under 11 pt. Only for a
 * text drawn outside `makeStyles` (the tab bar's labels, a glyph sized to its button): one in a sheet is scaled by
 * `useThemedStyles`.
 */
export const fontAt = (size: number, factor: number): number => Math.max(MIN_TEXT, Math.round(size * factorOf(factor) * 2) / 2);

/** Every height, the gap and the type scale at `factor` (a step's `FONT_SCALES`, or `useTheme().fontScale`). */
export function sizesAt(factor: number): Sizes {
    const heights = Object.fromEntries(Object.keys(HEIGHTS).map((k) => [k, heightAt(k as HeightName, factor)])) as Record<HeightName, number>;
    const fonts = Object.fromEntries(Object.entries(FONTS).map(([k, v]) => [k, fontAt(v, factor)])) as Record<FontName, number>;
    return { heights, gap: gapAt(factor), fonts };
}

/**
 * The header's round buttons (task 47: components/AppHeaderNav, components/ScreenHeader): the step's size, but on a phone
 * narrower than 375 pt (the iPhone SE 1st gen, a zoomed display) never more than Srednja's 44, so a title keeps its room
 * at Veća.
 */
export const NARROW_WIDTH = 375;
export const headerRoundAt = (factor: number, width: number): number => (width < NARROW_WIDTH ? MIN_TARGET : heightAt('roundButton', factor));

/** The headers' room above and below their buttons at Srednja (task 47): a bar is 44 + 2 × 6 = 56 pt under the safe area. */
export const HEADER_PADDING = 6;

/** The headers' padding at `factor`, in whole points (5 · 6 · 7). */
export const headerPaddingAt = (factor: number): number => Math.round(HEADER_PADDING * factorOf(factor));

/** A header's sizes (components/AppHeaderNav, components/ScreenHeader): its buttons' height, the room round them, the bar. */
export interface HeaderSizes {
    /** Every button's height (and a round one's width). */
    round: number;
    padding: number;
    /** The bar under the safe area: `round` and its padding above and below (54 · 56 · 66; 58 at Veća under 375 pt). */
    bar: number;
}

/** The headers at `factor` on a window `width` wide: a bar of 44 pt buttons and their padding at the step (task 47). */
export function headerSizesAt(factor: number, width: number): HeaderSizes {
    const round = headerRoundAt(factor, width);
    const padding = headerPaddingAt(factor);
    return { round, padding, bar: round + 2 * padding };
}

/** A round button's glyph: half its size (22 in a 44 pt button). */
export const roundIconAt = (size: number): number => Math.round(size / 2);

/** The tab bar's padding round its places (task 47, components/AppFooterNav). */
export const TAB_BAR_PADDING = 5;

/** The tab bar's height at `factor`: a place and the padding above and below it. */
export const tabBarHeightAt = (factor: number): number => heightAt('tabItem', factor) + 2 * TAB_BAR_PADDING;
