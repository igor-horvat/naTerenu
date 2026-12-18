import { randomUUID } from 'crypto';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { DatabaseService } from '../../../common/database/mysql2.db.service';
import { cellText, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { PushService } from '../../../common/push/push.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { mailLangOf } from '../user/templates/mailChrome';
import { REMINDERS_JOB, reminderAlertType, reminderFallbackText, reminderMailTexts } from './remindersJob';
import { giveMeMailTemplateReminder } from './templates/reminderMail.template';

/**
 * THE REMINDER QUEUE'S WORKER (PLAN §5.1: `ReminderQueue`, UTC `FireAt`, re-checked at fire time; ported from weAndMe and
 * EMPTIED OF ITS FEEDERS). One place that owes somebody a push at a time: the later tasks write rows (RSVP reminders, a fee
 * coming due, a medical certificate running out) with ReminderQueueAdd, instead of each growing a timer of its own.
 *
 * A MINUTE JOB OF THE JOBS WORKER (common/jobs), so it is locked in the database: of two API processes one drains the
 * queue. Each tick: ReminderQueueClaim (withdraws rows whose recipient is gone or whose club may not send now, then claims
 * up to 200 due ones), and for each -- the alert row ('reminder'; an 'rsvp' one 'rsvp_reminder' pointing at its event),
 * the socket, and THE CHANNEL: 'push' a push; 'email' A MAIL (task 16: the RSVP reminder of an adult without the app) --
 * then ReminderQueueSettle (sent, or released for one of two retries). No feeder is registered here: a task that adds a
 * kind registers its own step (task 16: calendar/rsvpReminders.step.ts) or writes rows from its procs.
 */
@Injectable()
export class RemindersService implements OnModuleInit {
    private readonly logger = new Logger('RemindersService');

    constructor(
        private readonly db: DatabaseService,
        private readonly jobs: JobsService,
        private readonly push: PushService,
        private readonly realtime: RealtimeGateway,
        private readonly mail: MailService,
        private readonly config: ConfigService,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: REMINDERS_JOB,
            label: 'Slanje podsjetnika iz reda',
            run: ({ requestID }) => this.drain(requestID),
        });
    }

    /** Claims what is due and sends it. Safe to run again: a row is claimed once and settled once. */
    public async drain(requestID: string): Promise<{ claimed: number; sent: number; failed: number }> {
        const ret = await this.db.procedureExecute(requestID, 'CALL ReminderQueueClaim(?)', [randomUUID()]);
        const rows = pickSet(ret['data'], 'claimed');
        let sent = 0;
        let failed = 0;
        for (const row of rows) {
            const queueID = Number(row['QueueID']);
            const userID = Number(row['UserID']);
            const kind = cellText(row['Kind']);
            const type = reminderAlertType(kind);
            // what the alert points at: an 'rsvp' reminder's event (AlertRefID), else the row's own RefID
            const refID = Number(row['AlertRefID'] ?? row['RefID'] ?? 0);
            const message = cellText(row['Message']) || reminderFallbackText(row['LangID']);
            try {
                if (cellText(row['Channel']) === 'email') {
                    // no app: THE MAIL is the reminder (the alert below still lands in the inbox for the web build)
                    const to = cellText(row['Email']);
                    if (!to) throw new Error('no address');
                    const lang = mailLangOf(row['LangID']);
                    const t = reminderMailTexts(kind, lang);
                    const html = giveMeMailTemplateReminder({ message, link: this.config.get<IEnvConfigFixLinks>('fixLinks')!.scheduleLink,
                        button: t.button, footer: t.footer, greeting: t.greeting }, lang);
                    const ok = await this.mail.sendThatMail(requestID, to, `${t.subjectPrefix}${message}`.replace(/[\r\n]+/g, ' ').slice(0, 150),
                        htmlMailToTextMail(html), html, undefined, kind === 'rsvp' ? 'rsvp_reminder' : 'other');
                    if (!ok) throw new Error('mail not sent');
                }
                const created = await this.db.procedureExecute(requestID, 'CALL NotificationCreate(?,?,?,?,?)', [userID, null, type, refID, message.slice(0, 255)]);
                const notificationID = Number((created['data'][0] as Array<{ NotificationID?: number }> | undefined)?.[0]?.NotificationID ?? 0);
                this.realtime.emitNotificationToUser(userID, { NotificationID: notificationID, Type: type, Message: message, RefID: refID });
                if (cellText(row['Channel']) !== 'email') {
                    await this.push.notify(requestID, {
                        userIDs: [userID], title: 'Na Terenu', body: message,
                        data: { type, kind, refID, queueID },
                    });
                }
                await this.settle(requestID, queueID, 1, '');
                sent += 1;
            } catch (err) {
                const text = err instanceof Error ? err.message : String(err);
                this.logger.error({ requestID, message: `|reminder ${String(queueID)} failed: ${text}` });
                await this.settle(requestID, queueID, 0, text.slice(0, 255));
                failed += 1;
            }
        }
        if (rows.length > 0) this.logger.log({ requestID, message: `|reminders: claimed ${String(rows.length)}, sent ${String(sent)}, failed ${String(failed)}` });
        return { claimed: rows.length, sent, failed };
    }

    private async settle(requestID: string, queueID: number, ok: number, error: string): Promise<void> {
        try {
            await this.db.procedureExecute(requestID, 'CALL ReminderQueueSettle(?, ?, ?)', [queueID, ok, error]);
        } catch (err) {
            this.logger.error({ requestID, message: `|reminder settle ${String(queueID)} failed`, err });
        }
    }
}
