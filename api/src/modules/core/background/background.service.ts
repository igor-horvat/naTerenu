import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The coach register's and criminal-record certificates' procs (mysql/proc/Coaches/, mysql/proc/Background/), one method
 * each. NO AUTHORISATION HERE OR IN THE CONTROLLERS: every proc takes the token's user (and the session's jti, for the
 * sensitive-data log's app) and decides -- ClubAccessGet for the coach register, BackgroundAccess for the criminal-record
 * data. The procs that show or change BackgroundChecks / ChildWorkBans WRITE THE LOG THEMSELVES (SensitiveAccessLogAdd, in
 * the same call): this service never logs and never needs to.
 */
@Injectable()
export class BackgroundService {
    private readonly logger = new Logger(BackgroundService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- the coach register
    coaches(r: string, userID: number, clubID: number) { return this.call(r, 'ClubCoachesList', [userID, clubID]); }
    coach(r: string, userID: number, clubID: number, coachUserID: number) { return this.call(r, 'CoachProfileGet', [userID, clubID, coachUserID]); }
    coachSave(r: string, userID: number, clubID: number, coachUserID: number, changes: Record<string, unknown>) {
        return this.call(r, 'CoachProfileSave', [userID, clubID, coachUserID, JSON.stringify(changes)]);
    }
    proposalCreate(r: string, userID: number, clubID: number, changes: Record<string, unknown>) {
        return this.call(r, 'CoachProposalCreate', [userID, clubID, JSON.stringify(changes)]);
    }
    proposalDecide(r: string, userID: number, proposalID: number, accept: boolean, reason: string) {
        return this.call(r, 'CoachProposalDecide', [userID, proposalID, accept ? 1 : 0, reason]);
    }
    groupWarnings(r: string, userID: number, groupID: number) { return this.call(r, 'CoachGroupWarnings', [userID, groupID]); }

    // ---- criminal-record certificates
    list(r: string, userID: number, clubID: number, jti: string) { return this.call(r, 'BackgroundList', [userID, clubID, jti]); }
    person(r: string, userID: number, clubID: number, subjectUserID: number, jti: string) {
        return this.call(r, 'BackgroundPersonGet', [userID, clubID, subjectUserID, jti]);
    }
    options(r: string, userID: number, clubID: number, search: string) { return this.call(r, 'BackgroundPeopleOptions', [userID, clubID, search]); }
    personAdd(r: string, userID: number, clubID: number, subjectUserID: number, kind: string) {
        return this.call(r, 'BackgroundPersonAdd', [userID, clubID, subjectUserID, kind]);
    }
    personEnd(r: string, userID: number, bgPersonID: number) { return this.call(r, 'BackgroundPersonEnd', [userID, bgPersonID]); }
    checkSave(r: string, userID: number, clubID: number, checkID: number, subjectUserID: number,
        c: { ConsentOn?: string; RequestedOn?: string; IssuedOn?: string; Clear?: number; NextCheckOn?: string }, jti: string) {
        return this.call(r, 'BackgroundCheckSave', [userID, clubID, checkID, subjectUserID, c.ConsentOn ?? null, c.RequestedOn ?? null,
            c.IssuedOn ?? null, c.Clear ?? 0, c.NextCheckOn ?? null, jti]);
    }
    checkDelete(r: string, userID: number, checkID: number, jti: string) { return this.call(r, 'BackgroundCheckDelete', [userID, checkID, jti]); }
    banCreate(r: string, userID: number, clubID: number, subjectUserID: number, kind: string, fromDate: string | null, convictionOn: string | null, jti: string) {
        return this.call(r, 'ChildWorkBanCreate', [userID, clubID, subjectUserID, kind, fromDate, convictionOn, jti]);
    }
    banStep(r: string, userID: number, banID: number, step: string, state: string, doneOn: string | null, jti: string) {
        return this.call(r, 'ChildWorkBanStepSet', [userID, banID, step, state, doneOn, jti]);
    }
    banLift(r: string, userID: number, banID: number, reason: string, jti: string) { return this.call(r, 'ChildWorkBanLift', [userID, banID, reason, jti]); }
    mine(r: string, userID: number) { return this.call(r, 'BackgroundMine', [userID]); }
    remindersRun(r: string, day: string) { return this.call(r, 'BackgroundRemindersRun', [day, 0]); }
}
