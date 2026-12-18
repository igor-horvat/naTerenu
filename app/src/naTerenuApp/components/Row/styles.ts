import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors, type ThemeMode } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { linkColor } from '../../utils/tone';

// The fonts at Srednja: useThemedStyles scales them by the Size setting (stylesheets/sizes.ts). The height is the row's own
// (useSizes, inline), and so is the drawn switch's size: never a height or minHeight here.
export const makeStyles = (c: AppColors, mode: ThemeMode) => StyleSheet.create({
    row: {
        flexDirection: 'row', alignItems: 'center', gap: spacing.md, alignSelf: 'stretch', backgroundColor: c.surface,
        borderRadius: CORNERS.small, paddingTop: spacing.sm, paddingBottom: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.md,
        ...sharedShadows.card,
    },
    // A row with a slot (children) stacks its words over it; the slot runs the row's whole width.
    withSlot: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.sm },
    main: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    slot: { alignSelf: 'stretch' },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.4 },
    // A glyph in the words' colour (an emoji keeps its own colours).
    icon: { width: 26, textAlign: 'center', fontSize: 20, lineHeight: 25, color: c.textPrimary },
    texts: { flex: 1, minWidth: 0, gap: 2 },
    title: { fontSize: FONTS.body, lineHeight: 21, fontWeight: '600', color: c.textPrimary },
    strong: { fontWeight: '800' },
    danger: { color: c.danger },
    // A second line: textSecondary (5.7 : 1 on white), never textMuted (3.2 : 1).
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    lineRight: { textAlign: 'right' },
    right: { flexShrink: 1, maxWidth: '52%', alignItems: 'flex-end', gap: 2 },
    value: { fontSize: FONTS.body, lineHeight: 21, color: c.textSecondary, textAlign: 'right', fontVariant: ['tabular-nums'] },
    valueToned: { fontWeight: '700' },
    // A count under the value (task 54, Poruke' unread): white on primary (5.7 : 1, 5.2 dark); muted, textPrimary on the muted
    // surface. Its words are in the row's VoiceOver label.
    badge: { minWidth: 24, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 1, alignItems: 'center', backgroundColor: c.primary },
    badgeMuted: { backgroundColor: c.surfaceMuted },
    badgeText: { fontSize: 12.5, lineHeight: 18, fontWeight: '700', color: c.onPrimary, fontVariant: ['tabular-nums'] },
    badgeTextMuted: { color: c.textPrimary },
    // The switch kind's drawn switch (its word beside it says the state): the track's edge borderStrong.
    track: { justifyContent: 'center', backgroundColor: c.surfaceMuted, borderWidth: 1.5, borderColor: c.borderStrong },
    trackOn: { backgroundColor: c.primary, borderColor: c.primary },
    knob: { backgroundColor: c.borderStrong },
    knobOn: { backgroundColor: c.onPrimary },
    // The chosen row's ✓: blue words (utils/tone.ts linkColor), 4.5 : 1 in both modes.
    check: { fontSize: 20, lineHeight: 24, fontWeight: '700', color: linkColor(c, mode) },
    chevron: { fontSize: 20, lineHeight: 24, color: c.textSecondary },
});
