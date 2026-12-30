import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { PushService } from '../../../common/push/push.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { MAIL_SUBJECTS, mailLangOf } from '../user/templates/mailChrome';
import { INVITE_EXPIRES_DAYS } from './inviteToken';
import {
    giveMeMailTemplateClubRequestApproved, giveMeMailTemplateClubRequestRefused, giveMeMailTemplateClubRoleAdded, giveMeMailTemplateClubRoleInvite,
} from './templates/clubMail.template';

/** What a person sees on the lock screen for each alert the club procs write. */
const PUSH_TEXT: Record<string, { title: string; body: (m: string) => string }> = {
    club_role_added: { title: 'Na Terenu', body: (m) => `Dobili ste ulogu u klubu: ${m}.` },
    guardian_added:  { title: 'Na Terenu', body: (m) => `Povezani ste s djetetom: ${m}.` },
    club_request_approved: { title: 'Na Terenu', body: (m) => `Zahtjev za klub ${m} je odobren.` },
    club_request_refused:  { title: 'Na Terenu', body: (m) => `Zahtjev za klub ${m} nije odobren.` },
    // task 10: claims (the message is 'NK Primjer: Luka H.' for an invitation, the member's name otherwise)
    member_invite:          { title: 'Na Terenu', body: (m) => `Klub vas je povezao s članom (${m}). Otvorite i potvrdite.` },
    member_request:         { title: 'Na Terenu', body: (m) => `Novi zahtjev roditelja: ${m}.` },
    member_request_decided: { title: 'Na Terenu', body: (m) => `Klub je odgovorio na vaš zahtjev: ${m}.` },
    guardian_removed:       { title: 'Na Terenu', body: (m) => `Više niste povezani s djetetom: ${m}.` },
    guardian_age18:         { title: 'Na Terenu', body: (m) => `Za 30 dana ${m} postaje punoljetan/na: pristup roditelja tada prestaje.` },
    // task 11: sign-up (the message is the person's name for the board, 'NK Primjer: Luka Horvat' for the sender)
    signup_request:         { title: 'Na Terenu', body: (m) => `Novi zahtjev za upis: ${m}.` },
    signup_decided:         { title: 'Na Terenu', body: (m) => `Klub je odgovorio na zahtjev za upis (${m}).` },
    signup_question:        { title: 'Na Terenu', body: (m) => `Klub ima pitanje u vezi s upisom (${m}).` },
    // task 13: a new slip (the message is 'NK Primjer: Luka H., 36,00 €', in the payer's language)
    slip_new:               { title: 'Na Terenu', body: (m) => `Nova uplatnica: ${m}` },
    // task 15: a reminder -- the message IS the step's text, already in the payer's language (the club's or our template)
    fee_reminder:           { title: 'Na Terenu', body: (m) => m },
    // task 16: a changed or cancelled event -- the message IS the sentence, in the adult's language (EventNotify):
    // "Otkazano: Trening U11, pon 16.11. 17:00 (Teren pod vodom)"
    event_cancelled:        { title: 'Na Terenu', body: (m) => m },
    event_changed:          { title: 'Na Terenu', body: (m) => m },
    // task 20: a medical certificate is needed by a day / the weekly counts -- the message IS the sentence, in the
    // receiver's language (MedicalRemindersRun): "Liječnička svjedodžba – Luka Horvat (NK Primjer): vrijedi do 13.12.2026."
    medical_reminder:       { title: 'Na Terenu', body: (m) => m },
    medical_digest:         { title: 'Na Terenu', body: (m) => m },
    // task 21: the president's weekly counts / a ban step's day, the secretary's coach-register count (COUNTS ONLY, never a name:
    // the message IS the sentence, in the receiver's language: BackgroundRemindersRun), a coach's proposal and its answer
    background_reminder:    { title: 'Na Terenu', body: (m) => m },
    coach_warnings:         { title: 'Na Terenu', body: (m) => m },
    coach_proposal:         { title: 'Na Terenu', body: (m) => m },
    coach_proposal_decided: { title: 'Na Terenu', body: (m) => m },
    // task 26: the club's export and closing (the message is the club's short name)
    club_export_ready:      { title: 'Na Terenu', body: (m) => `Izvoz podataka kluba ${m} je spreman: preuzmite ga u konzoli (Postavke kluba › Izvoz).` },
    club_export_failed:     { title: 'Na Terenu', body: (m) => `Izvoz podataka kluba ${m} nije uspio: zatražite ga ponovno.` },
    club_close_asked:       { title: 'Na Terenu', body: (m) => `Predsjednik traži zatvaranje kluba ${m}.` },
    club_closed:            { title: 'Na Terenu', body: (m) => `Klub ${m} je zatvoren. Podaci kluba ostaju dostupni upravi za čitanje.` },
    // task 70: the club cancelled a booking -- the message IS the sentence, in the booker's language (BookingCancel):
    // "Rezervacija je otkazana: Teren 1, uto 22.12. 18:00–19:00 (Turnir)"
    booking_cancelled:      { title: 'Na Terenu', body: (m) => m },
    // task 72: a private lesson booked (the coach) or cancelled (the players' adults, or the coach): the proc's sentence
    lesson_booked:          { title: 'Na Terenu', body: (m) => m },
    lesson_cancelled:       { title: 'Na Terenu', body: (m) => m },
    // task 73: the ladder -- challenged, answered (accepted with times, declined, a time picked, withdrawn), a deadline (the last
    // day to answer or to play, expired, lapsed), a result to confirm (or confirmed), a dispute for the board, the board's decision,
    // a move by hand or for inactivity: the proc's sentence, in the receiver's language
    ladder_challenged:      { title: 'Na Terenu', body: (m) => m },
    ladder_answered:        { title: 'Na Terenu', body: (m) => m },
    ladder_deadline:        { title: 'Na Terenu', body: (m) => m },
    ladder_result:          { title: 'Na Terenu', body: (m) => m },
    ladder_disputed:        { title: 'Na Terenu', body: (m) => m },
    ladder_decided:         { title: 'Na Terenu', body: (m) => m },
    ladder_moved:           { title: 'Na Terenu', body: (m) => m },
    // task 74: tournaments -- a doubles partner asked to confirm, an entry's news (the partner's answer, the board's entry or
    // withdrawal, the event cancelled), the draw out, a match on the order of play, a result to confirm (or confirmed), a dispute for
    // the board: the proc's sentence, in the receiver's language
    tournament_partner:     { title: 'Na Terenu', body: (m) => m },
    tournament_entry:       { title: 'Na Terenu', body: (m) => m },
    tournament_draw:        { title: 'Na Terenu', body: (m) => m },
    tournament_match:       { title: 'Na Terenu', body: (m) => m },
    tournament_result:      { title: 'Na Terenu', body: (m) => m },
    tournament_disputed:    { title: 'Na Terenu', body: (m) => m },
    // task 77: a payer asked to pay a charge in instalments (to the treasurers and presidents), the club's answer (to the asker)
    instalment_asked:       { title: 'Na Terenu', body: (m) => m },
    instalment_decided:     { title: 'Na Terenu', body: (m) => m },
    // task 79: a team match's call (or a change of its squad) to the players' adults, its result once it is finished
    match_called:           { title: 'Na Terenu', body: (m) => m },
    match_result:           { title: 'Na Terenu', body: (m) => m },
    // task 80: a vote called (to the roll's accounts and the guardians of its minors: a consultation says so FIRST), cancelled, an
    // objection to the roll (to the president and the secretaries), its decision (to the objector): the proc's sentence
    vote_called:            { title: 'Na Terenu', body: (m) => m },
    vote_cancelled:         { title: 'Na Terenu', body: (m) => m },
    vote_reminder:          { title: 'Na Terenu', body: (m) => m },
    vote_result:            { title: 'Na Terenu', body: (m) => m },
    vote_objection:         { title: 'Na Terenu', body: (m) => m },
    vote_objection_decided: { title: 'Na Terenu', body: (m) => m },
    // task 82: a round of a session opened (to those who may vote in it by phone: present, online, a proxy's holder); RefID = the round
    session_round:          { title: 'Na Terenu', body: (m) => m },
    // task 83, volunteers: a sign-up (to the leader and the secretaries; RefID = the action), the board's answer (the volunteer or the
    // child's guardians), hours to confirm or disputed (RefID = the action), a confirmation asked / issued (RefID = it), the yearly
    // report's reminder (RefID = the club), an action cancelled
    volunteer_signup:       { title: 'Na Terenu', body: (m) => m },
    volunteer_decided:      { title: 'Na Terenu', body: (m) => m },
    volunteer_hours:        { title: 'Na Terenu', body: (m) => m },
    volunteer_confirmation: { title: 'Na Terenu', body: (m) => m },
    volunteer_report:       { title: 'Na Terenu', body: (m) => m },
    volunteer_cancelled:    { title: 'Na Terenu', body: (m) => m },
};

