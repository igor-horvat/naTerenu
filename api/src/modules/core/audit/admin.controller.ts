/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiNotAcceptableResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

import { RequestID, Roles } from '../../../common/decorators';
import { pickRow, pickSet } from '../../../common/database/resultSets';
import { RuntimeFlagsService } from '../../../common/runtime/runtimeFlags.service';
import { ReauthService } from '../../../common/auth/reauth/reauth.service';
import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { AuditService } from './audit.service';
import { configWriteRefusal, isWritableKey, needsStepUp } from './configKeys';
import { MailService } from '../../../common/mails/mail.service';
import { S3Service } from '../../../common/s3/s3.service';
import { readLog } from './ops/logReader';
import { readApiBuild, repoRootFromLogsDir, scanRepo } from './ops/repoScan';
import { checkDatabase, checkDisk, checkMail, checkS3 } from './ops/healthChecks';
import { scanBackups } from './ops/backupScan';

export class FlagsDto {
    @IsOptional()
    @IsIn([0, 1], { message: '115665' })
    MaintenanceEnabled?: 0 | 1;

    @IsOptional()
    @IsString({ message: '115665' })
    @MaxLength(255, { message: '115665' })
    MaintenanceMessage?: string;

    // The free beta: 1 = every free club gets everything (ClubEffectivePlanGet). Turning it OFF wants the step-up.
    @IsOptional()
    @IsIn([0, 1], { message: '115665' })
    BetaAllFree?: 0 | 1;
}

/** One AppConfig row. Which keys and values is configKeys.ts's call. */
export class ConfigSetDto {
    @IsString({ message: '115205' })
    @MaxLength(60, { message: '115205' })
    Key!: string;

    @IsString({ message: '115206' })
    @MaxLength(200, { message: '115206' })
    Value!: string;
}

/** The operator's own password, for a step-up (POST /admin/reauth); the same DTO as POST /user/reauth. */
import { ReauthDto as AdminReauthDto } from '../../../common/auth/reauth/reauth.dto';
export { AdminReauthDto };

/**
 * The console's System page (DB 23): the audit log (13.10) and the runtime switches
 * (13.9). Staff only, in the decorator and again in every proc (115202).
 */
@ApiTags('admin')
@Controller('admin')
export class AdminController {
    private readonly logger = new Logger(AdminController.name);

    constructor(
        private readonly audit: AuditService,
        private readonly flags: RuntimeFlagsService,
        private readonly reauth: ReauthService,
        private readonly configService: ConfigService,
        private readonly mailService: MailService,
        private readonly s3Service: S3Service,
    ) { }

    private logsDir(): string {
        return this.configService.get<{ logsDir: string }>('directorys')?.logsDir ?? '';
    }

    /**
     * The four read-only file-system endpoints below have no proc of their own to refuse
     * a non-admin, so this does (the same 115203 the procs answer). @Roles('admin') is the
     * first line; this is the second, against the database rather than the token.
     */
    private async assertAdmin(requestID: string, actorUserID: number): Promise<void> {
        // AdminConfigList refuses anyone but active staff (115203); procedureExecute
        // turns that into the 406. The rows themselves are not needed.
        await this.audit.configList(requestID, actorUserID);
    }

    // ==== operations (2026-10-13, ported from busLineApi) ===============================

