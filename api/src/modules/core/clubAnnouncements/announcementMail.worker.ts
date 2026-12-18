import { randomUUID } from 'crypto';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { cellText, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { mailLangOf } from '../user/templates/mailChrome';
import { ANNOUNCEMENT_MAILS_PER_RUN } from './announcementRules';
import { ClubAnnouncementsService } from './announcements.service';
import { announcementMailSubject, giveMeMailTemplateAnnouncement } from './templates/announcementMail.template';

/** The jobs worker's minute job: the announcements' queued mails. */
export const ANNOUNCEMENT_MAILS_JOB = 'announcement-mails';

/**
 * THE ANNOUNCEMENTS' MAILS, NEVER INSIDE A REQUEST (task 19; SlipMailWorker's pattern, a minute job of the one jobs worker):
 * ClubAnnouncementMailClaim takes the queued rows (important first) and re-checks them at sending time -- a withdrawn
 * announcement's and a club's that is no longer active are dropped, a person who switched the club's mail off since gets
 * none (unless it is important) --, then ONE MAIL PER RECIPIENT in their language (kind 'announcement'; the mail log keeps
 * who got which: the e2e reads it), then ClubAnnouncementMailDone (sent / failed / noEmail). `kick()` runs it right after a
 * send, so nobody waits for the next minute. Nothing is sent from a club in setup: no announcement exists there.
 */
@Injectable()
export class AnnouncementMailWorker implements OnModuleInit {
    private readonly logger = new Logger('AnnouncementMailWorker');
    private running = false;

    constructor(
        private readonly announcements: ClubAnnouncementsService,
        private readonly jobs: JobsService,
        private readonly mail: MailService,
        private readonly config: ConfigService,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: ANNOUNCEMENT_MAILS_JOB,
            label: 'Slanje obavijesti klubova e-poštom (samo aktivni klubovi)',
            run: ({ requestID }) => this.drain(requestID),
        });
    }

    /** Right after an announcement was sent: best effort, never awaited by the request. */
    kick(): void {
        if (process.env.JEST_WORKER_ID !== undefined) return;
        void this.drain(`annmails-${String(Date.now())}`).catch((err: unknown) => {
            this.logger.warn({ message: `|announcement mails: kick failed: ${err instanceof Error ? err.message : String(err)}` });
        });
    }

    async drain(requestID: string): Promise<{ sent: number; noEmail: number; failed: number }> {
        const out = { sent: 0, noEmail: 0, failed: 0 };
        if (this.running) return out;
        this.running = true;
        try {
            // a few rounds, so a big club's announcement does not wait minutes for its last mails
            for (let round = 0; round < 10; round += 1) {
                const items = pickSet((await this.announcements.mailClaim(requestID, ANNOUNCEMENT_MAILS_PER_RUN))['data'], 'items');
                for (const it of items) out[await this.one(requestID, it)]++;
                if (items.length < ANNOUNCEMENT_MAILS_PER_RUN) break;
            }
            if (out.sent + out.noEmail + out.failed > 0) {
                this.logger.log({ requestID, message: `|announcement mails: ${String(out.sent)} sent, ${String(out.noEmail)} without an address, ${String(out.failed)} failed` });
            }
        } finally {
            this.running = false;
        }
        return out;
    }

    private async one(requestID: string, it: Record<string, unknown>): Promise<'sent' | 'noEmail' | 'failed'> {
        const id = Number(it['RecipientID']);
        const email = cellText(it['Email']);
        let result: 'sent' | 'noEmail' | 'failed' = 'noEmail';
        if (email) {
            result = 'failed';
            try {
                const lang = mailLangOf(it['LangID']);
                const input = {
                    clubName: cellText(it['ClubName']), title: cellText(it['Title']), body: cellText(it['Body']),
                    important: Number(it['IsImportant'] ?? 0) === 1, authorName: cellText(it['AuthorName']), authorRole: cellText(it['AuthorRole']),
                    corrected: it['CorrectedAt'] !== null && it['CorrectedAt'] !== undefined,
                    fileNames: cellText(it['FileNames']).split('\n').filter((x) => x.trim() !== ''),
                    kinds: cellText(it['Kinds']).split(',').filter(Boolean), via: it['Via'], hasAccount: Number(it['HasAccount'] ?? 0) === 1,
                    link: this.config.get<IEnvConfigFixLinks>('fixLinks')!.announcementLink + String(Number(it['AnnouncementID'])),
                };
                const html = giveMeMailTemplateAnnouncement(input, lang);
                const ok = await this.mail.sendThatMail(randomUUID(), email, announcementMailSubject(input, lang), htmlMailToTextMail(html), html, undefined, 'announcement');
                result = ok ? 'sent' : 'failed';
            } catch (err) {
                this.logger.warn({ requestID, message: `|announcement mail ${String(id)} failed: ${err instanceof Error ? err.message : String(err)}` });
            }
        }
        try {
            await this.announcements.mailDone(requestID, id, result);
        } catch (err) {
            this.logger.warn({ requestID, message: `|announcement mail ${String(id)} not recorded: ${err instanceof Error ? err.message : String(err)}` });
        }
        return result;
    }
}