/** A mail subject is one line, whatever somebody typed as a club's name. */
const oneLine = (s: unknown): string => cellText(s).replace(/[\r\n]+/g, ' ').trim().slice(0, 120);

/**
 * After a club proc has COMMITTED (iZgrada's buildingsNotify): the alerts it wrote go out on the socket and as a
 * push, the people it added or invited get their mail, and a new role's open sockets join the club's room. All best
 * effort -- a missed push or mail never turns a finished change into an error (the alert row is in the inbox
 * regardless). Nothing here decides: whether a club MAY send was the proc's question (ClubSendCheck).
 */
@Injectable()
export class ClubsNotifyService {
    private readonly logger = new Logger(ClubsNotifyService.name);

    constructor(
        @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
        @Inject(PushService) private readonly push: PushService,
        @Inject(MailService) private readonly mail: MailService,
        @Inject(ConfigService) private readonly config: ConfigService,
    ) { }

    /** The procs' 'alerts' set: on the socket for an open app, as a push for a closed one. */
    public fanOut(requestID: string, ret: ReturnData): void {
        for (const a of pickSet(ret['data'], 'alerts')) {
            const userID = Number(a['UserID'] ?? 0);
            const type = cellText(a['Type']);
            const message = cellText(a['Message']);
            const refID = a['RefID'] === null || a['RefID'] === undefined ? null : Number(a['RefID']);
            if (!userID || !type) continue;
            try {
                this.realtime.emitNotificationToUser(userID, { NotificationID: Number(a['NotificationID'] ?? 0), Type: type, Message: message, RefID: refID });
                // An approved club request gives the asker their role: the same as a role given by hand.
                if ((type === 'club_role_added' || type === 'club_request_approved') && refID) {
                    this.realtime.joinClub(userID, refID);
                    this.realtime.emitToUser(userID, 'clubs:changed', { ClubID: refID });
                }
                if (type === 'guardian_added' || type === 'guardian_removed' || type === 'member_invite' || type === 'guardian_age18') {
                    this.realtime.emitToUser(userID, 'persons:changed', { PersonID: type === 'member_invite' ? null : refID });
                }
            } catch (err) {
                this.logger.warn({ requestID, message: `|realtime emit failed type=${type}`, err });
            }
            const text = PUSH_TEXT[type];
            if (text) {
                void this.push.notify(requestID, { userIDs: [userID], title: text.title, body: text.body(message), data: { type, refID } });
            }
        }
    }

