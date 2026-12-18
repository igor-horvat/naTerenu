import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import type { ThemeMode } from '../../providers/ThemeProvider';
import { warningFillOf } from '../../utils/tone';

// Task 53: Novi termin / Promjena termina on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The event form and Moj profil
// trenera"). The fonts at Srednja: useThemedStyles scales them by the Size setting; every height and gap is the blocks' own
// (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors, mode: ThemeMode) => StyleSheet.create({
    // The screen's root: no background, so the edge swipe on the first page shows the screen under it (App.tsx's top layer has none).
    root: { flex: 1 },
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // A one-question page: the question, and what it is about.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    about: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A failed save, right above Spremi termin (its danger colour, R10: the words say it).
    error: { fontSize: FONTS.second, lineHeight: 20, color: c.danger, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    note: { textAlignVertical: 'top' },
    // The clash card (task 16's, kept): its border a fill and keeps its amber (utils/tone.ts warningFillOf); its title's words the darker one.
    warn: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, borderWidth: 1, borderColor: warningFillOf(c, mode),
        paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs,
    },
    warnTitle: { color: c.warning, fontSize: FONTS.body, lineHeight: 21, fontWeight: '700' },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textBody },
    hint: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
});
