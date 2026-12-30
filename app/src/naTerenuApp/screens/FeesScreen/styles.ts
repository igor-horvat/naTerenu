import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 58: Članarine i uplate on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole"). The fonts at
// Srednja: useThemedStyles scales them by the Size setting (the old 11 pt labels went); every height and gap is the blocks' own
// (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    flex: { flex: 1, minWidth: 0 },
    // A page's lines: the footnote (§4), the empty and no-account sentences.
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // The state's word under the answer ("duguje dugo: 20,00 €"), in its tone (the screen colours it).
    state: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginHorizontal: spacing.xs, marginTop: spacing.sm },
    // A list to read (Ostala terećenja, Uplate, Kartica): one card, a line per item.
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs,
        ...sharedShadows.card,
    },
    item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm + 2 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider },
    itemTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', color: c.textPrimary },
    itemLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    itemAmount: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textPrimary, fontVariant: ['tabular-nums'] },
    right: { alignItems: 'flex-end' },
    // A cancelled charge or an undone payment: struck, and its line says so in words.
    struck: { textDecorationLine: 'line-through', color: c.textSecondary },
    // Task 77, Plaćanje na rate: a page's one question ("Na koliko rata?", "Poruka klubu"), the typed note, a failed send's line.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, textAlignVertical: 'top',
    },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
});
