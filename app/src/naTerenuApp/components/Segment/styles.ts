import { StyleSheet } from 'react-native';
import { radii, spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// The font at Srednja: useThemedStyles scales it by the Size setting; the height is the step's (useSizes).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    segment: {
        flexDirection: 'row', alignSelf: 'stretch', backgroundColor: c.surfaceMuted, borderRadius: radii.lg, padding: 3, gap: 3,
    },
    // Equal parts (flex 1 written out, so `partWords` can take its basis back to the words' width).
    part: {
        flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, paddingHorizontal: spacing.xs, alignItems: 'center', justifyContent: 'center',
        borderRadius: radii.md,
    },
    partWords: { flexBasis: 'auto' },
    pressed: { opacity: 0.6 },
    partOn: { backgroundColor: c.primary },
    // textPrimary on surfaceMuted: 14 : 1 light, 12 : 1 dark; white on primary 5.7 : 1, 5.2 : 1.
    text: { fontSize: FONTS.body, lineHeight: 20, fontWeight: '600', color: c.textPrimary, textAlign: 'center' },
    textOn: { color: c.onPrimary },
});
