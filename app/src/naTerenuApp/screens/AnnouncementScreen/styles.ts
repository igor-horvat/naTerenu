import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 56: Obavijest on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Announcements"). The fonts at Srednja: useThemedStyles
// scales them by the Size setting (the body followed none until task 56: an inline 16 pt); every height and gap is the blocks'
// own (useSizes), none here. Words in textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    // A state in its tone (withdrawn, corrected): the tone's colour is set inline, the words say it.
    state: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '700', marginHorizontal: spacing.xs },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // The announcement's text: text to read (R3's exception), selectable, at the body size, following Veličina.
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        gap: spacing.xs, ...sharedShadows.card,
    },
    body: { fontSize: FONTS.body, lineHeight: 24, color: c.textBody },
    cardTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading },
    cardLine: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    // The withdraw page: the question, the field.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    label: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', color: c.textSecondary, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
