import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// The font at Srednja: useThemedStyles scales it by the Size setting; the gaps are the step's (useSizes).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    box: { alignSelf: 'stretch' },
    pickRow: { flexDirection: 'row' },
    // The weekday under the steppers: words to read, textSecondary (never textMuted).
    weekday: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', color: c.textSecondary, textAlign: 'center', marginTop: spacing.xs },
});
