import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 59: Članstvo on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova"; it drew the shared
// sheet of screens/ChildrenScreen/styles.ts until then). The fonts at Srednja: useThemedStyles scales them by the Size setting;
// every height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    flow: { alignSelf: 'stretch' },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // The outcome of a write in its tone (the screen colours it); the words say which.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // A one-question page's question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginHorizontal: spacing.xs },
    label: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs, marginBottom: -spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    multiline: { textAlignVertical: 'top' },
    // A helper's notes, the request to leave that waits: a state's words, on the page.
    noteBox: { alignSelf: 'stretch', backgroundColor: c.surfaceMuted, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
    noteText: { fontSize: FONTS.body, lineHeight: 22, color: c.textPrimary },
    // Dolasci's numbers and Moji zahtjevi: one card, text to read.
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
        ...sharedShadows.card,
    },
    item: { paddingVertical: spacing.sm + 2, gap: 2 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider },
    itemTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', color: c.textPrimary },
    itemLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
});
