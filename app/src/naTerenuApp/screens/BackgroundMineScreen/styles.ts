import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';

// Task 63: Posebno uvjerenje on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The board's records"; it drew the shared sheet of
// screens/ChildrenScreen/styles.ts until then). Every height, gap and font is the blocks' own (useSizes, Facts, Row), none here.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
});
