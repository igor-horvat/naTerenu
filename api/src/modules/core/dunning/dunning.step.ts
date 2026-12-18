import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { DUNNING_STEP } from './dunningRules';
import { DunningMessageWorker } from './dunningMessage.worker';
import { DunningService } from './dunning.service';

export { DUNNING_STEP };
/** DUNNING_HOUR (Zagreb, 0-23; default 9): the hour the day's reminders are made (after the 05:00 charge run). */
export const dunningHour = (): number => {
    const h = Number(process.env.DUNNING_HOUR ?? '9');
    return Number.isInteger(h) && h >= 0 && h <= 23 ? h : 9;
};

export type DunningSummary = {
    day: string;
    clubs: number;
    messages: number;
    charges: number;
    stopped: number;
    failed: number;
    perClub: Array<{ ClubID: number; Stop: string; Made: number; Due: number; Sent: number; Paused: number; PaidToday: number; NoPayer: number; Stopped: number }>;
};

/**
 * REMINDERS, A STEP OF THE DAILY JOB (PLAN §4.6 step 2, §5.5, §5.11; task 15; iZgrada's dunning.step): `dunning` at
 * DUNNING_HOUR (09:00 Zagreb). DunningRun(day) -- the rule is DunningCandidatesFill -- queues, per ACTIVE club whose last
 * statement import is at most 10 days old, one row per charge at a step not yet sent and per payer; the worker
 * (DunningMessageWorker, kicked here) makes the messages. Idempotent: a forced second run of the day, or of any later
 * day, adds nothing for a step that went. "As of" a day (the code profile only): the console's Sustav -> Dnevni posao,
 * or POST /admin/jobs/run { Step: 'dunning', AsOf }.
 */
@Injectable()
export class DunningStep implements OnModuleInit {
    private readonly logger = new Logger('DunningStep');

    constructor(
        private readonly dunning: DunningService,
        private readonly jobs: JobsService,
        private readonly notify: ClubsNotifyService,
        private readonly messages: DunningMessageWorker,
    ) { }

    onModuleInit(): void {
        this.jobs.register({
            name: DUNNING_STEP,
            hour: dunningHour,
            label: 'Podsjetnici i opomene za članarine (koraci kluba; ne kad je zadnji izvadak stariji od 10 dana)',
            run: ({ requestID, day }) => this.run(requestID, day),
        });
    }

    async run(requestID: string, day: string, clubID = 0): Promise<DunningSummary> {
        const d = (await this.dunning.run(requestID, day, clubID))['data'];
        const s = pickRow(d, 'summary') ?? {};
        const n = (v: unknown): number => Number(v ?? 0);
        const perClub = pickSet(d, 'clubs').map((r) => ({
            ClubID: n(r['ClubID']), Stop: cellText(r['Stop']), Made: n(r['Made']), Due: n(r['Due']), Sent: n(r['Sent']), Paused: n(r['Paused']),
            PaidToday: n(r['PaidToday']), NoPayer: n(r['NoPayer']), Stopped: n(r['Stopped']),
        }));
        const out: DunningSummary = {
            day, clubs: n(s['Clubs']), messages: n(s['Messages']), charges: n(s['Charges']), stopped: n(s['Stopped']), failed: n(s['Failed']),
            perClub: perClub.slice(0, 500),
        };
        for (const c of perClub) if (c.Made > 0 || c.Stop) this.notify.afterClubChange(requestID, c.ClubID, 'dunning');
        if (out.messages > 0) this.messages.kick();
        this.logger.log({ requestID, message: `|dunning ${day}: ${String(out.messages)} row(s) for ${String(out.charges)} charge(s) in ${String(out.clubs)} club(s); ${String(out.stopped)} club(s) stopped, ${String(out.failed)} failed` });
        return out;
    }
}
