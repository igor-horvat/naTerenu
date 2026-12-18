import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { MAIL_SUBJECTS, mailLangOf } from '../user/templates/mailChrome';
import { dayOf, hrDate } from './memberRules';
import { MembersService } from './members.service';
import { giveMeMailTemplateAge18Notice } from './templates/memberMail.template';

/** The jobs worker's daily step: the rule at 18. */
export const GUARDIANS_AGE18_STEP = 'guardians-age18';

/**
 * THE RULE AT 18 (PLAN §3.2 step 5, §9 question 10 -- the plan's recommendation; the lawyer confirms; task 10): once a
 * day from 06:00 Zagreb, GuardiansAge18Run (a) tells the adults of somebody who turns 18 within 30 days, and that
 * person, once -- an alert, a push and this mail -- and (b) ends the guardians' links of a person of full age unless the
 * member said "keep them" (Persons.KeepGuardians). Idempotent: the notice is stamped, an ended link is ended.
 */
@Injectable()
export class GuardiansAge18Worker implements OnModuleInit {
    private readonly logger = new Logger('GuardiansAge18Worker');

    constructor(
        private readonly members: MembersService,
        private readonly jobs: JobsService,
        private readonly mail: MailService,
        private readonly notify: ClubsNotifyService,
    ) { }

    onModuleInit(): void {
        this.jobs.register({
            name: GUARDIANS_AGE18_STEP,
            hour: 6,
            label: 'Punoljetnost člana: obavijest 30 dana prije i prestanak pristupa roditelja',
            run: async ({ requestID, day }) => {
                const ret = await this.members.age18Run(requestID, day);
                this.notify.fanOut(requestID, ret);
                let mails = 0;
                for (const m of pickSet(ret['data'], 'mails')) {
                    const lang = mailLangOf(m['LangID']);
                    const on = dayOf(m['OnDate']) ?? '';
                    try {
                        const html = giveMeMailTemplateAge18Notice(
                            { name: cellText(m['Name']), onDate: lang === 'hr' ? hrDate(on) : on, self: Number(m['IsSelf'] ?? 0) === 1 }, lang);
                        if (await this.mail.sendThatMail(requestID, cellText(m['Email']), MAIL_SUBJECTS['guardianAge18'][lang],
                            htmlMailToTextMail(html), html, undefined, 'guardian_age18')) mails++;
                    } catch (err) {
                        this.logger.warn({ requestID, message: `|age-18 notice mail failed: ${err instanceof Error ? err.message : String(err)}` });
                    }
                }
                const s = pickRow(ret['data'], 'summary') ?? {};
                const noticed = Number(s['Noticed'] ?? 0); const ended = Number(s['Ended'] ?? 0);
                this.logger.log({ requestID, message: `|guardians at 18: ${String(noticed)} noticed, ${String(ended)} link(s) ended, ${String(mails)} mail(s)` });
                return { noticed, ended, mails };
            },
        });
    }
}
