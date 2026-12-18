import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 64: Obavijesti on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć"; components/ListRow and a blue
// 8 pt dot until then). The fonts at Srednja: useThemedStyles scales them by the Size setting; every height, width and gap is the
// blocks' own (useSizes: the swipe's buttons from the row's height), none here. Words in textSecondary (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // "Još nema obavijesti." when the API sent none.
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // The alert's whole text: text to read (R3's exception), at the body size.
    body: {
        fontSize: FONTS.body, lineHeight: 23, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    },
    // A row and the swipe's two buttons behind it: one card, its corners cut.
    swipe: { borderRadius: CORNERS.small, overflow: 'hidden' },
    swipePanel: { flexDirection: 'row', justifyContent: 'flex-end' },
    swipeButton: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs },
    swipeRead: { backgroundColor: c.primary },
    swipeDelete: { backgroundColor: c.dangerFill },
    swipeGlyph: { fontSize: FONTS.body, fontWeight: '700', color: c.onPrimary },
    swipeWord: { fontSize: FONTS.tileLabel, fontWeight: '700', color: c.onPrimary, textAlign: 'center' },
});
