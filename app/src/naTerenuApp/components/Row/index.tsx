import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { SWITCH_TRACK } from '../../stylesheets/sizes';
import { linkColor, toneColors, type ToneKind } from '../../utils/tone';
import { makeStyles } from './styles';

/** A switch row's state (`toggle`): the whole row flips it. */
export interface RowToggle {
    on: boolean;
    onChange: (on: boolean) => void;
    /** The change is being saved: a spinner in place of the drawn switch, and no second tap. */
    busy?: boolean;
    /**
     * The state's own words when "Uključeno" / "Isključeno" would not say it (task 51: a coach on the attendance sheet is
     * "Prisutan" / "Bez oznake"): [on, off].
     */
    words?: readonly [on: string, off: string];
}

interface RowBase {
    title: string;
    /** An optional second line under the title, in `textSecondary` (two lines at most, unless `wrap`). */
    line?: string | null;
    /** The second line in full, never cut. */
    wrap?: boolean;
    /** A short value on the right, before › ("Srednja", "3 / 3"). A switch row's is its word (Uključeno / Isključeno). */
    value?: string | null;
    /** Under the value: its word (R10: "Dospjelo" under a red date), or a second value. */
    valueLine?: string | null;
    /** The value in a tone's colour; give `valueLine` (or the value itself) its word. */
    valueTone?: ToneKind | null;
    /** The value (and its `valueLine`) may take two lines (words that must not be cut). By default one line. */
    valueWrap?: boolean;
    /** The value's own testID (task 62: Dužnici' `klub-debtor-amount-<m>`, the amount a script may read alone). */
    valueTestID?: string;
    /**
     * A count under the value (task 54: Poruke' unread messages), drawn as a badge, with its words for VoiceOver ("nepročitano:
     * 3", R10); `muted` draws it grey (a muted conversation still counts). Leave it out, or null, for none.
     */
    badge?: { count: number; label: string; muted?: boolean } | null;
    /** An optional glyph on the left (❓, 🩺, 💶). */
    icon?: string;
    /** A picture on the left of the words (a person's photo or initial), at most the row's height; no touch of its own. */
    picture?: React.ReactNode;
    /** The title bolder (an unread item); its word is the row's own ("Novo" under the value, R10). */
    strong?: boolean;
    /**
     * Odjava, Obriši and the like (R12): the title in `danger`, and no ›. What it does asks on the page first
     * (components/Ask), with two big buttons.
     */
    danger?: boolean;
    /**
     * A row that is a choice: true draws ✓ on the right and VoiceOver hears "Odabrano"; false draws nothing there. A choice
     * row has no ›.
     */
    chosen?: boolean;
    /** A link out of the app (a web page, the phone's settings, mail, a phone call): ↗ in place of ›, and VoiceOver hears it. */
    external?: boolean;
    /** Default true but for `danger`, a choice, a switch and a link out; false for a row that does something at once. */
    chevron?: boolean;
    /** Drawn faint and takes no tap; VoiceOver says it is dimmed. */
    disabled?: boolean;
    /** A long press: a shortcut to something the row's page also has (R13: never the only way). */
    onLongPress?: () => void;
    /** A slot under the words, the row's whole width, no touch of its own (its words say what it draws: R10). */
    children?: React.ReactNode;
    /** VoiceOver's; by default the title, the line, the value and its word. */
    accessibilityLabel?: string;
    accessibilityHint?: string;
    testID?: string;
}

/** What the row does: open or do one thing, or (the switch kind) flip one setting. */
type RowAction =
    | { onPress: () => void; toggle?: undefined }
    | {
        /**
         * The switch kind (docs/LAYOUT-ONE-HAND.md §2 "A switch"; iZgrada's task 72): the whole row is the target and flips it;
         * on the right its word, "Uključeno" / "Isključeno", beside a drawn switch (no system `Switch`: that would be a
         * second, 31 pt target beside words that are none).
         */
        toggle: RowToggle;
        onPress?: undefined;
    };

type RowProps = RowBase & RowAction;

/**
 * A row (task 46 = weAndMe's task 51, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md R4, R14): a title, an optional
 * second line, a value on the right (and its word under it) and ›. At least 56 pt high at Srednja (49 · 56 · 66 at the Size
 * setting's steps, stylesheets/sizes.ts); the whole row is the target, and it grows with a bigger text. Rows stand apart, one
 * card each, `useSizes().gap` between them (MoreGroup lays them out so). Beside weAndMe's: ↗ for a link out, and the switch
 * kind (`toggle`), as iZgrada's.
 */
