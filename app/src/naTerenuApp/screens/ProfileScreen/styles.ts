import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 64: Profil on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć"; its own cards, 12 pt labels and
// 40 pt fields until then). The fonts at Srednja: useThemedStyles scales them by the Size setting; every height and gap is the
// blocks' own (useSizes: the photo's side and a field's height too), none here. Words in textSecondary (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // The photo or the initial (a circle; the screen gives its side).
    avatar: { backgroundColor: c.primarySurface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    avatarText: { fontSize: FONTS.tileValue, fontWeight: '800', color: c.textHeading },
    photoBox: { alignItems: 'center', paddingVertical: spacing.sm },
    // A line to read: "Klub se pojavi ovdje …", the offline hint, the devices' hint, a field's hint.
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // The notice and a failure, in their tone (the screen colours them); the words say it.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // Moje uloge u klubovima: the facts' heading.
    heading: { fontSize: FONTS.tileLabel, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', color: c.textSecondary, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    // A page's one question, and a field's label under it.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    label: { fontSize: FONTS.second, fontWeight: '600', color: c.textSecondary, marginTop: spacing.xs, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg,
    },
});
