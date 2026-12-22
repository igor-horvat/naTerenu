import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/** The procs of the ladder (mysql/proc/Ladder/), one call each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every proc asks LadderAccessGet / MemberAccessCheck with the token's user. */
export const LADDER_PROCS = [
    'LaddersMine', 'LadderGet', 'LadderJoin', 'LadderLeave', 'LadderPlayerGet',
    'LadderChallengeCreate', 'LadderChallengeGet', 'LadderChallengeAnswer', 'LadderChallengePick', 'LadderChallengeWithdraw',
    'LadderChallengeBookingSet', 'LadderResultEnter', 'LadderResultConfirm', 'LadderResultDispute', 'LadderDisputeDecide',
    'ClubLaddersGet', 'LadderSave', 'LadderMovesList', 'LadderHandMove', 'LadderDeadlinesRun',
] as const;
export type LadderProc = typeof LADDER_PROCS[number];

@Injectable()
export class LadderService {
    private readonly logger = new Logger(LadderService.name);

    constructor(private readonly db: DatabaseService) { }

    call(requestID: string, proc: LadderProc, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }
}