    /**
     * ClubRoleInvite's answer, made into the mail it calls for: "added" -> "Dobili ste ulogu ...", "invited" -> the
     * invitation with <web>/invite/<token>. Returns what the client may see -- never the link (it went to the
     * invitee's mailbox only).
     */
    public async afterInvite(requestID: string, ret: ReturnData, token: string): Promise<Record<string, unknown>> {
        const row = pickRow(ret['data'], 'result') ?? {};
        const result = cellText(row['Result']);
        const lang = mailLangOf(row['LangID']);
        const input = {
            clubName: cellText(row['ClubName']), role: cellText(row['Role']), groupNames: cellText(row['GroupNames']),
            inviterName: cellText(row['InviterName']),
        };
        const email = cellText(row['Email']);
        this.fanOut(requestID, ret);
        try {
            if (result === 'added' && Number(row['AlreadyHad'] ?? 0) === 0 && email) {
                const html = giveMeMailTemplateClubRoleAdded(input, lang);
                await this.mail.sendThatMail(requestID, email, `${MAIL_SUBJECTS['clubRoleAdded'][lang]} ${oneLine(input.clubName)}`,
                    htmlMailToTextMail(html), html, undefined, 'club_role_added');
            } else if (result === 'invited' && email) {
                const link = this.config.get<IEnvConfigFixLinks>('fixLinks')!.inviteLink + token;
                const html = giveMeMailTemplateClubRoleInvite(input, link, INVITE_EXPIRES_DAYS, lang);
                await this.mail.sendThatMail(requestID, email, `${MAIL_SUBJECTS['clubRoleInvite'][lang]} ${oneLine(input.clubName)}`,
                    htmlMailToTextMail(html), html, undefined, 'club_role_invite');
            }
        } catch (err) {
            this.logger.error({ requestID, message: '|club mail failed (the change stands)', err });
        }
        return {
            Result: result,
            AlreadyHad: Number(row['AlreadyHad'] ?? 0),
            ClubID: row['ClubID'] ?? null,
            Role: row['Role'] ?? null,
            GroupIDs: row['GroupIDs'] ?? '',
            UserID: row['UserID'] ?? null,
            InviteID: row['InviteID'] ?? null,
            ExpiresAt: row['ExpiresAt'] ?? null,
        };
    }

