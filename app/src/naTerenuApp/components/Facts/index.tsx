import React from 'react';
import { Text, View } from 'react-native';

import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { toneColors, type ToneKind } from '../../utils/tone';
import { makeStyles } from './styles';

interface FactsProps {
    /**
     * Each a label and its value, in their order. A value may come in a tone's colour (a debt in red); its word is in the
     * value itself ("40,00 € · duguje", R10). An optional fourth element is the line's testID (task 52: a member's record keeps
     * the ones its lines had, `member-birth`, `member-oib` …).
     */
    items: readonly (readonly [label: string, value: string, tone?: ToneKind | null, testID?: string])[];
    /** The values can be selected and copied (an IBAN, a reference). */
    selectable?: boolean;
    testID?: string;
}

/**
 * Lines to read (task 46 = weAndMe's task 51, TempoLab's task 112; ~/_mycode/_docs/ONE-HAND-DESIGN.md R3's exception, text
 * meant to be read): a label and its value a line each, in one card at the body size, no target. For a page's facts that open
 * nothing of their own (an event's place and time, a coach's register entry, a member's data). VoiceOver reads each line as
 * one.
 */
export function Facts({ items, selectable, testID }: FactsProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    if (!items.length) return null;
    return (
        <View style={styles.box} testID={testID}>
            {items.map(([label, value, tone, lineID], i) => (
                <View key={`${i}:${label}`} style={[styles.line, i > 0 && styles.divider]} accessible accessibilityLabel={`${label}, ${value}`} testID={lineID}>
                    <Text style={styles.label}>{label}</Text>
                    <Text style={[styles.value, tone ? { color: toneColors(colors, tone).text } : null]} selectable={selectable}>{value}</Text>
                </View>
            ))}
        </View>
    );
}
