import { StyleSheet } from 'react-native';
import type { AppColors } from '../../stylesheets/shared';
import { GAP } from '../../stylesheets/sizes';

/**
 * The bar's height and its buttons' are the step's (task 47: hooks/useSizes.ts `useHeaderSizes`, 44 pt and its padding at
 * Srednja; `BAR_HEIGHT`, 52 with 38 pt buttons, until then), drawn inline; the fonts here are Srednja's, scaled by
 * useThemedStyles. Only the ‹ drawing has sizes of its own.
 */
/** Between two buttons on a side: R4's 10 pt at every step (it was 8). */
export const GROUP_GAP = GAP;

export const makeStyles = (c: AppColors) => StyleSheet.create({
    bar: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: c.headerBackground,
        paddingHorizontal: 10,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.headerBorder,
    },
    side: { flexDirection: 'row', alignItems: 'center' },
    sideRight: { justifyContent: 'flex-end' },
    group: { flexDirection: 'row', alignItems: 'center', gap: GROUP_GAP },
    titleBox: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 6 },
    title: { color: c.headerText, fontSize: 17, fontWeight: '700' },

    // Back: a tinted pill, as high as the round buttons (inline).
    pill: {
        paddingHorizontal: 14,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        backgroundColor: c.headerSurface,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.headerOutline,
    },
    backPill: { paddingLeft: 12 },
    pillText: { color: c.headerText, fontSize: 17, fontWeight: '600' },
    // ‹ drawn as two borders of a turned square, so it sits in the middle on every font.
    chevron: {
        width: 10, height: 10, marginLeft: 3, marginRight: 7,
        borderLeftWidth: 2.5, borderBottomWidth: 2.5, borderColor: c.headerText,
        transform: [{ rotate: '45deg' }],
    },
    tintPressed: { backgroundColor: c.headerActive },

    disabled: { opacity: 0.4 },
});
