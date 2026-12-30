import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { pickRow } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { VotesService } from './votes.service';
import { VotesNotifyService } from './votesNotify.service';

/** The minute job's name (JobLocks.JobKey; POST /admin/jobs/run { Step: 'votes' } runs it by hand). */
export const VOTES_JOB = 'votes';

/**
 * A VOTE'S CLOCK, ON TIME (task 81; PLAN §4.26, §5.11): every minute VotesTickDue opens each vote whose start has come (the texts
 * locked: the chain's `opened`), counts each vote whose end has come (the chain's `closed`, the alert `vote_result` to whoever the
 * call told) and sends an open vote's ONE automatic reminder in its last 24 hours, past half its time, to those who have not voted
 * (it names the vote and its end, nothing else). A read or a ballot ticks the vote as well (VoteTick), so the job is for the alerts;
 * a second run does nothing. Every alert is pushed here (VotesNotifyService: socket, push where the person's switch is on).
 */
@Injectable()
export class VotesStep implements OnModuleInit {
    private readonly logger = new Logger('VotesStep');

    constructor(
        private readonly svc: VotesService,
        private readonly jobs: JobsService,
        private readonly notify: VotesNotifyService,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: VOTES_JOB,
            label: 'Glasanja: otvaranje na početku, prebrojavanje na kraju, jedan podsjetnik onima koji nisu glasali',
            run: ({ requestID }) => this.run(requestID),
        });
    }

    async run(requestID: string): Promise<{ votes: number; reminded: number }> {
        const ret = await this.svc.tickDue(requestID);
        this.notify.alerts(requestID, ret, 0, 'alerts');
        const s = pickRow(ret['data'], 'summary') ?? {};
        const out = { votes: Number(s['Votes'] ?? 0), reminded: Number(s['Reminded'] ?? 0) };
        if (out.reminded > 0) this.logger.log({ requestID, message: `|votes: ${String(out.votes)} vote(s) ticked, ${String(out.reminded)} reminder(s)` });
        return out;
    }
}
