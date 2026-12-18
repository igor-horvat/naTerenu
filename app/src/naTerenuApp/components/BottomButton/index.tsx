import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { linkColor } from '../../utils/tone';
import { makeStyles } from './styles';

/** One button of the bar. */
export interface BottomAction {
    label: string;
    onPress: () => void;
    /** Default 'primary'; 'secondary' (Odustani, Ne dolazim, Gotovo); 'danger' (Obriši, Otkaži, Odbij: R12). */
    look?: 'primary' | 'secondary' | 'danger';
    disabled?: boolean;
    /** A spinner in place of the label while what it started runs (it takes no second tap). */
    busy?: boolean;
    accessibilityHint?: string;
    testID?: string;
}

interface BottomButtonProps extends BottomAction {
    /** A second button on its left, the two side by side (Odustani · Obriši, Dolazim · Ne dolazim). */
    beside?: BottomAction;
    /**
     * Where it is drawn. 'page' (default): a page's main action, in components/Page's `bottom`, the fixed area under the
     * scroll, above the home indicator, the tab bar and the keyboard. 'inCard' (Moja Runda's task 43): the same height, looks
     * and pair rule, drawn in the flow of a tile or a card (Početna's and Raspored's Dolazim · Ne dolazim, the attendance
     * sheet's statuses), a gap under what is above it; the secondary look on the muted surface so it stands off the card.
     */
    placement?: 'page' | 'inCard';
    /** Why the button (or both) is off, in words, above it (§2: "off with its reason above it"). Shown only while off. */
    reason?: string | null;
}

/**
 * A page's main action (task 46 = weAndMe's task 51, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md R5, R12): full
 * width, where the thumb is; 50 pt high at Srednja (44 · 50 · 59 at the Size setting's steps). A primary, a secondary and a
 * danger look; with `beside` two share the width, `useSizes().gap` apart. Each button is one target with its role and one
 * label; busy and off say so to VoiceOver (`aria-busy`, `aria-disabled`: the web build reads only those).
 */
export function BottomButton({ beside, placement = 'page', reason, ...main }: BottomButtonProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors, mode } = useTheme();
    const sizes = useSizes();
    const inCard = placement === 'inCard';
    const draw = (a: BottomAction, key: string) => {
        const look = a.look ?? 'primary';
        const off = !!a.disabled || !!a.busy;
        return (
            <Pressable
                key={key}
                disabled={off}
                onPress={a.onPress}
                style={({ pressed }) => [
                    styles.button, styles[look], inCard && look === 'secondary' && styles.secondaryInCard, { minHeight: sizes.heights.bottomButton },
                    a.disabled && styles.disabled, pressed && !off && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                aria-disabled={off}
                aria-busy={a.busy ? true : undefined}
                accessibilityHint={a.accessibilityHint}
                testID={a.testID}
            >
                {a.busy
                    ? <ActivityIndicator color={look === 'secondary' ? linkColor(colors, mode) : colors.onPrimary} />
                    : <Text style={[styles.text, styles[`${look}Text`]]}>{a.label}</Text>}
            </Pressable>
        );
    };
    const anyOff = !!main.disabled || !!beside?.disabled;
    return (
        <View style={[styles.wrap, { gap: sizes.gap }, inCard && { marginTop: sizes.gap }]}>
            {reason && anyOff ? <Text style={styles.reason} accessibilityLiveRegion="polite">{reason}</Text> : null}
            <View style={[styles.bar, { gap: sizes.gap }]}>
                {beside ? draw(beside, 'beside') : null}
                {draw(main, 'main')}
            </View>
        </View>
    );
}
