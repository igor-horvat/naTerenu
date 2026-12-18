import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 60: Moji klubovi on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Moji klubovi, Kod za povezivanje, Prijava kluba, the
// invitations"). The fonts at Srednja: useThemedStyles scales them by the Size setting (the join field's did not follow it); every
// height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A switch's refusal, a write's outcome: in its tone (the screen colours it); the words say which.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // A part's heading ("Klubovi vas i vaše djece", "Moji zahtjevi za upis"): a tile's label, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    // A club's name over its memberships.
    clubName: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginHorizontal: spacing.xs },
    // A one-question page's question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
