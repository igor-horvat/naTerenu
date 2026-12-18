import React, { useState } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHeaderSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { RoundButton } from '../RoundButton';
import { GROUP_GAP, makeStyles } from './styles';

/** Back, or Cancel in a form: the left-hand button. */
export interface HeaderBack {
    label: string;
    onPress: () => void;
    disabled?: boolean;
}

/**
 * A right-hand button: a glyph (ⓘ) on a tinted round button (components/RoundButton). Its testID is `header-action-<id>`
 * (`id`, else `icon`), or `testID` where a script has found the button by its own name since before (task 54: a
 * conversation's ⓘ is `chat-info`). Task 66: the only kind left. The filled + (`add`), Save (`save`), ⚙️ (`settings`) and a
 * word (`text`) went: each page's step moved its action to the page (a bottom button, a row, Više; R5), and nothing drew them.
 */
export type HeaderAction = { kind: 'icon'; icon: string; accessibilityLabel: string; onPress: () => void; disabled?: boolean; id?: string; testID?: string };

interface Props {
    title: string;
    back: HeaderBack;
    /** Right-hand buttons, left to right (today only the chat's ⓘ). A falsy entry is skipped, so `cond && { … }` works. */
    actions?: (HeaderAction | false | null | undefined)[];
}

/**
 * A narrower side is padded up to the wider one so the title sits in the middle — but by this much at most (or two round
 * buttons at Veća), so a long Back word does not squeeze the title from both sides.
 */
const MAX_BALANCE = 100;
const HIT_SLOP = { top: 6, bottom: 6, left: 4, right: 4 };
/** The bar keeps its shape under the phone's largest text sizes. */
const MAX_FONT_SCALE = 1.3;

/**
 * Every pushed screen's top bar: Back on the left, the title, and a glyph on the right where the screen has one (the
 * chat's ⓘ). The sizes and looks are set here only; a screen says what its button does and when it shows.
 *
 * Task 47 (docs/LAYOUT-ONE-HAND.md §2 "The frame", weAndMe's task 52; ~/_mycode/_docs/ONE-HAND-DESIGN.md R4): every button
 * is as high as the header's round buttons, 44 pt (52 at Veća, 44 on a phone under 375 pt: hooks/useSizes.ts
 * `useHeaderSizes`), 10 pt apart, and the bar is that and its padding at the step (it was 52 with 38 pt pills). ‹ Natrag is a
 * tinted pill that high; a glyph is components/RoundButton. The title shrinks to 0.8 before it is cut (13.6 pt, 12 at Manja).
 * The right-hand words, + and Save moved to their pages' bottoms in tasks 48–65 (R5); task 66 took out the kinds nothing used.
 */
export function ScreenHeader({ title, back, actions }: Props) {
    const styles = useThemedStyles(makeStyles);
    const insets = useSafeAreaInsets();
    const topPadding = Math.max(insets.top * 0.83, 8);
    const header = useHeaderSizes();
    const d = header.round;
    const [leftWidth, setLeftWidth] = useState(0);
    const [rightWidth, setRightWidth] = useState(0);
    const balance = Math.min(Math.max(leftWidth, rightWidth), Math.max(MAX_BALANCE, 2 * d + GROUP_GAP));
    /** A pill's height and corners at the step. */
    const pillSize = { minHeight: d, borderRadius: d / 2 };

    const measure = (set: (w: number) => void) => (e: LayoutChangeEvent) => set(Math.round(e.nativeEvent.layout.width));

    const tinted = (base: StyleProp<ViewStyle>, disabled?: boolean) =>
        ({ pressed }: { pressed: boolean }) => [base, pressed && styles.tintPressed, disabled && styles.disabled];

    const renderAction = (a: HeaderAction, i: number) => (
        <RoundButton
            key={i}
            label={a.accessibilityLabel}
            glyph={a.icon}
            size={d}
            onPress={a.onPress}
            disabled={!!a.disabled}
            testID={a.testID ?? `header-action-${a.id ?? a.kind}`}
        />
    );

    const shown = (actions ?? []).filter((a): a is HeaderAction => !!a);

    return (
        <View style={[styles.bar, { paddingTop: topPadding + header.padding, paddingBottom: header.padding, minHeight: header.bar + topPadding }]}>
            <View style={[styles.side, { minWidth: balance }]}>
                <View style={styles.group} onLayout={measure(setLeftWidth)}>
                    <Pressable
                        style={tinted([styles.pill, pillSize, styles.backPill], back.disabled)}
                        onPress={back.onPress}
                        disabled={back.disabled}
                        hitSlop={HIT_SLOP}
                        accessibilityRole="button"
                        accessibilityLabel={back.label}
                        testID="header-back"
                        accessibilityState={{ disabled: !!back.disabled }}
                        aria-disabled={!!back.disabled}
                    >
                        <View style={styles.chevron} />
                        <Text style={styles.pillText} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE}>{back.label}</Text>
                    </Pressable>
                </View>
            </View>
            <View style={styles.titleBox}>
                <Text
                    style={styles.title}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    accessibilityRole="header"
                >
                    {title}
                </Text>
            </View>
            <View style={[styles.side, styles.sideRight, { minWidth: balance }]}>
                <View style={styles.group} onLayout={measure(setRightWidth)}>
                    {shown.map(renderAction)}
                </View>
            </View>
        </View>
    );
}

export default ScreenHeader;
