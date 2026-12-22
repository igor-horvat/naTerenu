import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { ChargeEditDto, ChargeIssueDto, FeePlanDto, FeeRuleDto, OpeningDto, RunLineDto } from './dto';

/**
 * The fee procs (mysql/proc/Fees/), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every proc takes the
 * calling UserID (from the token) and decides itself -- ClubAccessGet for the club's side (the treasurer and the
 * president; the secretary and a coach get their narrow answers from ClubMemberFeesGet), MemberFeesAccessCheck for the
 * parents' side, ClubWriteCheck for the status. Amounts are integer euro cents.
 */
@Injectable()
export class FeesService {
    private readonly logger = new Logger(FeesService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- plans
    plans(r: string, userID: number, clubID: number, seasonID: number) { return this.call(r, 'ClubFeePlansGet', [userID, clubID, seasonID]); }
    planSave(r: string, userID: number, clubID: number, feePlanID: number, p: FeePlanDto) {
        return this.call(r, 'ClubFeePlanSave', [
            userID, clubID, feePlanID, p.SeasonID ?? 0, p.Name, p.IncomeType, p.AmountCents, p.Rhythm, [...new Set(p.Months ?? [])].join(','),
            p.DueDay ?? 15, p.OneOffDate ?? null, [...new Set(p.GroupIDs ?? [])].join(','), [...new Set(p.Categories ?? [])].join(','), p.Active ?? 1, p.Note ?? '',
        ]);
    }

    // ---- a member's discount, exemption, other plan
    rules(r: string, userID: number, clubID: number, ended: number) { return this.call(r, 'ClubFeeRulesList', [userID, clubID, ended]); }
    ruleAdd(r: string, userID: number, memberID: number, q: FeeRuleDto) {
        return this.call(r, 'ClubMemberFeeRuleAdd', [
            userID, memberID, q.Kind, q.FeePlanID ?? 0, q.Percent ?? 0, q.AmountCents ?? 0, q.Reason, q.ReasonText ?? '', q.FromDate ?? null, q.ToDate ?? null,
            q.OtherPlanID ?? 0,
        ]);
    }
    ruleEnd(r: string, userID: number, ruleID: number) { return this.call(r, 'ClubMemberFeeRuleEnd', [userID, ruleID]); }

    // ---- the charge run
    runs(r: string, userID: number, clubID: number) { return this.call(r, 'ClubChargeRunsList', [userID, clubID]); }
    runDraft(r: string, userID: number, clubID: number, period: string) { return this.call(r, 'ClubChargeRunDraft', [userID, clubID, period]); }
    runGet(r: string, userID: number, runID: number) { return this.call(r, 'ClubChargeRunGet', [userID, runID]); }
    runLineSet(r: string, userID: number, lineID: number, l: RunLineDto) {
        return this.call(r, 'ClubChargeRunLineSet', [userID, lineID, l.AmountCents ?? null, l.DueDate ?? null, l.Skip ?? null, l.Reset ?? 0]);
    }
    runIssue(r: string, userID: number, runID: number) { return this.call(r, 'ClubChargeRunIssue', [userID, runID]); }
    runDiscard(r: string, userID: number, runID: number) { return this.call(r, 'ClubChargeRunDiscard', [userID, runID]); }
    /** The daily job's step (no caller). */
    runsDaily(r: string, day: string) { return this.call(r, 'ChargeRunsDaily', [day]); }
    /** Task 71: the month's court charges of every active club from its day (mysql/proc/CourtPrices/CourtChargesDaily). */
    courtChargesDaily(r: string, day: string) { return this.call(r, 'CourtChargesDaily', [day]); }

    // ---- charges
    charges(r: string, userID: number, clubID: number, period: string, status: string, groupID: number, search: string) {
        return this.call(r, 'ClubChargesList', [userID, clubID, period, status, groupID, search]);
    }
    chargeIssue(r: string, userID: number, memberID: number, c: ChargeIssueDto) {
        return this.call(r, 'ClubChargeIssueOne', [userID, memberID, c.FeePlanID, c.Period, c.AmountCents ?? null, c.DueDate ?? null]);
    }
    chargeEdit(r: string, userID: number, chargeID: number, c: ChargeEditDto) {
        return this.call(r, 'ClubChargeEdit', [userID, chargeID, c.AmountCents ?? null, c.DueDate ?? null]);
    }
    chargeStatus(r: string, userID: number, chargeID: number, action: 'cancel' | 'write_off', reason: string) {
        return this.call(r, 'ClubChargeStatusSet', [userID, chargeID, action, reason]);
    }

    // ---- opening balances
    openingSet(r: string, userID: number, memberID: number, o: OpeningDto) {
        return this.call(r, 'ClubOpeningSet', [userID, memberID, o.Kind, o.AmountCents, o.OnDate ?? null]);
    }
    openingsContext(r: string, userID: number, clubID: number) { return this.call(r, 'ClubOpeningsContextGet', [userID, clubID]); }
    openingsApply(r: string, userID: number, clubID: number, rows: Array<{ MemberNo: number; Cents: number }>, onDate: string | null) {
        return this.call(r, 'ClubOpeningsApply', [userID, clubID, JSON.stringify(rows), onDate]);
    }

    // ---- the member card: the club's side (by role) and the parents' side
    memberFees(r: string, userID: number, memberID: number) { return this.call(r, 'ClubMemberFeesGet', [userID, memberID]); }
    mine(r: string, userID: number) { return this.call(r, 'MemberFeesMine', [userID]); }
    mineGet(r: string, userID: number, memberID: number) { return this.call(r, 'MemberFeesMineGet', [userID, memberID]); }
}
