import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The statement and payment procs (mysql/proc/Statements/), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER:
 * every proc takes the calling UserID (from the token) and decides itself -- ClubAccessGet (the treasurer and the
 * president) for the club's side, MemberFeesAccessCheck for a parent's confirmation, ClubWriteCheck for the status.
 * Amounts are integer euro cents.
 */
@Injectable()
export class StatementsService {
    private readonly logger = new Logger(StatementsService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- statements
    check(r: string, userID: number, clubID: number, sha: string) { return this.call(r, 'ClubStatementCheck', [userID, clubID, sha]); }
    import(r: string, userID: number, clubID: number, s: {
        bankAccountID: number; format: string; fileName: string; fileKey: string; sha: string; bytes: number; iban: string; statementNo: string;
        seqNo: number | null; fromDate: string | null; toDate: string | null; openingCents: number | null; closingCents: number | null; creditCents: number;
        debitCents: number; skipped: number; lines: unknown[]; mapping: Record<string, number> | null; headerKey: string; headers: string[] | null; headerRow: number;
    }) {
        return this.call(r, 'ClubStatementImport', [
            userID, clubID, s.bankAccountID, s.format, s.fileName, s.fileKey, s.sha, s.bytes, s.iban, s.statementNo, s.seqNo, s.fromDate, s.toDate,
            s.openingCents, s.closingCents, s.creditCents, s.debitCents, s.skipped, JSON.stringify(s.lines),
            s.mapping ? JSON.stringify(s.mapping) : null, s.headerKey, s.headers ? JSON.stringify(s.headers) : null, s.headerRow,
        ]);
    }
    list(r: string, userID: number, clubID: number) { return this.call(r, 'ClubStatementsList', [userID, clubID]); }
    get(r: string, userID: number, statementID: number) { return this.call(r, 'ClubStatementGet', [userID, statementID]); }
    rematch(r: string, userID: number, statementID: number) { return this.call(r, 'ClubStatementRematch', [userID, statementID]); }

    // ---- one line's decision
    accept(r: string, userID: number, id: number) { return this.call(r, 'ClubBankLineAccept', [userID, id]); }
    assign(r: string, userID: number, id: number, memberID: number, allocations: Array<{ ChargeID: number; AmountCents: number }> | null) {
        return this.call(r, 'ClubBankLineAssign', [userID, id, memberID, allocations && allocations.length > 0 ? JSON.stringify(allocations) : null]);
    }
    notFee(r: string, userID: number, id: number, type: string, note: string, linkEntryID = 0) { return this.call(r, 'ClubBankLineNotFee', [userID, id, type, note, linkEntryID]); }
    ignore(r: string, userID: number, id: number, reason: string) { return this.call(r, 'ClubBankLineIgnore', [userID, id, reason]); }
    reopen(r: string, userID: number, id: number) { return this.call(r, 'ClubBankLineReopen', [userID, id]); }

    // ---- payments
    payments(r: string, userID: number, clubID: number, q: { Method?: string; Status?: string; From?: string; To?: string; Search?: string }) {
        return this.call(r, 'ClubPaymentsList', [userID, clubID, q.Method ?? '', q.Status ?? '', q.From ?? null, q.To ?? null, q.Search ?? '']);
    }
    payment(r: string, userID: number, paymentID: number) { return this.call(r, 'ClubPaymentGet', [userID, paymentID]); }
    paymentMine(r: string, userID: number, paymentID: number) { return this.call(r, 'MemberPaymentGet', [userID, paymentID]); }
    /** Task 77: a payment of a family group prints the GROUP's one confirmation (its number is the group's). */
    group(r: string, userID: number, groupID: number) { return this.call(r, 'ClubPaymentGroupGet', [userID, groupID]); }
    groupMine(r: string, userID: number, groupID: number) { return this.call(r, 'PaymentGroupMineGet', [userID, groupID]); }
    undo(r: string, userID: number, paymentID: number, reason: string) { return this.call(r, 'ClubPaymentUndo', [userID, paymentID, reason]); }
    cash(r: string, userID: number, memberID: number, c: { AmountCents: number; Allocations?: Array<{ ChargeID: number; AmountCents: number }>;
        PayerName?: string; PaidOn?: string; Note?: string }) {
        return this.call(r, 'ClubCashPaymentAdd', [userID, memberID, c.AmountCents, c.Allocations && c.Allocations.length > 0 ? JSON.stringify(c.Allocations) : null,
            c.PayerName ?? '', c.PaidOn ?? null, c.Note ?? '']);
    }
    /** The confirmation went to `mails` payers (after a checked ClubCashPaymentAdd). */
    mailed(r: string, paymentID: number, mails: number) { return this.call(r, 'ClubPaymentMailed', [paymentID, mails]); }
}
