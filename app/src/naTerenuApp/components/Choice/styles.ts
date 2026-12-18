import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// The fonts at Srednja: useThemedStyles scales them by the Size setting; the height is the step's (useSizes).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    choice: {
        alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface,
        borderRadius: CORNERS.large, borderWidth: 2, borderColor: c.border, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
        ...sharedShadows.card,
    },
    half: { alignSelf: 'auto', flex: 1, minWidth: 0 },
    chosen: { backgroundColor: c.primary, borderColor: c.primary },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.45 },
    label: { fontSize: FONTS.choice, lineHeight: 22, fontWeight: '700', color: c.textPrimary, textAlign: 'center' },
    // White on primary: 5.7 : 1 in light, 5.2 : 1 in dark.
    labelChosen: { color: c.onPrimary },
    // A picture on the left of the label (a person's colour).
    withPicture: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, textAlign: 'center', marginTop: 2 },
    lineChosen: { color: c.onPrimary },
});
