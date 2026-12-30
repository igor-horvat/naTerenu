import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

export interface ActionInput {
    Title: string; What: string; Expected: string; Place: string; StartsOn: string; StartTime: string | null; EndsOn: string; EndTime: string | null;
    Needed: number; LeaderUserID: number; LongTerm: number; WithChildren: number; Abroad: number; AbroadRegion: string; MinorsAccompanied: number;
    HigherRisk: number; Educational: number; EduBasis: string; Service: string;
}

/**
 * Volunteers' procs (mysql/proc/Volunteers/; task 83), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every proc takes the
 * calling UserID (from the token) and decides itself -- VolunteerBoardAccess / VolunteerActionAccess (the president, the secretary, the
 * action's leader; the treasurer reads) + ClubWriteCheck for a write, TreasuryAccess for a cost, VolunteerActorLevel / MemberAccessCheck for
 * the volunteer themself and a child's full guardian.
 */
@Injectable()
export class VolunteersService {
    private readonly logger = new Logger(VolunteersService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // the board
    overview(r: string, u: number, clubID: number, year: number) { return this.call(r, 'ClubVolunteersGet', [u, clubID, year]); }
    options(r: string, u: number, clubID: number, search: string) { return this.call(r, 'ClubVolunteerOptions', [u, clubID, search]); }
    actionSave(r: string, u: number, clubID: number, actionID: number, a: ActionInput) {
        return this.call(r, 'ClubVolunteerActionSave', [u, clubID, actionID, a.Title, a.What, a.Expected, a.Place, a.StartsOn, a.StartTime, a.EndsOn, a.EndTime,
            a.Needed, a.LeaderUserID, a.LongTerm, a.WithChildren, a.Abroad, a.AbroadRegion, a.MinorsAccompanied, a.HigherRisk, a.Educational, a.EduBasis, a.Service]);
    }
    actionStatus(r: string, u: number, actionID: number, status: string, reason: string) { return this.call(r, 'ClubVolunteerActionStatus', [u, actionID, status, reason]); }
    actionGet(r: string, u: number, actionID: number) { return this.call(r, 'ClubVolunteerActionGet', [u, actionID]); }
    decide(r: string, u: number, signupID: number, actionID: number, volunteerID: number, decision: string, note: string) {
        return this.call(r, 'ClubVolunteerDecide', [u, signupID, actionID, volunteerID, decision, note]);
    }
    volunteerAdd(r: string, u: number, clubID: number, memberID: number, userID: number, name: string, surname: string, birth: string | null, sex: string | null, foreign: number | null) {
        return this.call(r, 'ClubVolunteerAdd', [u, clubID, memberID, userID, name, surname, birth, sex, foreign]);
    }
    volunteerSave(r: string, u: number, volunteerID: number, name: string | null, surname: string | null, birth: string | null, sex: string | null, foreign: number | null,
        paperOn: string | null, clearPaper: number) {
        return this.call(r, 'ClubVolunteerSave', [u, volunteerID, name, surname, birth, sex, foreign, paperOn, clearPaper]);
    }
    volunteerGet(r: string, u: number, volunteerID: number) { return this.call(r, 'ClubVolunteerGet', [u, volunteerID]); }
    contractGet(r: string, u: number, signupID: number) { return this.call(r, 'VolunteerContractGet', [u, signupID]); }
    contractSave(r: string, u: number, signupID: number, key: string, name: string, type: string, size: number, sha: string, signedOn: string) {
        return this.call(r, 'ClubVolunteerContractSave', [u, signupID, key, name, type, size, sha, signedOn]);
    }
    hoursSave(r: string, u: number, hoursID: number, signupID: number, day: string, from: string, to: string) {
        return this.call(r, 'VolunteerHoursSave', [u, hoursID, signupID, day, from, to]);
    }
    hoursDelete(r: string, u: number, hoursID: number) { return this.call(r, 'VolunteerHoursDelete', [u, hoursID]); }
    hoursPaper(r: string, u: number, hoursID: number) { return this.call(r, 'ClubVolunteerHoursPaper', [u, hoursID]); }
    costAdd(r: string, u: number, volunteerID: number, actionID: number, kind: string, cents: number, day: string, doc: string, desc: string) {
        return this.call(r, 'ClubVolunteerCostAdd', [u, volunteerID, actionID, kind, cents, day, doc, desc]);
    }
    costLink(r: string, u: number, entryID: number, volunteerID: number, actionID: number, kind: string, doc: string) {
        return this.call(r, 'ClubVolunteerCostLink', [u, entryID, volunteerID, actionID, kind, doc]);
    }
    confirmationIssue(r: string, u: number, confirmationID: number, volunteerID: number, from: string | null, to: string | null, training: string) {
        return this.call(r, 'ClubVolunteerConfirmationIssue', [u, confirmationID, volunteerID, from, to, training]);
    }
    confirmationGet(r: string, u: number, confirmationID: number) { return this.call(r, 'VolunteerConfirmationGet', [u, confirmationID]); }
    report(r: string, u: number, clubID: number, year: number) { return this.call(r, 'ClubVolunteerReportGet', [u, clubID, year]); }

    // the member and the parent
    mine(r: string, u: number) { return this.call(r, 'VolunteeringMine', [u]); }
    actionMine(r: string, u: number, actionID: number) { return this.call(r, 'VolunteerActionMine', [u, actionID]); }
    signUp(r: string, u: number, actionID: number, memberID: number, birth: string | null, sex: string | null, foreign: number | null, wantsContract: number) {
        return this.call(r, 'VolunteerSignUp', [u, actionID, memberID, birth, sex, foreign, wantsContract]);
    }
    withdraw(r: string, u: number, signupID: number) { return this.call(r, 'VolunteerWithdraw', [u, signupID]); }
    hoursAnswer(r: string, u: number, hoursID: number, answer: string, reason: string) { return this.call(r, 'VolunteerHoursConfirm', [u, hoursID, answer, reason]); }
    confirmationAsk(r: string, u: number, volunteerID: number, from: string | null, to: string | null) {
        return this.call(r, 'VolunteerConfirmationAsk', [u, volunteerID, from, to]);
    }
    consentSet(r: string, u: number, memberID: number, items: unknown[], device: string, app: string, locale: string) {
        return this.call(r, 'MemberConsentSet', [u, memberID, JSON.stringify(items), device, app, locale]);
    }

    // the daily step
    remindersRun(r: string, day: string) { return this.call(r, 'VolunteerRemindersRun', [day, 0]); }
}
