import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The obligations list's procs (mysql/proc/Obligations/), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every
 * proc takes the token's user and decides (ClubAccessGet + ObligationKindsVisibleFill); the list LOGS ITS OWN LOOK at health or
 * criminal-record lines (SensitiveAccessLogAdd, in the same call) -- this service never logs and never needs to.
 */
@Injectable()
export class ObligationsService {
    private readonly logger = new Logger(ObligationsService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    list(r: string, userID: number, clubID: number, status: string, jti: string) { return this.call(r, 'ClubObligationsList', [userID, clubID, status, jti]); }
    decide(r: string, userID: number, obligationID: number, status: string, reason: string, note: string, jti: string) {
        return this.call(r, 'ClubObligationDecide', [userID, obligationID, status, reason, note, jti]);
    }
    refresh(r: string, userID: number, clubID: number) { return this.call(r, 'ClubObligationsRefresh', [userID, clubID]); }
    run(r: string, day: string) { return this.call(r, 'ObligationsRun', [day, 0]); }
    today(r: string, userID: number, clubID: number) { return this.call(r, 'ClubTodayGet', [userID, clubID]); }
}
