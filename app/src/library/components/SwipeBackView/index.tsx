import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Animated, Dimensions, PanResponder, StyleProp, ViewStyle } from 'react-native';

const EDGE_HIT_SLOP = 40;
const DISMISS_DISTANCE_RATIO = 0.3;
const DISMISS_VELOCITY = 0.5;
const ENTRY_DURATION = 260;
const EXIT_DURATION = 220;

// Module-level stack of mounted SwipeBackView dismiss functions (LIFO — last mounted
// is on top). App-level swipe-back gestures read isAnySwipeBackViewActive() and bail out
// so the nested SwipeBackView gets the left-edge swipe instead. The Android hardware
// back button uses dismissTopSwipeBackView() to close the topmost open sub-modal instead
// of popping the whole nav screen behind it.
const dismissStack: Array<() => void> = [];
export const isAnySwipeBackViewActive = (): boolean => dismissStack.length > 0;
// Dismiss the topmost mounted SwipeBackView (animated). Returns true if one was open.
export const dismissTopSwipeBackView = (): boolean => {
    const top = dismissStack[dismissStack.length - 1];
    if (top) { top(); return true; }
    return false;
};

export interface SwipeBackViewHandle {
    dismiss: () => void;
}

interface SwipeBackViewProps {
    onDismissed: () => void;
    children: React.ReactNode;
    style?: StyleProp<ViewStyle>;
    enabled?: boolean;
}

export const SwipeBackView = forwardRef<SwipeBackViewHandle, SwipeBackViewProps>(
    ({ onDismissed, children, style, enabled = true }, ref) => {
        const screenWidth = Dimensions.get('window').width;
        const translateX = useRef(new Animated.Value(screenWidth)).current;

        useEffect(() => {
            Animated.timing(translateX, {
                toValue: 0,
                duration: ENTRY_DURATION,
                useNativeDriver: true,
            }).start();
        }, []);

        // Stable animated-dismiss fn, kept current so both the imperative handle and
        // the module-level stack (hardware back / app gesture) call the same code.
        const doDismiss = useRef<() => void>(() => {});
        doDismiss.current = () => {
            Animated.timing(translateX, {
                toValue: screenWidth,
                duration: EXIT_DURATION,
                useNativeDriver: true,
            }).start(() => onDismissed());
        };

        // Register on the module-level stack so app-level gesture handlers can stand
        // down and the hardware back button can dismiss the topmost instance.
        useEffect(() => {
            const entry = () => doDismiss.current();
            dismissStack.push(entry);
            return () => {
                const i = dismissStack.indexOf(entry);
                if (i !== -1) dismissStack.splice(i, 1);
            };
        }, []);

        useImperativeHandle(ref, () => ({
            dismiss: () => doDismiss.current(),
        }), []);

        const responder = useRef(
            PanResponder.create({
                onMoveShouldSetPanResponder: (_, g) =>
                    enabled &&
                    g.x0 <= EDGE_HIT_SLOP &&
                    g.dx > 6 &&
                    Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
                onMoveShouldSetPanResponderCapture: (_, g) =>
                    enabled &&
                    g.x0 <= EDGE_HIT_SLOP &&
                    g.dx > 6 &&
                    Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
                onPanResponderTerminationRequest: () => false,
                onPanResponderMove: (_, g) => {
                    if (g.dx > 0) translateX.setValue(g.dx);
                },
                onPanResponderRelease: (_, g) => {
                    const shouldDismiss =
                        g.dx > screenWidth * DISMISS_DISTANCE_RATIO ||
                        g.vx > DISMISS_VELOCITY;
                    if (shouldDismiss) {
                        Animated.timing(translateX, {
                            toValue: screenWidth,
                            duration: EXIT_DURATION,
                            useNativeDriver: true,
                        }).start(() => onDismissed());
                    } else {
                        Animated.spring(translateX, {
                            toValue: 0,
                            useNativeDriver: true,
                            bounciness: 0,
                        }).start();
                    }
                },
                onPanResponderTerminate: () => {
                    Animated.spring(translateX, {
                        toValue: 0,
                        useNativeDriver: true,
                        bounciness: 0,
                    }).start();
                },
            }),
        ).current;

        return (
            <Animated.View
                style={[{ flex: 1, transform: [{ translateX }] }, style]}
                {...responder.panHandlers}
            >
                {children}
            </Animated.View>
        );
    },
);
SwipeBackView.displayName = 'SwipeBackView';

export default SwipeBackView;
