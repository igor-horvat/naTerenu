import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { MailService } from '../../../common/mails/mail.service';
import type { MailKind } from '../../../common/mails/mailLog';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { MAIL_SUBJECTS, mailLangOf } from '../user/templates/mailChrome';
import { MedicalService } from './medical.service';
import { giveMeMailTemplateMedicalDigest, giveMeMailTemplateMedicalReminder } from './templates/medicalMail.template';

/** The jobs worker's daily step: medical certificates' reminders and the weekly digest. */
export const MEDICAL_STEP = 'medical';
/** 07:00 Zagreb: after the charge run (05:00), before the fee reminders (09:00). */
export const MEDICAL_HOUR = 7;

/**
 * MEDICAL REMINDERS (PLAN §4.11 step 5, §5.11; task 20): once a day MedicalRemindersRun -- ACTIVE clubs only, nothing in
 * setup -- writes, once per step, (1) the reminders to a member's adults 30 and 7 days before the day a certificate is
 * needed and on that day, and (2) once a week the digest to the secretary (the presidents when there is none) and each
 * coach: counts only. Each is an alert (pushed here) and a mail. A WARNING ONLY: nothing is blocked. Idempotent: what was
 * sent is in MedicalReminders. "As of" a day (code profile): POST /admin/jobs/run { Step: 'medical', AsOf }.
 */
@Injectable()
export class MedicalStep implements OnModuleInit {
    private readonly logger = new Logger('MedicalStep');

    constructor(
        private readonly medical: MedicalService,
        private readonly jobs: JobsService,
        private readonly mail: MailService,
        private readonly notify: ClubsNotifyService,
        private readonly config: ConfigService,
    ) { }

    onModuleInit(): void {
        this.jobs.register({
            name: MEDICAL_STEP,
            hour: MEDICAL_HOUR,
            label: 'Liječničke svjedodžbe: podsjetnici roditeljima (30 i 7 dana prije, na dan) i tjedni pregled tajniku i trenerima',
            run: async ({ requestID, day }) => {
                const ret = await this.medical.remindersRun(requestID, day);
                this.notify.fanOut(requestID, ret);
                const links = this.config.get<IEnvConfigFixLinks>('fixLinks');
                let mails = 0;
                for (const m of pickSet(ret['data'], 'mails')) {
                    const lang = mailLangOf(m['LangID']);
                    const kind = cellText(m['Kind']);
                    try {
                        let subject: string; let html: string; let mailKind: MailKind;
                        if (kind === 'digest') {
                            html = giveMeMailTemplateMedicalDigest({
                                clubName: cellText(m['ClubName']), asCoach: Number(m['AsCoach'] ?? 0) === 1, expiring: Number(m['Expiring'] ?? 0),
                                expired: Number(m['Expired'] ?? 0), missing: Number(m['MissingCount'] ?? 0), unconfirmed: Number(m['Unconfirmed'] ?? 0),
                                link: links?.medicalListLink ?? '',
                            }, lang);
                            subject = `${MAIL_SUBJECTS['medicalDigest'][lang]} ${cellText(m['ClubName'])}`;
                            mailKind = 'medical_digest';
                        } else {
                            html = giveMeMailTemplateMedicalReminder({
                                clubName: cellText(m['ClubName']), memberName: cellText(m['MemberName']), forDate: cellText(m['ForDate']),
                                missing: Number(m['Missing'] ?? 0) === 1, kind: kind === 'd30' || kind === 'd7' ? kind : 'd0',
                                link: `${links?.membershipLink ?? ''}${String(Number(m['MemberID'] ?? 0))}`,
                            }, lang);
                            subject = `${MAIL_SUBJECTS['medicalReminder'][lang]} ${cellText(m['MemberName'])}`;
                            mailKind = 'medical_reminder';
                        }
                        if (await this.mail.sendThatMail(requestID, cellText(m['Email']), subject.replace(/[\r\n]+/g, ' ').slice(0, 150),
                            htmlMailToTextMail(html), html, undefined, mailKind)) mails++;
                    } catch (err) {
                        this.logger.warn({ requestID, message: `|medical mail failed: ${err instanceof Error ? err.message : String(err)}` });
                    }
                }
                const s = pickRow(ret['data'], 'summary') ?? {};
                const reminders = Number(s['Reminders'] ?? 0); const digests = Number(s['Digests'] ?? 0);
                this.logger.log({ requestID, message: `|medical: ${String(reminders)} reminder(s), ${String(digests)} digest(s), ${String(mails)} mail(s)` });
                return { reminders, digests, mails };
            },
        });
    }
}
