import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Response } from 'express';

import { RuntimeFlagsService } from './runtimeFlags.service';
import { redactLocationParams } from '../middlewares/startEnd.middleware';

/**
 * Maintenance mode (DB 23, BUILD-STEPS 13.9; ported from busLine): while
 * `maintenance_enabled` is on, every request gets 503 with the operator's message —
 * except the ones that must keep working:
 *
 *  - `/check` and `/defaults`: how a client asks "should I run at all" and learns the
 *    message (GET /check/version carries `maintenance`);
 *  - `/health` (task 30, weAndMe's): the public "is it up, which version, is the database
 *    there" -- a maintenance window is exactly when someone asks;
 *  - `/docs`;
 *  - sign-in and refresh, and every staff route (`/admin`, `/user/admin`,
 *    `/storage/admin`, `/clubs/admin`, `/persons/admin`): the operator who has to turn maintenance
 *    OFF does it from the console over this API.
 *
 * Registered (RuntimeModule) BEFORE AuthModule's guards, so a client with an expired
 * token hears "maintenance", not 4001.
 */
@Injectable()
export class MaintenanceGuard implements CanActivate {
    private readonly logger = new Logger(MaintenanceGuard.name);

    static readonly ALWAYS_OPEN = [
        // '/defaults' is DefaultController's real path; '/default' stays for an old client.
        '/check', '/default', '/defaults', '/health', '/docs', '/login', '/refresh',
        '/admin', '/user/admin', '/storage/admin', '/clubs/admin', '/persons/admin',
    ];

    constructor(private readonly flags: RuntimeFlagsService) { }

    /** The route as the controllers spell it: no /api/v1 prefix, no query string. */
    static pathOf(raw: string): string {
        return raw.split('?')[0].replace(/^\/api/i, '').replace(/^\/v\d+/i, '') || '/';
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const req = context.switchToHttp().getRequest<{ originalUrl?: string; url?: string }>();
        const res = context.switchToHttp().getResponse<Response>();
        const requestID = String(res?.locals?.requestID ?? 0);
        const path = MaintenanceGuard.pathOf(String(req.originalUrl ?? req.url ?? ''));
        if (MaintenanceGuard.ALWAYS_OPEN.some((p) => path === p || path.startsWith(`${p}/`))) return true;

        const { enabled, message } = await this.flags.maintenance(requestID);
        if (!enabled) return true;
        // A slip's link or an invitation refused during maintenance names its token in the path: cut it (task 32).
        this.logger.log({ requestID, message: `|Maintenance=> refused ${redactLocationParams(path)}` });
        throw new HttpException(message, HttpStatus.SERVICE_UNAVAILABLE);
    }
}
