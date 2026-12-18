import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 57: Anketa, Ankete and Nova anketa on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Glas kluba"). The fonts at Srednja:
// useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes), none here. Words in
// textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // The page's lines under its answer (the kinds, "Pitani ste kao …"), and a state in its words (open until, closed).
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    state: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '700', color: c.textPrimary, marginHorizontal: spacing.xs },
    // A step's or an asking page's question, and a heading over the options.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginHorizontal: spacing.xs },
    // A card of text to read (the answered state, the chosen answers, a result, the preview).
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        gap: spacing.xs, ...sharedShadows.card,
    },
    cardTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading },
    cardText: { fontSize: FONTS.body, lineHeight: 23, color: c.textBody },
    cardLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    // A result's bar: its track and its fill (the width is the share; the numbers above say it in words).
    barTrack: { alignSelf: 'stretch', backgroundColor: c.border, overflow: 'hidden' },
    barFill: { backgroundColor: c.primary },
    // A typed field (the form's question and answers).
    field: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    fieldMulti: { textAlignVertical: 'top' },
    fieldRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
    fieldFlex: { flex: 1 },
    choices: { flexDirection: 'row', alignSelf: 'stretch' },
    reason: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, textAlign: 'center' },
});
