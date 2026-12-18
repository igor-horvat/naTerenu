/**
 * The layers App.tsx draws for the stack of pushed screens (task 41, tempoLab's `Router()`).
 *
 * Every stack entry is its own layer with a key made of its place and its content. The key
 * does not change while screens are pushed above the entry or popped off it, so React keeps
 * that screen mounted: Back finds it as it was left, with its scroll position, the rows it
 * loaded by scrolling, a half-typed search and a chosen tab or filter. Before task 41 the
 * screen under the top was a fresh copy, and the screen on top was built again on every push
 * and pop.
 *
 * Pure, with no screen names and no React: the other apps (myMails, myTasks, …) copy this file
 * as it is. A screen is anything `JSON.stringify` can write (`{ screen: 'item', id: 7 }`).
 */

/** Stack entries kept mounted, the top included (tempoLab's MOUNTED). Deeper ones are built again when they come back into the top five. */
export const MOUNTED = 5;

export interface NavLayer<S> {
    /** The React key: `<index>:<the entry as JSON>`. The same for the same entry at the same place. */
    key: string;
    screen: S;
    /** Its place in the stack; a swipe destination that is not in the stack has the place it will take. */
    index: number;
    /** The top: the only layer that takes touches and is live for `SwipeBackScope`. */
    live: boolean;
    /** Drawn: the top and the layer a swipe back reveals under it. The rest stay mounted but are hidden. */
    visible: boolean;
    /**
     * Follows the slide: a push slides it in from the right, a swipe back slides it out. False for the
     * top only while it is the swipe's pinned destination: right after the pop that lands on it, it
     * is already in place and must not jump to where the screen that left it was.
     */
    slides: boolean;
}

/** The key of `screen` at `index` in the stack. */
export const navLayerKey = (index: number, screen: unknown): string => `${index}:${JSON.stringify(screen)}`;

/**
 * The layers to draw, bottom first (draw them in this order, so the top is drawn last).
 *
 * `swipeTarget`: the destination a swipe back captured when it started, passed only while the
 * swipe is in flight (`isNavSwiping ? navSwipeTarget : null`). Three cases:
 * - it is the entry under the top (an ordinary pop): that layer is the one revealed;
 * - it is the top (the pop has landed, the swipe is not cleared yet): the top stays in place;
 * - anything else replaces the top when the swipe lands (weAndMe's footer step from one pin to the
 *   one on its left). It gets a layer of its own under the top, keyed as it will be keyed once it
 *   is in the stack, so landing does not build it again.
 * null (no swipe, or a swipe that ends on the tab or root under the stack): the top slides and the
 * entry under it is the one shown under it.
 */
export function navLayers<S>(stack: readonly S[], swipeTarget: S | null = null, mounted: number = MOUNTED): NavLayer<S>[] {
    const n = stack.length;
    if (n === 0) return [];
    const top = n - 1;
    const keys = stack.map((s, i) => navLayerKey(i, s));

    let revealed = top - 1;
    let topSlides = true;
    let destination: NavLayer<S> | null = null;
    if (swipeTarget !== null && swipeTarget !== undefined) {
        if (navLayerKey(top, swipeTarget) === keys[top]) {
            topSlides = false;
        } else if (n >= 2 && navLayerKey(top - 1, swipeTarget) === keys[top - 1]) {
            revealed = top - 1;
        } else {
            revealed = -1;
            destination = {
                key: navLayerKey(top, swipeTarget), screen: swipeTarget, index: top,
                live: false, visible: true, slides: false,
            };
        }
    }

    const layers: NavLayer<S>[] = [];
    for (let i = Math.max(0, n - Math.max(1, mounted)); i < n; i++) {
        if (i === top && destination) layers.push(destination);
        layers.push({
            key: keys[i],
            screen: stack[i],
            index: i,
            live: i === top,
            visible: i === top || i === revealed,
            slides: i === top && topSlides,
        });
    }
    return layers;
}
