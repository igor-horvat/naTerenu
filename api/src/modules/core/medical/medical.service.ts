import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The medical certificates' and the sensitive-data log's procs (mysql/proc/Medical/), one method each. NO AUTHORISATION
 * HERE OR IN THE CONTROLLER: every proc takes the token's user (and the session's jti, for the log's app) and decides --
 * MedicalMemberAccess (one member), MedicalStaffAccess + MedicalVisibleFill (lists). The procs that show health data to
 * staff WRITE THE LOG THEMSELVES (SensitiveAccessLogAdd, in the same call): this service never logs and never needs to.
 */
@Injectable()
export class MedicalService {
    private readonly logger = new Logger(MedicalService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    groupStatus(r: string, userID: number, groupID: number, jti: string) { return this.call(r, 'MedicalGroupStatus', [userID, groupID, jti]); }
    eventStatus(r: string, userID: number, eventID: number, day: string, jti: string) { return this.call(r, 'MedicalEventStatus', [userID, eventID, day, jti]); }
    member(r: string, userID: number, memberID: number, jti: string) { return this.call(r, 'MemberMedicalGet', [userID, memberID, jti]); }
    save(r: string, userID: number, memberID: number, checkID: number, examDate: string, fitUntil: string | null, consent: number | null, jti: string) {
        return this.call(r, 'MedicalCheckSave', [userID, memberID, checkID, examDate, fitUntil, consent, jti]);
    }
    confirm(r: string, userID: number, checkID: number, jti: string) { return this.call(r, 'MedicalCheckConfirm', [userID, checkID, jti]); }
    remove(r: string, userID: number, checkID: number, jti: string) { return this.call(r, 'MedicalCheckDelete', [userID, checkID, jti]); }
    mine(r: string, userID: number) { return this.call(r, 'MedicalMine', [userID]); }
    list(r: string, userID: number, clubID: number, groupID: number, status: string, exportIt: boolean, jti: string) {
        return this.call(r, 'ClubMedicalList', [userID, clubID, groupID, status, exportIt ? 1 : 0, jti]);
    }
    clubLog(r: string, userID: number, clubID: number, from: string, to: string, memberID: number, kind: string) {
        return this.call(r, 'ClubSensitiveLogGet', [userID, clubID, from, to, memberID, kind]);
    }
    memberLog(r: string, userID: number, memberID: number) { return this.call(r, 'MemberSensitiveLogGet', [userID, memberID]); }
    adminCounts(r: string, userID: number, clubID: number) { return this.call(r, 'AdminSensitiveLogCounts', [userID, clubID]); }
    remindersRun(r: string, day: string) { return this.call(r, 'MedicalRemindersRun', [day, 0]); }
}
