import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// Task 63: Liječničke svjedodžbe on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The board's records"; it drew the shared
// sheet of screens/ChildrenScreen/styles.ts until then). The fonts at Srednja: useThemedStyles scales them by the Size setting;
// every height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, marginHorizontal: spacing.xs },
    // Koje stanje?, Koja grupa?: the level's one question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
