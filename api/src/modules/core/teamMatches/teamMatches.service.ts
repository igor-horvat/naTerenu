import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The procs of a team's matches (mysql/proc/TeamMatches/), one call each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every proc asks
 * TeamMatchAccessGet / ClubAccessGet with the token's user. The procs marked `-- INTERNAL` are called only by other procs; the
 * calendar's EventWatchersSelect is read after a tap so the families' open match follows it.
 */
export const TEAM_MATCH_PROCS = [
    'TeamMatchGet', 'TeamMatchSave', 'TeamMatchSquadSet', 'TeamMatchCallSend', 'TeamMatchLineupSet', 'TeamMatchEventsSave',
    'TeamMatchResultSet', 'TeamMatchReportGet', 'ClubTeamMatchesList', 'ClubTeamMatchStats', 'TeamMatchFixturesImport',
    'ClubTeamMatchSettingsSet', 'EventWatchersSelect',
] as const;
export type TeamMatchProc = typeof TEAM_MATCH_PROCS[number];

@Injectable()
export class TeamMatchesService {
    private readonly logger = new Logger(TeamMatchesService.name);

    constructor(private readonly db: DatabaseService) { }

    call(requestID: string, proc: TeamMatchProc, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }
}
