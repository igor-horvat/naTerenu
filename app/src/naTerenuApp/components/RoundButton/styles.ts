import { StyleSheet } from 'react-native';
import type { AppColors } from '../../stylesheets/shared';

// The size is the button's own (useSizes, or what its place gives it); only the badge's count is a sheet's font.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    round: {
        alignItems: 'center', justifyContent: 'center', backgroundColor: c.headerSurface,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.headerOutline,
    },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.4 },
    active: { backgroundColor: c.primarySurface, borderColor: c.primaryBorder },
    glyph: { color: c.headerText, textAlign: 'center' },
    // The filled look (the composer's ↑): white on primary, 5.7 : 1 (5.2 dark).
    filled: { backgroundColor: c.primary, borderColor: c.primary },
    glyphFilled: { color: c.onPrimary, fontWeight: '700' },
    // The 🔔's count: white on `dangerFill` (5.6 : 1, 6.5 in dark); 12.5 pt is 11 at Small (the floor) and 15 at Large.
    badge: {
        position: 'absolute', top: -4, right: -4, minWidth: 20, minHeight: 20, borderRadius: 10, paddingHorizontal: 5,
        alignItems: 'center', justifyContent: 'center', backgroundColor: c.dangerFill, borderWidth: 1.5, borderColor: c.headerBackground,
    },
    badgeText: { color: c.onPrimary, fontSize: 12.5, lineHeight: 16, fontWeight: '700' },
    // A warning: a small dot on its top right, ringed in the bar's colour.
    dot: {
        position: 'absolute', top: 1, right: 1, width: 10, height: 10, borderRadius: 5, backgroundColor: c.danger,
        borderWidth: 1.5, borderColor: c.headerBackground,
    },
});
