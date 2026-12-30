import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The family fees' procs (mysql/proc/FamilyFees/; task 77), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER:
 * every proc takes the calling UserID (from the token) and decides itself -- FamilyPickCheck / MemberFeesAccessCheck for a
 * payer, ClubAccessGet (the treasurer and the president) + ClubWriteCheck for the club's side. Amounts are integer euro cents.
 */
@Injectable()
export class FamilyFeesService {
    private readonly logger = new Logger(FamilyFeesService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- the payer's side
    slipOptions(r: string, userID: number) { return this.call(r, 'FamilySlipOptions', [userID]); }
    slipMake(r: string, userID: number, charges: number[]) { return this.call(r, 'FamilySlipMake', [userID, JSON.stringify(charges)]); }
    slipGet(r: string, userID: number, slipID: number) { return this.call(r, 'FamilySlipGet', [userID, slipID]); }
    slipRemake(r: string, userID: number, slipID: number) { return this.call(r, 'FamilySlipRemake', [userID, slipID]); }
    requestAdd(r: string, userID: number, chargeID: number, parts: number, note: string) { return this.call(r, 'InstalmentRequestAdd', [userID, chargeID, parts, note]); }
    requestWithdraw(r: string, userID: number, requestID: number) { return this.call(r, 'InstalmentRequestWithdraw', [userID, requestID]); }
    groupMine(r: string, userID: number, groupID: number) { return this.call(r, 'PaymentGroupMineGet', [userID, groupID]); }

    // ---- the club's side
    instalments(r: string, userID: number, chargeID: number, parts: Array<{ DueDate: string; AmountCents: number }>, requestID: number) {
        return this.call(r, 'ClubChargeInstalmentsSet', [userID, chargeID, JSON.stringify(parts), requestID]);
    }
    cancelToCredit(r: string, userID: number, chargeID: number, reason: string) { return this.call(r, 'ClubChargeCancelToCredit', [userID, chargeID, reason]); }
    requests(r: string, userID: number, clubID: number, status: string) { return this.call(r, 'ClubInstalmentRequestsList', [userID, clubID, status]); }
    requestRefuse(r: string, userID: number, requestID: number, note: string) { return this.call(r, 'ClubInstalmentRequestDecide', [userID, requestID, note]); }
    family(r: string, userID: number, memberID: number) { return this.call(r, 'ClubMemberFamilyGet', [userID, memberID]); }
    cashFamily(r: string, userID: number, memberID: number, c: { AmountCents: number; Allocations: Array<{ ChargeID: number; AmountCents: number }>;
        CreditMemberID?: number; PayerName?: string; PaidOn?: string; Note?: string }) {
        return this.call(r, 'ClubCashFamilyPaymentAdd', [userID, memberID, c.AmountCents, JSON.stringify(c.Allocations), c.CreditMemberID ?? 0,
            c.PayerName ?? '', c.PaidOn ?? null, c.Note ?? '']);
    }
    group(r: string, userID: number, groupID: number) { return this.call(r, 'ClubPaymentGroupGet', [userID, groupID]); }
    /** The group's confirmation went to `mails` payers (after a checked ClubCashFamilyPaymentAdd). */
    groupMailed(r: string, groupID: number, mails: number) { return this.call(r, 'ClubPaymentGroupMailed', [groupID, mails]); }
    acceptFamily(r: string, userID: number, transactionID: number, creditMemberID: number) {
        return this.call(r, 'ClubBankLineFamilyAccept', [userID, transactionID, creditMemberID]);
    }
    refund(r: string, userID: number, memberID: number, b: { Method: string; AmountCents: number; PayeeName: string; PayeeIban?: string;
        Description?: string; PaidOn?: string; Note?: string }) {
        return this.call(r, 'ClubCreditRefund', [userID, memberID, b.Method, b.AmountCents, b.PayeeName, b.PayeeIban ?? '', b.Description ?? '', b.PaidOn ?? null, b.Note ?? '']);
    }
    refundGet(r: string, userID: number, refundID: number) { return this.call(r, 'ClubCreditRefundGet', [userID, refundID]); }
    refundCancel(r: string, userID: number, refundID: number, reason: string) { return this.call(r, 'ClubCreditRefundCancel', [userID, refundID, reason]); }
    refundLink(r: string, userID: number, refundID: number, transactionID: number) { return this.call(r, 'ClubCreditRefundLink', [userID, refundID, transactionID]); }
    transfer(r: string, userID: number, fromMemberID: number, b: { ToMemberID: number; AmountCents: number; AgreedByUserID: number; AgreedHow: string;
        AgreedOn: string; Note?: string }) {
        return this.call(r, 'ClubCreditTransfer', [userID, fromMemberID, b.ToMemberID, b.AmountCents, b.AgreedByUserID, b.AgreedHow, b.AgreedOn, b.Note ?? '']);
    }
    credits(r: string, userID: number, clubID: number) { return this.call(r, 'ClubCreditsList', [userID, clubID]); }
}
