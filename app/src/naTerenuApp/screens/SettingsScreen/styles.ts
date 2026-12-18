import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 65: Postavke, its pages, O aplikaciji and Novosti on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Postavke, O aplikaciji,
// Obriši račun"; their own cards, 46 pt rows touching, 12 pt hints and 13 pt section titles until then). The fonts at Srednja:
// useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes: the avatar's side and a
// field's height too), none here. Words in textSecondary (4.5 : 1 and more), never textMuted. The page runs the app's width
// (task 47's 600 pt column on the web; components/Page draws the padding). components/ClubAnnouncementPrefs and the About
// screens share this sheet.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    // A section's title above its rows ("JEZIK", "PRIVATNOST", "RAČUN": the help's paths name them), as the Više group's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    // A line to read under a section or on a page (Obavijesti klubova' note, a lead, "Na Terenu 0.0.1").
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A failure in words (the danger colour; the words say it).
    error: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', color: c.danger, marginHorizontal: spacing.xs },
    // A page's one question, and a field's label under it.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    body: { fontSize: FONTS.body, lineHeight: 23, color: c.textBody, marginHorizontal: spacing.xs },
    bullet: { fontSize: FONTS.body, lineHeight: 23, color: c.textBody, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    },
    inputMultiline: { textAlignVertical: 'top' },

    // The account tile's picture (AccountCard.tsx): the photo, or the initial on the primary surface (as Izbornik's).
    avatar: { backgroundColor: c.primarySurface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    avatarText: { fontSize: FONTS.body, fontWeight: '800', color: c.textHeading },
    // Its lines, in the tile's slot: KLUB NK Primjer · Trener, DJECA Luka, Ema …
    accountFacts: {
        gap: spacing.xs, paddingTop: spacing.sm,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.headerBorder,
    },
    accountFact: { fontSize: FONTS.second, lineHeight: 20, color: c.textBody },
    accountFactLabel: { fontSize: FONTS.tileLabel, fontWeight: '700', color: c.textSecondary, letterSpacing: 0.3, textTransform: 'uppercase' },

    // Prikaz › Tema (task 46): the label and its Segment on a card of their own.
    themeCard: { backgroundColor: c.surface, borderRadius: CORNERS.large, padding: spacing.lg, gap: spacing.sm },
    fieldLabel: { fontSize: FONTS.body, color: c.textBody },

    // Novosti (WhatsNewScreen): an entry a card to read (no target); the running one says "Ova verzija" in words.
    entry: { backgroundColor: c.surface, borderRadius: CORNERS.large, padding: spacing.lg, gap: spacing.xs },
    entryCurrent: { borderWidth: 1, borderColor: c.primaryBorder },
    // Wraps (task 37): with large text "v0.0.1 update 2", the word and the date go to the next line rather than break the title.
    entryHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm, rowGap: spacing.xs },
    entryTitle: { fontSize: FONTS.body, fontWeight: '700', color: c.textHeading },
    entryCurrentWord: { fontSize: FONTS.tileLabel, fontWeight: '700', color: c.textSecondary },
    entryDate: { fontSize: FONTS.tileLabel, color: c.textSecondary },
    entryLine: { fontSize: FONTS.second, lineHeight: 21, color: c.textBody },
});
