import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Dimensions, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../../providers/ThemeProvider';
import { reduceMotion } from '../../utils/reduceMotion';

const SCREEN_WIDTH = Dimensions.get('window').width;
// A back step that leaves the level open (an "are you sure?" alert, a refusal) and
// renders nothing new: the level slides back in after this long.
const STAYED_OPEN_MS = 400;

/**
 * An inner level of a screen (an open list over the lists, a form over its list), with
 * the screen's own back step. While one is open, the app's left-edge swipe and Android
 * back run that step instead of popping the whole screen — the same thing as the back
 * button, one level up.
 *
 * The parent level stays mounted underneath the whole time (frozen while covered, so a
 * long list does not re-render on every keystroke in the form above it), which is what
 * the swipe reveals and what the back step lands on, at the scroll position it was left.
 *
 * The gesture itself stays in App.tsx (one PanResponder, the same edge and threshold as
 * the nav swipe); it drives the topmost open level through the registry below. Like
 * SwipeBackView's stack, but a SwipeBackView (a sub-modal) still wins over both.
 * Levels nest: a level's child may hold another SwipeBackWrapper, and the deepest open
 * one is the one the swipe moves.
 */
export interface SwipeBackLevel {
    /** The swipe started: show the latest parent underneath. */
    begin: () => void;
    move: (dx: number) => void;
    /** The finger let go: slide out and run the back step, or spring back. */
    release: (complete: boolean) => void;
    /** Android back: the back step, at once. */
    back: () => void;
}

type Entry = { level: SwipeBackLevel; depth: number };
const levels: Entry[] = [];

/** The deepest open level of the screen on top, or null when there is none. */
export const topSwipeBackLevel = (): SwipeBackLevel | null => {
    let top: Entry | null = null;
    // Latest registered wins a tie: it opened last.
    for (const e of levels) if (!top || e.depth >= top.depth) top = e;
    return top?.level ?? null;
};

/** Android back: one level up, if the screen on top has an open level. */
export const goUpSwipeBackLevel = (): boolean => {
    const top = topSwipeBackLevel();
    if (top) { top.back(); return true; }
    return false;
};

const DepthContext = createContext(0);
const LiveContext = createContext(true);

/**
 * App.tsx wraps every screen that is not on top with live={false}: the stack's covered
 * screens (they stay mounted, task 41), a tab under a pushed screen, a screen pre-rendered
 * under a swipe. An open level in a screen that is only being shown must not take the
 * swipe from the screen on top.
 */
export function SwipeBackScope({ live, children }: { live: boolean; children: React.ReactNode }) {
    return <LiveContext.Provider value={live}>{children}</LiveContext.Provider>;
}

/**
 * False while the screen is not on top (SwipeBackScope live={false}): covered by a pushed
 * screen, or only pre-rendered. A screen that does something the user must see -- PINs asks
 * for Face ID -- does it only when live; a covered stack screen turns live again when what
 * covered it is popped (task 41), without being mounted again.
 */
export const useSwipeBackLive = (): boolean => useContext(LiveContext);

/**
 * Skips re-rendering its subtree while `frozen`; renders the latest when it thaws. Only the
 * parent's re-renders stop: the subtree's own state, stores and contexts still update it.
 * Also App.tsx's stack layers (task 41): a covered screen is frozen.
 */
export const Freeze = React.memo(
    ({ children }: { frozen: boolean; children: React.ReactNode }) => <>{children}</>,
    (_prev, next) => next.frozen,
);

interface Props {
    /** The level underneath — the one the back step lands on. */
    parent: React.ReactNode;
    /** The open inner level; null / false / undefined while on the parent level. */
    children?: React.ReactNode;
    /** The back button's own function, so swipe, button and Android back agree. */
    onBack: () => void;
    /** The inner level's background (it must cover the parent); the theme's by default. */
    style?: StyleProp<ViewStyle>;
}

export function SwipeBackWrapper({ parent, children, onBack, style }: Props) {
    const { colors } = useTheme();
    const depth = useContext(DepthContext);
    const live = useContext(LiveContext);
    const hasChild = children !== null && children !== undefined && children !== false;

    const translateX = useRef(new Animated.Value(0)).current;
    const [swiping, setSwiping] = useState(false);

    const onBackRef = useRef(onBack);
    onBackRef.current = onBack;
    const hasChildRef = useRef(hasChild);
    hasChildRef.current = hasChild;
    // Set while the back step of a completed swipe is on its way.
    const pendingRef = useRef(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const springBack = () => {
        pendingRef.current = false;
        if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
        // Reduce Motion (task 44, weAndMe's 46: utils/reduceMotion.ts): back in place at once.
        if (reduceMotion()) {
            translateX.stopAnimation();
            translateX.setValue(0);
            setSwiping(false);
            return;
        }
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true, bounciness: 0 })
            .start(() => setSwiping(false));
    };
    const springBackRef = useRef(springBack);
    springBackRef.current = springBack;

    useEffect(() => {
        if (!hasChild || !live) return;
        const entry: Entry = {
            depth,
            level: {
                begin: () => {
                    translateX.stopAnimation();
                    translateX.setValue(0);
                    setSwiping(true);
                },
                move: (dx) => { if (dx > 0) translateX.setValue(dx); },
                release: (complete) => {
                    if (!complete) { springBackRef.current(); return; }
                    const done = () => {
                        pendingRef.current = true;
                        onBackRef.current();
                        // Nothing re-rendered (an alert asked first): come back.
                        timerRef.current = setTimeout(() => {
                            timerRef.current = null;
                            if (pendingRef.current && hasChildRef.current) springBackRef.current();
                        }, STAYED_OPEN_MS);
                    };
                    // Reduce Motion: off to the right at once, then the same back step.
                    if (reduceMotion()) {
                        translateX.stopAnimation();
                        translateX.setValue(SCREEN_WIDTH);
                        done();
                        return;
                    }
                    Animated.timing(translateX, { toValue: SCREEN_WIDTH, duration: 180, useNativeDriver: true })
                        .start(done);
                },
                back: () => onBackRef.current(),
            },
        };
        levels.push(entry);
        return () => {
            const i = levels.indexOf(entry);
            if (i !== -1) levels.splice(i, 1);
        };
    }, [hasChild, live, depth, translateX]);

    // After every commit: the back step closed the level (reset for the next one), or
    // it re-rendered and the level is still open (slide it back in).
    useLayoutEffect(() => {
        if (!hasChild) {
            if (pendingRef.current || swiping) {
                pendingRef.current = false;
                if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
                translateX.setValue(0);
                setSwiping(false);
            }
            return;
        }
        if (pendingRef.current) springBack();
    });

    useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

    return (
        <View style={styles.fill}>
            <View
                style={StyleSheet.absoluteFill}
                pointerEvents={hasChild ? 'none' : 'auto'}
                importantForAccessibility={hasChild ? 'no-hide-descendants' : 'auto'}
                accessibilityElementsHidden={hasChild}
            >
                <Freeze frozen={hasChild && !swiping}>{parent}</Freeze>
            </View>
            {hasChild && (
                <Animated.View
                    style={[StyleSheet.absoluteFill, { backgroundColor: colors.appBackground }, style, { transform: [{ translateX }] }]}
                >
                    <DepthContext.Provider value={depth + 1}>{children}</DepthContext.Provider>
                </Animated.View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    fill: { flex: 1 },
});

export default SwipeBackWrapper;
