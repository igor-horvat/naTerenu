import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors, type ThemeMode } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { linkColor } from '../../utils/tone';

// The font at Srednja: useThemedStyles scales it by the Size setting; the height is the button's own (useSizes).
export const makeStyles = (c: AppColors, mode: ThemeMode) => StyleSheet.create({
    wrap: { alignSelf: 'stretch' },
    bar: { flexDirection: 'row', alignSelf: 'stretch' },
    button: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: CORNERS.small, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    primary: { backgroundColor: c.primary },
    secondary: { backgroundColor: c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, ...sharedShadows.card },
    // In a card (`inCard`) the secondary look stands off the card's own surface: the muted surface and a border, no shadow.
    secondaryInCard: { backgroundColor: c.surfaceMuted, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border },
    danger: { backgroundColor: c.dangerFill },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.45 },
    text: { fontSize: FONTS.body, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
    // White on `primary`: 5.7 : 1 in light, 5.2 : 1 in dark.
    primaryText: { color: c.onPrimary },
    // Blue words on the surface (utils/tone.ts linkColor): 5.7 : 1 in light, 7.6 : 1 in dark.
    secondaryText: { color: linkColor(c, mode) },
    // White on `dangerFill`.
    dangerText: { color: c.onPrimary },
    // Why it is off, above it (§2: "off with its reason above it"): words to read, textSecondary.
    reason: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, textAlign: 'center', marginHorizontal: spacing.xs },
});
