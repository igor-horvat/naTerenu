import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 60: Kod za povezivanje on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Moji klubovi, Kod za povezivanje, Prijava kluba,
// the invitations"; it drew the shared sheet of screens/ChildrenScreen/styles.ts until then). The fonts at Srednja: useThemedStyles
// scales them by the Size setting; every height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never
// textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A refusal or a state in its tone (the screen colours it); the words say which.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // A one-question page's question (and the done page's title).
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginHorizontal: spacing.xs },
    // The code as printed, XXXXX-XXXXX: large, spaced, centred.
    codeInput: {
        alignSelf: 'stretch', fontSize: FONTS.tileValue, fontWeight: '700', letterSpacing: 2, textAlign: 'center', color: c.textHeading,
        backgroundColor: c.surface, borderRadius: CORNERS.small, borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong,
        paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    noteBox: { alignSelf: 'stretch', backgroundColor: c.surfaceMuted, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
    noteText: { fontSize: FONTS.body, lineHeight: 22, color: c.textPrimary },
});
