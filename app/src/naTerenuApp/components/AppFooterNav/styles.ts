import { StyleSheet } from 'react-native';
import type { AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS, MIN_TARGET } from '../../stylesheets/sizes';

/**
 * Task 47 (weAndMe's task 52, TempoLab's task 109): how far the bar's words grow with the phone's text size (Dynamic Type);
 * its glyphs do not grow, as iOS's own tab bar's do not. A place's height is fixed by Postavke › Prikaz › Veličina, so a
 * label at the largest sizes would not fit under its glyph: at ×1.2 the 12 pt label and the 24 pt glyph still fit a 52 pt place.
 */
export const TAB_FONT_CAP = 1.2;

// The glyph's size at Srednja: useThemedStyles scales it by Veličina. A place's height and the labels' size (11 pt at the
// least, stylesheets/sizes.ts) are drawn inline from the step.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    bar: {
        backgroundColor: c.headerBackground,
        borderTopWidth: 1,
        borderTopColor: c.headerBorder,
        paddingHorizontal: 4,
    },
    // "Klub" mode: the whole bar in the club colour (a fill), its words white (5.7 : 1 light, 5.2 dark).
    barKlub: {
        backgroundColor: c.primary,
        borderTopColor: c.primary,
    },
    // Offline mode: the whole bar red, its words white (5.6 : 1 light, 6.5 dark).
    barOffline: {
        backgroundColor: c.dangerFill,
        borderTopColor: c.dangerFill,
    },
    places: {
        flexDirection: 'row',
    },
    // A place is as wide as its label and the bar's leftover shared out (Yoga shrinks them all alike when the labels do not
    // fit, then a label shrinks to 11 pt), never narrower than a 44 pt target; 4 pt on each side keeps two labels apart.
    // Four places of "Početna · Raspored · Poruke · Izbornik" fit at 320 pt at every step without shrinking (task 47).
    tab: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 'auto',
        minWidth: MIN_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
        borderRadius: CORNERS.small,
    },
    // The open place on the white bar: `headerActive` under `headerText` words (12.5 : 1 light, 15.3 dark), bold.
    activeTab: {
        backgroundColor: c.headerActive,
    },
    // The open place on a coloured bar: a darker shade of the bar under its white words (8 : 1 or more), bold.
    activeTabOnStatus: {
        backgroundColor: 'rgba(0,0,0,0.22)',
    },
    tabIcon: {
        fontSize: FONTS.tabIcon,
        lineHeight: 29,
        textAlign: 'center',
    },
    // ☰ is a text glyph, not an emoji: it takes the label colour and needs to be
    // bolder to sit level with the emoji beside it.
    menuIcon: {
        color: c.headerText,
        fontWeight: '700',
    },
    // The labels' words: `headerTextMuted` on the bar (5.4 : 1 light since task 47, which darkened it from #8a91a1 as
    // weAndMe's task 52 did; 6.3 dark); the open one `headerText`.
    tabLabel: {
        color: c.headerTextMuted,
        textAlign: 'center',
        fontWeight: '600',
    },
    activeTabLabel: {
        color: c.headerText,
        fontWeight: '800',
    },
    // On a coloured bar every word is white.
    onStatus: {
        color: c.onPrimary,
    },
    // OFFLINE, over the places, in the bar's white words (it was a 0.22-alpha watermark behind them).
    offlineWord: {
        color: c.onPrimary,
        fontWeight: '800',
        letterSpacing: 1,
        textAlign: 'center',
        marginBottom: 2,
    },
});
