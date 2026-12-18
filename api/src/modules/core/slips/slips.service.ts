import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The slip procs (mysql/proc/Slips/), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLERS: the club's side asks
 * ClubAccessGet (the treasurer and the president; the sample also the secretary), the parents' side MemberFeesAccessCheck,
 * the link only its token's hash. Whether a club may send is ClubSendCheck's, whether it has an account
 * ClubSlipAccountCheck's -- both in the procs.
 */
@Injectable()
export class SlipsService {
    private readonly logger = new Logger(SlipsService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- the club's side
    list(r: string, userID: number, clubID: number, period: string, runID: number) { return this.call(r, 'ClubSlipsList', [userID, clubID, period, runID]); }
    send(r: string, userID: number, clubID: number) { return this.call(r, 'ClubSlipsSend', [userID, clubID]); }
    batch(r: string, userID: number, clubID: number, runID: number, period: string, groupID: number, chargeID: number) {
        return this.call(r, 'ClubSlipsBatchGet', [userID, clubID, runID, period, groupID, chargeID]);
    }
    sample(r: string, userID: number, clubID: number) { return this.call(r, 'ClubSlipSampleGet', [userID, clubID]); }

    // ---- the parents' side and the link
    mine(r: string, userID: number, chargeID: number) { return this.call(r, 'MemberSlipGet', [userID, chargeID]); }
    byToken(r: string, tokenHash: string) { return this.call(r, 'SlipPublicGet', [tokenHash]); }

    // ---- the worker
    mailClaim(r: string, limit: number) { return this.call(r, 'SlipMailClaim', [limit]); }
    mailDone(r: string, items: Array<{ SlipID: number; Hash: string }>, result: 'sent' | 'noEmail' | 'failed', mailRequestID: string, message: string) {
        return this.call(r, 'SlipMailDone', [JSON.stringify(items), result, mailRequestID, message]);
    }
}
