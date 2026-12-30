import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import {
    Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Req, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiNotAcceptableResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';

import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { ReauthService } from '../../../common/auth/reauth/reauth.service';
import { RequestID, Roles } from '../../../common/decorators';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { pdfFileName } from '../../../common/pdf/pdf.service';
import { sniffFileType } from '../../../common/s3/fileType';
import { S3Service } from '../../../common/s3/s3.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { AuditService } from '../audit/audit.service';
import { CLUB_STATUSES, CONTRACT_PDF_MAX_BYTES, needsGroups, slugOf } from './clubRules';
import {
    AdminClubPlanDto, AdminClubStatusDto, AdminContractDto, AdminCreateClubDto, ClubIdParam, ClubRoleIdParam, ContractIdParam,
    InviteIdParam, RoleInviteDto,
} from './dto';
import { INVITE_EXPIRES_DAYS, newInviteToken } from './inviteToken';
import { ClubsNotifyService } from './clubsNotify.service';
import { ClubsService } from './clubs.service';
import { ROLE_GRANT_ACTION, givesStepUpRole, stepUpIfSent } from './presidentStepUp';

type Upload = { size: number; buffer: Buffer; originalname?: string } | undefined;

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * OUR ADMIN's side of the clubs (PLAN §2.5, §3.1 step 3; `Users.Role = 0`): create a club with its first president's
 * e-mail, the contract record (the signed DPA as a private PDF: S3, or the disk in the code profile), the status
 * switch, the plan, roles by e-mail from the console. @Roles('admin') here, and Users.Role = 0 again in every proc
 * (115203). EVERY ROUTE THAT CHANGES DATA OR READS A CLUB runs inside AuditService.runAudited -- the whole action, so
 * a refusal leaves its row too. Never an address in a summary. The club requests and the RNO register are
 * clubsOnboardingAdmin.controller.ts (task 07).
 *
 * Under /clubs/admin, which the maintenance guard keeps open.
 */
@ApiTags('clubs-admin')
@Controller('clubs/admin')
export class ClubsAdminController {
    private readonly logger = new Logger(ClubsAdminController.name);

    constructor(
        private readonly clubs: ClubsService,
        private readonly notify: ClubsNotifyService,
        private readonly audit: AuditService,
        private readonly s3: S3Service,
        private readonly realtime: RealtimeGateway,
        private readonly reauth: ReauthService,
    ) { }

    @Get('/list')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'q', required: false, description: 'A name, the slug, the OIB or the city.' })
    @ApiQuery({ name: 'status', required: false, description: 'requested | setup | active | paused | closed' })
    @ApiQuery({ name: 'sport', required: false, description: 'A SportID (task 69): the clubs with an active section of that sport.' })
    @ApiOkResponse({ description: '{ rows: [{ ClubID, ShortName, LegalName, Oib, Slug, City, Status, StatusAt, PlanID, Roles, Presidents, HasDpa, CreatedAt, SportIDs, SportsHr, SportsEn }] }' })
    async list(
        @RequestID() requestID: string, @Res() res: Response, @Query('q') q?: string, @Query('status') status?: string, @Query('sport') sport?: string,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/list => validationOK' });
        const sportID = /^\d{1,9}$/.test(sport ?? '') ? Number(sport) : 0;
        const ret = await this.clubs.adminList(requestID, uid(res), (q ?? '').trim().slice(0, 100),
            (CLUB_STATUSES as readonly string[]).includes(status ?? '') ? String(status) : '', sportID);
        res.json({ rows: pickSet(ret['data'], 'clubs') });
    }

    /**
     * Create a club (in setup) and invite its first president, in one call: the club first, then ClubRoleInvite from
     * the console. When the invitation cannot be made the club stands and the answer says so (President: null) -- the
     * admin invites again from the club's page. BEHIND THE PASSWORD STEP-UP (task 32): it is an approval without a
     * request, and it gives a stranger a president's role.
     */
    @Post('/')
    @Roles('admin')
    @RequireReauth({ action: 'club.create', targetType: 'club' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, Slug, Status, President: { Result: added | invited, UserID, InviteID, ExpiresAt } | null }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), the OIB\'s checksum (117011 / 42034), a club with that OIB exists (117013), the slug is taken (117014), a bad field (42010-42016, 42035), the sports (42205, 118031-118033).' })
    async create(@RequestID() requestID: string, @Body() body: AdminCreateClubDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin => validationOK' });
        const actor = uid(res);
        const slug = body.Slug ?? slugOf(body.ShortName);
        if (slug.length < 3) throw new HttpException('42035', HttpStatus.NOT_ACCEPTABLE);
        const club = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.create', targetType: 'club', targetID: 0 },
            async () => pickRow((await this.clubs.adminCreate(requestID, actor, body, slug))['data'], 'club') ?? {},
            (r) => ({
                summary: `Created club #${cellText(r['ClubID']) || '?'} (${slug}) in setup`,
                details: { clubID: r['ClubID'] ?? null, slug, sports: (body.Sports ?? []).map((x) => x.SportID) },
            }));
        const clubID = Number(club['ClubID'] ?? 0);
        let president: Record<string, unknown> | null = null;
        try {
            president = await this.invite(requestID, actor, clubID, { Email: body.PresidentEmail, Name: body.PresidentName, Role: 'president' });
        } catch (err) {
            this.logger.warn({ requestID, message: `|club ${String(clubID)} created, the president's invitation failed: ${err instanceof Error ? err.message : String(err)}` });
        }
        res.json({ ClubID: clubID, Slug: club['Slug'], Status: club['Status'], Sections: Number(club['Sections'] ?? 0), President: president });
    }

    @Get('/:ClubID')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ club, roles, invites, contracts, EffectivePlanID, EffectiveCourts, sections (with their sports), features (the offered ones) } -- never a member\'s data.' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203).' })
    async detail(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/:id => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.view', targetType: 'club', targetID: param.ClubID },
            () => this.clubs.adminDetail(requestID, actor, param.ClubID),
            () => ({ summary: `Opened club #${String(param.ClubID)}` }));
        const d = ret['data'];
        res.json({
            club: pickRow(d, 'club'), roles: pickSet(d, 'roles'), invites: pickSet(d, 'invites'), contracts: pickSet(d, 'contracts'),
            EffectivePlanID: pickRow(d, 'plan')?.['EffectivePlanID'] ?? null, EffectiveCourts: pickRow(d, 'plan')?.['EffectiveCourts'] ?? null,
            sections: pickSet(d, 'sections'), features: pickSet(d, 'features'),
        });
    }

    /** The onboarding checklist of a club (PLAN §3.1), as its board sees it: each line green from the club's data. */
    @Get('/:ClubID/checklist')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ lines: [{ Ord, Key, Required, Task, Done, State: done | todo | later, Missing }], Status, Blocking, CanGoActive, MayGoActive }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such club (117001).' })
    async checklist(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/:id/checklist => validationOK' });
        const d = (await this.clubs.checklist(requestID, uid(res), param.ClubID, 1))['data'];
        res.json({ lines: pickSet(d, 'checklist'), ...(pickRow(d, 'summary') ?? {}) });
    }

    /**
     * The status switch: setup -> active ("go active": only when the checklist's ● lines are green, 117025), pause
     * and resume, close (final). A requested club is approved or refused through its request, not here. EVERY SWITCH
     * NEEDS THE PASSWORD STEP-UP (task 32): it lets a club send to parents, freezes it, or ends it.
     */
    @Put('/:ClubID/status')
    @Roles('admin')
    @RequireReauth({ action: 'club.status', targetType: 'club', targetParam: 'ClubID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, Status, OldStatus }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), that switch is not allowed (117008), the checklist is not green (117025).' })
    async status(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: AdminClubStatusDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/admin/:id/status => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.status', targetType: 'club', targetID: param.ClubID },
            () => this.clubs.adminStatusSet(requestID, actor, param.ClubID, body.Status),
            (r) => {
                const row = pickRow(r['data'], 'club') ?? {};
                return { summary: `Club #${String(param.ClubID)}: ${cellText(row['OldStatus'])} -> ${cellText(row['Status'])}`, details: { from: row['OldStatus'] ?? null, to: row['Status'] ?? null } };
            });
        this.notify.afterClubChange(requestID, param.ClubID, 'status');
        if (body.Status === 'closed') {
            for (const s of pickSet(ret['data'], 'staff')) {
                const userID = Number(s['UserID'] ?? 0);
                if (userID) { this.realtime.leaveClub(userID, param.ClubID); this.notify.afterOwnChange(requestID, userID, param.ClubID); }
            }
        }
        res.json(pickRow(ret['data'], 'club'));
    }

    /** The club's plan (what it pays for, PLAN §5.1): BEHIND THE PASSWORD STEP-UP (task 32), as weAndMe's plan grant. */
    @Put('/:ClubID/plan')
    @Roles('admin')
    @RequireReauth({ action: 'club.plan', targetType: 'club', targetParam: 'ClubID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, PlanID }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), no such plan (117402).' })
    async plan(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: AdminClubPlanDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/admin/:id/plan => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.plan', targetType: 'club', targetID: param.ClubID },
            async () => pickRow((await this.clubs.adminPlanSet(requestID, actor, param.ClubID, body.PlanID))['data'], 'club') ?? {},
            () => ({ summary: `Club #${String(param.ClubID)}: plan ${String(body.PlanID)}`, details: { planID: body.PlanID } }));
        res.json(out);
    }

    // ---- roles from the console --------------------------------------------------------------------------------

    private async invite(requestID: string, actor: number, clubID: number, b: { Email: string; Name?: string; Role: string; GroupIDs?: number[] }): Promise<Record<string, unknown>> {
        const { token, hash } = newInviteToken();
        return this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.role-invite', targetType: 'club', targetID: clubID },
            async () => this.notify.afterInvite(requestID,
                await this.clubs.roleInvite(requestID, actor, clubID, b.Email, b.Name ?? '', b.Role, needsGroups(b.Role) ? b.GroupIDs ?? [] : [], hash, INVITE_EXPIRES_DAYS, 1), token),
            (r) => ({ summary: `Club #${String(clubID)}: ${b.Role} ${cellText(r['Result'])} by e-mail`, details: { role: b.Role, result: r['Result'] ?? null, userID: r['UserID'] ?? null, inviteID: r['InviteID'] ?? null } }));
    }

    /**
     * Give a role by e-mail from the console: another president when a club lost its own. A president's, a treasurer's
     * or a secretary's role needs the password step-up (task 32, presidentStepUp.ts STEP_UP_ROLES; the first president
     * comes with the club, POST /clubs/admin, which asks for it itself).
     */
    @Post('/:ClubID/roles/invite')
    @Roles('admin')
    @RequireReauth({ action: ROLE_GRANT_ACTION, targetType: 'club', targetParam: 'ClubID', when: givesStepUpRole })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Result: added | invited, AlreadyHad, ClubID, Role, GroupIDs, UserID, InviteID, ExpiresAt }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), unknown role (117006), groups (117007), closed (117003), paused (117004), the club may not send (117009).' })
    async roleInvite(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: RoleInviteDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/:id/roles/invite => validationOK' });
        const out = await this.invite(requestID, uid(res), param.ClubID, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'roles');
        res.json(out);
    }

    @Delete('/roles/:ClubRoleID')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubRoleID, ClubID, UserID, Role, StillInClub }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such active role (117012), the last president of a club that is not closed (117015), a president\'s role without the step-up (46901-46903: send X-Reauth-Proof).' })
    async roleRemove(@RequestID() requestID: string, @Param() param: ClubRoleIdParam, @Req() req: Request, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE clubs/admin/roles/:id => validationOK' });
        const actor = uid(res);
        const stepUp = await stepUpIfSent(this.reauth, this.audit, requestID, req, res, param.ClubRoleID);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.role-remove', targetType: 'club', targetID: 0 },
            () => this.clubs.roleRemove(requestID, actor, param.ClubRoleID, 1, stepUp),
            (r) => {
                const row = pickRow(r['data'], 'removed') ?? {};
                return { summary: `Club #${cellText(row['ClubID'])}: removed role #${String(param.ClubRoleID)} (${cellText(row['Role'])})`, details: { clubID: row['ClubID'] ?? null, userID: row['UserID'] ?? null, role: row['Role'] ?? null } };
            });
        this.notify.afterRoleRemove(requestID, ret);
        res.json(pickRow(ret['data'], 'removed'));
    }

    @Delete('/invites/:InviteID')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ InviteID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such pending invitation (117101).' })
    async inviteRevoke(@RequestID() requestID: string, @Param() param: InviteIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE clubs/admin/invites/:id => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.invite-revoke', targetType: 'invite', targetID: param.InviteID },
            async () => pickRow((await this.clubs.inviteRevoke(requestID, actor, param.InviteID, 1))['data'], 'revoked') ?? {},
            (r) => ({ summary: `Revoked invitation #${String(param.InviteID)} of club #${cellText(r['ClubID'])}` }));
        res.json(out);
    }

    // ---- the contract record (the DPA) -------------------------------------------------------------------------

    @Post('/:ClubID/contracts')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ContractID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), signed without a date or an unknown kind / status (117006).' })
    async contractCreate(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: AdminContractDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/:id/contracts => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'contract.save', targetType: 'club', targetID: param.ClubID },
            async () => pickRow((await this.clubs.adminContractSave(requestID, actor, param.ClubID, 0, body))['data'], 'contract') ?? {},
            (r) => ({ summary: `Club #${String(param.ClubID)}: contract #${cellText(r['ContractID']) || '?'} (${body.Kind}, ${body.Status}) created`, details: { contractID: r['ContractID'] ?? null } }));
        res.json(out);
    }

    @Put('/:ClubID/contracts/:ContractID')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ContractID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such contract of that club (117019), signed without a date (117006).' })
    async contractUpdate(
        @RequestID() requestID: string, @Param() club: ClubIdParam, @Param() param: ContractIdParam, @Body() body: AdminContractDto, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/admin/:id/contracts/:id => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'contract.save', targetType: 'contract', targetID: param.ContractID },
            async () => pickRow((await this.clubs.adminContractSave(requestID, actor, club.ClubID, param.ContractID, body))['data'], 'contract') ?? {},
            () => ({ summary: `Contract #${String(param.ContractID)}: ${body.Kind}, ${body.Status}` }));
        res.json(out);
    }

    /** The signed PDF: private, under contracts/<ContractID>/ (S3; the disk under api/uploads/ in the code profile). */
    @Post('/contracts/:ContractID/file')
    @Roles('admin')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: CONTRACT_PDF_MAX_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ContractID, Stored: 1 }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such contract (117019), not a PDF or too big (42027), not stored (117016).' })
    async contractFileSet(@RequestID() requestID: string, @Param() param: ContractIdParam, @UploadedFile() file: Upload, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/contracts/:id/file => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'contract.file', targetType: 'contract', targetID: param.ContractID },
            async () => {
                if (!file || file.size === 0 || file.size > CONTRACT_PDF_MAX_BYTES || sniffFileType(file.buffer)?.mime !== 'application/pdf') {
                    throw new HttpException('42027', HttpStatus.NOT_ACCEPTABLE);
                }
                if (!this.s3.isEnabled()) throw new HttpException('117016', HttpStatus.NOT_ACCEPTABLE);
                // The proc decides (our admin, the contract exists) AFTER the file is stored: a refusal takes it away again.
                const key = `contracts/${String(param.ContractID)}/${randomUUID()}.pdf`;
                if (!(await this.s3.putPrivate(key, file.buffer, 'application/pdf', requestID))) throw new HttpException('117016', HttpStatus.NOT_ACCEPTABLE);
                let old: string | null;
                try {
                    const ret = await this.clubs.adminContractFileSet(requestID, actor, param.ContractID, key, String(file.originalname ?? '').slice(0, 200));
                    old = cellText(pickRow(ret['data'], 'file')?.['OldKey']) || null;
                } catch (err) {
                    await this.s3.deleteByKey(key, requestID);
                    throw err;
                }
                await this.s3.deleteByKey(old, requestID);
                return { ContractID: param.ContractID, Stored: 1 };
            },
            () => ({ summary: `Contract #${String(param.ContractID)}: PDF stored` }));
        res.json(out);
    }

    @Get('/contracts/:ContractID/file')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF.' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), no such contract (117019), no file (117017).' })
    async contractFileGet(@RequestID() requestID: string, @Param() param: ContractIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/contracts/:id/file => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'contract.file-view', targetType: 'contract', targetID: param.ContractID },
            async () => pickRow((await this.clubs.adminContractFileGet(requestID, actor, param.ContractID))['data'], 'file') ?? {},
            () => ({ summary: `Opened the PDF of contract #${String(param.ContractID)}` }));
        const stream = await this.s3.getStream(cellText(row['S3Key']), requestID);
        if (!stream) throw new HttpException('117017', HttpStatus.NOT_ACCEPTABLE);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${pdfFileName(`ugovor-${String(param.ContractID)}`)}"`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        stream.pipe(res);
    }
}
