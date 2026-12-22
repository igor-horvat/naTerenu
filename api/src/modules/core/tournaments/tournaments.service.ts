import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The procs of the tournaments (mysql/proc/Tournaments/), one call each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every proc asks
 * TournamentAccessGet / MemberAccessCheck with the token's user. The procs marked `-- INTERNAL` are called only by other procs.
 */
export const TOURNAMENT_PROCS = [
    'ClubTournamentsGet', 'TournamentSave', 'TournamentGet', 'TournamentsMine',
    'TournamentEventSave', 'TournamentEventStatusSet', 'TournamentEventGet',
    'TournamentEnter', 'TournamentPartnerAnswer', 'TournamentEntryWithdraw', 'TournamentSeedsSet', 'TournamentDrawSave',
    'TournamentMatchGet', 'TournamentMatchSchedule', 'TournamentResultEnter', 'TournamentResultConfirm', 'TournamentResultDispute',
    'TournamentResultsRun',
] as const;
export type TournamentProc = typeof TOURNAMENT_PROCS[number];

@Injectable()
export class TournamentsService {
    private readonly logger = new Logger(TournamentsService.name);

    constructor(private readonly db: DatabaseService) { }

    call(requestID: string, proc: TournamentProc, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }
}
