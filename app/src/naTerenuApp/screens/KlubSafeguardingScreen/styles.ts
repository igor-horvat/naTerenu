import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 63: Zaštita djece on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The board's records"; it drew Poruke's sheet,
// screens/MessagesScreen/styles.ts, until then). The fonts at Srednja: useThemedStyles scales them by the Size setting; every height
// and gap is the blocks' own (useSizes; a photo's side from the tile's height), none here. Words in textSecondary (4.5 : 1 and more).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    // A line to read: the conversation, "obrisana nakon prijave", the note, who handled it, "Nema.".
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // "Poruka: Marko M., 12. 11. 2026. 14:05" above the message's text.
    label: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', color: c.textSecondary, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    // The message, the concern, the kept copy: text to read (R3's exception), at the body size.
    body: {
        fontSize: FONTS.body, lineHeight: 23, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    },
    // A failure in its tone (the screen colours it); the words say it.
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    photos: { flexDirection: 'row', flexWrap: 'wrap' },
    photo: { borderRadius: CORNERS.small, backgroundColor: c.surfaceMuted },
    // Što je učinjeno: the level's one question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small, textAlignVertical: 'top',
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
