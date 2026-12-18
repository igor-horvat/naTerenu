import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 59: Moja djeca on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova"). The fonts at
// Srednja: useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes), none here. Words
// in textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts). The old shared sheet, ./styles.ts, stays for
// the screens that still draw it (task 66 sweeps it).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    flow: { alignSelf: 'stretch' },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // The outcome of a write ("… je dodan(a).", a refusal): the screen colours it with its tone; the words say which.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // A part's heading ("Pregled po klubovima", "Pozivi koji čekaju"): a tile's label, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    // A one-question page's question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginHorizontal: spacing.xs },
    label: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs, marginBottom: -spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    // What I see as pratnja, the own account's state (A 227, 231): a state's words, on the page.
    noteBox: { alignSelf: 'stretch', backgroundColor: c.surfaceMuted, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
    noteText: { fontSize: FONTS.body, lineHeight: 22, color: c.textPrimary },
});
