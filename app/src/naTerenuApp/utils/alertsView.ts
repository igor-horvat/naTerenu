/**
 * Obavijesti for one hand (task 64; docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", §7.1 found 1, 2, 4, 7 and 9, Appendix
 * A.35 items 317–321), worked out here so screens/AlertsScreen only draws it:
 *   * EACH ALERT A ROW: the kind as the title (the 35 kinds' words as before, "Obavijest" for any other), the message as its second
 *     line, the age as its value ("Upravo sad", "5min", "3h", "2d", as before) and, while unread, the title bold with **"Novo"** under
 *     the age, in words (it was a blue dot: colour alone);
 *   * a row opens **the alert's page**: the kind, its state in words and when it came, the whole text; **Otvori** for every kind the
 *     push opens (utils/alertTarget.ts, the one table), **Označi kao pročitano** while unread, **Više › Obriši** asking on the page;
 *   * **Označi sve pročitanim** the bottom button (it was the top bar's words), off with nothing unread and saying so;
 *   * A FAILED LOAD SAYS SO with a retry row and LEAVES THE BADGE AS IT WAS (it said "Još nema obavijesti." and set the 🔔's count and
 *     Izbornik's to 0); "Još nema obavijesti." only when the API sent none;
 *   * the swipe to the left stays a shortcut (R13): Pročitano at once, Obriši to the same question.
 * The writes are the old ones (read, read-all, delete); what the list shows after them is worked out here.
 * Tested in utils/__tests__/alertsView.test.ts.
 */
import type { NotificationItem } from '../services/notificationsService';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

/** Each kind's words (the old screen's `typeLabel`, kind by kind). */
export const ALERT_TYPE_KEY: Readonly<Record<NotificationItem['Type'], string>> = {
    club_role_added: 'app:alerts.typeClubRole',
    guardian_invite: 'app:alerts.typeGuardianInvite',
    guardian_added: 'app:alerts.typeGuardianAdded',
    guardian_removed: 'app:alerts.typeGuardianRemoved',
    guardian_changed: 'app:alerts.typeGuardianChanged',
    reminder: 'app:alerts.typeReminder',
    club_request_approved: 'app:alerts.typeClubRequestApproved',
    club_request_refused: 'app:alerts.typeClubRequestRefused',
    member_invite: 'app:alerts.typeMemberInvite',
    member_request: 'app:alerts.typeMemberRequest',
    member_request_decided: 'app:alerts.typeMemberRequestDecided',
    guardian_age18: 'app:alerts.typeGuardianAge18',
    signup_request: 'app:alerts.typeSignupRequest',
    signup_decided: 'app:alerts.typeSignupDecided',
    signup_question: 'app:alerts.typeSignupQuestion',
    slip_new: 'app:alerts.typeSlipNew',
    fee_reminder: 'app:alerts.typeFeeReminder',
    event_cancelled: 'app:alerts.typeEventCancelled',
    event_changed: 'app:alerts.typeEventChanged',
    rsvp_reminder: 'app:alerts.typeRsvpReminder',
    chat_report: 'app:alerts.typeChatReport',
    chat_concern: 'app:alerts.typeChatConcern',
    announcement: 'app:alerts.typeAnnouncement',
    announcement_corrected: 'app:alerts.typeAnnouncementCorrected',
    medical_reminder: 'app:alerts.typeMedicalReminder',
    medical_digest: 'app:alerts.typeMedicalDigest',
    background_reminder: 'app:alerts.typeBackgroundReminder',
    coach_warnings: 'app:alerts.typeCoachWarnings',
    coach_proposal: 'app:alerts.typeCoachProposal',
    coach_proposal_decided: 'app:alerts.typeCoachProposalDecided',
    poll: 'app:alerts.typePoll',
    club_export_ready: 'app:alerts.typeClubExportReady',
    club_export_failed: 'app:alerts.typeClubExportFailed',
    club_close_asked: 'app:alerts.typeClubCloseAsked',
    club_closed: 'app:alerts.typeClubClosed',
    booking_cancelled: 'app:alerts.typeBookingCancelled',
    lesson_booked: 'app:alerts.typeLessonBooked',
    lesson_cancelled: 'app:alerts.typeLessonCancelled',
    ladder_challenged: 'app:alerts.typeLadderChallenged',
    ladder_answered: 'app:alerts.typeLadderAnswered',
    ladder_deadline: 'app:alerts.typeLadderDeadline',
    ladder_result: 'app:alerts.typeLadderResult',
    ladder_disputed: 'app:alerts.typeLadderDisputed',
    ladder_decided: 'app:alerts.typeLadderDecided',
    ladder_moved: 'app:alerts.typeLadderMoved',
    tournament_partner: 'app:alerts.typeTournamentPartner',
    tournament_entry: 'app:alerts.typeTournamentEntry',
    tournament_draw: 'app:alerts.typeTournamentDraw',
    tournament_match: 'app:alerts.typeTournamentMatch',
    tournament_result: 'app:alerts.typeTournamentResult',
    tournament_disputed: 'app:alerts.typeTournamentDisputed',
    instalment_asked: 'app:alerts.typeInstalmentAsked',
    instalment_decided: 'app:alerts.typeInstalmentDecided',
    match_called: 'app:alerts.typeMatchCalled',
    match_result: 'app:alerts.typeMatchResult',
    vote_called: 'app:alerts.typeVoteCalled',
    vote_cancelled: 'app:alerts.typeVoteCancelled',
    vote_objection: 'app:alerts.typeVoteObjection',
    vote_objection_decided: 'app:alerts.typeVoteObjectionDecided',
    vote_reminder: 'app:alerts.typeVoteReminder',
    vote_result: 'app:alerts.typeVoteResult',
    session_round: 'app:alerts.typeSessionRound',
    volunteer_signup: 'app:alerts.typeVolunteerSignup',
    volunteer_decided: 'app:alerts.typeVolunteerDecided',
    volunteer_hours: 'app:alerts.typeVolunteerHours',
    volunteer_confirmation: 'app:alerts.typeVolunteerConfirmation',
    volunteer_report: 'app:alerts.typeVolunteerReport',
    volunteer_cancelled: 'app:alerts.typeVolunteerCancelled',
};

