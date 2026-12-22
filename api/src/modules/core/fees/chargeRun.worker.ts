import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { pickRow, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { SlipMailWorker } from '../slips/slipMail.worker';
import { FeesService } from './fees.service';

/** The jobs worker's daily step: the charge run. */
export const CHARGE_RUN_STEP = 'charge-run';

/**
 * THE CHARGE RUN AS A STEP OF THE DAILY JOB (PLAN §4.3 step 3, §5.11; task 12; iZgrada's charge run in
 * common/dailyJob): once a day from 05:00 Zagreb, ChargeRunsDaily drafts the next period for every ACTIVE club whose
 * day has come (Clubs.ChargeRunDay) and that has no run for that period yet -- and issues it at once where the club
 * switched "issue automatically" on. Idempotent: a period that has a run is left alone. A club in `setup` is skipped
 * (PLAN §5.11): its treasurer drafts and issues by hand. NOTHING IS SENT HERE: the slips, the mail and the push are
 * task 13's; an open console or app only hears `club:changed` with What 'fees'.
 * THEN THE COURTS (task 71, PLAN §4.18 step 12): CourtChargesDaily sums, from the same club day, every priced booking of a month that
 * is over and has no charge yet into one charge per member and month ('Tereni, studeni 2026: 6 h'); idempotent the same way.
 */
@Injectable()
export class ChargeRunWorker implements OnModuleInit {
    private readonly logger = new Logger('ChargeRunWorker');

    constructor(
        private readonly fees: FeesService,
        private readonly jobs: JobsService,
        private readonly notify: ClubsNotifyService,
        private readonly slipMails: SlipMailWorker,
    ) { }

    onModuleInit(): void {
        this.jobs.register({
            name: CHARGE_RUN_STEP,
            hour: 5,
            label: 'Obračun članarina: nacrt za sljedeće razdoblje na dan kluba (i izdavanje, ako je klub tako odabrao); tereni: mjesečna terećenja',
            run: async ({ requestID, day }) => {
                const d = (await this.fees.runsDaily(requestID, day))['data'];
                for (const c of pickSet(d, 'clubs')) this.notify.afterClubChange(requestID, Number(c['ClubID'] ?? 0), 'fees');
                const s = pickRow(d, 'summary') ?? {};
                // the courts' month (task 71)
                const cd = (await this.fees.courtChargesDaily(requestID, day))['data'];
                for (const c of pickSet(cd, 'clubs')) this.notify.afterClubChange(requestID, Number(c['ClubID'] ?? 0), 'fees');
                const cs = pickRow(cd, 'summary') ?? {};
                const out = {
                    clubs: Number(s['Clubs'] ?? 0), drafted: Number(s['Drafted'] ?? 0), issued: Number(s['Issued'] ?? 0),
                    charges: Number(s['Charges'] ?? 0), failed: Number(s['Failed'] ?? 0),
                    courtCharges: Number(cs['Charges'] ?? 0), courtFailed: Number(cs['Failed'] ?? 0),
                };
                // "Issue automatically" made slips in the same transaction (task 13): mail them now, not in a minute.
                if (out.charges > 0 || Number(cs['Slips'] ?? 0) > 0) this.slipMails.kick();
                this.logger.log({ requestID, message: `|charge run: ${String(out.drafted)} draft(s), ${String(out.issued)} issued (${String(out.charges)} charge(s)), ${String(out.failed)} failed; courts: ${String(out.courtCharges)} charge(s), ${String(out.courtFailed)} failed` });
                return out;
            },
        });
    }
}
