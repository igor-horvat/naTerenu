/**
 * The chat's photo viewer (task 55; docs/LAYOUT-ONE-HAND.md §2 "The photo viewer", §7.1 found 1, Appendix A.17 item 167), pure
 * so it can be tested: ‹ Prethodna and Sljedeća › (the pages turned only by a swipe, which the web hardly has), which of them
 * is off at an end, the "2 / 5" counter, and the page a swipe lands on.
 */

/** The page after a tap on ‹ (-1) or › (+1), never past either end. */
export const photoStep = (page: number, count: number, dir: -1 | 1): number => Math.min(Math.max(page + dir, 0), Math.max(count - 1, 0));

/** The buttons: shown with two photos or more; each off at its end. */
export const photoButtons = (page: number, count: number): { shown: boolean; prev: boolean; next: boolean } => ({
    shown: count > 1,
    prev: page > 0,
    next: page < count - 1,
});

/** "2 / 5" with several photos (as before), '' with one. */
export const photoCounter = (page: number, count: number): string => (count > 1 ? `${page + 1} / ${count}` : '');

/** The page a swipe ended on, from the scroll's offset and the page's width (never outside the photos). */
export const pageAt = (offsetX: number, width: number, count: number): number =>
    width > 0 ? Math.min(Math.max(Math.round(offsetX / width), 0), Math.max(count - 1, 0)) : 0;
