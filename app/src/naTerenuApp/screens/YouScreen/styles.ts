import { StyleSheet } from 'react-native';
import type { AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// Task 48: Izbornik on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Izbornik"): the account tile, the mode tile, rows,
// Više, Što je ovo?. The fonts at Srednja: useThemedStyles scales them by the Size setting; every height and gap is the
// blocks' own (useSizes), the avatar's too (inline).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    // The mode tile and the rows under it ("Klub": Promijeni klub, Otvori konzolu), the gap the step's (inline).
    group: { alignSelf: 'stretch' },
    // The account tile's picture: the photo, or the initial on the primary surface (as Postavke' card).
    avatar: { backgroundColor: c.primarySurface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    avatarText: { fontSize: FONTS.body, fontWeight: '800', color: c.textHeading },
});
