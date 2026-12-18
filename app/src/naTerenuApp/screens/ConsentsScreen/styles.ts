import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 58: Privole on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole"). The fonts at Srednja:
// useThemedStyles scales them by the Size setting (the texts were 13 pt, the version 11, the state 12); every height and gap is
// the blocks' own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    flow: { alignSelf: 'stretch' },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginHorizontal: spacing.xs, marginTop: spacing.sm },
    // A purpose as the question (one per screen).
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginHorizontal: spacing.xs },
    choices: { flexDirection: 'row', alignSelf: 'stretch' },
    // A purpose's state under its row's title ("da, od 12. 11. 2026. · Ana Horvat"): the screen colours it with its tone.
    stateText: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    // Why I only read (A 209): a state's words, on the page.
    note: { alignSelf: 'stretch', backgroundColor: c.surfaceMuted, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
    noteText: { fontSize: FONTS.body, lineHeight: 22, color: c.textPrimary },
    // A consent's text: text to read (R3's exception), the API's, following Veličina.
    textCard: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        gap: spacing.sm, ...sharedShadows.card,
    },
    body: { fontSize: FONTS.body, lineHeight: 24, color: c.textBody },
    version: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    // Povijest: one card, a line per row (every row stays).
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs,
        ...sharedShadows.card,
    },
    item: { paddingVertical: spacing.sm + 2, gap: 2 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider },
    itemTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', color: c.textPrimary },
    itemLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
});
