import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The books' one proc (mysql/proc/Treasury/ClubTreasuryBooksGet.sql) and AppConfig's confirmations. NO AUTHORISATION HERE OR IN
 * THE CONTROLLER: the proc takes the calling UserID (from the token) and asks TreasuryAccess (the president or the treasurer of
 * THAT club, the (Uprava) plan) and the single-entry gate (ClubTaxSwitchesGet).
 */
@Injectable()
export class BooksService {
    private readonly logger = new Logger(BooksService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    books(r: string, userID: number, clubID: number, from: string, to: string) { return this.call(r, 'ClubTreasuryBooksGet', [userID, clubID, from, to]); }
    /** Our admin: the version of a book's columns the accountant confirmed ('' = a draft again). Staff only, in the proc too. */
    confirm(r: string, actorUserID: number, book: string, version: string) { return this.call(r, 'AdminBooksConfirmSet', [actorUserID, book, version]); }
}
