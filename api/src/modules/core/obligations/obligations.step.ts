import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { pickRow } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { ObligationsService } from './obligations.service';

/** The jobs worker's daily step: the obligations list. */
export const OBLIGATIONS_STEP = 'obligations';
/** 06:00 Zagreb: after the charge run (05:00), before the medical and background reminders (07:00). */
export const OBLIGATIONS_HOUR = 6;

/**
 * THE OBLIGATIONS LIST (PLAN §4.16, §5.11; task 25): once a day ObligationsRun -- ACTIVE clubs only, nothing in setup -- raises
 * what the club's data and the calendar of the law ask for and resolves what the data no longer shows, one transaction per club.
 * IDEMPOTENT (a second run of the day changes nothing). It SENDS NOTHING: Obveze, Danas and Pregled show the list (the medical
 * and background steps already remind the people concerned). "As of" a day (code profile): POST /admin/jobs/run { Step:
 * 'obligations', AsOf }; one club in SQL: CALL ObligationsRun('<day>', <ClubID>).
 */
@Injectable()
export class ObligationsStep implements OnModuleInit {
    private readonly logger = new Logger('ObligationsStep');

    constructor(
        private readonly svc: ObligationsService,
        private readonly jobs: JobsService,
    ) { }

    onModuleInit(): void {
        this.jobs.register({
            name: OBLIGATIONS_STEP,
            hour: OBLIGATIONS_HOUR,
            label: 'Obveze kluba: iz podataka (liječničke, treneri, posebna uvjerenja, popis članova, izvadak) i iz kalendara zakona',
            run: async ({ requestID, day }) => {
                const s = pickRow((await this.svc.run(requestID, day))['data'], 'summary') ?? {};
                const out = { clubs: Number(s['Clubs'] ?? 0), opened: Number(s['Opened'] ?? 0), resolved: Number(s['Resolved'] ?? 0) };
                this.logger.log({ requestID, message: `|obligations: ${String(out.clubs)} club(s), ${String(out.opened)} raised, ${String(out.resolved)} resolved` });
                return out;
            },
        });
    }
}
