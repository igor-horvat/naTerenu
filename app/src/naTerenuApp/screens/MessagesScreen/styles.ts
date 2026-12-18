import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// Task 66 (R4, docs/LAYOUT-ONE-HAND.md §7.3): the sizes of their own left here, and why (`__tests__/sizesLeft.test.ts` lists them).
// The thread -- the day and system lines, the bubbles with their sender, time, ticks, quotes and reactions, the typing line, the
// notices and the errors under it, the message's page text -- keeps task 54's sizes (§2 "Poruke": a messenger's reading text, none
// under 12.5 pt, scaled by the Size through useThemedStyles as FONTS are): a bubble is not a row or a tile. The photos (220, 108,
// the composer's 64 pt thumbnails, the "+N" over them) are pictures; the composer's field grows to 160 pt, then scrolls. The pages
// rebuilt in task 55 (O razgovoru, Nova poruka, the poll form, the segments) take FONTS.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    content: { padding: 16, paddingBottom: 24 },
    error: { color: c.danger, fontSize: 13, marginBottom: 12 },
    empty: { color: c.textMuted, fontSize: 14, textAlign: 'center', marginTop: 28 },
    hint: { color: c.textMuted, fontSize: 12.5, lineHeight: 17, marginTop: 6 },


    // ---- the list: Row blocks (task 54) ----
    // A muted chat still counts, greyed.
    avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: c.primarySurface },
    avatarText: { color: c.textPrimary, fontWeight: '700' },

    // ---- the thread ----
    dayLine: { alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: c.surfaceMuted, marginVertical: 8 },
    // Task 54: the day lines and the system lines at 13 pt (§2), in textSecondary (they were textMuted, 3.2 : 1)
    dayLineText: { color: c.textSecondary, fontSize: 13, fontWeight: '600' },
    systemLine: { alignSelf: 'center', maxWidth: '85%', marginVertical: 6 },
    systemText: { color: c.textSecondary, fontSize: 13, textAlign: 'center', fontStyle: 'italic' },

    // A bubble with its reactions' line under it (task 54: a column; the line sat beside the bubble).
    bubbleRow: { flexDirection: 'column', alignItems: 'flex-start', marginBottom: 8 },
    bubbleRowMine: { alignItems: 'flex-end' },
    bubble: {
        maxWidth: '82%', backgroundColor: c.surface,
        borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9,
    },
    bubbleMine: { backgroundColor: c.primary },
    bubbleWide: { width: '82%' },
    // Task 54: somebody else's poll on the muted surface, so its option rows (Row blocks, on the surface) stand apart.
    bubblePoll: { backgroundColor: c.surfaceMuted },
    bubbleDeleted: { backgroundColor: 'transparent', borderWidth: 1, borderColor: c.border },
    senderName: { color: c.primaryStrong, fontSize: 12.5, fontWeight: '700', marginBottom: 2 },
    bubbleText: { color: c.textPrimary, fontSize: 15, lineHeight: 20 },
    bubbleTextMine: { color: c.onPrimary },
    deletedText: { color: c.textMuted, fontSize: 14, fontStyle: 'italic' },
    metaRow: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', columnGap: 4, marginTop: 3 },
    bubbleTime: { color: c.textMuted, fontSize: 12.5 },
    bubbleTimeMine: { color: c.onPrimary, opacity: 0.75 },
    tick: { color: c.onPrimary, opacity: 0.75, fontSize: 12.5, fontWeight: '700' },
    tickRead: { opacity: 1 },

    quote: { borderLeftWidth: 3, borderLeftColor: c.primary, backgroundColor: c.surfaceMuted, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, marginBottom: 6 },
    quoteMine: { borderLeftColor: c.onPrimary, backgroundColor: 'rgba(255,255,255,0.18)' },
    quoteName: { color: c.primaryStrong, fontSize: 12.5, fontWeight: '700' },
    quoteNameMine: { color: c.onPrimary },
    quoteText: { color: c.textSecondary, fontSize: 13 },
    quoteTextMine: { color: c.onPrimary, opacity: 0.85 },

    photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginBottom: 4 },
    photoOne: { width: 220, height: 220, borderRadius: 10, backgroundColor: c.surfaceMuted },
    photoMany: { width: 108, height: 108, borderRadius: 8, backgroundColor: c.surfaceMuted },
    photoMore: { ...StyleSheet.absoluteFill, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
    photoMoreText: { color: '#fff', fontSize: 22, fontWeight: '700' },

    // A poll or a reminder: a card inside the bubble, on the bubble's own colour.
    cardTitle: { color: c.textPrimary, fontSize: 15, fontWeight: '700', marginBottom: 2 },
    cardTitleMine: { color: c.onPrimary },
    cardMetaMine: { color: c.onPrimary, opacity: 0.8 },
    // A chat poll's lines (Jedan odgovor, the notice, Glasalo): textSecondary (cardMeta's textMuted read 3.2 : 1).
    pollMeta: { color: c.textSecondary, fontSize: 13, marginBottom: 6 },

    // ---- composer ----
    composerWrap: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider, backgroundColor: c.headerBackground },
    // Task 54: ＋ and ↑ are RoundButtons (44 pt), the field's height the bottom button's (useSizes, inline), 10 apart (inline)
    composer: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 8 },
    composerInput: {
        flex: 1, maxHeight: 160, backgroundColor: c.surfaceMuted, borderRadius: 22,
        paddingHorizontal: 14, paddingTop: 13, paddingBottom: 13, color: c.textPrimary, fontSize: 16, lineHeight: 21,
    },
    replyBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8 },
    replyBarBody: { flex: 1, borderLeftWidth: 3, borderLeftColor: c.primary, paddingLeft: 8 },
    stagedRow: { paddingHorizontal: 12, paddingTop: 8 },
    stagedItem: { alignItems: 'center' },
    stagedThumb: { width: 64, height: 64, borderRadius: 8, backgroundColor: c.surfaceMuted },

    // ---- full-screen pictures (task 55: ✕, ‹ Prethodna and Sljedeća › are blocks; the words at the blocks' sizes) ----
    viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
    viewerPage: { alignItems: 'center', justifyContent: 'center' },
    viewerImage: { width: '100%', height: '80%' },
    viewerTop: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg },
    viewerCount: { color: '#fff', fontSize: FONTS.second, fontWeight: '600' },
    viewerBottom: { position: 'absolute', left: 0, right: 0, paddingHorizontal: spacing.lg, gap: spacing.md },
    viewerCaption: { color: '#fff', fontSize: FONTS.second, lineHeight: 20, textAlign: 'center' },
    viewerFailed: { position: 'absolute', left: spacing.lg, right: spacing.lg, color: '#fff', fontSize: FONTS.body, lineHeight: 22, textAlign: 'center' },

    // ---- task 18: reactions, the club filter, notices ----
    notice: { backgroundColor: c.warningSurface, borderRadius: 10, padding: 10, marginHorizontal: 12, marginBottom: 8 },
    noticeText: { color: c.warning, fontSize: 13, lineHeight: 18 },
    typing: { color: c.textSecondary, fontSize: 13, fontStyle: 'italic', paddingHorizontal: 16, marginBottom: 4 },

    // ---- task 54: the reactions under a bubble as text, the message's page, the report's line on the thread ----
    reactionsText: { color: c.textSecondary, fontSize: 13, marginTop: 4, marginHorizontal: 8 },
    reactionsTextMine: { textAlign: 'right' },
    messageCard: { backgroundColor: c.surface, borderRadius: 12, padding: 14, gap: 8, ...sharedShadows.card },
    messageText: { color: c.textPrimary, fontSize: 16, lineHeight: 22 },
    messageMeta: { color: c.textSecondary, fontSize: 15 },
    question: { color: c.textHeading, fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', marginTop: 8, marginHorizontal: 4 },
    choicePair: { flexDirection: 'row' },
    loading: { marginTop: 24 },
    reportedLine: { backgroundColor: c.successSurface, borderRadius: 10, padding: 10, marginHorizontal: 12, marginBottom: 8 },
    reportedTitle: { color: c.success, fontSize: 15, fontWeight: '700' },
    reportedBody: { color: c.textPrimary, fontSize: 13, lineHeight: 18, marginTop: 2 },

    // ---- task 55: O razgovoru, Nova poruka, the chat's poll form, the segments (fonts at Srednja from FONTS; heights from
    // useSizes, inline; words in textSecondary or stronger, never textMuted) ----
    // The rules' words that stay on the page as text (§4: the roster hint, the minors' card, rule 2's 🔒, rule 1's hint).
    ruleCard: { backgroundColor: c.surfaceMuted, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
    ruleText: { color: c.textSecondary, fontSize: FONTS.second, lineHeight: 20 },
    // A page's sentence (no club, nothing to add, the minor's page), and a failure right above its button.
    pageText: { color: c.textSecondary, fontSize: FONTS.second, lineHeight: 20, marginHorizontal: spacing.xs },
    pageError: { color: c.danger, fontSize: FONTS.second, lineHeight: 20, marginHorizontal: spacing.xs },
    // A typed answer (the name, the search, the poll's question and answers): as the event form's field.
    field: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    fieldMulti: { textAlignVertical: 'top' },
    fieldRow: { flexDirection: 'row', alignItems: 'center' },
    fieldFlex: { flex: 1 },
    // "Anketa: savjetodavno, nije odluka kluba" as the Ankete segment's line (§4, word for word).
    segmentNotice: { color: c.textPrimary, fontSize: FONTS.second, lineHeight: 20, fontWeight: '800', marginHorizontal: spacing.xs },
});

export type MessagesStyles = ReturnType<typeof makeStyles>;