    /**
     * A club request was decided (AdminClubRequestApprove / AdminClubRequestRefuse): the asker's alert goes out and
     * they get the mail -- approved: the club is in setup and the console is where the rest is done; refused: the
     * reason. Best effort, as every mail here.
     */
    public async afterRequestDecided(requestID: string, ret: ReturnData, decision: 'approved' | 'refused', reason = ''): Promise<void> {
        const row = pickRow(ret['data'], 'result') ?? {};
        this.fanOut(requestID, ret);
        const email = cellText(row['AskerEmail']);
        if (!email) return;
        const lang = mailLangOf(row['LangID']);
        const clubName = cellText(row['ClubName']);
        try {
            if (decision === 'approved') {
                const html = giveMeMailTemplateClubRequestApproved(
                    { clubName, role: cellText(row['Role']), klubUrl: this.config.get<IEnvConfigFixLinks>('fixLinks')!.klubLink }, lang);
                await this.mail.sendThatMail(requestID, email, `${MAIL_SUBJECTS['clubRequestApproved'][lang]} ${oneLine(clubName)}`,
                    htmlMailToTextMail(html), html, undefined, 'club_request_approved');
            } else {
                const html = giveMeMailTemplateClubRequestRefused({ clubName, reason }, lang);
                await this.mail.sendThatMail(requestID, email, `${MAIL_SUBJECTS['clubRequestRefused'][lang]} ${oneLine(clubName)}`,
                    htmlMailToTextMail(html), html, undefined, 'club_request_refused');
            }
        } catch (err) {
            this.logger.error({ requestID, message: '|club request mail failed (the decision stands)', err });
        }
    }

    /** A club role was taken away: that person's sockets leave the club's room when no other role keeps them there. */
    public afterRoleRemove(requestID: string, ret: ReturnData): void {
        const row = pickRow(ret['data'], 'removed');
        const userID = Number(row?.['UserID'] ?? 0);
        const clubID = Number(row?.['ClubID'] ?? 0);
        if (!userID || !clubID) return;
        try {
            if (Number(row?.['StillInClub'] ?? 0) === 0) this.realtime.leaveClub(userID, clubID);
            this.realtime.emitToUser(userID, 'clubs:changed', { ClubID: clubID });
            this.realtime.emitToClub(clubID, 'club:roles', { ClubID: clubID });
        } catch (err) {
            this.logger.warn({ requestID, message: '|realtime leave failed', err });
        }
    }

    /** My own clubs changed from one of my devices (the active club switched): my OTHER devices follow at once (PLAN §2.3). */
    public afterOwnChange(requestID: string, userID: number, clubID: number | null): void {
        if (!userID) return;
        try {
            this.realtime.emitToUser(userID, 'clubs:changed', { ClubID: clubID });
        } catch (err) {
            this.logger.warn({ requestID, message: '|realtime emit failed', err });
        }
    }

    /** Something in a club changed (its data, a role's groups, its status): everybody with a role there reads again. */
    public afterClubChange(requestID: string, clubID: number, what: string): void {
        if (!clubID) return;
        try {
            this.realtime.emitToClub(clubID, 'club:changed', { ClubID: clubID, What: what });
        } catch (err) {
            this.logger.warn({ requestID, message: '|realtime emit failed', err });
        }
    }
}
