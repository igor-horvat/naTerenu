import { HttpException, Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database/mysql2.db.service';
import { ReturnData } from '../../../common/database/mysql.db.return';

export interface AuditInput {
    actorUserID: number;
    /** Dotted verb: 'user.erase', 'contract.status', 'flags.set' ... */
    action: string;
    /** 'user' | 'deletion_request' | 'system' */
    targetType: string;
    targetID: number;
}

/**
 * The console's audit trail (DB 23, BUILD-STEPS 13.10; ported from busLine's
 * AdminService.runAudited). Every admin route that changes data, or reads a person's
 * data, runs its work INSIDE `runAudited`, so the row is written whatever happens:
 * 1 with a summary when it applied, 0 with the refusal when it threw.
 *
 * The trap the step names: a refusal check written AFTER a proc call is dead code,
 * because procedureExecute throws on the exit code first. Wrapping the whole action is
 * what makes the refusal row exist.
 *
 * Writing the row is best effort: a failed audit insert is logged and never turns a
 * finished action into an error (nor hides the real one). Never put a password, a
 * token or a request body in a summary or in details.
 */
@Injectable()
export class AuditService {
    private readonly logger = new Logger(AuditService.name);

    constructor(private readonly dbService: DatabaseService) { }

    private async log(requestID: string, input: AuditInput, summary: string, details: unknown, result: 0 | 1): Promise<void> {
        try {
            await this.dbService.procedureExecute(requestID, 'CALL AdminActionLog(?,?,?,?,?,?,?,?)', [
                input.actorUserID, input.action, input.targetType, input.targetID,
                summary.slice(0, 255), details === undefined ? null : JSON.stringify(details), String(requestID).slice(0, 36), result,
            ]);
        } catch (err) {
            this.logger.error({ requestID, message: `|audit row NOT written for ${input.action}`, err });
        }
    }

    /**
     * A refusal that happened BEFORE the handler ran (ReauthGuard), written in the shape
     * runAudited gives every other refusal: Result 0, `Refused: <code>`.
     */
    public logRefusal(requestID: string, input: AuditInput, code: string, details: Record<string, unknown>): Promise<void> {
        return this.log(requestID, input, `Refused: ${code}`, { refused: code, ...details }, 0);
    }

    public async runAudited<T>(
        requestID: string, input: AuditInput, action: () => Promise<T>,
        summarise: (result: T) => { summary: string; details?: unknown },
    ): Promise<T> {
        let result: T;
        try {
            result = await action();
        } catch (error) {
            const reason = error instanceof HttpException ? error.message : 'error';
            await this.log(requestID, input, `Refused: ${reason}`, { refused: reason }, 0);
            throw error;
        }
        const { summary, details } = summarise(result);
        await this.log(requestID, input, summary, details, 1);
        return result;
    }

    public list(requestID: string, actorUserID: number, targetType: string, targetID: number, limit: number, offset: number): Promise<ReturnData> {
        return this.dbService.procedureExecute(requestID, 'CALL AdminActionsList(?,?,?,?,?)', [actorUserID, targetType, targetID, limit, offset]);
    }

    public dbState(requestID: string, actorUserID: number): Promise<ReturnData> {
        return this.dbService.procedureExecute(requestID, 'CALL AdminDbState(?)', [actorUserID]);
    }

    /** SELECT 1, for the health check. */
    public ping(requestID: string): Promise<unknown> {
        return this.dbService.queryExecute(requestID, 'SELECT 1', []);
    }

    public configList(requestID: string, actorUserID: number): Promise<ReturnData> {
        return this.dbService.procedureExecute(requestID, 'CALL AdminConfigList(?)', [actorUserID]);
    }

    public configSet(requestID: string, actorUserID: number, key: string, value: string): Promise<ReturnData> {
        return this.dbService.procedureExecute(requestID, 'CALL AdminConfigSet(?,?,?)', [actorUserID, key, value]);
    }

    public setFlags(
        requestID: string, actorUserID: number, maintenance: number | null, message: string | null, betaAllFree: number | null,
    ): Promise<ReturnData> {
        return this.dbService.procedureExecute(requestID, 'CALL AdminFlagsSet(?,?,?,?)',
            [actorUserID, maintenance, message, betaAllFree]);
    }
}
