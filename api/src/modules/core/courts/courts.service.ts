import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/** The procs of courts and booking (mysql/proc/Courts/) and their prices (mysql/proc/CourtPrices/), one call each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every proc asks ClubAccessGet / MemberAccessCheck with the token's user. */
export const COURT_PROCS = [
    'ClubCourtsGet', 'ClubCourtSave', 'ClubCourtRulesSave', 'ClubCourtPeriodSave', 'ClubCourtPeriodDelete', 'ClubCourtBlockAdd', 'CourtBlockRemove',
    'BookingDayGet', 'BookingCreate', 'BookingGet', 'BookingCancel', 'BookingsMine', 'BookingOptionsMine', 'BookingPlayersFind', 'ClubBookingsList',
    // task 71, the prices (mysql/proc/CourtPrices/)
    'ClubCourtPricesGet', 'ClubCourtPriceRuleSave', 'ClubCourtPriceRuleDelete', 'ClubCourtPriceSettingsSave', 'ClubCourtChargesRun', 'BookingNoShowSet',
] as const;
export type CourtProc = typeof COURT_PROCS[number];

@Injectable()
export class CourtsService {
    private readonly logger = new Logger(CourtsService.name);

    constructor(private readonly db: DatabaseService) { }

    call(requestID: string, proc: CourtProc, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }
}
