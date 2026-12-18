import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../database/mysql2.db.service';

/**
 * The token identities that must be refused right now (DB 21, BUILD-STEPS 13.7; ported
 * from busLine's SessionDenylistService).
 *
 * A revoked token only has to be refused until it would have expired anyway (8 h for
 * the console, 30 days for the phone app and its web build: api/CLAUDE.md "Sessions"),
 * so this does not ask "is this session live" on every request — it holds "revoked and
 * not yet expired" (`SessionDenylistGet`: a row per sign-out in the last 30 days at most)
 * for ten seconds. An authenticated request costs no query of its own.
 *
 * A revoke takes effect within the TTL; the revoking route calls `invalidate()` so it
 * is immediate on this instance.
 *
 * **IT FAILS OPEN, ON PURPOSE.** If the list cannot be read (database down, proc not
 * imported, table missing before the transform) `isRevoked` answers false: this is
 * consulted on every authenticated request, and failing closed would turn "the
 * database blinked" into "nobody can use the app". A revoked token gets in only while
 * the list cannot be read -- when every route that reads the database fails too -- and
 * is refused again at the next successful read. After a failure it stays quiet for 10 s
 * rather than letting every request wait on its own failing query.
 */
@Injectable()
export class SessionDenylistService {
    private readonly logger = new Logger(SessionDenylistService.name);

    private revoked = new Set<string>();
    private fetchedAt = 0;
    private inFlight: Promise<void> | null = null;
    private quietUntil = 0;

    private static readonly TTL_MS = 10_000;
    private static readonly FAIL_QUIET_MS = 10_000;

    constructor(private readonly dbService: DatabaseService) { }

    /** Refresh if stale; concurrent callers share one query. */
    private async ensureFresh(requestID: string): Promise<void> {
        if (Date.now() - this.fetchedAt < SessionDenylistService.TTL_MS) return;
        if (Date.now() < this.quietUntil) return;
        if (this.inFlight) return this.inFlight;

        this.inFlight = (async () => {
            try {
                const ret = await this.dbService.procedureExecute(requestID, 'CALL SessionDenylistGet()', []);
                const rows = (ret['data'][0] as Array<{ Jti: string }> | undefined) ?? [];
                const next = new Set<string>();
                for (const r of rows) {
                    if (typeof r?.Jti === 'string' && r.Jti.length > 0) next.add(r.Jti);
                }
                this.revoked = next;
                this.fetchedAt = Date.now();
                this.quietUntil = 0;
            } catch (err) {
                this.quietUntil = Date.now() + SessionDenylistService.FAIL_QUIET_MS;
                this.logger.warn({ requestID, message: '|SessionDenylist=> read failed, allowing requests through', err });
            } finally {
                this.inFlight = null;
            }
        })();
        return this.inFlight;
    }

    /**
     * Has this token been revoked? A token with no `jti` (minted before DB 21) names no
     * session and is accepted until it expires; `/refresh/token` refuses to renew it.
     */
    public async isRevoked(requestID: string, jti: unknown): Promise<boolean> {
        if (typeof jti !== 'string' || jti.length === 0) return false;
        await this.ensureFresh(requestID);
        return this.revoked.has(jti);
    }

    /** Drop the cache so the next check reads the database. Called after a revoke. */
    public invalidate(): void {
        this.fetchedAt = 0;
        this.quietUntil = 0;
    }
}
