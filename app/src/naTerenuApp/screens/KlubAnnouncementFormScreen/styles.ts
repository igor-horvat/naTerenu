import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 56: Nova obavijest on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Announcements"). The fonts at Srednja: useThemedStyles
// scales them by the Size setting; the fields' heights come from useSizes (the bottom button's and the row's), none here. Words in
// textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    root: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // A one-question page: the question and its line.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // Naslov and Tekst: one question, two fields (§2), each with its label above it.
    label: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', color: c.textSecondary, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    textArea: { textAlignVertical: 'top' },
    // A state in its tone (a failed send): the tone's colour is set inline, the words say it.
    state: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // Why Pošalji is off, above it (as BottomButton's own `reason`, kept here for its testID `klub-announcement-blocked`).
    reason: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, textAlign: 'center', marginHorizontal: spacing.xs },
    // The preview's two lines on Kome?: words to read in a card.
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        gap: spacing.xs, ...sharedShadows.card,
    },
    cardTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading },
    cardLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
});
