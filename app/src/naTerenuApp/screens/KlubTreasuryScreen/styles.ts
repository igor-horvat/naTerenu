import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 62: Blagajna on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The board's money"; it drew the shared sheet of
// screens/ChildrenScreen/styles.ts until then). The fonts at Srednja: useThemedStyles scales them by the Size setting; every
// height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    // Two half-width Choices side by side (Vrsta); a spacer keeps an odd last one at half width.
    pair: { flexDirection: 'row', alignSelf: 'stretch' },
    spacer: { flex: 1 },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A warning or an error in its tone (the screen colours it); the words say it.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // Brzi unos gotovine: a heading as MoreGroup's; a field's label.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    label: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs, marginBottom: -spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    // A typed page's one question, the photo's and the last entries' titles.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    // The fiscal notice (§4: word for word), a text to read.
    noticeBox: { alignSelf: 'stretch', backgroundColor: c.surfaceMuted, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
    noticeText: { fontSize: FONTS.body, lineHeight: 22, color: c.textPrimary },
    // The done notice: "Spremljeno: I-2/2026 · 18,00 €" in the good tone, the photo's line, the below-zero warning.
    doneBox: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs,
        ...sharedShadows.card,
    },
    doneTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700' },
});
