import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS, STRIPE_WIDTH } from '../../stylesheets/sizes';

// The fonts at Srednja: useThemedStyles scales them by the Size setting (stylesheets/sizes.ts). The height is the tile's own
// (useSizes, inline): never a height or minHeight here.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    tile: {
        alignSelf: 'stretch', justifyContent: 'center', backgroundColor: c.surface, borderRadius: CORNERS.large,
        paddingTop: spacing.md, paddingBottom: spacing.md, paddingLeft: spacing.lg, paddingRight: 40, ...sharedShadows.card,
    },
    half: { alignSelf: 'auto', flex: 1, minWidth: 0 },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.45 },
    // A person's stripe (`person`) down the left edge; the words move off it.
    withStripe: { paddingLeft: spacing.lg + STRIPE_WIDTH },
    stripe: {
        position: 'absolute', left: 0, top: 0, bottom: 0, width: STRIPE_WIDTH,
        borderTopLeftRadius: CORNERS.large, borderBottomLeftRadius: CORNERS.large,
    },
    // A second line's grey: textSecondary (never textMuted), 4.5 : 1 and more (utils/__tests__/tone.test.ts).
    label: { fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary },
    // R11: the value is never cut or shrunk; a bigger text makes the tile taller.
    value: { fontSize: FONTS.tileValue, lineHeight: 29, fontWeight: '700', color: c.textPrimary, marginTop: 2 },
    context: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginTop: 2 },
    slot: { marginTop: spacing.sm },
    // A picture on the left (an account's photo or initial), the words beside it.
    withPicture: { flexDirection: 'row', alignItems: 'center' },
    words: { flex: 1, minWidth: 0 },
    // The › on the right, in the middle of the tile's height, whatever it grew to.
    chevronBox: { position: 'absolute', right: spacing.lg, top: 0, bottom: 0, justifyContent: 'center' },
    chevron: { fontSize: 24, lineHeight: 28, color: c.textSecondary },
});
