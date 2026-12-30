import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { MAIL_SUBJECTS, mailLangOf } from '../user/templates/mailChrome';
import { BackgroundService } from './background.service';
import { giveMeMailTemplateBackground } from './templates/backgroundMail.template';

/** The jobs worker's daily step: criminal-record checks and the coach register's warnings. */
export const BACKGROUND_STEP = 'background';
/** 07:00 Zagreb, with the medical step. */
export const BACKGROUND_HOUR = 7;

/**
 * CRIMINAL-RECORD REMINDERS (PLAN §4.13 step 5, §4.12 step 2, §5.11; task 21): once a day BackgroundRemindersRun -- ACTIVE
 * clubs only -- writes, once each, the president's weekly counts (missing, run out, due again, requested, open steps), a ban
 * step's reminder (two days before, on the day), and the secretary's weekly count of the coach register's warnings. Each is
 * an alert (pushed here) and a mail to the console. COUNTS ONLY. "As of" a day (code profile): POST /admin/jobs/run
 * { Step: 'background', AsOf }.
 */
@Injectable()
export class BackgroundStep implements OnModuleInit {
    private readonly logger = new Logger('BackgroundStep');

    constructor(
        private readonly svc: BackgroundService,
        private readonly jobs: JobsService,
        private readonly mail: MailService,
        private readonly notify: ClubsNotifyService,
        private readonly config: ConfigService,
    ) { }

    onModuleInit(): void {
        this.jobs.register({
            name: BACKGROUND_STEP,
            hour: BACKGROUND_HOUR,
            label: 'Posebna uvjerenja i registar trenera: tjedni pregled predsjedniku, rokovi koraka zabrane, upozorenja tajniku',
            run: async ({ requestID, day }) => {
                const ret = await this.svc.remindersRun(requestID, day);
                this.notify.fanOut(requestID, ret);
                // The clubs' console (task 75): every mail here goes to a board (the president, the secretary).
                const klub = this.config.get<IEnvConfigFixLinks>('fixLinks')?.klubLink ?? '';
                let mails = 0;
                for (const m of pickSet(ret['data'], 'mails')) {
                    const lang = mailLangOf(m['LangID']);
                    const kind = cellText(m['Kind']);
                    const k = kind === 'coaches' || kind === 'step_before' || kind === 'step_due' ? kind : 'digest';
                    try {
                        const html = giveMeMailTemplateBackground({
                            kind: k, clubName: cellText(m['ClubName']), missing: Number(m['Missing'] ?? 0), expired: Number(m['Expired'] ?? 0),
                            due: Number(m['Due'] ?? 0), pending: Number(m['Pending'] ?? 0), steps: Number(m['Steps'] ?? 0), warnings: Number(m['Warnings'] ?? 0),
                            forDate: cellText(m['ForDate']), link: `${klub}${k === 'coaches' ? '/club/board/coaches' : '/club/board/background'}`,
                        }, lang);
                        const subject = `${MAIL_SUBJECTS[k === 'coaches' ? 'coachWarnings' : 'backgroundReminder'][lang]} ${cellText(m['ClubName'])}`;
                        if (await this.mail.sendThatMail(requestID, cellText(m['Email']), subject.replace(/[\r\n]+/g, ' ').slice(0, 150),
                            htmlMailToTextMail(html), html, undefined, k === 'coaches' ? 'coach_warnings' : 'background_reminder')) mails++;
                    } catch (err) {
                        this.logger.warn({ requestID, message: `|background mail failed: ${err instanceof Error ? err.message : String(err)}` });
                    }
                }
                const s = pickRow(ret['data'], 'summary') ?? {};
                const digests = Number(s['Digests'] ?? 0); const steps = Number(s['Steps'] ?? 0); const coaches = Number(s['Coaches'] ?? 0);
                this.logger.log({ requestID, message: `|background: ${String(digests)} digest(s), ${String(steps)} step reminder(s), ${String(coaches)} coach digest(s), ${String(mails)} mail(s)` });
                return { digests, steps, coaches, mails };
            },
        });
    }
}
