import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { pickRow } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { LadderService } from './ladder.service';
import { LADDER_CONFIRM_EVERY_SECONDS, LADDER_CONFIRM_JOB, LADDER_HOUR, LADDER_STEP, ladderAsOf, utcText } from './ladderStepRules';

export { LADDER_CONFIRM_JOB, LADDER_STEP };

/**
 * THE LADDER'S DEADLINES RUN BY THEMSELVES (PLAN §4.20 steps 3-4, §5.11; task 73). Once a day LadderDeadlinesRun -- ACTIVE clubs with
 * the feature on -- expires the challenges not answered in time (the ladder's Unanswered rule: a loss moves the challenger up), lets
 * the accepted ones not played in time lapse, confirms the results nobody answered in 48 hours (and moves the ladder), reminds of the
 * last day to answer and of the last days to play, and drops the inactive players (when the ladder has it on). Every alert is pushed
 * here (ClubsNotifyService.fanOut). IDEMPOTENT: a second run of the same instant does nothing (ladder.db.spec.ts). The 48 hours are
 * also checked every hour (LADDER_CONFIRM_JOB), so a result is confirmed within the hour after its 48 hours, not the next morning.
 */
@Injectable()
export class LadderStep implements OnModuleInit {
    private readonly logger = new Logger('LadderStep');

    constructor(
        private readonly svc: LadderService,
        private readonly jobs: JobsService,
        private readonly notify: ClubsNotifyService,
    ) { }

    onModuleInit(): void {
        this.jobs.register({
            name: LADDER_STEP,
            hour: LADDER_HOUR,
            label: 'Rang-lista: istekli i neodigrani izazovi, rezultati potvrđeni nakon 48 sati, podsjetnici na rokove, pad zbog neaktivnosti',
            run: ({ requestID, day }) => this.run(requestID, ladderAsOf(day), 'all'),
        });
        this.jobs.registerMinute({
            name: LADDER_CONFIRM_JOB,
            label: 'Rang-lista: rezultati bez odgovora potvrđeni nakon 48 sati (svaki sat)',
            everySeconds: LADDER_CONFIRM_EVERY_SECONDS,
            run: ({ requestID }) => this.run(requestID, utcText(new Date()), 'confirm'),
        });
    }

    /** One run as of an instant (UTC 'YYYY-MM-DD HH:MM:SS'). */
    async run(requestID: string, asOfUtc: string, only: 'all' | 'confirm'): Promise<{ expired: number; lapsed: number; confirmed: number; reminders: number; drops: number }> {
        const ret = await this.svc.call(requestID, 'LadderDeadlinesRun', [asOfUtc, only]);
        this.notify.fanOut(requestID, ret);
        const s = pickRow(ret['data'], 'summary') ?? {};
        const out = { expired: Number(s['Expired'] ?? 0), lapsed: Number(s['Lapsed'] ?? 0), confirmed: Number(s['Confirmed'] ?? 0),
            reminders: Number(s['Reminders'] ?? 0), drops: Number(s['Drops'] ?? 0) };
        if (only === 'all' || out.confirmed > 0) {
            this.logger.log({ requestID, message: `|ladder ${only}: ${String(out.expired)} expired, ${String(out.lapsed)} lapsed, ${String(out.confirmed)} confirmed, ${String(out.reminders)} reminder(s), ${String(out.drops)} drop(s)` });
        }
        return out;
    }
}
