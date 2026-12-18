import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 60: a sign-up request's page on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Moji klubovi"). The fonts at Srednja:
// useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes), none here. Words in
// textSecondary, never textMuted (4.5 : 1 and more). The old card (the sign-up form's) went with task 61.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A state's words in its tone (the component colours it), or a write's outcome; the words say which.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    noteBox: { alignSelf: 'stretch', backgroundColor: c.surfaceMuted, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs },
    noteText: { fontSize: FONTS.body, lineHeight: 22, color: c.textPrimary },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
        textAlignVertical: 'top',
    },
});
