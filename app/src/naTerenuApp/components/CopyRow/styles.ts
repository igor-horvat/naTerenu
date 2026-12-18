import { StyleSheet } from 'react-native';
import type { AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// Task 58: the value to copy, at the body size (Srednja; useThemedStyles scales it), the row's whole width.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    value: { fontSize: FONTS.body, lineHeight: 23, fontWeight: '700', color: c.textPrimary, fontVariant: ['tabular-nums'] },
});
