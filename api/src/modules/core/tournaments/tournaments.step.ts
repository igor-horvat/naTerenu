import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { pickRow } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { utcText } from '../ladder/ladderStepRules';
import { TournamentsService } from './tournaments.service';
import { TOURNAMENT_CONFIRM_EVERY_SECONDS, TOURNAMENT_CONFIRM_JOB } from './tournamentStepRules';

export { TOURNAMENT_CONFIRM_JOB };

/**
 * A TOURNAMENT'S RESULTS CONFIRM THEMSELVES (PLAN §4.21 step 5; task 74): every hour TournamentResultsRun -- ACTIVE clubs with the
 * feature on, published tournaments -- confirms a result one side entered and the other side did not answer in 48 hours, and the
 * winner moves on in the bracket (TournamentMatchFinish). Every alert is pushed here (ClubsNotifyService.fanOut). IDEMPOTENT: a second
 * run of the same instant confirms nothing (tournaments.db.spec.ts).
 */
@Injectable()
export class TournamentsStep implements OnModuleInit {
    private readonly logger = new Logger('TournamentsStep');

    constructor(
        private readonly svc: TournamentsService,
        private readonly jobs: JobsService,
        private readonly notify: ClubsNotifyService,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: TOURNAMENT_CONFIRM_JOB,
            label: 'Turniri: rezultati bez odgovora potvrđeni nakon 48 sati (svaki sat)',
            everySeconds: TOURNAMENT_CONFIRM_EVERY_SECONDS,
            run: ({ requestID }) => this.run(requestID, utcText(new Date())),
        });
    }

    /** One run as of an instant (UTC 'YYYY-MM-DD HH:MM:SS'). */
    async run(requestID: string, asOfUtc: string): Promise<{ confirmed: number }> {
        const ret = await this.svc.call(requestID, 'TournamentResultsRun', [asOfUtc]);
        this.notify.fanOut(requestID, ret);
        const confirmed = Number(pickRow(ret['data'], 'summary')?.['Confirmed'] ?? 0);
        if (confirmed > 0) this.logger.log({ requestID, message: `|tournaments: ${String(confirmed)} result(s) confirmed after 48 hours` });
        return { confirmed };
    }
}
