import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 51: the attendance sheet on the one-hand blocks (docs/LAYOUT-ONE-HAND.md §2 "The attendance sheet and Dolasci"). The
// fonts at Srednja: useThemedStyles scales them by the Size setting; every height and gap is the blocks' own (useSizes,
// inline), none here. Words in textSecondary, never textMuted (4.5 : 1 and more, utils/__tests__/tone.test.ts).
// `PLAYER_PAD` is the player's card padding on each side: utils/sheetView.ts statusColumns measures the buttons' row inside it.
export const PLAYER_PAD = spacing.md;

export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    flex: { flex: 1, minWidth: 0 },
    loading: { marginTop: spacing.xl },
    // The answer's second line: the counts ("Prisutni 12 · kasne 1 · …"), right under the occurrence.
    counts: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', color: c.textSecondary, marginHorizontal: spacing.xs },
    // The page's notices: no connection (in its tone), an empty list.
    notice: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A list's heading ("Treneri prisutni"): a tile's label, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    // The unsent banner: its sentence in its tone's surface, its buttons (inCard) under it.
    banner: {
        alignSelf: 'stretch', borderRadius: CORNERS.small, borderWidth: 1, borderColor: c.warningBorder, backgroundColor: c.warningSurface,
        paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    },
    bannerFailed: { borderColor: c.dangerBorder, backgroundColor: c.dangerSurface },
    bannerText: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', color: c.textPrimary },
    // One player: text to read that ends in its buttons (R3's exception), in a card; an absent one on a red surface.
    player: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: PLAYER_PAD, paddingVertical: spacing.md,
        ...sharedShadows.card,
    },
    playerAbsent: { backgroundColor: c.dangerSurface },
    playerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, justifyContent: 'center' },
    name: { fontSize: FONTS.body, lineHeight: 21, fontWeight: '700', color: c.textPrimary },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    status: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '700', color: c.textSecondary },
    // The 🩺 dot and its word ("Vrijedi", "Uskoro istječe", "Istekla", "Nema svjedodžbe").
    medical: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '45%' },
    medicalWord: { flexShrink: 1, fontSize: FONTS.second, lineHeight: 20, fontWeight: '600' },
    // The status buttons' rows (two of two, or one of four) and the reason with Spremi beside it.
    buttonsRow: { flexDirection: 'row', alignSelf: 'stretch' },
    reasonRow: { flexDirection: 'row', alignItems: 'flex-end', alignSelf: 'stretch' },
    input: {
        fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    // A one-question page (the guest's search): the question, the field.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    about: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
});
