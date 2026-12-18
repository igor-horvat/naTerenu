import { Response } from 'express';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { ClubIdParam } from '../clubs/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { attachmentHeader } from '../members/membersRegister';
import { ClubExitService } from './clubExit.service';
import { supportHiddenFields } from './clubExitRules';
import { ClubExportWorker } from './clubExport.worker';
import { CloseAskDto, ExportIdParam, ExportRequestDto } from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/** A JSON column arrives parsed or as text, by the driver's mood. */
const json = (v: unknown): unknown => {
    if (typeof v !== 'string') return v ?? null;
    try { return JSON.parse(v); } catch { return null; }
};

/**
 * THE CLUB'S EXIT, THE PRESIDENT'S SIDE (task 26; PLAN §3.1 "When a club leaves", srv Postavke kluba › Izvoz): the club's export as one
 * ZIP (built by the jobs worker, downloaded here), and asking to close the club (behind the step-up). The procs decide who may (the
 * president: ClubAccessGet); every write and every download is audited (club.export, club.export-download, club.close-ask,
 * club.close-withdraw) -- never a name, a reason or an address in a summary.
 */
@ApiTags('club-exit')
@Controller()
export class ClubExitController {
    private readonly logger = new Logger(ClubExitController.name);

    constructor(
        private readonly svc: ClubExitService,
        private readonly worker: ClubExportWorker,
        private readonly audit: AuditService,
        private readonly s3: S3Service,
        private readonly notify: ClubsNotifyService,
    ) { }

