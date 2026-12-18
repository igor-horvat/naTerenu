import React, { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { canStep, stepValue, type StepRange, type StepValue } from '../../utils/stepper';
import { makeStyles } from './styles';

interface StepperProps {
    /** The value, or null for off (with `off`). */
    value: StepValue;
    onChange: (value: StepValue) => void;
    min: number;
    max: number;
    /** Default 1. */
    step?: number;
    /** An end past which the value is off (utils/stepper.ts): − from `min` ('below') or + from `max` ('above'). */
    off?: StepRange['off'];
    /** The words shown while it is off ("Bez", "Nema"). */
    offLabel?: string;
    /** The value as it is shown ("14", "prosinac", "Sutra", "17:15"); default the number. */
    format?: (value: number) => string;
    /** A line under the value ("minuta prije", the whole date in words). */
    unit?: string | null;
    /** What it sets, for VoiceOver ("Dan", "Sat"); the screen writes it above, as a label. */
    label: string;
    /** The − and + buttons' testIDs are `<testID>-minus` / `<testID>-plus`; the value's is `<testID>-value`. */
    testID?: string;
}

/**
 * − value + (task 46 = weAndMe's task 51, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md R9, "choose, don't type"):
 * two round buttons, 50 pt at Srednja (44 · 50 · 59 at the Size setting's steps), the value big between them. A press moves
 * one step on the step's grid inside the range (utils/stepper.ts: a stored value off the grid is shown as it is until a press
 * moves it, and never moves the wrong way); a button that cannot move it is off. Holding a button keeps stepping until it is
 * let go or the range ends: the one repeating timer in a component, which runs only while a finger holds it
 * (utils/__tests__/coveredScreens.test.ts names it). VoiceOver reads it as one adjustable value: swipe up or down.
 */
export function Stepper({ value, onChange, min, max, step, off, offLabel, format, unit, label, testID }: StepperProps) {
    const { t } = useTranslation();
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const range: StepRange = { min, max, step, off };
    const shown = value === null ? (offLabel ?? '—') : format ? format(value) : String(value);
    const d = sizes.heights.stepper;
    // The value as last stepped, so a held button steps on from it before the screen draws it again.
    const cur = useRef(value);
    cur.current = value;
    const timer = useRef<ReturnType<typeof setInterval> | null>(null);
    const stop = () => {
        if (timer.current) clearInterval(timer.current);
        timer.current = null;
    };
    useEffect(() => stop, []);
    const move = (dir: -1 | 1) => {
        if (!canStep(cur.current, dir, range)) return stop();
        cur.current = stepValue(cur.current, dir, range);
        onChange(cur.current);
    };
    const button = (dir: -1 | 1) => {
        const on = canStep(value, dir, range);
        return (
            <Pressable
                disabled={!on}
                onPress={() => move(dir)}
                hitSlop={4}
                onLongPress={() => { stop(); timer.current = setInterval(() => move(dir), 90); }}
                onPressOut={stop}
                style={({ pressed }) => [styles.button, { width: d, height: d, borderRadius: d / 2 }, !on && styles.off, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`${t(dir < 0 ? 'blocks.decrease' : 'blocks.increase')}, ${label}`}
                aria-disabled={!on}
                // VoiceOver uses the value in the middle; the two buttons are for the finger.
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                testID={testID ? `${testID}-${dir < 0 ? 'minus' : 'plus'}` : undefined}
            >
                {/* Half the button, already at its size: not scaled again, nor by Dynamic Type. */}
                <Text style={[styles.sign, { fontSize: Math.round(d / 2), lineHeight: Math.round(d * 0.6) }]} maxFontSizeMultiplier={1}>{dir < 0 ? '−' : '+'}</Text>
            </Pressable>
        );
    };
    return (
        <View style={[styles.stepper, { gap: sizes.gap }]}>
            {button(-1)}
            <View
                style={styles.middle}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={label}
                accessibilityValue={{ text: unit ? `${shown}, ${unit}` : shown }}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={(e) => move(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
                testID={testID ? `${testID}-value` : undefined}
            >
                <Text style={[styles.value, value === null && styles.valueOff]}>{shown}</Text>
                {unit ? <Text style={styles.unit}>{unit}</Text> : null}
            </View>
            {button(1)}
        </View>
    );
}
