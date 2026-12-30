import { useApiClient } from '@library/providers';
import type { ApiResponse } from '@library/types';

/**
 * The notification inbox (the alerts): four calls, matching the API's `notifications`
 * module. The socket (`notification:new`) and a push bring new ones; this reads the list.
 */
export interface NotificationItem {
    NotificationID: number;
    FromUserID: number | null;
    FromName: string | null;
    FromSurname: string | null;
    // Mirrors the ENUM in api/mysql/tables/29_Notifications.sql: a club role given (RefID = the club; Message = its
    // name), a guardian link made / ended / changed (RefID = the child's person), an invitation to a child waiting for
    // my answer (guardian_invite), a reminder from the queue. Later tasks add theirs.
    Type: 'club_role_added' | 'guardian_added' | 'guardian_invite' | 'guardian_removed' | 'guardian_changed' | 'reminder'
        | 'club_request_approved' | 'club_request_refused'
        // Task 10: a club tied a member record to me (RefID = the invitation), a guardian's request reached the board
        // (RefID = the club), my request was answered (RefID = the MemberID), a child of mine turns 18 in 30 days.
        | 'member_invite' | 'member_request' | 'member_request_decided' | 'guardian_age18'
        // task 11: a sign-up request for the board; the club's answer or question to its sender (RefID = the request)
        | 'signup_request' | 'signup_decided' | 'signup_question'
        // task 13: a new slip for a member whose fees I pay (RefID = the MemberID; 'NK Primjer: Luka H., 36,00 €')
        | 'slip_new'
        // task 15: a reminder / an overdue notice of a fee I pay (RefID = the member)
        | 'fee_reminder'
        // task 16: an event of my people (or my group) changed or was cancelled; "Dolazi li …?" (RefID = the event)
        | 'event_cancelled' | 'event_changed' | 'rsvp_reminder'
        // task 18: a reported chat message, a concern (RefID = the report / the concern; the message is the club's name)
        | 'chat_report' | 'chat_concern'
        // task 19: a club's announcement reached me; one I had opened was corrected (RefID = the announcement)
        | 'announcement' | 'announcement_corrected'
        // task 20: a medical certificate is needed by a day (RefID = the member); the weekly counts to staff (RefID = the club)
        | 'medical_reminder' | 'medical_digest'
        // task 21: the president's criminal-record counts / a ban step's day, the secretary's coach-register count (RefID = the
        // club), a coach's proposal to the board, its answer to the coach (RefID = the club)
        | 'background_reminder' | 'coach_warnings' | 'coach_proposal' | 'coach_proposal_decided'
        // task 24: a club's poll reached you (the message starts with the advisory notice)
        | 'poll'
        // task 26: the club's export (ZIP) is ready / failed (RefID = the export; the message is the club: download it in the console's
        // Postavke kluba › Izvoz), a closing request (our admin; RefID = the request), the club closed (its board; RefID = the club)
        | 'club_export_ready' | 'club_export_failed' | 'club_close_asked' | 'club_closed'
        // task 70: a court booking the club cancelled (RefID = the booking; the message says which and why)
        | 'booking_cancelled'
        // task 72: a private lesson booked with me (the coach), a lesson cancelled (the players' adults, the coach; RefID = the lesson)
        | 'lesson_booked' | 'lesson_cancelled'
        | 'ladder_challenged' | 'ladder_answered' | 'ladder_deadline' | 'ladder_result' | 'ladder_disputed' | 'ladder_decided' | 'ladder_moved'
        | 'tournament_partner' | 'tournament_entry' | 'tournament_draw' | 'tournament_match' | 'tournament_result' | 'tournament_disputed'
        // task 77: a payer asked to pay in instalments (the board's: RefID = the request, answered in the console); the club split
        // the charge or said no (the payer who asked: RefID = the member)
        | 'instalment_asked' | 'instalment_decided'
        // task 79: the call to a team's match with the gathering time, and its result (the squad's families; RefID = the TeamMatchID)
        | 'match_called' | 'match_result'
        // task 80: a club vote called, cancelled (the roll's members and their adults: RefID = the VoteID); an objection to its roll (the
        // board's: answered in the console) and its answer (the one who objected; RefID = the VoteID)
        | 'vote_called' | 'vote_cancelled' | 'vote_objection' | 'vote_objection_decided'
        // task 81: a reminder to vote (only to those who have not), the result counted (RefID = the VoteID); task 82: a round of a
        // session opened for those present by phone and the proxies' holders (RefID = the round's VoteID)
        | 'vote_reminder' | 'vote_result' | 'session_round'
        // task 83: a sign-up or a withdrawal (the leader, the secretaries), accepted / declined, hours to confirm or disputed, an action
        // cancelled (RefID = the ActionID); a confirmation asked (the secretaries) or issued (RefID = the ConfirmationID); the yearly
        // report's reminder from 1 March (the secretaries; RefID = the ClubID)
        | 'volunteer_signup' | 'volunteer_decided' | 'volunteer_hours' | 'volunteer_confirmation' | 'volunteer_report' | 'volunteer_cancelled';
    RefID: number | null;
    Message: string;
    IsRead: number;
    DateLC: string;
}

export const useNotificationsService = () => {
    const { get, post, delete: deleteRequest } = useApiClient();

    const getNotifications = (): Promise<ApiResponse<NotificationItem[]>> =>
        get<NotificationItem[]>('/api/v1/notifications');

    const markNotificationRead = (notificationID: number): Promise<ApiResponse<{ marked: boolean }>> =>
        post<{ marked: boolean }>(`/api/v1/notifications/${notificationID}/read`);

    const markAllNotificationsRead = (): Promise<ApiResponse<{ marked: boolean }>> =>
        post<{ marked: boolean }>('/api/v1/notifications/read-all');

    const deleteNotification = (notificationID: number): Promise<ApiResponse<{ deleted: boolean }>> =>
        deleteRequest<{ deleted: boolean }>(`/api/v1/notifications/${notificationID}`);

    return { getNotifications, markNotificationRead, markAllNotificationsRead, deleteNotification };
};
