import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 77: Zajednička uplatnica on the one-hand blocks (as Uplatnica's, screens/SlipScreen/styles.ts). The fonts at Srednja:
// useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes), none here. Words in
// textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // A line to read: the purpose code, the money footnote, "Nema dovoljno otvorenih zaduženja …".
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // An error in its tone (the screen colours it); the words say it.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginHorizontal: spacing.xs, marginTop: spacing.sm },
    // A page's one question ("Što plaćate jednom uplatnicom?").
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        gap: spacing.xs, ...sharedShadows.card,
    },
    cardLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    // Black on white in any theme: a scanner needs the contrast and the quiet zone.
    barcodeCard: { alignSelf: 'stretch', backgroundColor: '#ffffff', borderRadius: CORNERS.small, padding: spacing.md, borderWidth: 1, borderColor: '#d9d9d9' },
});
