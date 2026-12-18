import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { makeStyles } from './styles';

/** The most parts a segmented control has (~/_mycode/_docs/ONE-HAND-DESIGN.md R4). */
export const SEGMENT_MAX = 3;

/** One part: its value and its words. */
export type SegmentOption<T> = readonly [value: T, label: string];

/**
 * Two or three parts, no more (R4): a fourth is a type error. A screen with more (a filter row of chips) moves the fourth
 * under Više, or makes the choice one question (docs/LAYOUT-ONE-HAND.md §2).
 */
export type SegmentOptions<T> = readonly [SegmentOption<T>, SegmentOption<T>] | readonly [SegmentOption<T>, SegmentOption<T>, SegmentOption<T>];

interface SegmentProps<T extends string | number> {
    options: SegmentOptions<T>;
    value: T;
    onChange: (v: T) => void;
    /** What it chooses, for VoiceOver ("Tema"); the screen writes it above, as a label. */
    label?: string;
    /** Each part's testID is `<testID>-<value>`. */
    testID?: string;
    /**
     * 'equal' (the default): equal parts. 'words' (task 54, Poruke' Razgovori · Obavijesti (n) · Ankete (n)): each part as wide as
     * its words, as the tab bar's places, so a long word ("Announcements (1)") is never broken inside; words wrap between them.
     */
    fit?: 'equal' | 'words';
}

/**
 * A row of buttons, one of them on: a filter or a switch between two or three views (task 46 = weAndMe's task 51, TempoLab's
 * `Segment`). The one segmented control, 44 pt high at Srednja (44 · 44 · 52 at the Size setting's steps, never under 44),
 * its words at the body size, 16 pt, at most 3 parts. A tab list for VoiceOver, each part a tab with `selected`. Postavke ›
 * Prikaz › Tema is the first (task 46); each later step moves its chips here.
 */
export function Segment<T extends string | number>({ options, value, onChange, label, testID, fit = 'equal' }: SegmentProps<T>) {
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    return (
        <View style={styles.segment} accessibilityRole="tablist" accessibilityLabel={label}>
            {options.map(([v, words]) => {
                const on = v === value;
                return (
                    <Pressable
                        key={String(v)}
                        style={({ pressed }) => [styles.part, fit === 'words' && styles.partWords, { minHeight: sizes.heights.segment }, on && styles.partOn, pressed && !on && styles.pressed]}
                        onPress={() => onChange(v)}
                        accessibilityRole="tab"
                        aria-selected={on}
                        accessibilityLabel={words}
                        testID={testID ? `${testID}-${v}` : undefined}
                    >
                        <Text style={[styles.text, on && styles.textOn]} numberOfLines={2}>{words}</Text>
                    </Pressable>
                );
            })}
        </View>
    );
}
