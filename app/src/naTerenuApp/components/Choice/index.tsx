import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { makeStyles } from './styles';

interface ChoiceProps {
    label: string;
    /** An optional second line under the label. */
    line?: string | null;
    /** The one chosen now: filled in the theme's primary, and VoiceOver hears "Odabrano". */
    chosen?: boolean;
    onPress: () => void;
    /** Half width: two sit side by side in a row (`flexDirection: 'row'`, `gap: useSizes().gap`). */
    half?: boolean;
    /** A picture on the left of the label (a person's colour), as Row's. It takes no touch, and the label says what it shows (R10). */
    picture?: React.ReactNode;
    /** Off (faint, no tap); the page says why. */
    disabled?: boolean;
    accessibilityHint?: string;
    testID?: string;
}

/**
 * One of the big buttons a one-question page offers (task 46 = weAndMe's task 51, TempoLab's task 109;
 * ~/_mycode/_docs/ONE-HAND-DESIGN.md R9): 58 pt high at Srednja (51 · 58 · 68 at the Size setting's steps), full or half
 * width, the chosen one filled. Postavke › Prikaz › Veličina's Manja · Srednja · Veća are three of them; DateStep's quick
 * picks are more.
 */
export function Choice({ label, line, chosen, onPress, half, picture, disabled, accessibilityHint, testID }: ChoiceProps) {
    const { t } = useTranslation();
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            style={({ pressed }) => [
                styles.choice, half && styles.half, { minHeight: sizes.heights.choice }, chosen && styles.chosen, disabled && styles.disabled,
                pressed && !disabled && styles.pressed,
            ]}
            accessibilityRole="button"
            aria-selected={!!chosen}
            aria-disabled={!!disabled}
            accessibilityLabel={[label, line, chosen ? t('blocks.chosen') : null].filter(Boolean).join(', ')}
            accessibilityHint={accessibilityHint}
            testID={testID}
        >
            {picture ? (
                <View style={styles.withPicture}>
                    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{picture}</View>
                    <Text style={[styles.label, chosen && styles.labelChosen]}>{label}</Text>
                </View>
            ) : <Text style={[styles.label, chosen && styles.labelChosen]}>{label}</Text>}
            {line ? <Text style={[styles.line, chosen && styles.lineChosen]}>{line}</Text> : null}
        </Pressable>
    );
}
