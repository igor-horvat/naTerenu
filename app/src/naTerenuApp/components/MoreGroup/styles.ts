import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// The font at Srednja: useThemedStyles scales it by the Size setting.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    group: { alignSelf: 'stretch' },
    // A tile's label: upper case, semibold, a little air above it; textSecondary, never textMuted.
    title: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
});
