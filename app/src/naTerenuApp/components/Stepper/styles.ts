import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// The fonts at Srednja: useThemedStyles scales them by the Size setting; the buttons' size is the step's (useSizes).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    stepper: {
        flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.large,
        paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.md + 2, ...sharedShadows.card,
    },
    middle: { flex: 1, minWidth: 0, alignItems: 'center' },
    value: { fontSize: FONTS.stepperValue, lineHeight: 34, fontWeight: '800', color: c.textPrimary, fontVariant: ['tabular-nums'], textAlign: 'center' },
    // Off ("Bez"): words, not a number, at the body's size.
    valueOff: { fontSize: FONTS.body + 2, lineHeight: 34, fontWeight: '700' },
    unit: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, textAlign: 'center' },
    button: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary },
    pressed: { opacity: 0.6 },
    off: { opacity: 0.35 },
    sign: { color: c.onPrimary, fontWeight: '600' },
});
