import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { DatabaseService } from '../../../common/database/mysql2.db.service';
import { JobsService } from '../../../common/jobs/jobs.service';

/** The jobs worker's daily step: the mail log's retention. */
export const MAIL_LOG_PRUNE_STEP = 'mail-log-prune';

/**
 * Mail log retention (ported from weAndMe): rows older than 12 months go -- a daily step of the jobs worker
 * (common/jobs; it was an @Cron, and iZgrada found its ScheduleModule was never registered), once a day from 04:00
 * Zagreb. Idempotent: a second run of the day, or another API process, deletes nothing.
 */
@Injectable()
export class MailLogPruneWorker implements OnModuleInit {
    private readonly logger = new Logger('MailLogPruneWorker');

    constructor(private readonly db: DatabaseService, private readonly jobs: JobsService) { }

    onModuleInit(): void {
        this.jobs.register({
            name: MAIL_LOG_PRUNE_STEP,
            hour: 4,
            label: 'Brisanje zapisa e-mailova starijih od 12 mjeseci',
            run: async ({ requestID }) => {
                const ret = await this.db.procedureExecute(requestID, 'CALL MailLogPrune()', []);
                const deleted = Number(((ret['data'])[0]?.[0] as { Deleted?: number } | undefined)?.Deleted ?? 0);
                this.logger.log({ requestID, message: `|mail log prune: ${String(deleted)} row(s) older than 12 months` });
                return { deleted };
            },
        });
    }
}
