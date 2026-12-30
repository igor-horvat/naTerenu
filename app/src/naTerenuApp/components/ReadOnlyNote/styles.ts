import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// The font at Srednja: useThemedStyles scales it by the Size setting (stylesheets/sizes.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    note: { alignSelf: 'stretch', paddingHorizontal: spacing.xs, paddingTop: spacing.xs, fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
});
