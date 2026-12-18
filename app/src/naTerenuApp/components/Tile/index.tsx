import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { personLabel, SURFACE_TONES, toneColors, toneOf, type Toned } from '../../utils/tone';
import { makeStyles } from './styles';

/** A person's colour on a tile (Raspored's colour per person): the stripe, and the name that always comes with it (R10). */
export interface TilePerson {
    name: string;
    color: string;
}

interface TileProps {
    /** One or two words, drawn upper case (R2). */
    label: string;
    /** The one main value or word. With `tone`, leave it out: the tone's word is the value. */
    value?: string | null;
    /**
     * The tone and the word it colours (R10, utils/tone.ts): the word is the tile's value, in the tone's colour. `alert` (the
     * problem tile, `dangerSurface`) and `notice` (the amber tile, `warningSurface`: a certificate running out, "⚠ Ažurirajte
     * uskoro") draw the whole tile on their surface, its label and context in their colour too. A tone without its word draws
     * no colour.
     */
    tone?: Toned | null;
    /** At most one line of context under the value (two when it wraps at a bigger size). */
    context?: string | null;
    /** The optional slot under it (a bar, a strip). It takes no touch: the tile is one target. */
    children?: React.ReactNode;
    /** A picture on the left of the words (an account's photo or initial), at most the tile's height; no touch either. */
    picture?: React.ReactNode;
    /**
     * A person's stripe down the left edge, in the person's colour (utils/events.ts `personColor`). The person's name is
     * always in the tile's words: the label reads "LUKA · TRENING" unless the label, value or context already names them
     * (utils/tone.ts `personLabel`), so the colour is never alone.
     */
    person?: TilePerson | null;
    /** Half width: two sit side by side in a row (`flexDirection: 'row'`, `gap: useSizes().gap`). */
    half?: boolean;
    /** The one thing the tile opens or does (R3): the whole tile is the target. */
    onPress: () => void;
    /** A long press: a shortcut to something the tile's page also has a visible way to (R13: never the only way). */
    onLongPress?: () => void;
    /** What it started runs (a tile that does something, docs/LAYOUT-ONE-HAND.md §7.1): a spinner in place of ›, no second tap. */
    busy?: boolean;
    /** Off (faint, no tap; VoiceOver says it is dimmed): the page says why, in words, near it. */
    disabled?: boolean;
    /** VoiceOver's; by default the label, the value and the context. */
    accessibilityLabel?: string;
    accessibilityHint?: string;
    testID?: string;
}

/**
 * A tile (task 46 = weAndMe's task 51, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md R2–R4, R10, R11): a label, one
 * value or word, at most one line of context, an optional slot under it, and a tone that always comes with its word. At least
 * 76 pt high at Srednja (67 · 76 · 90 at the Size setting's steps, stylesheets/sizes.ts), full or half width; it grows with a
 * bigger text and never cuts its value. One tile is one target that opens or does one thing: nothing inside it takes a touch.
 * Na Terenu's additions (iZgrada's busy and disabled looks, its own person stripe): a tile that does something shows it is
 * busy and takes no second tap; a person's colour always comes with the person's name.
 */
export function Tile({
    label, value, tone, context, children, picture, person, half, onPress, onLongPress, busy, disabled, accessibilityLabel, accessibilityHint, testID,
}: TileProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const toned = toneOf(tone);
    const paint = toned ? toneColors(colors, toned.kind) : null;
    const main = toned ? toned.word : value;
    const whole = !!toned && SURFACE_TONES.includes(toned.kind);
    const wordsOf = whole && paint ? { color: paint.text } : null;
    const off = !!disabled || !!busy;
    const shownLabel = person ? personLabel(person.name, label, [main, context]) : label;
    const words = (
        <>
            <Text style={[styles.label, wordsOf]}>{shownLabel}</Text>
            {main ? <Text style={[styles.value, paint && { color: paint.text }]}>{main}</Text> : null}
            {context ? <Text style={[styles.context, wordsOf]} numberOfLines={2}>{context}</Text> : null}
        </>
    );
    return (
        <Pressable
            style={({ pressed }) => [
                styles.tile, half && styles.half, person && styles.withStripe, { minHeight: sizes.heights.tile },
                whole && paint && { backgroundColor: paint.surface }, disabled && styles.disabled, pressed && !off && styles.pressed,
            ]}
            onPress={onPress}
            onLongPress={onLongPress}
            disabled={off}
            accessibilityRole="button"
            aria-disabled={off}
            aria-busy={busy ? true : undefined}
            accessibilityHint={accessibilityHint}
            accessibilityLabel={accessibilityLabel ?? [shownLabel, main, context].filter(Boolean).join(', ')}
            testID={testID}
        >
            {person ? <View style={[styles.stripe, { backgroundColor: person.color }]} pointerEvents="none" /> : null}
            {picture ? (
                <View style={[styles.withPicture, { gap: sizes.gap }]}>
                    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{picture}</View>
                    <View style={styles.words}>{words}</View>
                </View>
            ) : words}
            {children ? <View style={styles.slot} pointerEvents="none">{children}</View> : null}
            <View style={styles.chevronBox} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {busy
                    ? <ActivityIndicator color={paint && whole ? paint.text : colors.textSecondary} />
                    : <Text style={[styles.chevron, wordsOf]} accessible={false}>›</Text>}
            </View>
        </Pressable>
    );
}
