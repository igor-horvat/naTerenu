import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 61: Upis u klub on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "Upis u klub"; it drew the shared sheet of
// screens/ChildrenScreen/styles.ts and its own 24 pt ticks, 13 pt group titles and a hard-coded placeholder colour until then).
// The fonts at Srednja: useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes),
// none here. Words in textSecondary, never textMuted (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    row: { flexDirection: 'row' },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A problem, the sent request: in its tone (the screen colours it); the words say which.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginHorizontal: spacing.xs },
    label: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs, marginBottom: -spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    multiline: { textAlignVertical: 'top' },
    // The picked child, "Niste prijavljeni …", the club's intro, the texts' draft mark: text to read.
    noteBox: { alignSelf: 'stretch', backgroundColor: c.surfaceMuted, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs },
    noteText: { fontSize: FONTS.body, lineHeight: 22, color: c.textPrimary },
    // A consent's text (the API's, with its version): text to read (R3's exception), following Veličina, as Privole's.
    textCard: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        gap: spacing.sm, ...sharedShadows.card,
    },
    body: { fontSize: FONTS.body, lineHeight: 24, color: c.textBody },
    version: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
});
