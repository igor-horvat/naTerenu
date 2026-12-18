import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 57: Odluke kluba and Odluka on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Glas kluba"). The fonts at Srednja:
// useThemedStyles scales them by the Size setting (the decision's text followed none until task 57: an inline 16 pt); every
// height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A link I may not open: its words and why (no longer a grey line: colour alone).
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        gap: spacing.xs, ...sharedShadows.card,
    },
    cardTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading },
    cardLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    // The decision's text: text to read (R3's exception), selectable, at the body size, following Veličina.
    body: { fontSize: FONTS.body, lineHeight: 24, color: c.textBody },
});
