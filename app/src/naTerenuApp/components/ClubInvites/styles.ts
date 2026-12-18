import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 60: a club's invitation on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 Početna's "Poziv kluba", "Moji klubovi"; it drew
// the shared sheet of screens/ChildrenScreen/styles.ts until then). The fonts at Srednja: useThemedStyles scales them by the Size
// setting; every height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    row: { flexDirection: 'row' },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A question on the page ("Ja sam:", "Je li to isto dijete …?").
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginHorizontal: spacing.xs, marginTop: spacing.sm },
    // The outcome or a refusal, in its tone (the component colours it); the words say which.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
});
