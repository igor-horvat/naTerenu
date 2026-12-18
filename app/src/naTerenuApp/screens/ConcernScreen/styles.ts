import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 63: Prijavi zabrinutost on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The board's records"; it drew Poruke's sheet,
// screens/MessagesScreen/styles.ts, until then). The fonts at Srednja: useThemedStyles scales them by the Size setting; every height
// and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // In a browser the police's line is text (nothing to dial), drawn as the phone's row: a row's height (the screen gives it).
    police: { justifyContent: 'center', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
    policeText: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textPrimary },
    // A line to read: who receives it, who reads the text, "Niste ni u jednom klubu …".
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A failed send in its tone (the screen colours it); the words say it.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // Klub, Opišite što vas brine: the page's questions.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small, textAlignVertical: 'top',
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
