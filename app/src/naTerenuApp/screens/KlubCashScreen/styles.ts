import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 62: Naplata u gotovini on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The board's money"; it drew the shared sheet of
// screens/ChildrenScreen/styles.ts until then). The fonts at Srednja: useThemedStyles scales them by the Size setting; every
// height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // A line to read: the member under the done answer, "Član nema otvorenih terećenja …", "Gotovinu upisuju …", a field's hint.
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // An error in its tone (the screen colours it); the words say it.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // Što se plaća: a list's heading, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    // A typed page's one question ("Koliko je uplaćeno?").
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