export function Row(props: RowProps) {
    const {
        title, line, wrap, value, valueLine, valueTone, valueWrap, valueTestID, badge, icon, picture, strong, danger, chosen, external, disabled,
        onLongPress, children, accessibilityLabel, accessibilityHint, testID, toggle,
    } = props;
    const chevron = props.chevron ?? (!danger && chosen === undefined && !toggle && !external);
    const { t } = useTranslation();
    const styles = useThemedStyles(makeStyles);
    const { colors, mode } = useTheme();
    const sizes = useSizes();
    const shownValue = toggle ? (toggle.words ? toggle.words[toggle.on ? 0 : 1] : t(toggle.on ? 'blocks.on' : 'blocks.off')) : value;
    const off = !!disabled || !!toggle?.busy;
    const said = toggle
        ? [title, line, toggle.words ? shownValue : null].filter(Boolean).join(', ')
        : [title, line, value, valueLine, badge ? badge.label : null, chosen ? t('blocks.chosen') : null].filter(Boolean).join(', ');
    const press = toggle ? () => toggle.onChange(!toggle.on) : props.onPress;

    const content = (
        <>
            {icon ? <Text style={styles.icon} accessible={false}>{icon}</Text> : null}
            {picture ? <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{picture}</View> : null}
            <View style={styles.texts}>
                <Text style={[styles.title, strong && styles.strong, danger && styles.danger]}>{title}</Text>
                {line ? <Text style={styles.line} numberOfLines={wrap ? undefined : 2}>{line}</Text> : null}
            </View>
            {shownValue || valueLine || badge ? (
                <View style={styles.right}>
                    {shownValue ? (
                        <Text style={[styles.value, valueTone ? [styles.valueToned, { color: toneColors(colors, valueTone).text }] : null]} numberOfLines={valueWrap ? 2 : 1} testID={valueTestID}>
                            {shownValue}
                        </Text>
                    ) : null}
                    {valueLine ? <Text style={[styles.line, valueWrap ? styles.lineRight : null]} numberOfLines={valueWrap ? 2 : 1}>{valueLine}</Text> : null}
                    {badge ? (
                        <View style={[styles.badge, badge.muted && styles.badgeMuted]}>
                            <Text style={[styles.badgeText, badge.muted && styles.badgeTextMuted]}>{badge.count > 99 ? '99+' : String(badge.count)}</Text>
                        </View>
                    ) : null}
                </View>
            ) : null}
            {toggle ? (
                toggle.busy ? <ActivityIndicator color={linkColor(colors, mode)} /> : (
                    <View
                        style={[styles.track, toggle.on && styles.trackOn, { width: SWITCH_TRACK.width, height: SWITCH_TRACK.height, borderRadius: SWITCH_TRACK.height / 2 }]}
                        pointerEvents="none"
                    >
                        <View
                            style={[styles.knob, toggle.on && styles.knobOn, {
                                width: SWITCH_TRACK.height - 6, height: SWITCH_TRACK.height - 6, borderRadius: (SWITCH_TRACK.height - 6) / 2,
                                marginLeft: toggle.on ? SWITCH_TRACK.width - SWITCH_TRACK.height + 2 : 2,
                            }]}
                        />
                    </View>
                )
            ) : null}
            {chosen ? <Text style={styles.check} accessible={false}>✓</Text> : null}
            {external ? <Text style={styles.chevron} accessible={false}>↗</Text> : null}
            {chevron ? <Text style={styles.chevron} accessible={false}>›</Text> : null}
        </>
    );
    return (
        <Pressable
            style={({ pressed }) => [styles.row, children ? styles.withSlot : null, { minHeight: sizes.heights.row }, disabled && styles.disabled, pressed && !off && styles.pressed]}
            onPress={press}
            onLongPress={onLongPress}
            disabled={off}
            accessibilityRole={toggle ? 'switch' : external ? 'link' : 'button'}
            aria-checked={toggle ? toggle.on : undefined}
            aria-selected={chosen === undefined ? undefined : chosen}
            aria-disabled={off}
            aria-busy={toggle?.busy ? true : undefined}
            accessibilityHint={accessibilityHint ?? (external ? t('blocks.linkOut') : undefined)}
            accessibilityLabel={accessibilityLabel ?? said}
            testID={testID}
        >
            {children ? (
                <>
                    <View style={styles.main}>{content}</View>
                    <View style={styles.slot} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{children}</View>
                </>
            ) : content}
        </Pressable>
    );
}
