import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 49: Dolazim · Ne dolazim and Zašto ne dolazi? on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Raspored and Termin").
// The fonts at Srednja: useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes,
// inline), none here. Words in textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    // The API's sentence on a refusal (117710 after the deadline), under the buttons or on the page.
    error: { fontSize: FONTS.second, lineHeight: 20, color: c.danger, marginTop: spacing.xs, marginHorizontal: spacing.xs },
    // Zašto ne dolazi?: the question, what it is about, the typed reason's label and field.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    about: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    label: { fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