    /**
     * The API's own request log, one day at a time, filtered by request id, level or text.
     * The `request` field joins to every response's request counter and to AdminActions,
     * so an id off a screenshot traces to what the server did. Never a request body: the
     * API logs none (CLAUDE.md, Gotchas).
     */
    @Get('/logs')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'date', required: false, description: 'YYYY-MM-DD; today when omitted.' })
    @ApiQuery({ name: 'q', required: false })
    @ApiQuery({ name: 'requestID', required: false })
    @ApiQuery({ name: 'level', required: false, description: "'error' reads the .error.log." })
    @ApiOkResponse({ description: 'Matching lines newest first, the dates that have a file, and whether the file was truncated.' })
    async logs(
        @RequestID() requestID: string, @Res() res: Response,
        @Query('date') date?: string, @Query('q') q?: string, @Query('requestID') wanted?: string,
        @Query('level') level?: string, @Query('limit') limit?: string, @Query('offset') offset?: string,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/logs => validationOK' });
        await this.assertAdmin(requestID, Number(res.locals.decoded.userID));
        res.json(readLog(this.logsDir(), {
            date: date ?? new Date().toISOString().slice(0, 10),
            q, requestID: wanted, level,
            limit: Math.min(Math.max(Number(limit) || 100, 1), 500),
            offset: Math.max(Number(offset) || 0, 0),
        }));
    }

    /**
     * What this database is, against what the repo on this host says it should be:
     * VersionDB vs currentDBversion.txt and mysql/transform, installed procedures vs
     * mysql/proc (missing, edited since the last import, in the database with no file),
     * and which API build is answering.
     */
    @Get('/db-state')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ counts, versions, expectedVersion, api, repo, pendingMigrations, missingProcs, staleProcs, orphanProcs, tables }' })
    async dbState(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/db-state => validationOK' });
        const ret = await this.audit.dbState(requestID, Number(res.locals.decoded.userID));
        const data = ret['data'];
        const versions = pickSet(data, 'version').map((r) => Number(r.Version));
        const routines = pickSet(data, 'routines') as Array<Record<string, unknown> & { LastAltered?: Date | string | null }>;
        const repo = scanRepo(this.logsDir());
        const applied = new Set(versions);
        const installed = new Map(routines.map((r) => [String(r.Name), r]));

        const pendingMigrations = repo.transforms
            .filter((t) => t.targetVersion != null && !applied.has(t.targetVersion))
            .sort((a, b) => (a.targetVersion ?? 0) - (b.targetVersion ?? 0));
        const missingProcs = repo.procs.filter((p) => !installed.has(p.name));
        // File newer than the last CREATE here = edited since the import. A minute of
        // slack keeps a same-deploy import from looking stale.
        const SKEW_MS = 60_000;
        const staleProcs = repo.procs.flatMap((p) => {
            const row = installed.get(p.name);
            const lastAltered = row?.LastAltered ? new Date(String(row.LastAltered)).getTime() : 0;
            return row && lastAltered && new Date(p.modifiedAt).getTime() > lastAltered + SKEW_MS
                ? [{ ...p, lastAltered: row.LastAltered }] : [];
        });
        const repoNames = new Set(repo.procs.map((p) => p.name));
        const orphanProcs = routines
            .filter((r) => !repoNames.has(String(r.Name)))
            .map((r) => ({ name: String(r.Name), lastAltered: r.LastAltered }));

        res.json({
            counts: pickRow(data, 'counts'),
            versions,
            expectedVersion: repo.expectedVersion,
            tables: pickSet(data, 'tables'),
            api: readApiBuild(repo.root),
            repo: { root: repo.root, ok: repo.ok, error: repo.error, transformCount: repo.transforms.length, procCount: repo.procs.length },
            pendingMigrations, missingProcs, staleProcs, orphanProcs,
        });
    }

    /**
     * The service checks, ON DEMAND (a button): database round-trip, SMTP authentication
     * (no message sent), S3 HeadBucket, free disk where the API logs. Each result says
     * what it does NOT prove.
     */
    @Get('/health')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ checkedAt, checks: [{ key, label, status ok|warn|fail|skip, ms, detail, proves }] }' })
    async health(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/health => validationOK' });
        await this.assertAdmin(requestID, Number(res.locals.decoded.userID));
        const checks = await Promise.all([
            checkDatabase(() => this.audit.ping(requestID)),
            checkMail(() => this.mailService.verify(requestID)),
            checkS3(() => this.s3Service.healthCheck(), this.s3Service.isEnabled()),
            checkDisk(this.logsDir()),
        ]);
        res.json({ checkedAt: new Date().toISOString(), checks });
    }

    /**
     * The backup ladder bin/backupDatabase.sh keeps beside logs/ (`<root>/backups/`).
     * Reading a directory proves a dump exists, not that it restores.
     */
    @Get('/backups')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ dir, readable, error, tiers, newest, files, strays }' })
    async backups(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/backups => validationOK' });
        await this.assertAdmin(requestID, Number(res.locals.decoded.userID));
        const root = repoRootFromLogsDir(this.logsDir());
        res.json(scanBackups(process.env.BACKUP_DIR || (root ? `${root}/backups` : '')));
    }

    /**
     * The password step-up (ported from busLineApi, 2026-10-13). Checks the caller's OWN
     * password (OwnPasswordService: the login hash, the shared 10-in-15-minutes throttle)
     * and returns a proof good for this admin and this session for five minutes. Send it
     * as X-Reauth-Proof to any @RequireReauth() endpoint.
     *
     * Deliberately NOT audited: it changes nothing, it happens immediately before an action
     * that IS audited, and a trail of "somebody typed their password" between the real
     * entries buries them. A refused ACTION is audited by ReauthGuard.
     */
    @Post('/reauth')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ReauthProof, ExpiresInSeconds (300), ExpiresAt }.' })
    @ApiNotAcceptableResponse({ description: 'Wrong password (115658), ten wrong in 15 minutes (115659), no active account (106701), Password missing or over 100 characters (115660).' })
    async reauthIssue(@RequestID() requestID: string, @Body() body: AdminReauthDto, @Res() res: Response): Promise<void> {
        // No body echo in this log line, for obvious reasons.
        this.logger.log({ requestID, message: '|router POST admin/reauth => validationOK' });
        const issued = await this.reauth.issue(requestID, Number(res.locals.decoded.userID), res.locals.decoded?.jti, body.Password);
        res.json({ ReauthProof: issued.proof, ExpiresInSeconds: issued.expiresInSeconds, ExpiresAt: issued.expiresAt });
    }

    @Get('/actions')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ rows, total, limit, offset }: newest first. ?targetType=user&targetID=7 narrows it.' })
    async actions(
        @RequestID() requestID: string, @Res() res: Response,
        @Query('targetType') targetType?: string, @Query('targetID') targetID?: string,
        @Query('limit') limit?: string, @Query('offset') offset?: string,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/actions => validationOK' });
        const useLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
        const useOffset = Math.max(Number(offset) || 0, 0);
        const ret = await this.audit.list(requestID, Number(res.locals.decoded.userID),
            /^[a-z_]{0,20}$/.test(targetType ?? '') ? (targetType ?? '') : '', Math.max(Number(targetID) || 0, 0), useLimit, useOffset);
        res.json({
            rows: pickSet(ret['data'], 'rows'),
            total: Number(pickSet(ret['data'], 'total')[0]?.['TotalCount'] ?? 0),
            limit: useLimit, offset: useOffset,
        });
    }

    /**
     * Every AppConfig row, with which ones the console may write (configKeys.ts). Nothing
     * here is a secret -- credentials live in .env.
     */
    @Get('/config')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ rows: [{ ConfigKey, ConfigValue, DateLC, Writable }] }' })
    async configGet(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/config => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const ret = await this.audit.configList(requestID, actorUserID);
        const rows = (ret['data'][0] as Array<Record<string, unknown>> | undefined) ?? [];
        res.json({ rows: rows.map((r) => ({ ...r, Writable: isWritableKey(r.ConfigKey) })) });
    }

    /**
     * Writes one version row or store link. Audited (config.set) with before and after.
     * A floor (min_required_version*) wants the password; the version gate reads AppConfig
     * fresh on every sign-in and version check, so the change applies at once.
     */
    @Put('/config')
    @Roles('admin')
    @RequireReauth({ action: 'config.set', targetType: 'system', when: (b) => needsStepUp(b.Key) })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConfigKey, Before, After }' })
    @ApiNotAcceptableResponse({ description: 'Not a key the console writes (115205), a value of the wrong shape (115206), a floor above the released version or a release below its floor (115207).' })
    async configSet(@RequestID() requestID: string, @Body() body: ConfigSetDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: `|router PUT admin/config ${body.Key} => validationOK` });
        const actorUserID = Number(res.locals.decoded.userID);
        const key = body.Key.trim();
        const value = body.Value.trim();
        const ret = await this.audit.runAudited(requestID, { actorUserID, action: 'config.set', targetType: 'system', targetID: 0 },
            async () => {
                const listed = await this.audit.configList(requestID, actorUserID);
                const current: Record<string, string> = {};
                for (const r of (listed['data'][0] as Array<{ ConfigKey: string; ConfigValue: string }> | undefined) ?? []) {
                    current[r.ConfigKey] = r.ConfigValue;
                }
                const refusal = configWriteRefusal(key, value, current);
                if (refusal) throw new HttpException(refusal, HttpStatus.NOT_ACCEPTABLE);
                return this.audit.configSet(requestID, actorUserID, key, value);
            },
            (r) => {
                const row = (r['data'][0] as Array<{ Before?: string }> | undefined)?.[0];
                const before = typeof row?.Before === 'string' ? row.Before : '';
                return { summary: `${key}: ${before} → ${value}`, details: { key, before, after: value } };
            });
        res.json((ret['data'][0] as unknown[] | undefined)?.[0] ?? null);
    }

    @Get('/flags')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ maintenance: { enabled, message }, betaAllFree }' })
    async flagsGet(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.flags.invalidate();
        res.json(await this.flagsNow(requestID));
    }

    private async flagsNow(requestID: string) {
        return {
            maintenance: await this.flags.maintenance(requestID),
            betaAllFree: await this.flags.betaAllFree(requestID),
        };
    }

    /** Change the switches. Audited; takes effect at once on this instance, within 10 s elsewhere. */
    @Put('/flags')
    @Roles('admin')
    // Closing the platform, or ending the free beta, wants the password. Reopening never does.
    @RequireReauth({
        action: 'flags.set', targetType: 'system',
        when: (b) => Number(b.MaintenanceEnabled) === 1 || (b.BetaAllFree !== undefined && Number(b.BetaAllFree) === 0),
    })
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The switches as they are now.' })
    async flagsSet(@RequestID() requestID: string, @Body() body: FlagsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT admin/flags => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        await this.audit.runAudited(requestID, { actorUserID, action: 'flags.set', targetType: 'system', targetID: 0 },
            () => this.audit.setFlags(requestID, actorUserID,
                body.MaintenanceEnabled ?? null, body.MaintenanceMessage ?? null, body.BetaAllFree ?? null),
            () => ({
                summary: [
                    body.MaintenanceEnabled === undefined ? '' : `maintenance ${body.MaintenanceEnabled === 1 ? 'ON' : 'off'}`,
                    body.BetaAllFree === undefined ? '' : `free beta ${body.BetaAllFree === 1 ? 'ON' : 'off'}`,
                    body.MaintenanceMessage === undefined ? '' : 'message changed',
                ].filter(Boolean).join('; ') || 'nothing changed',
                details: body,
            }));
        this.flags.invalidate();
        res.json(await this.flagsNow(requestID));
    }
}
