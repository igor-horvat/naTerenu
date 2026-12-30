/**
 * What the mail log (MailLog, DB 29) records for one mail -- busLine's rules, kept in
 * one pure function so they can be tested without a database or an SMTP server.
 */

/**
 * What kind of mail this is, from the CALL SITE. Not derived from the subject: subjects
 * are free text, and two spellings of the same mail would land in two buckets.
 * MailLog.Kind is VARCHAR(30).
 */
export type MailKind =
    | 'verify_email'
    | 'password_reset'
    | 'data_export'
    | 'deletion_request'
    // To OUR staff address. Names the account by UserID only, never by address or name,
    // so an erasure has nothing to blank in it.
    | 'deletion_request_staff'
    | 'account_erased'
    // Clubs: an existing account given a club role at once, or an invitation to one
    // (<web>/invite/<token>: the token is stripped before the row is written).
    | 'club_role_added'
    | 'club_role_invite'
    // Guardian links: an invitation to be a child's adult, or to a child's own account (16+).
    | 'guardian_invite'
    | 'own_account_invite'
    // The club request (task 07): our admin approved it, or refused it with a reason.
    | 'club_request_approved'
    | 'club_request_refused'
    // Claims (task 10): the club's invitation to claim a member record (<web>/invite/<token>, stripped),
    // and the notice 30 days before a member turns 18.
    | 'member_invite'
    | 'guardian_age18'
    // Sign-up (task 11): the club approved or refused a sign-up request, or asked a question back.
    | 'signup_decided'
    | 'signup_question'
    // Slips (task 13): one payer's HUB-3A slips for one member, the PDF attached (its NAME is logged) and the link
    // <web>/u/<token> per slip (the token is stripped).
    | 'slip'
    // Payments (task 14): the confirmation of a cash payment, the PDF attached (its NAME is logged), to the member's payers.
    | 'payment_confirmation'
    // Reminders (task 15): a "podsjetnik" / "opomena" to a member's payer, the slips and the member card attached (the
    // PDF's NAME is logged). No link with a token.
    | 'fee_reminder'
    // The calendar (task 16): a changed or cancelled event to an adult without the app, and an RSVP reminder
    // ("Dolazi li Luka?") to one without the app. No token in either: the link is the app's Raspored.
    | 'event_notice'
    | 'rsvp_reminder'
    // A club's announcement (task 19): one mail per recipient with an address (the link names the announcement, no token).
    | 'announcement'
    // Medical certificates (task 20): a reminder to a member's adults (the day a certificate is needed; a link to the
    // member's page, no token) and the weekly digest to the secretary / a coach (counts only, nobody named).
    | 'medical_reminder'
    | 'medical_digest'
    | 'background_reminder'
    // The club's subscription (task 84): one before and one after the last covered day, and the notice before the free beta ends;
    // to the president and the treasurer.
    | 'subscription'
    | 'coach_warnings'
    | 'other';

export const MAIL_KINDS: readonly MailKind[] = [
    'verify_email', 'password_reset', 'data_export',
    'deletion_request', 'deletion_request_staff', 'account_erased',
    'club_role_added', 'club_role_invite', 'guardian_invite', 'own_account_invite',
    'club_request_approved', 'club_request_refused', 'member_invite', 'guardian_age18', 'signup_decided', 'signup_question', 'slip', 'payment_confirmation', 'fee_reminder', 'event_notice', 'rsvp_reminder', 'announcement', 'medical_reminder', 'medical_digest', 'background_reminder', 'coach_warnings', 'subscription', 'other',
];

/**
 * Mails whose record must not say WHO they went to or WHAT they said.
 *
 * 'account_erased' is sent after AdminUserErase has committed, to the address the
 * erasure just removed -- including from MailLog. Logging it the ordinary way would
 * write the address and the text straight back. The row is still written (kind,
 * subject, sent or not, message id) because "did the confirmation go out?" is a fair
 * question; it just names nobody.
 */
export const REDACTED_KINDS: ReadonlySet<MailKind> = new Set<MailKind>(['account_erased']);
export const REDACTED_TO = '[redacted: erased account]';

/**
 * One-shot links: verification, password reset and invitation tokens are UUIDs after
 * these paths (task 13: the slip by link, /u/<token>, too: it shows a member's debt to whoever holds it). MailLogAdd strips them in the database as well -- this is the net under
 * it, so a log line or a test sees the same thing the table will. A new mailed link
 * that carries a token goes into BOTH lists.
 */
const ONE_SHOT_LINK = /(verifyemail|newpassword|invite|\/u)\/[0-9a-fA-F-]{16,}/g;

/**
 * A token shown on its own -- the reset mail prints its code for the phone app to type.
 * Every token we mail is a UUID and nothing else in a mail is one, so a bare UUID is
 * removed too. (The platform's first reset mail showed only the bare code, and its
 * log kept it.)
 */
const BARE_TOKEN = /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g;

export const stripOneShotLinks = (text: string): string =>
    text.replace(ONE_SHOT_LINK, '$1/[link removed from the log]').replace(BARE_TOKEN, '[code removed from the log]');

export interface MailLogEntry {
    toMail: string;
    bodyText: string;
    /** The NAME of what was attached, never its content. */
    attachment: string | null;
    redacted: boolean;
}

export const mailLogEntry = (
    kind: MailKind, toMail: string, textBody: string, attachmentName?: string | null,
): MailLogEntry => {
    if (REDACTED_KINDS.has(kind)) {
        return { toMail: REDACTED_TO, bodyText: '', attachment: null, redacted: true };
    }
    const name = attachmentName ? attachmentName.split('/').pop() ?? null : null;
    return { toMail, bodyText: stripOneShotLinks(textBody ?? ''), attachment: name, redacted: false };
};
