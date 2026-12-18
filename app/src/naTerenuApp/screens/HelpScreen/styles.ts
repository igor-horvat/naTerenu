import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 64: Pomoć on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć"; cards, 10–12 pt chips, badges and
// hints, a 38.8 pt search and 40.8 pt buttons until then). The fonts at Srednja: useThemedStyles scales them by the Size setting;
// every height and gap is the blocks' own (useSizes: the search field's height is the bottom button's), none here. Words in
// textSecondary (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    // The search: a field as high as a bottom button, 🔎 in it, ✕ a round button beside the words.
    search: {
        flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingLeft: spacing.lg, paddingRight: spacing.xs,
    },
    searchIcon: { fontSize: FONTS.body, color: c.textSecondary },
    searchInput: { flex: 1, alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary },
    // A line to read: "2 od 4", "Ništa ne odgovara …", the thanks.
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A group's heading, an article's sections' headings.
    heading: { fontSize: FONTS.tileLabel, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', color: c.textSecondary, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    // "Počnite na: Izbornik" in an article's row.
    from: { fontSize: FONTS.second, color: c.textSecondary },
    // An article's summary, its steps and tips: text to read (R3's exception), at the body size.
    summary: { fontSize: FONTS.body, lineHeight: 23, color: c.textPrimary, marginHorizontal: spacing.xs },
    textCard: { backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
    text: { fontSize: FONTS.body, lineHeight: 23, color: c.textPrimary },
    // Je li ovo pomoglo?: the question, and Ne · Da side by side.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    pair: { flexDirection: 'row' },
});
