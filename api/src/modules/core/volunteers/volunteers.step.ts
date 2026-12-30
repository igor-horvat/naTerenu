import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { pickRow } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { VOLUNTEERS_HOUR, VOLUNTEERS_STEP } from './volunteerRules';
import { VolunteersService } from './volunteers.service';


/**
 * THE VOLUNTEERS' YEARLY REPORT'S REMINDER (PLAN §4.28 step 9; Pravilnik NN 109/2021 čl. 4: by 31 March for the year before; task 83):
 * once a day VolunteerRemindersRun -- from 1 March, and 7 days before the due day unless the obligation is done -- alerts the club's
 * secretaries (else its presidents) of a club that had volunteering that year, once each step. A REMINDER ONLY: the app prepares the
 * numbers and never sends the report. "As of" a day (code profile): POST /admin/jobs/run { Step: 'volunteers', AsOf }; one club in SQL:
 * CALL VolunteerRemindersRun('<day>', <ClubID>).
 */
@Injectable()
export class VolunteersStep implements OnModuleInit {
    private readonly logger = new Logger('VolunteersStep');

    constructor(
        private readonly svc: VolunteersService,
        private readonly jobs: JobsService,
        private readonly notify: ClubsNotifyService,
    ) { }

    onModuleInit(): void {
        this.jobs.register({
            name: VOLUNTEERS_STEP,
            hour: VOLUNTEERS_HOUR,
            label: 'Volonteri: podsjetnik tajniku na godišnje izvješće (od 1. ožujka, i 7 dana prije roka 31. ožujka)',
            run: async ({ requestID, day }) => {
                const ret = await this.svc.remindersRun(requestID, day);
                this.notify.fanOut(requestID, ret);
                const s = pickRow(ret['data'], 'summary') ?? {};
                const out = { first: Number(s['First'] ?? 0), last: Number(s['Last'] ?? 0) };
                this.logger.log({ requestID, message: `|volunteers: ${String(out.first)} first, ${String(out.last)} last reminder club(s)` });
                return out;
            },
        });
    }
}
