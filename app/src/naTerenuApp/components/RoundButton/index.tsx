import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { roundIconAt } from '../../stylesheets/sizes';
import { makeStyles } from './styles';

interface RoundButtonProps {
    /** VoiceOver's: the button shows only a glyph ("Obavijesti", "Postavke"). */
    label: string;
    onPress: () => void;
    /** A text glyph (🔔, ⚙️, ❓, ✕), at half the button's size. */
    glyph: string;
    /** Where the place decides (the header on a narrow phone, stylesheets/sizes.ts `headerRoundAt`); else the step's. */
    size?: number;
    /** A count on its top right (the 🔔's unread alerts); 0 or nothing draws none. */
    badge?: number | null;
    /** The badge in words, for VoiceOver ("3 nepročitane"): said after the label. Required with a badge (R10). */
    badgeLabel?: string;
    /** A small `danger` dot on its top right (something waits). */
    dot?: boolean;
    /** The dot in words, for VoiceOver ("Ispravak je spreman"). Required with a dot (R10). */
    dotLabel?: string;
    /** What it started runs: a spinner in place of the glyph, and no second tap. */
    busy?: boolean;
    /** The tab root's active button. */
    active?: boolean;
    /**
     * The page's one main action drawn round (task 54: the composer's ↑ Pošalji): white on `primary`, as ScreenHeader's filled +.
     */
    filled?: boolean;
    disabled?: boolean;
    testID?: string;
}

/**
 * A round button (task 46 = weAndMe's task 51, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md R4: 44 pt, the
 * owner's choice, on top): the headers' round buttons from task 47 on. 44 at Srednja and at Manja (the floor), 52 at Veća;
 * the headers pass 44 on a phone under 375 pt (`size`). Its glyph does not grow with the phone's text size, as iOS's own bar
 * buttons do not. A badge and a dot each come with their words for VoiceOver ("Obavijesti, 3 nepročitane"); busy shows a
 * spinner and says so.
 */
export function RoundButton({ label, onPress, glyph, size, badge, badgeLabel, dot, dotLabel, busy, active, filled, disabled, testID }: RoundButtonProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const d = size ?? sizes.heights.roundButton;
    const iconSize = roundIconAt(d);
    const count = badge && badge > 0 ? (badge > 99 ? '99+' : String(badge)) : null;
    const said = [label, count ? badgeLabel : null, dot ? dotLabel : null].filter(Boolean).join(', ');
    const off = !!disabled || !!busy;
    return (
        <Pressable
            style={({ pressed }) => [styles.round, { width: d, height: d, borderRadius: d / 2 }, active && styles.active, filled && styles.filled, disabled && styles.disabled, pressed && !off && styles.pressed]}
            onPress={onPress}
            disabled={off}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={said}
            aria-disabled={off}
            aria-busy={busy ? true : undefined}
            aria-selected={active ? true : undefined}
            testID={testID}
        >
            {busy ? <ActivityIndicator color={filled ? colors.onPrimary : colors.headerText} /> : (
                // Already at its size (half the button's): outside makeStyles, so not scaled again, and not by Dynamic Type.
                <Text style={[styles.glyph, filled && styles.glyphFilled, { fontSize: iconSize, lineHeight: Math.round(iconSize * 1.25) }]} maxFontSizeMultiplier={1} accessible={false}>{glyph}</Text>
            )}
            {count ? (
                <View style={styles.badge} pointerEvents="none">
                    <Text style={styles.badgeText} maxFontSizeMultiplier={1} accessible={false}>{count}</Text>
                </View>
            ) : dot ? <View style={styles.dot} pointerEvents="none" /> : null}
        </Pressable>
    );
}
