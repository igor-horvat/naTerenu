/**
 * Poruke' Obavijesti and Ankete segments (task 55; docs/LAYOUT-ONE-HAND.md §2 "Poruke", §7.1 found 4 and 7, Appendix A.17
 * items 168–171), pure so it can be tested: what an announcement's and a poll's row says (the old 20 pt emoji and the 12 pt
 * inline ● became the Row's glyph and words: "Važno", "Novo", "čeka vaš odgovor"), the segment's state (a failed read said
 * "Još nema obavijesti." / "Nema anketa." and looked empty), and its bottom button.
 *
 * WHO SEES WHAT IS UNCHANGED: the rows are the API's (`/club-announcements/mine`, `/polls/mine`: never a poll for a helper);
 * ＋ Nova obavijest and ＋ Nova anketa are for the same writers as before (`mayAnnounce`: "Klub" mode and an active-club role
 * of president, secretary, coach or team manager; the API's write checks decide again on the form).
 */
import { isUnreadAnnouncement, type AnnouncementRow } from '@library/services/clubAnnouncementsService';
import { isOpenForMe, type PollRow } from '@library/services/glasService';
import { annWhen } from './announcements';
import type { ToneKind } from './tone';

type Tr = (key: string, options?: Record<string, unknown>) => string;

/** The roles that write announcements and polls from Poruke (the old screen's rule, moved here unchanged). */
export const ANNOUNCE_ROLES = ['president', 'secretary', 'coach', 'team_manager'] as const;

/** ＋ Nova obavijest / ＋ Nova anketa: "Klub" mode and one of the active club's roles above. */
export const mayAnnounce = (mode: string, roles: readonly string[]): boolean =>
    mode === 'klub' && roles.some((r) => (ANNOUNCE_ROLES as readonly string[]).includes(r));

export type MessagesSegment = 'chats' | 'announcements' | 'polls';

/** The segment's bottom button: a writer's ＋ Nova obavijest on Obavijesti, ＋ Nova anketa on Ankete; none on Razgovori. */
export const segmentAction = (segment: MessagesSegment, writer: boolean): 'announcement' | 'poll' | null => {
    if (!writer) return null;
    if (segment === 'announcements') return 'announcement';
    if (segment === 'polls') return 'poll';
    return null;
};

/** A Row's words, as the screen hands them over. */
export interface SegmentRowView {
    icon: string;
    title: string;
    line: string | null;
    strong: boolean;
    value: string | null;
    valueTone: ToneKind | null;
    valueLine: string | null;
}

/**
 * An announcement (A.17, 170): 📤 mine / 📣 to me, the title with 📎 when it has files, bold until opened, "ispravljeno",
 * "povučeno", "otvorilo 12/14" on mine (first: never cut), the club (with several), the author, when, the excerpt (none once
 * withdrawn: it is hidden); on the right "Važno" (in the danger tone) for an important one and "Novo" while unopened (the ● in words).
 */
export const announcementRow = (a: AnnouncementRow, showClub: boolean, t: Tr): SegmentRowView => {
    const unread = isUnreadAnnouncement(a);
    const important = a.IsImportant === 1;
    const marks = [a.CorrectedAt ? t('ann.correctedShort') : '', a.WithdrawnAt ? t('ann.withdrawnShort') : ''].filter(Boolean).join(' · ');
    // The state's words first ("ispravljeno · povučeno", "otvorilo 12/14"): a row's line has two lines, and they must not be cut.
    const detail = [marks, a.IsMine === 1 && a.Recipients !== null ? t('ann.seenShort', { n: a.Seen ?? 0, of: a.Recipients }) : '',
        showClub ? a.ClubName : '', a.AuthorName, annWhen(a.SentAt)].filter(Boolean).join(' · ');
    const excerpt = !a.WithdrawnAt && a.Excerpt ? a.Excerpt.replace(/\s+/g, ' ') : '';
    return {
        icon: a.IsMine === 1 ? '📤' : '📣',
        title: `${a.Title}${a.Files > 0 ? ' 📎' : ''}`,
        line: [detail, excerpt].filter(Boolean).join('\n') || null,
        strong: unread,
        value: important ? `❗ ${t('home.important')}` : unread ? t('home.new') : null,
        valueTone: important ? 'bad' : null,
        valueLine: important && unread ? t('home.new') : null,
    };
};

/**
 * A poll (A.17, 171): 📤 mine / 🗳️ asked of me, the question bold while it waits for me, "čeka vaš odgovor" first on its line (the
 * ● in words; as Početna's row), the club (with several), the author, its state (zatvorena · odgovorili ste · otvorena do …),
 * "odgovorilo 9 od 14" on mine, "savjetodavno" always (§4): the screen draws the line whole (`wrap`), so the notice is never cut.
 */
export const pollRow = (p: PollRow, showClub: boolean, t: Tr): SegmentRowView => {
    const open = isOpenForMe(p);
    const state = p.IsClosed === 1 ? t('polls.closed') : p.AnsweredAt ? t('polls.answered') : t('polls.openUntil', { when: annWhen(p.ClosesAt) });
    const line = [open ? t('polls.toAnswer') : '', showClub ? p.ClubName : '', p.AuthorName, state,
        p.IsMine === 1 && p.Recipients !== null ? t('polls.answeredOf', { a: p.Answered ?? 0, n: p.Recipients }) : '', t('polls.advisoryShort')]
        .filter(Boolean).join(' · ');
    return {
        icon: p.IsMine === 1 ? '📤' : '🗳️',
        title: p.Question,
        line: line || null,
        strong: open,
        value: null,
        valueTone: null,
        valueLine: null,
    };
};
