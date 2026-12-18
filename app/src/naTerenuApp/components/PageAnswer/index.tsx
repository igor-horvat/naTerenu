import React from 'react';
import { Text, View } from 'react-native';

import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { toneColors, toneOf, type Toned } from '../../utils/tone';
import { makeStyles } from './styles';

interface PageAnswerProps {
    /** The answer: a large value or word (32 pt at Srednja). With `tone`, leave it out: the tone's word is the value. */
    value?: string | null;
    /** The tone and the word it colours (R10, utils/tone.ts), as a Tile's. */
    tone?: Toned | null;
    /** One line of context under it. */
    line?: string | null;
    testID?: string;
}

/**
 * A page's answer (task 46; TempoLab's task 111, docs/LAYOUT-ONE-HAND.md §2 "Every page has the same shape", 1;
 * ~/_mycode/_docs/ONE-HAND-DESIGN.md R2, R4): the large value or word and one line of context, on top of a page, before its
 * tiles ("Trening u 17:00", "Duguje 40,00 €"). Text to read, not a target; VoiceOver reads it as one heading. Its sizes are
 * the type scale's (stylesheets/sizes.ts `FONTS.pageValue`, `second`), scaled by the Size setting; it grows with a bigger
 * text and its value is never cut (R11).
 */
export function PageAnswer({ value, tone, line, testID }: PageAnswerProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const toned = toneOf(tone);
    const main = toned ? toned.word : value;
    return (
        <View style={styles.answer} accessible accessibilityRole="header" accessibilityLabel={[main, line].filter(Boolean).join(', ')} testID={testID}>
            {main ? <Text style={[styles.value, toned && { color: toneColors(colors, toned.kind).text }]}>{main}</Text> : null}
            {line ? <Text style={styles.line}>{line}</Text> : null}
        </View>
    );
}
