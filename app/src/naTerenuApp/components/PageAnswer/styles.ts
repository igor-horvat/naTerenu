import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// The fonts at Srednja: useThemedStyles scales them by the Size setting (stylesheets/sizes.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    answer: { alignSelf: 'stretch', paddingHorizontal: spacing.xs, paddingTop: spacing.sm, paddingBottom: spacing.xs, gap: 2 },
    // R11: the value is never cut or shrunk; a bigger text makes it taller.
    value: { fontSize: FONTS.pageValue, lineHeight: 38, fontWeight: '700', color: c.textPrimary },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
});
