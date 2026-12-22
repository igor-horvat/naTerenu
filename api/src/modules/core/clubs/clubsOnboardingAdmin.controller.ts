import { randomUUID } from 'crypto';
import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiNotAcceptableResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';

import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { RequestID, Roles } from '../../../common/decorators';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { AdminRequestRefuseDto, AdminRequestsQuery, AdminSportDto, ClubRequestIdParam, RnoApplyDto, SportParam } from './dto';
import { INVITE_EXPIRES_DAYS, newInviteToken } from './inviteToken';
import { ClubsNotifyService } from './clubsNotify.service';
import { ClubsService } from './clubs.service';
import { RNO_CHUNK_ROWS, RNO_FILE_MAX_BYTES, legalFormOfRno } from './onboardingRules';
import { RnoCsvError, parseRnoCsv } from './rnoCsv';

type Upload = { size: number; buffer: Buffer; originalname?: string } | undefined;

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * OUR ADMIN's side of the club onboarding (PLAN §2.5, §3.1 steps 1 and 3; task 07; `Users.Role = 0`):
 *
 *   "RNO registar"      the Ministry of Finance's public CSV, uploaded BY HAND: a dry run with counts (new, changed,
 *                       gone), then apply; the date of the last load. No job fetches it (PLAN §9 question 18).
 *   "Zahtjevi klubova"  a club request with the register's data beside what was typed; approve (needs the contract
 *                       record with the signed DPA's PDF: the club becomes `setup`, the asker gets the role, the
 *                       president is invited when it is somebody else) or refuse with a reason.
 *
 * @Roles('admin') here and Users.Role = 0 again in every proc (115203). Every write and every read of a request runs
 * inside AuditService.runAudited. Under /clubs/admin (the maintenance guard keeps it open); THIS CONTROLLER IS
 * REGISTERED BEFORE ClubsAdminController, whose '/clubs/admin/:ClubID' would otherwise read 'rno' and 'requests' as ids.
 */
@ApiTags('clubs-admin')
@Controller('clubs/admin')
export class ClubsOnboardingAdminController {
    private readonly logger = new Logger(ClubsOnboardingAdminController.name);

    constructor(
        private readonly clubs: ClubsService,
        private readonly notify: ClubsNotifyService,
        private readonly audit: AuditService,
        private readonly s3: S3Service,
    ) { }

    // ---- the RNO register --------------------------------------------------------------------------------------

