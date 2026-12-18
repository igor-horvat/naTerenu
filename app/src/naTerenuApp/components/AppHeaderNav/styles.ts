import { StyleSheet } from 'react-native';
import type { AppColors } from '../../stylesheets/shared';
import { GAP } from '../../stylesheets/sizes';

/**
 * Task 47 (weAndMe's task 52): the title grows with the phone's text size only to `HEADER_FONT_CAP` (ScreenHeader's 1.3×), the
 * round buttons' glyphs not at all (components/RoundButton), as iOS's own bar buttons; a long title shrinks to
 * `TITLE_MIN_SCALE` before it is cut (20 pt × 0.88 at Manja × 0.65 = 11.4 pt, above the 11 pt floor).
 */
export const HEADER_FONT_CAP = 1.3;
export const TITLE_MIN_SCALE = 0.65;
/** Between two round buttons: R4's 10 pt at every step (the scaled gap would be 9 at Manja). */
export const BUTTON_GAP = GAP;

// The heights are the step's (hooks/useSizes.ts useHeaderSizes), drawn inline; the fonts here are Srednja's, scaled by
// useThemedStyles.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    headerSafeArea: {
        backgroundColor: c.headerBackground,
    },
    // 16 at the sides; at 320 pt Poruke's and Izbornik's three 44 pt buttons (152 with their gaps) leave the title 136 pt,
    // and the longest title ("Na Terenu", "Messages", 20 pt bold: about 100 pt) fits without shrinking.
    header: {
        paddingHorizontal: 16,
        backgroundColor: c.headerBackground,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        // The bar used to be separated from content purely by being dark. Now that light
        // mode has light chrome, it needs an explicit edge; harmless in dark mode too.
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: c.headerBorder,
    },
    // The tab's title (Na Terenu, Raspored, Izbornik …): the screen's heading, on the left, larger than a pushed screen's 17 pt.
    title: {
        flex: 1,
        minWidth: 0,
        fontSize: 20,
        lineHeight: 25,
        fontWeight: '800',
        color: c.headerText,
    },
    buttons: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        flexShrink: 0,
    },
});
