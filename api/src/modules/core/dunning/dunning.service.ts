import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The reminder procs (mysql/proc/Dunning/), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER: the club's
 * side asks ClubAccessGet (the treasurer and the president; the debtors list answers each club role its own shape);
 * whether a club may send is ClubSendCheck's, in DunningCandidatesFill. The run, the claim, the done and the card are
 * the job's and the worker's (no caller).
 */
@Injectable()
export class DunningService {
    private readonly logger = new Logger(DunningService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- the club's side
    get(r: string, userID: number, clubID: number, day: string) { return this.call(r, 'ClubDunningGet', [userID, clubID, day]); }
    stepsSave(r: string, userID: number, clubID: number, steps: unknown[]) { return this.call(r, 'ClubDunningStepsSave', [userID, clubID, JSON.stringify(steps)]); }
    debtors(r: string, userID: number, clubID: number, groupID: number) { return this.call(r, 'ClubDebtorsList', [userID, clubID, groupID]); }
    sent(r: string, userID: number, clubID: number, from: string | null, to: string | null, memberID: number) {
        return this.call(r, 'ClubDunningSentList', [userID, clubID, from, to, memberID]);
    }
    pauseSet(r: string, userID: number, memberID: number, until: string, reason: string, today: string) {
        return this.call(r, 'ClubDunningPauseSet', [userID, memberID, until, reason, today]);
    }
    pauseEnd(r: string, userID: number, pauseID: number) { return this.call(r, 'ClubDunningPauseEnd', [userID, pauseID]); }

    // ---- the daily step and the worker
    /** Every active club (0) or one, as of a day. */
    run(r: string, day: string, clubID = 0) { return this.call(r, 'DunningRun', [day, clubID]); }
    messageClaim(r: string, limit: number) { return this.call(r, 'DunningMessageClaim', [limit]); }
    messageDone(r: string, sentIDs: number[], result: string, alert: boolean, mailRequestID: string, message: string) {
        return this.call(r, 'DunningMessageDone', [JSON.stringify(sentIDs), result, alert ? 1 : 0, mailRequestID, message]);
    }
    memberCard(r: string, memberID: number) { return this.call(r, 'DunningMemberCardGet', [memberID]); }
}
