import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 59: the medical certificate on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova"). The
// fonts at Srednja: useThemedStyles scales them by the Size setting (they were 13–15 pt); every height and gap is the blocks' own
// (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    flow: { alignSelf: 'stretch' },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A one-question page's question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginHorizontal: spacing.xs },
    // The typed date (the fallback of Datum pregleda): §6 25 lets a date be typed where stepping is slower.
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    // "Tko je gledao": one card, a line per look (text to read).
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs,
        ...sharedShadows.card,
    },
    item: { paddingVertical: spacing.sm + 2, gap: 2 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider },
    itemTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', color: c.textPrimary },
    itemLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
});
