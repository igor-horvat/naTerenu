import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { DatabaseService } from '../../../common/database/mysql2.db.service';
import { JobsService } from '../../../common/jobs/jobs.service';

/** The jobs worker's daily step: the kept members files do not stay. */
export const IMPORT_FILES_PRUNE_STEP = 'import-files-prune';

/**
 * An uploaded members file holds every member's data, OIBs included (task 09): ImportFilesPrune marks a batch nobody
 * applied as abandoned after 7 days and clears the file's key of an applied one after 90; the nightly S3 sweep then
 * deletes the objects no row points at. Once a day from 04:00 Zagreb; idempotent.
 */
@Injectable()
export class ImportFilesPruneWorker implements OnModuleInit {
    private readonly logger = new Logger('ImportFilesPruneWorker');

    constructor(private readonly db: DatabaseService, private readonly jobs: JobsService) { }

    onModuleInit(): void {
        this.jobs.register({
            name: IMPORT_FILES_PRUNE_STEP,
            hour: 4,
            label: 'Brisanje datoteka uvoza članova (neprimijenjene nakon 7 dana, primijenjene nakon 90)',
            run: async ({ requestID }) => {
                const ret = await this.db.procedureExecute(requestID, 'CALL ImportFilesPrune()', []);
                const row = (ret['data'])[0]?.[0] as { Abandoned?: number; Cleared?: number } | undefined;
                const abandoned = Number(row?.Abandoned ?? 0);
                const cleared = Number(row?.Cleared ?? 0);
                this.logger.log({ requestID, message: `|import files prune: ${String(abandoned)} abandoned, ${String(cleared)} file key(s) cleared` });
                return { abandoned, cleared };
            },
        });
    }
}
