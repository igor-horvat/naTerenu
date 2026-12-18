import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 49: Termin on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Raspored and Termin"). The fonts at Srednja:
// useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes), none here. Words in
// textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    flex: { flex: 1, minWidth: 0 },
    loading: { marginTop: spacing.xl },
    // A list's heading ("Dolazi li?", "Bez odgovora"): a tile's label, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    // The page's notices: a refusal (danger), the outcome of a write ("Spremljeno. Obaviješteno: 14 (e-poštom: 2).").
    error: { fontSize: FONTS.second, lineHeight: 20, color: c.danger, marginHorizontal: spacing.xs },
    done: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // A one-question page: the question, and what happens.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    body: { fontSize: FONTS.body, lineHeight: 23, color: c.textBody, marginHorizontal: spacing.xs },
    about: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    label: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    // One person on Dolazi li? and Tko dolazi: text to read that ends in its buttons (R3's exception), in a card.
    person: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        ...sharedShadows.card,
    },
    personTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    name: { fontSize: FONTS.body, lineHeight: 21, fontWeight: '700', color: c.textPrimary },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    word: { fontWeight: '700' },
    // The 🩺 dot and its word ("Vrijedi", "Uskoro istječe", "Istekla", "Nema svjedodžbe").
    medical: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '45%' },
    medicalWord: { flexShrink: 1, fontSize: FONTS.second, lineHeight: 20, fontWeight: '600' },
});
