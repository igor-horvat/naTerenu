import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// Task 59: the child's clubs on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova"). The fonts
// at Srednja: useThemedStyles scales them by the Size setting (they were 13–16 pt); every height and gap is the blocks' own
// (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    flow: { alignSelf: 'stretch' },
    loading: { marginVertical: spacing.md },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A part's heading on the club's page ("Sljedeći termini"): a tile's label, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
});
