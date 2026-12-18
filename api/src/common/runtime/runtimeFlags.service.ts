import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../database/mysql2.db.service';

/**
 * The switches an operator flips without a deploy (ported from busLine's
 * RuntimeFlagsService): maintenance on / off and its message, and the free beta. They live in AppConfig and
 * are edited from the console's System page (PUT /admin/flags, audited).
 *
 *  1. **It never fails a request.** A read error or missing row means "off".
 *  2. **It is cheap.** Read on every request by MaintenanceGuard, so the rows are held
 *     for 10 s; a flip takes effect within that (the setter calls `invalidate()`).
 *  3. **No rows → everything off.**
 */
@Injectable()
export class RuntimeFlagsService {
    private readonly logger = new Logger(RuntimeFlagsService.name);
    private cache: Record<string, string> = {};
    private fetchedAt = 0;
    private inFlight: Promise<void> | null = null;
    private static readonly TTL_MS = 10_000;

    constructor(private readonly dbService: DatabaseService) { }

    private async ensureFresh(requestID: string): Promise<void> {
        if (Date.now() - this.fetchedAt < RuntimeFlagsService.TTL_MS) return;
        if (this.inFlight) return this.inFlight;
        this.inFlight = (async () => {
            try {
                const ret = await this.dbService.procedureExecute(requestID, 'CALL AppConfigFlagsGet()', []);
                const rows = (ret['data'][0] as Array<{ ConfigKey: string; ConfigValue: string }> | undefined) ?? [];
                const next: Record<string, string> = {};
                for (const r of rows) {
                    if (typeof r?.ConfigKey === 'string') next[r.ConfigKey.toLowerCase()] = String(r.ConfigValue ?? '');
                }
                this.cache = next;
                this.fetchedAt = Date.now();
            } catch (err) {
                this.logger.warn({ requestID, message: '|RuntimeFlags=> AppConfig read failed, flags read as off', err });
            } finally {
                this.inFlight = null;
            }
        })();
        return this.inFlight;
    }

    /** '1' / 'true' / 'yes' / 'on' are true; anything else is false. */
    public static asBool(v: string | undefined): boolean {
        return ['1', 'true', 'yes', 'on'].includes(String(v ?? '').trim().toLowerCase());
    }

    /** Off whenever the flags cannot be read: an unreadable database must not close the app. */
    public async maintenance(requestID: string): Promise<{ enabled: boolean; message: string }> {
        await this.ensureFresh(requestID);
        return {
            enabled: RuntimeFlagsService.asBool(this.cache['maintenance_enabled']),
            message: this.cache['maintenance_message'] || 'Na Terenu se upravo nadograđuje i uskoro je opet dostupna.',
        };
    }

    /**
     * The free beta (PLAN §4.0, §5.1: everything is free until the paid launch): every free club gets
     * everything. The procs apply it themselves (ClubEffectivePlanGet reads the row); this is for the
     * console and for logging, never for an access decision.
     */
    public async betaAllFree(requestID: string): Promise<boolean> {
        await this.ensureFresh(requestID);
        return RuntimeFlagsService.asBool(this.cache['beta_all_free']);
    }

    public invalidate(): void { this.fetchedAt = 0; }
}

/** Users.Role 0 (admin) and 1 (admin-area login) are staff. */
export const isStaffRole = (role: unknown): boolean => {
    const r = Number(role);
    return Number.isFinite(r) && r <= 1;
};
