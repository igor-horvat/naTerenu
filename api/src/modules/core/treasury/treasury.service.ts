import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The treasury's procs (mysql/proc/Treasury/), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every proc takes the
 * calling UserID (from the token) and asks TreasuryAccess (the president or the treasurer of THAT club, the (Uprava) plan, the
 * status guard for a write). Amounts are integer euro cents.
 */
export interface EntryWrite {
    AccountID?: number | null; ToAccountID?: number | null; EntryDate?: string | null; Kind?: string | null; AmountCents?: number | null;
    Type?: string | null; Description?: string | null; PartnerName?: string | null; OibSet: 0 | 1; OibEnc: string | null; OibHash: string | null;
    DocumentNo?: string | null; MemberID?: number | null; LinkEntryID?: number | null;
}

@Injectable()
export class TreasuryService {
    private readonly logger = new Logger(TreasuryService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    get(r: string, userID: number, clubID: number) { return this.call(r, 'ClubTreasuryGet', [userID, clubID]); }
    list(r: string, userID: number, clubID: number, q: { AccountID?: number; Kind?: string; Type?: string; Status?: string; From?: string; To?: string; Search?: string }) {
        return this.call(r, 'ClubTreasuryEntriesList', [userID, clubID, q.AccountID ?? 0, q.Kind ?? '', q.Type ?? '', q.Status ?? '', q.From ?? null, q.To ?? null, q.Search ?? '']);
    }
    entry(r: string, userID: number, entryID: number) { return this.call(r, 'ClubTreasuryEntryGet', [userID, entryID]); }
    /** entryID 0 = a new entry typed by hand; otherwise a correction (null = unchanged). */
    save(r: string, userID: number, clubID: number, entryID: number, e: EntryWrite) {
        return this.call(r, 'ClubTreasuryEntrySave', [
            userID, clubID, entryID, e.AccountID ?? null, e.ToAccountID ?? null, e.EntryDate ?? null, e.Kind ?? null, e.AmountCents ?? null, e.Type ?? null,
            e.Description ?? null, e.PartnerName ?? null, e.OibSet, e.OibEnc, e.OibHash, e.DocumentNo ?? null, e.MemberID ?? null, e.LinkEntryID ?? 0,
        ]);
    }
    storno(r: string, userID: number, entryID: number, reason: string) { return this.call(r, 'ClubTreasuryEntryStorno', [userID, entryID, reason]); }
    fileCheck(r: string, userID: number, entryID: number) { return this.call(r, 'ClubTreasuryFileAdd', [userID, entryID, 1, '', '', '', 0]); }
    fileAdd(r: string, userID: number, entryID: number, key: string, name: string, mime: string, bytes: number) {
        return this.call(r, 'ClubTreasuryFileAdd', [userID, entryID, 0, key, name, mime, bytes]);
    }
    file(r: string, userID: number, fileID: number) { return this.call(r, 'ClubTreasuryFileGet', [userID, fileID]); }
    fileDelete(r: string, userID: number, fileID: number) { return this.call(r, 'ClubTreasuryFileDelete', [userID, fileID]); }
    opening(r: string, userID: number, clubID: number, accountID: number, cents: number, day: string) {
        return this.call(r, 'ClubTreasuryAccountSave', [userID, clubID, accountID, cents, day]);
    }
    close(r: string, userID: number, clubID: number, accountID: number, month: string, apply: number) {
        return this.call(r, 'ClubTreasuryMonthClose', [userID, clubID, accountID, month, apply]);
    }
    exportData(r: string, userID: number, clubID: number, from: string, to: string) { return this.call(r, 'ClubTreasuryExportGet', [userID, clubID, from, to]); }
}
