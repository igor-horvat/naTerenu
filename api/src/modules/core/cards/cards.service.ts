import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The membership card's procs (mysql/proc/Cards/; task 78), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER:
 * every proc takes the calling UserID (from the token) and decides itself -- MemberCardAccess (own, a guardian, a helper;
 * the board) + ClubWriteCheck for a write, AttendanceAccessCheck for a coach's check-in list.
 */
@Injectable()
export class CardsService {
    private readonly logger = new Logger(CardsService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    mine(r: string, userID: number) { return this.call(r, 'MemberCardsMine', [userID]); }
    issue(r: string, userID: number, memberID: number, kind: 'app' | 'print', ref: string, secretEnc: string) {
        return this.call(r, 'MemberCardIssue', [userID, memberID, kind, ref, secretEnc]);
    }
    cancel(r: string, userID: number, cardID: number, reason: string) { return this.call(r, 'MemberCardCancel', [userID, cardID, reason]); }
    get(r: string, userID: number, cardID: number) { return this.call(r, 'MemberCardGet', [userID, cardID]); }
    clubMember(r: string, userID: number, memberID: number) { return this.call(r, 'ClubMemberCardsGet', [userID, memberID]); }
    sheet(r: string, userID: number, eventID: number, day: string) { return this.call(r, 'AttendanceCardsGet', [userID, eventID, day]); }
}