    @Get('/clubs/:ClubID/exports')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ club { ClubID, ShortName, Status }, exports [{ ExportID, Kind, WithSensitive, RequestedByName, RequestedAt, Status, ReadyAt, ExpiresAt, FileName, SizeBytes, Contents, ErrorCode, Downloads, Mine, CanDownload }], closure { ClosureID, Status, Reason, AskedByName, AskedAt, ExportID, ExportStatus, WithdrawnAt, ClosedAt } | null }' })
    @ApiForbiddenResponse({ description: 'Not a club of yours (117001), not its president (118001).' })
    async list(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/exports => validationOK' });
        const d = (await this.svc.list(requestID, uid(res), p.ClubID))['data'];
        res.json({
            club: pickRow(d, 'club'),
            exports: pickSet(d, 'exports').map((x) => ({ ...x, Contents: json(x['Contents']) })),
            closure: pickRow(d, 'closure'),
        });
    }

    @Post('/clubs/:ClubID/exports')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ExportID, ClubID, Kind, WithSensitive, Status: queued, RequestedAt } -- the jobs worker builds it; the alert club_export_ready says when.' })
    @ApiNotAcceptableResponse({ description: 'One is being made (118002), the DTO (42202).' })
    @ApiForbiddenResponse({ description: 'Not a club of yours (117001), not its president (118001).' })
    async request(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: ExportRequestDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/exports => validationOK' });
        const actor = uid(res);
        const sens = b.WithSensitive === 1 ? 1 : 0;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.export', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.svc.request(requestID, actor, p.ClubID, sens))['data'], 'export') ?? {},
            (r) => ({ summary: `Club #${String(p.ClubID)}: export #${cellText(r['ExportID'])} asked${sens ? ' WITH the health and criminal-record data' : ''}`,
                details: { exportID: r['ExportID'] ?? null, withSensitive: sens } }));
        this.worker.kick();
        res.json(row);
    }

    /** The ZIP, streamed from the private store: the club's presidents; one with the sensitive data only to the president who asked. */
    @Get('/club-exports/:ExportID/file')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'application/zip, as an attachment.' })
    @ApiNotAcceptableResponse({ description: 'Not ready or expired (118004), no storage (118006).' })
    @ApiForbiddenResponse({ description: 'No such export for you (118003).' })
    async file(@RequestID() requestID: string, @Param() p: ExportIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET club-exports/:id/file => validationOK' });
        const actor = uid(res);
        const f = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.export-download', targetType: 'club', targetID: 0 },
            async () => pickRow((await this.svc.fileGet(requestID, actor, p.ExportID))['data'], 'file') ?? {},
            (r) => ({ summary: `Club #${cellText(r['ClubID'])}: export #${String(p.ExportID)} downloaded${Number(r['WithSensitive'] ?? 0) === 1 ? ' (with the sensitive data)' : ''}`,
                details: { clubID: r['ClubID'] ?? null, exportID: p.ExportID, bytes: r['SizeBytes'] ?? null } }));
        const stream = await this.s3.getStream(cellText(f['FileS3Key']), requestID);
        if (!stream) throw new HttpException('118006', HttpStatus.NOT_ACCEPTABLE);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', attachmentHeader(cellText(f['FileName']) || `izvoz-${String(p.ExportID)}.zip`));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (Number(f['SizeBytes'] ?? 0) > 0) res.setHeader('Content-Length', String(Number(f['SizeBytes'])));
        stream.on('error', (err: Error) => {
            this.logger.error({ requestID, message: `|club export ${String(p.ExportID)}: stream failed: ${err.message}` });
            res.destroy(err);
        });
        stream.pipe(res);
    }

    /** "Zatvorite klub": the president, behind the step-up. The closing export is queued at once; our admin confirms when it is ready. */
    @Post('/clubs/:ClubID/close')
    @Roles('user')
    @ApiBearerAuth()
    @RequireReauth({ action: 'club.close-ask', targetType: 'club', targetParam: 'ClubID' })
    @ApiOkResponse({ description: '{ ClosureID, ClubID, Status: asked, ExportID }' })
    @ApiNotAcceptableResponse({ description: 'One waits (118012), not in setup / active / paused (118013), no reason (118016), the DTO (42201, 42202), the step-up (46901-46903).' })
    @ApiForbiddenResponse({ description: 'Not a club of yours (117001), not its president (118011).' })
    async closeAsk(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: CloseAskDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/close => validationOK' });
        const actor = uid(res);
        const sens = b.WithSensitive === 1 ? 1 : 0;
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.close-ask', targetType: 'club', targetID: p.ClubID },
            () => this.svc.closeAsk(requestID, actor, p.ClubID, b.Reason, sens),
            (r) => {
                const row = pickRow(r['data'], 'closure') ?? {};
                return { summary: `Club #${String(p.ClubID)}: closing asked (request #${cellText(row['ClosureID'])}, export #${cellText(row['ExportID'])})`,
                    details: { closureID: row['ClosureID'] ?? null, exportID: row['ExportID'] ?? null, withSensitive: sens } };
            });
        this.notify.fanOut(requestID, ret);
        this.worker.kick();
        res.json(pickRow(ret['data'], 'closure'));
    }

    @Delete('/clubs/:ClubID/close')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClosureID, Status: withdrawn }' })
    @ApiNotAcceptableResponse({ description: 'Nothing waits (118014).' })
    @ApiForbiddenResponse({ description: 'Not a club of yours (117001), not its president (118011).' })
    async closeWithdraw(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE clubs/:id/close => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.close-withdraw', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.svc.closeWithdraw(requestID, actor, p.ClubID))['data'], 'closure') ?? {},
            (r) => ({ summary: `Club #${String(p.ClubID)}: closing request #${cellText(r['ClosureID'])} withdrawn` }));
        res.json(row);
    }
}

/**
 * THE CLUB'S EXIT, OUR ADMIN'S SIDE (task 26): the closing request and the exports on a club's page (never the file), CONFIRMING a
 * closing (behind the step-up, once the closing export is ready), and THE SUPPORT VIEW -- read-only, EVERY OPENING AUDITED
 * ('club.support-view'), and without health data, criminal-record data, chat texts and OIBs (the proc does not select them; the
 * answer is checked once more on its way out, and a hit is refused, never sent). Under /clubs/admin (@Roles('admin'); Role 0 in every
 * proc again).
 */
@ApiTags('clubs-admin')
@Controller('clubs/admin')
export class ClubExitAdminController {
    private readonly logger = new Logger(ClubExitAdminController.name);

