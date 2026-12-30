import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 78: Članska iskaznica on the one-hand blocks. The fonts at Srednja (useThemedStyles scales them by Veličina); every height
// and gap is the blocks' own (useSizes) or the picture's (the code, the photo: sized inline from the app's width). Words in
// textSecondary (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // The code: black on white in any theme (a scanner needs the contrast and the quiet zone), the name above it.
    codeCard: {
        alignSelf: 'stretch', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: CORNERS.small, padding: spacing.md,
        gap: spacing.sm, borderWidth: 1, borderColor: '#d9d9d9', ...sharedShadows.card,
    },
    codeName: { fontSize: FONTS.choice, lineHeight: 24, fontWeight: '800', color: '#111111', textAlign: 'center' },
    codeLine: { fontSize: FONTS.second, lineHeight: 20, color: '#3a3a3a', textAlign: 'center' },
    photo: { borderRadius: CORNERS.small, backgroundColor: c.surfaceMuted },
});