/** A kind's words, "Obavijest" for one this app does not know yet. */
export const alertTypeKey = (type: string): string =>
    (ALERT_TYPE_KEY as Readonly<Record<string, string>>)[type] ?? 'app:alerts.typeDefault';

/** How long ago, as the old row said it: "Upravo sad", "5min", "3h", "2d" (the minutes floored, then the hours, then the days). */
export function alertAge(iso: string, now: number, t: Tr): string {
    const diffMin = Math.floor((now - new Date(iso).getTime()) / 60000);
    if (!(diffMin >= 1)) return t('app:alerts.justNow');
    if (diffMin < 60) return `${String(diffMin)}${t('app:alerts.mAgo')}`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${String(diffH)}${t('app:alerts.hAgo')}`;
    return `${String(Math.floor(diffH / 24))}${t('app:alerts.dAgo')}`;
}

export const isUnread = (n: Pick<NotificationItem, 'IsRead'>): boolean => Number(n.IsRead) === 0;

/** A row: the kind, the message, the age, and "Novo" in words while unread (bold). */
export interface AlertRowView {
    title: string;
    line: string;
    value: string;
    valueLine: string | null;
    strong: boolean;
}
export const alertRow = (n: NotificationItem, now: number, t: Tr): AlertRowView => ({
    title: t(alertTypeKey(n.Type)),
    line: n.Message,
    value: alertAge(n.DateLC, now, t),
    valueLine: isUnread(n) ? t('app:alerts.unread') : null,
    strong: isUnread(n),
});

/** What the list shows: the first read's spinner, its failure (a retry row), "Još nema obavijesti.", or the rows. */
export type AlertsState = 'loading' | 'failed' | 'empty' | 'list';
export function alertsState(list: readonly NotificationItem[] | null, failed: boolean): AlertsState {
    if (list === null) return failed ? 'failed' : 'loading';
    return list.length === 0 ? 'empty' : 'list';
}

/**
 * The unread count the 🔔 and Izbornik show: set from a list that was read, never from a failure (null leaves the badge as it was:
 * the poll, hooks/useNotificationPolling, keeps it).
 */
export const unreadCountOf = (list: readonly NotificationItem[] | null): number | null =>
    (list === null ? null : list.filter(isUnread).length);

/** Označi sve pročitanim: off with nothing unread, and the reason says so. */
export const readAllReason = (list: readonly NotificationItem[] | null): string | null =>
    ((unreadCountOf(list) ?? 0) === 0 ? 'app:alerts.allRead' : null);

/** The alert's page: its kind as the answer, the state in words and when it came as its line. */
export const alertAnswer = (n: NotificationItem, when: string, t: Tr): { value: string; line: string } => ({
    value: t(alertTypeKey(n.Type)),
    line: `${isUnread(n) ? t('app:alerts.unread') : t('app:alerts.actionRead')} · ${when}`,
});

/** The list after a read, a read-all and a delete (the old screen's own updates). */
export const withRead = (list: readonly NotificationItem[], id: number): NotificationItem[] =>
    list.map((n) => (n.NotificationID === id ? { ...n, IsRead: 1 } : n));
export const withAllRead = (list: readonly NotificationItem[]): NotificationItem[] => list.map((n) => ({ ...n, IsRead: 1 }));
export const without = (list: readonly NotificationItem[], id: number): NotificationItem[] => list.filter((n) => n.NotificationID !== id);

/** The levels over the list: an alert's page, and its Obriši question (the swipe's Obriši opens the question alone). */
export type AlertLevel = { kind: 'alert'; id: number } | { kind: 'delete'; id: number };

/** Back from the question: to the alert's page when it came from there, else to the list; from the page, to the list. */
export const alertLevelsBack = (levels: readonly AlertLevel[]): AlertLevel[] | 'close' =>
    (levels.length > 0 ? levels.slice(0, -1) : 'close');

/** After a delete: the alert's page and its question go; nothing of the deleted alert stays open. */
export const afterDelete = (levels: readonly AlertLevel[], id: number): AlertLevel[] => levels.filter((l) => l.id !== id);

/** The swipe's two buttons: each a target of the row's height and at least 1.5 of it wide (they were 72 × 44 with 11 pt words). */
export const swipeButtonWidth = (rowHeight: number): number => Math.round(rowHeight * 1.5);
/** How far the row slides: Pročitano (while unread) and Obriši. */
export const swipeRevealWidth = (rowHeight: number, unread: boolean): number => swipeButtonWidth(rowHeight) * (unread ? 2 : 1);