    constructor(
        private readonly svc: ClubExitService,
        private readonly audit: AuditService,
        private readonly notify: ClubsNotifyService,
        private readonly realtime: RealtimeGateway,
    ) { }

    @Get('/:ClubID/exit')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ closure | null, exports [{ ExportID, Kind, WithSensitive, Status, RequestedByName, RequestedAt, ReadyAt, ExpiresAt, SizeBytes, Downloads, ErrorCode }] }' })
    async exit(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/:id/exit => validationOK' });
        const actor = uid(res);
        const d = (await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.exit-view', targetType: 'club', targetID: p.ClubID },
            () => this.svc.adminExit(requestID, actor, p.ClubID),
            () => ({ summary: `Club #${String(p.ClubID)}: the closing request and exports opened` })))['data'];
        res.json({ closure: pickRow(d, 'closure'), exports: pickSet(d, 'exports') });
    }

    @Post('/:ClubID/close-confirm')
    @Roles('admin')
    @ApiBearerAuth()
    @RequireReauth({ action: 'club.close-confirm', targetType: 'club', targetParam: 'ClubID' })
    @ApiOkResponse({ description: '{ ClubID, Status: closed, OldStatus }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), nothing waits (118014), the closing export is not ready (118015), the step-up (46901-46903).' })
    async closeConfirm(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/:id/close-confirm => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.close-confirm', targetType: 'club', targetID: p.ClubID },
            () => this.svc.adminCloseConfirm(requestID, actor, p.ClubID),
            (r) => {
                const row = pickRow(r['data'], 'club') ?? {};
                return { summary: `Club #${String(p.ClubID)} closed: ${cellText(row['OldStatus'])} -> closed`, details: { from: row['OldStatus'] ?? null, to: 'closed' } };
            });
        this.notify.fanOut(requestID, ret);
        this.notify.afterClubChange(requestID, p.ClubID, 'status');
        for (const s of pickSet(ret['data'], 'staff')) {
            const userID = Number(s['UserID'] ?? 0);
            if (userID) { this.realtime.leaveClub(userID, p.ClubID); this.notify.afterOwnChange(requestID, userID, p.ClubID); }
        }
        res.json(pickRow(ret['data'], 'club'));
    }

    @Get('/:ClubID/support')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'READ ONLY: { club, counts, roles, groups, members (no OIB, address, contact or note), feePlans, chargeRuns, chargesByStatus, payments, statements, events, attendance, chat (counts only), announcements (titles), polls, decisions, consents (counts), imports, exports, closure } -- never health, criminal-record data, chat texts or OIBs. Every opening audited (club.support-view).' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such club (117001), the view could not be made safely (118021).' })
    async support(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/:id/support => validationOK' });
        const actor = uid(res);
        const view = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.support-view', targetType: 'club', targetID: p.ClubID },
            async () => {
                const d = (await this.svc.adminSupport(requestID, actor, p.ClubID))['data'];
                const sets: Record<string, unknown> = { club: pickRow(d, 'club'), counts: pickRow(d, 'counts'), chat: pickRow(d, 'chat'), closure: pickRow(d, 'closure') };
                for (const name of ['roles', 'groups', 'members', 'feePlans', 'chargeRuns', 'chargesByStatus', 'payments', 'statements', 'events', 'attendance',
                    'announcements', 'polls', 'decisions', 'consents', 'imports', 'exports']) sets[name] = pickSet(d, name);
                // the last net: a hidden field on its way out is refused, never sent (the proc does not select one; a later change might)
                const hits = supportHiddenFields(sets);
                if (hits.length > 0) {
                    this.logger.error({ requestID, message: `|support view of club ${String(p.ClubID)} REFUSED: ${String(hits.length)} hidden field(s), first ${hits[0].replace(/=.*$/, '')}` });
                    throw new HttpException('118021', HttpStatus.NOT_ACCEPTABLE);
                }
                return sets;
            },
            (s) => ({ summary: `Club #${String(p.ClubID)}: support view opened (${String((s['members'] as unknown[]).length)} members listed)` }));
        res.json(view);
    }
}
