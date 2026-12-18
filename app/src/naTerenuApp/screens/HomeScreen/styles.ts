import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// Task 48: Početna on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Početna"). The fonts at Srednja: useThemedStyles scales
// them by the Size setting; every height and gap is the blocks' own (useSizes), none here. Words in textSecondary, never
// textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    // The greeting: one line of text under the header, not a target.
    greeting: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginHorizontal: spacing.xs },
    // Za koga's note under its Segment ("Prikazano: Luka." and the helper's note).
    note: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A group of blocks that sit together (the occurrence tile and its buttons, a list's rows).
    group: { alignSelf: 'stretch' },
    // A list's heading ("Obavijesti kluba (3)", "Otvorene ankete (1)"): a tile's label, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    // The poll's notice under its heading (on every screen that shows a poll).
    headingLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A notice's page (an inner level): its heading and its text to read.
    pageHeading: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    pageText: { fontSize: FONTS.body, lineHeight: 24, color: c.textBody, marginHorizontal: spacing.xs },
    pageError: { fontSize: FONTS.second, lineHeight: 20, color: c.danger, marginHorizontal: spacing.xs },
});
