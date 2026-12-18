import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The club's exit (task 26; mysql/proc/ClubExit/): the club's export, closing, our admin's support view. No authorisation here: the
 * procs decide (ClubAccessGet: the president; Users.Role 0: our admin). The builder calls the modules' OWN procs AS THE REQUESTER
 * (the members list, the treasury, the books, the register of decisions), so their rules apply to the ZIP too.
 */
@Injectable()
export class ClubExitService {
    private readonly logger = new Logger(ClubExitService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- the president ------------------------------------------------------------------------------------------------------
    list(r: string, userID: number, clubID: number) { return this.call(r, 'ClubExportsList', [userID, clubID]); }
    request(r: string, userID: number, clubID: number, withSensitive: 0 | 1) { return this.call(r, 'ClubExportRequest', [userID, clubID, withSensitive]); }
    fileGet(r: string, userID: number, exportID: number) { return this.call(r, 'ClubExportFileGet', [userID, exportID]); }
    closeAsk(r: string, userID: number, clubID: number, reason: string, withSensitive: 0 | 1) {
        return this.call(r, 'ClubCloseAsk', [userID, clubID, reason, withSensitive]);
    }
    closeWithdraw(r: string, userID: number, clubID: number) { return this.call(r, 'ClubCloseWithdraw', [userID, clubID]); }

    // ---- the jobs worker ---------------------------------------------------------------------------------------------------
    claim(r: string) { return this.call(r, 'ClubExportClaim', []); }
    data(r: string, exportID: number) { return this.call(r, 'ClubExportData', [exportID]); }
    done(r: string, exportID: number, key: string, fileName: string, size: number, contents: unknown, keepDays: number) {
        return this.call(r, 'ClubExportDone', [exportID, key, fileName, size, JSON.stringify(contents), keepDays]);
    }
    fail(r: string, exportID: number, code: number) { return this.call(r, 'ClubExportFail', [exportID, code]); }
    sweep(r: string) { return this.call(r, 'ClubExportSweep', []); }

    // ---- the modules' own procs, AS THE REQUESTER (their rules apply) ------------------------------------------------------
    register(r: string, userID: number, clubID: number, onDate: string) { return this.call(r, 'ClubMembersRegisterGet', [userID, clubID, onDate, 1]); }
    treasury(r: string, userID: number, clubID: number, from: string, to: string) { return this.call(r, 'ClubTreasuryExportGet', [userID, clubID, from, to]); }
    books(r: string, userID: number, clubID: number, from: string, to: string) { return this.call(r, 'ClubTreasuryBooksGet', [userID, clubID, from, to]); }
    decisions(r: string, userID: number, clubID: number) { return this.call(r, 'ClubDecisionsList', [userID, clubID, 0, '', 1]); }

    // ---- our admin ------------------------------------------------------------------------------------------------------------
    adminExit(r: string, actorUserID: number, clubID: number) { return this.call(r, 'AdminClubExitGet', [actorUserID, clubID]); }
    adminCloseConfirm(r: string, actorUserID: number, clubID: number) { return this.call(r, 'AdminClubCloseConfirm', [actorUserID, clubID]); }
    adminSupport(r: string, actorUserID: number, clubID: number) { return this.call(r, 'AdminClubSupportGet', [actorUserID, clubID]); }
}
