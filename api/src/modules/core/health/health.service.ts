import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { pickRow } from '../../../common/database/resultSets';

export interface DatabaseHealth {
    ok: boolean;
    /** VersionDB's latest row; null when the database or the proc is not there. */
    schema: number | null;
}

/** How long /health waits for the database before it says "down". */
export const DB_CHECK_MS = 3000;

/**
 * The database half of the public GET /health (task 30, weAndMe's health.service.ts, which
 * came from myTasks). GET /check and GET /check/health (task 27, check.controller.ts) are
 * the uptime check's deeper look: the jobs worker and the daily steps.
 */
@Injectable()
export class HealthService {

    constructor(private readonly databaseService: DatabaseService) { }
    private readonly logger = new Logger(HealthService.name);

    /**
     * One proc call (VersionDBGet): it answers only when the database is up, the
     * tables are built (createTablesInDB.sh) and the procs are in
     * (saveProceduresInDB.sh). Never throws; a database slower than DB_CHECK_MS is "down".
     */
    public async database(requestID: string): Promise<DatabaseHealth> {
        let timer: NodeJS.Timeout | undefined;
        const timeout = new Promise<DatabaseHealth>((resolve) => {
            timer = setTimeout(() => resolve({ ok: false, schema: null }), DB_CHECK_MS);
        });
        const check = this.databaseService.procedureExecute(requestID, 'CALL VersionDBGet()', [])
            .then((rows): DatabaseHealth => {
                const version = Number(pickRow(rows.data, 'version')?.Version);
                return { ok: true, schema: Number.isFinite(version) ? version : null };
            })
            .catch((): DatabaseHealth => {
                this.logger.log({ requestID, message: '|health: database not reachable or not built' });
                return { ok: false, schema: null };
            });
        try {
            return await Promise.race([check, timeout]);
        } finally {
            clearTimeout(timer);
        }
    }
}
