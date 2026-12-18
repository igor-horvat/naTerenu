import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 63: Obveze kluba on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The board's records"; it drew the shared sheet of
// screens/ChildrenScreen/styles.ts and its own 36 pt toggles until then). The fonts at Srednja: useThemedStyles scales them by the
// Size setting; every height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A line to read: a kind's source, "Propis: …" without a link, "Osvježeno: …", "Rješava se izvan aplikacije", a field's hint.
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A failed decision in its tone (the screen colours it); the words say it.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // A kind's heading ("Liječnička svjedodžba je istekla (2)") and its source under it.
    kindHead: { marginTop: spacing.sm, marginHorizontal: spacing.xs, gap: spacing.xs },
    kind: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading },
    // Razlog, Bilješka: the level's question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small, textAlignVertical: 'top',
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
