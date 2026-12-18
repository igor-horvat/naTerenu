import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 63: Upisi on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The board's records"; it drew the shared sheet of
// screens/ChildrenScreen/styles.ts and 32 pt chips until then). The fonts at Srednja: useThemedStyles scales them by the Size
// setting; every height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A line to read: the name on a typed page, "⚠ označava grupu za drugo godište.".
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // The request's status in its tone (the screen colours it), under the name; the words say it.
    status: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '700', color: c.textSecondary, marginHorizontal: spacing.xs },
    // A note in its tone: the decision's, a warning, an error (the screen colours it); the words say it.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // Roditelji i skrbnici, Potpisano na obrascu, Odluka: a group's heading, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    // A level's one question (Grupa u koju se upisuje, Obrazloženje, Pitanje roditelju).
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small, textAlignVertical: 'top',
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
