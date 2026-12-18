/**
 * The phone's Reduce Motion (iOS Settings › Accessibility › Motion › Reduce Motion; Android's
 * Remove animations), for the stack's own `Animated` slides (task 44, weAndMe's task 46, after
 * tempoLab's Reanimated `useReducedMotion()`; weAndMe's file, unchanged but for this line). With
 * it on, a push does not slide in and a swipe's finish does not animate: the screen is where the
 * animation would have ended, at once. The screen still follows the finger while it is dragged:
 * that is the person moving it, not an animation.
 *
 * Read when a slide starts, not rendered, so it is a value and not React state: App.tsx's
 * PanResponder and push effect, and SwipeBackWrapper's level, read it. One subscription for the
 * app, started by App.tsx with React Native's `AccessibilityInfo`
 * (`watchReduceMotion(AccessibilityInfo)`). The file imports nothing, so `__tests__/accessibility.test.ts`
 * drives it with a fake.
 */

/** What this reads of React Native's `AccessibilityInfo`. */
export interface ReduceMotionSource {
    isReduceMotionEnabled: () => Promise<boolean>;
    addEventListener: (event: 'reduceMotionChanged', handler: (on: boolean) => void) => { remove: () => void };
}

let on = false;

/** Whether Reduce Motion is on, as last heard (false until the first answer). */
export const reduceMotion = (): boolean => on;

/** Asks once and follows every change; returns the unsubscribe (a mount effect's cleanup). */
export function watchReduceMotion(source: ReduceMotionSource): () => void {
    let changed = false;
    let stopped = false;
    const sub = source.addEventListener('reduceMotionChanged', (value) => {
        changed = true;
        on = value;
    });
    source.isReduceMotionEnabled()
        .then((value) => {
            // A change heard meanwhile is newer than this answer.
            if (!stopped && !changed) on = value;
        })
        .catch(() => {});
    return () => {
        stopped = true;
        sub.remove();
    };
}
