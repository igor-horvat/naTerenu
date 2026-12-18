import { StyleSheet } from 'react-native';
import type { AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

/** The bar is at least this high at every step (task 47; the bottom button's 50 at Srednja, 59 at Veća). */
export const MIN_BAR = 50;

// The fonts at Srednja (useThemedStyles scales them); the bar's and the two targets' heights are the step's, inline.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    // A row of its own in the column, right above the tab bar: the screen's content ends above it, so it covers nothing.
    // It wraps: the two buttons go under a line that is too long.
    bar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        rowGap: 6,
        paddingHorizontal: 16,
        paddingVertical: 6,
        backgroundColor: c.primarySurface,
        borderTopWidth: 1,
        borderTopColor: c.primaryBorder,
    },
    // The line takes what is left beside the buttons, but at least this much, or the buttons wrap under it. textBody on
    // primarySurface: 10.5 : 1 light, 11 dark.
    text: { flexGrow: 1, flexShrink: 1, flexBasis: 150, fontSize: FONTS.second, lineHeight: 20, color: c.textBody },
    actions: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' },
    // Kasnije: a plain word in textSecondary (5.0 : 1 on primarySurface, 6.6 in dark), with a 44 pt target round it.
    later: { minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
    laterText: { fontSize: FONTS.body, fontWeight: '600', color: c.textSecondary },
    // Ponovno pokreni: the bar's action, white on primary (5.7 : 1, 5.2 in dark); greyed while something waits.
    restart: { minWidth: 44, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary },
    restartText: { fontSize: FONTS.body, fontWeight: '700', color: c.onPrimary },
    pressed: { opacity: 0.7 },
    off: { opacity: 0.45 },
});
