import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/** One tap as the proc takes it (attendance.controller.ts normalises the instant to UTC 'YYYY-MM-DD HH:MM:SS.mmm'). */
export interface MarkParam {
    MemberID: number | null;
    CoachUserID: number | null;
    Status: string;
    Reason: string;
    Guest: number;
    TappedAt: string | null;
    /** task 78: 'tap' | 'scan' (the proc keeps 'scan' for a member only), and 'offline' for a card shown from the phone's copy. */
    Via: string;
    ScanMark: string;
}

/**
 * Attendance's procs (mysql/proc/Attendance/), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER: a sheet asks
 * AttendanceAccessCheck (the board; a coach / team manager of one of the event's groups, the 7-day rule), the numbers
 * ClubAccessGet + the caller's groups, a player's numbers MemberAccessCheck for the parents' side.
 */
@Injectable()
export class AttendanceService {
    private readonly logger = new Logger(AttendanceService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    sheet(r: string, userID: number, eventID: number, day: string) { return this.call(r, 'AttendanceSheetGet', [userID, eventID, day]); }
    save(r: string, userID: number, eventID: number, day: string, allPresentAt: string | null, marks: MarkParam[]) {
        return this.call(r, 'AttendanceSave', [userID, eventID, day, allPresentAt, JSON.stringify(marks)]);
    }
    guests(r: string, userID: number, eventID: number, day: string, q: string) { return this.call(r, 'AttendanceGuestsFind', [userID, eventID, day, q]); }
    stats(r: string, userID: number, clubID: number, from: string, to: string, groupID: number) {
        return this.call(r, 'ClubAttendanceStats', [userID, clubID, from, to, groupID]);
    }
    exportGrid(r: string, userID: number, clubID: number, groupID: number, from: string, to: string) {
        return this.call(r, 'ClubAttendanceExport', [userID, clubID, groupID, from, to]);
    }
    member(r: string, userID: number, memberID: number) { return this.call(r, 'MemberAttendanceGet', [userID, memberID]); }
}
