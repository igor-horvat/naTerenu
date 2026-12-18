import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';

import { DatabaseService } from '../database';
import { pickSet } from '../database/resultSets';

/**
 * Accounts erased recently, whose still-valid tokens AuthGuard must refuse.
 *
 * AuthGuard verifies a JWT and reads no Users row, so a token issued before
 * AdminUserErase would go on authenticating -- as the tombstone -- for the rest of
 * its life (30 days on the phone, 8 h elsewhere), and could keep acting under it. The
 * erase revokes the account's sessions too (the denylist); this list is the second
 * lock, by UserID, for a token whose session row is missing. The erase endpoint adds
 * the id here after its commit, and the list is refilled at boot from the last
 * 31 days' erasures (UsersRecentlyErasedGet, ERASED_LOOKBACK_DAYS) so a restart does
 * not reopen the gap. /refresh/token already refuses a tombstone (Activity 0), so no
 * token of it outlives its 30 days.
 *
 * In memory, one process: the API runs as a single instance (one process).
 * A second instance would need this list shared.
 */
@Injectable()
export class ErasedAccountsRegistry implements OnApplicationBootstrap {
    private readonly erased = new Set<number>();
    private readonly logger = new Logger('ErasedAccountsRegistry');

    constructor(@Inject(DatabaseService) private readonly dbService: DatabaseService) { }

    onApplicationBootstrap(): void {
        void this.reload('boot');
    }

    public async reload(requestID: string): Promise<void> {
        try {
            const ret = await this.dbService.procedureExecute(requestID, 'CALL UsersRecentlyErasedGet()', []);
            for (const row of pickSet(ret['data'], 'erased')) {
                const id = Number(row['UserID']);
                if (Number.isFinite(id) && id > 0) this.erased.add(id);
            }
            this.logger.log({ requestID, message: `|erased accounts refused at the door: ${String(this.erased.size)}` });
        } catch (err) {
            // A missing proc (an API deployed before its procedures) must not stop the
            // boot; the erase endpoint still adds every new erasure.
            this.logger.warn({ requestID, message: `|could not load recently erased accounts: ${String(err)}` });
        }
    }

    public add(userID: number): void {
        if (Number.isFinite(userID) && userID > 0) this.erased.add(userID);
    }

    public isErased(userID: unknown): boolean {
        const id = Number(userID);
        return Number.isFinite(id) && this.erased.has(id);
    }
}
