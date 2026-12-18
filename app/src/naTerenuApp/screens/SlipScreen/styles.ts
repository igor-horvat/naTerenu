import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 58: Uplatnica on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole"). The fonts at Srednja:
// useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes), none here. Words in
// textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // The lines under the copy rows: the purpose code and the money footnote (§4: where they show).
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginHorizontal: spacing.xs, marginTop: spacing.sm },
    // Whose slip, for what: text to read.
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        gap: spacing.xs, ...sharedShadows.card,
    },
    cardTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading },
    cardText: { fontSize: FONTS.body, lineHeight: 22, color: c.textBody },
    cardLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    // Black on white in any theme: a scanner needs the contrast and the quiet zone (as before).
    barcodeCard: { alignSelf: 'stretch', backgroundColor: '#ffffff', borderRadius: CORNERS.small, padding: spacing.md, borderWidth: 1, borderColor: '#d9d9d9' },
});
