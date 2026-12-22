/**
 * WHERE AN ALERT OPENS (task 64; docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", §7.1 found 9, Appendix A.35 item 319):
 * ONE table for a tapped push (App.tsx `onPushOpened`) and for Obavijesti' **Otvori** (screens/AlertsScreen), moved here unchanged
 * from App.tsx's push handler. Until task 64 the list had a table of its own that left three kinds the push opens untappable
 * (club_request_refused → Prijava kluba, medical_digest → Liječničke svjedodžbe, coach_proposal_decided → Moj profil trenera); now
 * both read this one, so what a push opens, the alert's page opens too.
 *
 * `refID` is what the API's Notifications.RefID (and the push's `data.refID`) holds for the kind: the member, the event, the
 * announcement, the poll, the report, the concern; a kind that needs one opens nothing without it (> 0). A chat message's push
 * carries its conversation (`conversationID`), never an alert row. Every other kind -- reminder, member_request (the board's:
 * answered in the console), background_reminder, coach_warnings, coach_proposal (the board's: the console's Uprava),
 * club_export_*, club_close_asked, club_closed, guardian_age18 is "guardian_*" -- opens what this says or nothing: a push of
 * such a kind opens Obavijesti (App.tsx).
 *
 * Who may see the screen it opens is unchanged: the push opened it for the same alert, and the screen and the API decide
 * (Liječničke svjedodžbe reads, and logs, exactly as when opened from Izbornik).
 *
 * Pure (a type import of the stack's entry only), tested in utils/__tests__/alertTarget.test.ts.
 */
import type { NavScreen } from '../stores/useAppNavigationStore';

/** What an alert opens: a pushed screen (AppContent's `pushScreen`), or a conversation (AppContent's `openConversation`). */
export type AlertTarget = { push: NavScreen } | { conversationID: number };

const idOf = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
};

/** The kinds that open where the alert is answered, whatever their RefID: the screen holds the list. */
const NO_ID: Readonly<Record<string, NavScreen>> = {
    club_role_added: { screen: 'clubs' },
    club_request_approved: { screen: 'clubs' },
    club_request_refused: { screen: 'clubRequest' },
    member_invite: { screen: 'children' },
    signup_decided: { screen: 'clubs' },
    signup_question: { screen: 'clubs' },
    signup_request: { screen: 'klubSignups' },
    medical_digest: { screen: 'klubMedical' },
    coach_proposal_decided: { screen: 'klubCoachProfile' },
};

/**
 * Where an alert of `type` opens, or null (nothing to open: the alert is read on its own page; a push of it opens Obavijesti).
 * The push's table as it was in App.tsx, kind by kind.
 */
export function alertTarget(type: string | null | undefined, refID?: unknown, conversationID?: unknown): AlertTarget | null {
    const kind = type ?? '';
    const ref = idOf(refID);
    if (NO_ID[kind]) return { push: NO_ID[kind] };
    // A club tied a member record to me, a child turns 18, a guardian link made / changed / ended -> "Moja djeca".
    if (kind.startsWith('guardian_')) return { push: { screen: 'children' } };
    // Task 10: my request was answered -> that membership (refID = the member record). Task 20: a medical reminder -> the same.
    if ((kind === 'member_request_decided' || kind === 'medical_reminder') && ref) return { push: { screen: 'membership', memberID: ref } };
    // Task 13: a new slip, task 15: a fee's reminder -> that member's Članarine.
    if ((kind === 'slip_new' || kind === 'fee_reminder') && ref) return { push: { screen: 'fees', memberID: ref } };
    // Task 16: a changed or cancelled event, an RSVP reminder -> that event with my next occurrences of it.
    if ((kind === 'event_cancelled' || kind === 'event_changed' || kind === 'rsvp_reminder') && ref) return { push: { screen: 'event', eventID: ref } };
    // Task 18: a chat message's push -> Poruke with that conversation; a reported message or a concern -> Zaštita djece, at it.
    if (kind === 'chat_message' && idOf(conversationID)) return { conversationID: idOf(conversationID) };
    if (kind === 'chat_report' && ref) return { push: { screen: 'klubSafeguarding', reportID: ref } };
    if (kind === 'chat_concern' && ref) return { push: { screen: 'klubSafeguarding', concernID: ref } };
    // Task 19: a club's announcement, or its correction -> that announcement. Task 24: a club's poll -> that poll.
    if ((kind === 'announcement' || kind === 'announcement_corrected') && ref) return { push: { screen: 'announcement', announcementID: ref } };
    if (kind === 'poll' && ref) return { push: { screen: 'poll', pollID: ref } };
    // Task 70: a court booking the club cancelled -> that booking (its reason, the club's contact).
    if (kind === 'booking_cancelled' && ref) return { push: { screen: 'booking', bookingID: ref } };
    // Task 72: a private lesson booked with me (the coach) or cancelled (the players' adults, the coach) -> that lesson.
    if ((kind === 'lesson_booked' || kind === 'lesson_cancelled') && ref) return { push: { screen: 'lesson', lessonID: ref } };
    // Task 73: a ladder challenge made, answered, near its deadline, a result to confirm, disputed, decided -> that challenge; a hand
    // move by the board -> that ladder.
    if ((kind === 'ladder_challenged' || kind === 'ladder_answered' || kind === 'ladder_deadline' || kind === 'ladder_result' || kind === 'ladder_disputed'
        || kind === 'ladder_decided') && ref) return { push: { screen: 'challenge', challengeID: ref } };
    if (kind === 'ladder_moved' && ref) return { push: { screen: 'ladder', ladderID: ref } };
    // Task 74: a partner's question, an entry answered or withdrawn -> that tournament; a draw made -> that event; a match set on a
    // court, a result to confirm or confirmed, a dispute (the board's) -> that match.
    if ((kind === 'tournament_partner' || kind === 'tournament_entry') && ref) return { push: { screen: 'tournaments', tournamentID: ref } };
    if (kind === 'tournament_draw' && ref) return { push: { screen: 'tournaments', eventID: ref } };
    if ((kind === 'tournament_match' || kind === 'tournament_result' || kind === 'tournament_disputed') && ref) return { push: { screen: 'tournamentMatch', matchID: ref } };
    return null;
}