    @Get('/rno')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'q', required: false, description: 'An OIB, or at least three letters of a name.' })
    @ApiOkResponse({ description: '{ status: { Listed, Gone, LastAppliedAt, LastFileName, LastBy }, loads: [...], rows: [{ Oib, RnoNumber, Name, Address, PostalCode, City, LegalForm, LegalFormKey, Status, LoadedAt, GoneAt, ClubID }] }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203).' })
    async rnoStatus(@RequestID() requestID: string, @Res() res: Response, @Query('q') q?: string): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/rno => validationOK' });
        const d = (await this.clubs.adminRnoStatus(requestID, uid(res), (q ?? '').trim().slice(0, 100)))['data'];
        res.json({
            status: pickRow(d, 'status'), loads: pickSet(d, 'loads'),
            rows: pickSet(d, 'rows').map((r) => ({ ...r, LegalFormKey: legalFormOfRno(cellText(r['LegalForm'])) })),
        });
    }

    /**
     * THE DRY RUN: the file is parsed here (rnoCsv.ts: separator, encoding and columns are found; every OIB's check
     * digit), its good rows are staged in the database in chunks, and the answer says what applying would do. Nothing
     * in our copy changes. The answer's Token applies it (within a day).
     */
    @Post('/rno/dry-run')
    @Roles('admin')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: RNO_FILE_MAX_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Token, FileName, RowsTotal, RowsBad, Bad: { oib, name, duplicate }, RowsNew, RowsChanged, RowsGone, RowsSame, Listed, Columns, Encoding, sample: [{ Kind: new | changed | gone, Oib, Name, OldName }] }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no file or too big (42049), not a CSV with an OIB and a name column or no usable row (117030).' })
    async rnoDryRun(@RequestID() requestID: string, @UploadedFile() file: Upload, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/rno/dry-run => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'rno.dry-run', targetType: 'rno', targetID: 0 },
            async () => {
                if (!file || file.size === 0 || file.size > RNO_FILE_MAX_BYTES) throw new HttpException('42049', HttpStatus.NOT_ACCEPTABLE);
                let parsed: ReturnType<typeof parseRnoCsv>;
                try {
                    parsed = parseRnoCsv(file.buffer);
                } catch (err) {
                    if (err instanceof RnoCsvError) throw new HttpException('117030', HttpStatus.NOT_ACCEPTABLE);
                    throw err;
                }
                if (parsed.rows.length === 0) throw new HttpException('117030', HttpStatus.NOT_ACCEPTABLE);
                const token = randomUUID();
                const rowsBad = parsed.bad.oib + parsed.bad.name + parsed.bad.duplicate;
                await this.clubs.adminRnoLoadStart(requestID, actor, token, String(file.originalname ?? '').slice(0, 200), rowsBad);
                for (let i = 0; i < parsed.rows.length; i += RNO_CHUNK_ROWS) {
                    await this.clubs.adminRnoStageAdd(requestID, actor, token, parsed.rows.slice(i, i + RNO_CHUNK_ROWS));
                }
                const d = (await this.clubs.adminRnoLoadDiff(requestID, actor, token))['data'];
                return { ...(pickRow(d, 'load') ?? {}), Bad: parsed.bad, Columns: parsed.columns, Encoding: parsed.encoding, sample: pickSet(d, 'sample') };
            },
            (r) => {
                const l = r as Record<string, unknown>;
                return { summary: `RNO dry run: ${cellText(l['RowsTotal'])} rows (${cellText(l['RowsNew'])} new, ${cellText(l['RowsChanged'])} changed, ${cellText(l['RowsGone'])} gone, ${cellText(l['RowsBad'])} refused)` };
            });
        res.json(out);
    }

    /** Apply the staged file: new rows added, changed overwritten, missing ones MARKED gone. */
    @Post('/rno/apply')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ LoadID, FileName, RowsTotal, RowsBad, RowsNew, RowsChanged, RowsGone, RowsSame, AppliedAt }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such staged load: applied already or older than a day (117031), not a token (42049).' })
    async rnoApply(@RequestID() requestID: string, @Body() body: RnoApplyDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/rno/apply => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'rno.apply', targetType: 'rno', targetID: 0 },
            async () => pickRow((await this.clubs.adminRnoLoadApply(requestID, actor, body.Token))['data'], 'load') ?? {},
            (l) => ({
                summary: `RNO register loaded: ${cellText(l['RowsNew'])} new, ${cellText(l['RowsChanged'])} changed, ${cellText(l['RowsGone'])} gone`,
                details: { loadID: l['LoadID'] ?? null, total: l['RowsTotal'] ?? null },
            }));
        res.json(out);
    }

    // ---- the sports list (task 69, PLAN §4.17): our admin adds a sport, changes its names, kind, default interval --

    @Get('/sports')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ rows: [{ SportID, Code, NameHr, NameEn, Kind, MedicalMonths, MedicalClass, ClassConfirmed, Aliases, SortOrder, Active, Sections, Clubs }] }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203).' })
    async sports(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/sports => validationOK' });
        res.json({ rows: pickSet((await this.clubs.adminSports(requestID, uid(res)))['data'], 'sports') });
    }

    /** A new sport. Its KIND decides what a club with it is offered (CLUB_FEATURES). Audited ('sport.save'). */
    @Post('/sports')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SportID }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), a field (42208, 118038), that code or name exists (118034).' })
    async sportAdd(@RequestID() requestID: string, @Body() body: AdminSportDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/sports => validationOK' });
        res.json(await this.sportSave(requestID, uid(res), 0, body));
    }

    /** Change a sport: the names (every section of it shows the new Croatian name), the kind, the default, the order, active. */
    @Put('/sports/:SportID')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SportID }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such sport (118039), a field (42208, 118038), that code or name exists (118034).' })
    async sportUpdate(@RequestID() requestID: string, @Param() param: SportParam, @Body() body: AdminSportDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/admin/sports/:id => validationOK' });
        res.json(await this.sportSave(requestID, uid(res), param.SportID, body));
    }

    private async sportSave(requestID: string, actor: number, sportID: number, body: AdminSportDto): Promise<Record<string, unknown>> {
        return this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'sport.save', targetType: 'sport', targetID: sportID },
            async (): Promise<Record<string, unknown>> => {
                const d = (await this.clubs.adminSportSave(requestID, actor, sportID, body))['data'];
                return { ...(pickRow(d, 'sport') ?? {}), before: pickRow(d, 'before') ?? null };
            },
            (r) => ({
                summary: `${sportID === 0 ? 'Added' : 'Changed'} sport #${cellText(r['SportID'])} ${body.Code} (${body.NameHr} / ${body.NameEn}, ${body.Kind}, ${String(body.MedicalMonths)} mj.)`,
                details: { before: r['before'], after: { Code: body.Code, NameHr: body.NameHr, NameEn: body.NameEn, Kind: body.Kind, MedicalMonths: body.MedicalMonths, Active: body.Active ?? 1 } },
            })).then((r) => ({ SportID: r['SportID'] }));
    }

    // ---- club requests -----------------------------------------------------------------------------------------

    @Get('/requests')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'status', required: false, description: 'open | approved | refused | withdrawn' })
    @ApiOkResponse({ description: '{ rows: [{ RequestID, ClubID, Oib, LegalName, ShortName, City, RoleClaimed, Status, InRegistry, HasDpa, AskerName, AskerEmail, CreatedAt, DecidedAt, SportsHr, SportsEn }], Open }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203).' })
    async requests(@RequestID() requestID: string, @Query() query: AdminRequestsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/requests => validationOK' });
        const d = (await this.clubs.adminRequestsList(requestID, uid(res), query.status ?? ''))['data'];
        res.json({ rows: pickSet(d, 'requests'), Open: Number(pickRow(d, 'counts')?.['Open'] ?? 0) });
    }

    @Get('/requests/:RequestID')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ request (what was typed, who asks, as what), registry (our copy of the RNO row, or null; LegalFormKey), contracts, others, sports (task 69: the sports asked for) }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such request (117023).' })
    async request(@RequestID() requestID: string, @Param() param: ClubRequestIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/requests/:id => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club-request.view', targetType: 'club-request', targetID: param.RequestID },
            () => this.clubs.adminRequestGet(requestID, actor, param.RequestID),
            () => ({ summary: `Opened club request #${String(param.RequestID)}` }));
        const d = ret['data'];
        const registry = pickRow(d, 'registry') ?? null;
        res.json({
            request: pickRow(d, 'request'),
            registry: registry ? { ...registry, LegalFormKey: legalFormOfRno(cellText(registry['LegalForm'])) } : null,
            contracts: pickSet(d, 'contracts'), others: pickSet(d, 'others'), sports: pickSet(d, 'sports'),
        });
    }

    /**
     * Approve: the proc needs the signed DPA with its PDF on the club's contract record (117024), makes the club
     * `setup` and gives the asker their role. When the asker is not the president, the president is invited by e-mail
     * right after (ClubRoleInvite from the console); if that invitation cannot be made the approval stands and the
     * answer says so (President: null) -- invite again from the club's page. BEHIND THE PASSWORD STEP-UP (task 32): it
     * lets a club in and gives the asker a board role.
     */
    @Post('/requests/:RequestID/approve')
    @Roles('admin')
    @RequireReauth({ action: 'club-request.approve', targetType: 'club-request', targetParam: 'RequestID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, ClubID, Status: setup, Role, President: { Result: added | invited, UserID, InviteID, ExpiresAt } | null | "asker", sections: [{ SectionID, SportID, Sport, MedicalMonths }] (task 69: one per sport asked for) }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), no such open request (117023), no signed DPA with its PDF (117024).' })
    async approve(@RequestID() requestID: string, @Param() param: ClubRequestIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/requests/:id/approve => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club-request.approve', targetType: 'club-request', targetID: param.RequestID },
            () => this.clubs.adminRequestApprove(requestID, actor, param.RequestID),
            (r) => {
                const row = pickRow(r['data'], 'result') ?? {};
                return {
                    summary: `Club request #${String(param.RequestID)} approved: club #${cellText(row['ClubID'])} in setup, the asker is ${cellText(row['Role'])}`,
                    details: { clubID: row['ClubID'] ?? null, userID: row['UserID'] ?? null, role: row['Role'] ?? null },
                };
            });
        const row = pickRow(ret['data'], 'result') ?? {};
        const clubID = Number(row['ClubID'] ?? 0);
        await this.notify.afterRequestDecided(requestID, ret, 'approved');
        let president: Record<string, unknown> | null | 'asker' = 'asker';
        const presidentEmail = cellText(row['PresidentEmail']);
        if (cellText(row['Role']) !== 'president') {
            president = null;
            if (presidentEmail) {
                try {
                    const { token, hash } = newInviteToken();
                    president = await this.audit.runAudited(requestID,
                        { actorUserID: actor, action: 'club.role-invite', targetType: 'club', targetID: clubID },
                        async () => this.notify.afterInvite(requestID,
                            await this.clubs.roleInvite(requestID, actor, clubID, presidentEmail, cellText(row['PresidentName']), 'president', [], hash, INVITE_EXPIRES_DAYS, 1), token),
                        (r) => ({ summary: `Club #${String(clubID)}: president ${cellText(r['Result'])} by e-mail (club request #${String(param.RequestID)})`, details: { role: 'president', result: r['Result'] ?? null } }));
                } catch (err) {
                    this.logger.warn({ requestID, message: `|club request ${String(param.RequestID)} approved, the president's invitation failed: ${err instanceof Error ? err.message : String(err)}` });
                }
            }
        }
        res.json({
            RequestID: param.RequestID, ClubID: clubID, Status: row['Status'], Role: row['Role'], President: president,
            sections: pickSet(ret['data'], 'sections'),
        });
    }

    /** Refuse with a reason: the asker reads it; the requested club's row goes, so the same OIB may ask again. */
    @Post('/requests/:RequestID/refuse')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, Status: refused }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such open request (117023), no reason (42044).' })
    async refuse(@RequestID() requestID: string, @Param() param: ClubRequestIdParam, @Body() body: AdminRequestRefuseDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/requests/:id/refuse => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club-request.refuse', targetType: 'club-request', targetID: param.RequestID },
            () => this.clubs.adminRequestRefuse(requestID, actor, param.RequestID, body.Reason),
            // The reason is the admin's own text to the asker; it stays on the request, not in the audit.
            () => ({ summary: `Club request #${String(param.RequestID)} refused` }));
        for (const f of pickSet(ret['data'], 'files')) await this.s3.deleteByKey(cellText(f['S3Key']) || null, requestID);
        await this.notify.afterRequestDecided(requestID, ret, 'refused', body.Reason);
        res.json({ RequestID: param.RequestID, Status: 'refused' });
    }
}
