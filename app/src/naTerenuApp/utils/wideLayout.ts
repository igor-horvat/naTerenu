/**
 * A wide window (task 47; docs/LAYOUT-ONE-HAND.md §2 "A wide window", §6 question 20): the same code on a phone and in a
 * browser, so the same pages, blocks and sizes (pt on a phone, CSS pixels on the web), decided by the window's width alone.
 *
 * - **phone**: up to `PHONE_MAX_WIDTH` (700) wide -- a phone, a phone's browser, a narrow window: the phone's layout, the whole
 *   window, as before task 47.
 * - **column**: wider -- a laptop's or a desktop's browser, a tablet: the whole app in **one column of at most
 *   `COLUMN_WIDTH` (600), centred** -- the get-the-app bar, the header, the club bar, the page, the bottom buttons and the tab bar,
 *   and every pushed screen on top of them (App.tsx's `AppColumn` holds the tab layer and the stack's layers alike) --, the app's
 *   background outside it. Before task 47 everything ran the window's width but Postavke, its pages, About and NOVOSTI (their own
 *   680 px column, which gave way to this one) and the blocks' Page (680). No second column of pages side by side (§6, 20).
 *
 * The same rule on a native tablet, by its width: an iPad (768 pt and wider in portrait, the app's only orientation) shows the
 * phone's layout in the 600 pt column with the app's background beside it. App.tsx applies it; the app's own dialog
 * (`AppDialogHost`) stays over the whole window. Pure: no React Native (it runs under Node, utils/__tests__/wideLayout.test.ts).
 */

/** How the window is laid out. */
export type WideMode = 'phone' | 'column';

/** Up to this width the phone's layout, the whole window ("about 700 pt", §2). */
export const PHONE_MAX_WIDTH = 700;

/** The column's width at most, above `PHONE_MAX_WIDTH`. */
export const COLUMN_WIDTH = 600;

/** The window's layout from its width: the column above 700, the phone's otherwise (a width not measured yet too). */
export function wideModeOf(width: number): WideMode {
    if (!Number.isFinite(width) || width <= 0) return 'phone';
    return width > PHONE_MAX_WIDTH ? 'column' : 'phone';
}

/** The app's width at most (App.tsx's column): the column's in the column mode, else none (null: the whole window). */
export const appMaxWidthOf = (mode: WideMode): number | null => (mode === 'column' ? COLUMN_WIDTH : null);

/**
 * The width the app has in a window `width` wide: the column's in a wide window, the window's otherwise. For the few parts
 * sized from the window rather than by their layout (the slip's barcode, screens/SlipScreen).
 */
export function appWidthAt(width: number): number {
    const max = appMaxWidthOf(wideModeOf(width));
    return max === null ? width : Math.min(width, max);
}
