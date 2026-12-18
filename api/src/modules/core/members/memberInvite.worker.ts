import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { cellText, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { INVITE_EXPIRES_DAYS, newInviteToken } from '../clubs/inviteToken';
import { MAIL_SUBJECTS, mailLangOf } from '../user/templates/mailChrome';
import { MembersService } from './members.service';
import { giveMeMailTemplateMemberInvite } from './templates/memberMail.template';

/** The jobs worker's minute job: the queued invitations to claim a member. */
export const MEMBER_INVITES_JOB = 'member-invites';
/** Mails per run (a run a minute, plus a kick right after a batch): within any SES rate. */
export const MEMBER_INVITES_PER_RUN = 60;

/**
 * THE INVITATIONS OF "ČLANOVI -> POZIVNICE", NEVER INSIDE THE REQUEST (PLAN §3.2 step 1; iZgrada's inviteBatch worker,
 * as a minute job of the one jobs worker): the oldest queued rows OF ACTIVE CLUBS are claimed (MemberInvitesClaim --
 * a club in setup is skipped by the proc, so its batch stays PREPARED and goes out once the club is active), each gets
 * a token made HERE, the mail with <web>/invite/<token>, and MemberInviteMark stores the token's hash and the 14 days
 * (and writes the alert for an account that already has that verified e-mail). The queue is in the database, so an API
 * restart picks up where it stopped. `kick()` runs it at once after a batch, so nobody waits for the next minute.
 */
@Injectable()
export class MemberInviteWorker implements OnModuleInit {
    private readonly logger = new Logger('MemberInviteWorker');
    private running = false;

    constructor(
        private readonly members: MembersService,
        private readonly jobs: JobsService,
        private readonly mail: MailService,
        private readonly config: ConfigService,
        private readonly notify: ClubsNotifyService,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: MEMBER_INVITES_JOB,
            label: 'Slanje pozivnica roditeljima i članovima (samo aktivni klubovi)',
            run: ({ requestID }) => this.drain(requestID),
        });
    }

    /** Right after a batch was queued: best effort, never awaited by the request. */
    kick(): void {
        if (process.env.JEST_WORKER_ID !== undefined) return;
        void this.drain(`memberinvites-${String(Date.now())}`).catch((err: unknown) => {
            this.logger.warn({ message: `|member invitations: kick failed: ${err instanceof Error ? err.message : String(err)}` });
        });
    }

    async drain(requestID: string): Promise<{ sent: number; failed: number }> {
        if (this.running) return { sent: 0, failed: 0 };
        this.running = true;
        let sent = 0; let failed = 0;
        try {
            const items = pickSet((await this.members.invitesClaim(requestID, MEMBER_INVITES_PER_RUN))['data'], 'items');
            const base = this.config.get<IEnvConfigFixLinks>('fixLinks')!.inviteLink;
            for (const item of items) {
                const inviteID = Number(item['InviteID']);
                const { token, hash } = newInviteToken();
                const lang = mailLangOf(item['LangID']);
                let ok = false;
                try {
                    const clubName = cellText(item['ClubName']).replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
                    const html = giveMeMailTemplateMemberInvite({
                        clubName, memberName: cellText(item['MemberName']), name: cellText(item['Name']),
                        self: cellText(item['Relation']) === 'self', hasAccount: Number(item['HasAccount'] ?? 0) === 1,
                    }, base + token, INVITE_EXPIRES_DAYS, lang);
                    ok = await this.mail.sendThatMail(requestID, cellText(item['Email']), `${MAIL_SUBJECTS['memberInvite'][lang]} ${clubName}`,
                        htmlMailToTextMail(html), html, undefined, 'member_invite');
                } catch (err) {
                    this.logger.warn({ requestID, message: `|member invitation ${String(inviteID)}: mail failed: ${err instanceof Error ? err.message : String(err)}` });
                }
                try {
                    const ret = await this.members.inviteMark(requestID, inviteID, hash, INVITE_EXPIRES_DAYS, ok ? 1 : 0);
                    if (ok) { sent++; this.notify.fanOut(requestID, ret); } else failed++;
                    this.notify.afterClubChange(requestID, Number(item['ClubID'] ?? 0), 'members');
                } catch (err) {
                    failed++;
                    this.logger.warn({ requestID, message: `|member invitation ${String(inviteID)} not recorded: ${err instanceof Error ? err.message : String(err)}` });
                }
            }
            if (items.length > 0) this.logger.log({ requestID, message: `|member invitations: ${String(sent)} sent, ${String(failed)} failed` });
        } finally {
            this.running = false;
        }
        return { sent, failed };
    }
}
