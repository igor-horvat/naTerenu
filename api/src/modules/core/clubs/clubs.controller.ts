import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import {
    Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Req, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiHeader, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { ReauthService } from '../../../common/auth/reauth/reauth.service';
import { RequestID, Roles } from '../../../common/decorators';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { sniffFileType } from '../../../common/s3/fileType';
import { S3Service } from '../../../common/s3/s3.service';
import { CLUB_FEATURES, CLUB_IMAGE_MAX_BYTES, CLUB_IMAGE_MIMES, needsGroups } from './clubRules';
import {
    BankAccountDto, BankAccountParam, ClubIdParam, ClubRoleIdParam, PlaceDto, PlaceParam, RoleGroupsDto, RoleInviteDto, SafeguardingDto, SectionDto,
    SectionParam, SetActiveClubDto, UpdateClubDto, FeatureParam, FeatureSetDto,
} from './dto';
import { INVITE_EXPIRES_DAYS, newInviteToken } from './inviteToken';
import { ClubsNotifyService } from './clubsNotify.service';
import { ClubsService } from './clubs.service';
import { AuditService } from '../audit/audit.service';
import { ROLE_GRANT_ACTION, givesStepUpRole, namesSafeguardingContact, stepUpIfSent } from './presidentStepUp';

type Upload = { size: number; buffer: Buffer } | undefined;

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * Clubs for the people with a role in them (PLAN §2.1, §2.3, §3.1 steps 4-6): my clubs with my roles, the active club
 * of "Klub" mode, one club, its data and tax profile, its bank accounts, its people and their invitations.
 *
 * NO AUTHORISATION IN HERE: every proc takes the caller's UserID from the token and decides itself (ClubAccessGet:
 * president / treasurer / secretary / coach / team manager; ClubWriteCheck: a closed or paused club; ClubSendCheck:
 * may it send). NO CLUB AND NO ROLE IS IN THE JWT, and no route trusts a ClubID from a body -- the ids in the path are
 * checked by the proc against the caller, and a club that is not theirs is "not found" (117001, a 403). A role row's
 * club comes from the row.
 *
 * Routes with a fixed word come before '/:ClubID', or the word would be read as one.
 */
@ApiTags('clubs')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001 not yours, 117002 not allowed, 117005 no club role, 117012 no such role there).' })
@Controller('clubs')
export class ClubsController {
    private readonly logger = new Logger(ClubsController.name);

    constructor(
        private readonly clubs: ClubsService,
        private readonly notify: ClubsNotifyService,
        private readonly s3: S3Service,
        private readonly reauth: ReauthService,
        private readonly audit: AuditService,
    ) { }

    @Get('/')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ clubs: [{ ClubID, ShortName, LegalName, Slug, City, Status, HasLogo, Roles: "coach,treasurer", IsActive }], roles: [{ ClubRoleID, ClubID, Role, GroupIDs }], ActiveClubID, sports: [{ ClubID, SportID, Code, Kind, NameHr, NameEn, Name }], features: [{ ClubID, Feature, Task, Enabled, IsOn }], readOnly: [{ ClubID, Feature }] (task 84: nothing new is entered there now; reads and exports work) } -- the clubs where I have a CLUB ROLE. Clubs where I am only a parent come with the member records (task 08); their sports and offered features are here too (task 69).' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs => validationOK' });
        const ret = await this.clubs.mine(requestID, uid(res));
        res.json({
            clubs: pickSet(ret['data'], 'clubs'),
            roles: pickSet(ret['data'], 'roles'),
            ActiveClubID: pickRow(ret['data'], 'settings')?.['ActiveClubID'] ?? null,
            sports: pickSet(ret['data'], 'sports'),
            features: pickSet(ret['data'], 'features'),
            readOnly: pickSet(ret['data'], 'readOnly'),
        });
    }

    /**
     * THE SPORTS LIST (task 69, PLAN §4.17), for anybody signed in: Prijava kluba's "Koji sport?" and the sections'
     * picker. Declared before '/:ClubID', so 'sports' is never read as a club's id.
     */
    @Get('/sports')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ sports: [{ SportID, Code, NameHr, NameEn, Kind, MedicalMonths, SortOrder }], features: [{ key, kinds, task }] } -- the active sports in the list\'s order (Ostalo last), and what each kind switches on.' })
    async sports(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/sports => validationOK' });
        const ret = await this.clubs.sports(requestID);
        res.json({ sports: pickSet(ret['data'], 'sports'), features: CLUB_FEATURES });
    }

    /** The active club of "Klub" mode, kept on the server (UserSettings.ActiveClubID). 0 = none. */
    @Put('/active')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ActiveClubID }' })
    @ApiNotAcceptableResponse({ description: 'The club is closed (117003).' })
    async setActive(@RequestID() requestID: string, @Body() body: SetActiveClubDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/active => validationOK' });
        const ret = await this.clubs.setActive(requestID, uid(res), body.ClubID);
        const active = pickRow(ret['data'], 'settings')?.['ActiveClubID'] ?? null;
        this.notify.afterOwnChange(requestID, uid(res), active === null ? null : Number(active));
        res.json({ ActiveClubID: active });
    }

    // ---- roles by their own id (the club comes from the row) ---------------------------------------------------

    /** Which groups a coach's or a team manager's role covers: the president or the secretary. */
    @Put('/roles/:ClubRoleID/groups')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubRoleID, ClubID, Role, GroupIDs }' })
    @ApiNotAcceptableResponse({ description: 'Not a coach / team-manager role (117006), a group that is not of that club or none (117007), closed (117003), paused (117004).' })
    async roleGroups(@RequestID() requestID: string, @Param() param: ClubRoleIdParam, @Body() body: RoleGroupsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/roles/:id/groups => validationOK' });
        const ret = await this.clubs.roleGroupsSet(requestID, uid(res), param.ClubRoleID, body.GroupIDs);
        const row = pickRow(ret['data'], 'changed') ?? {};
        this.notify.afterOwnChange(requestID, Number(row['UserID'] ?? 0), Number(row['ClubID'] ?? 0));
        res.json({ ClubRoleID: row['ClubRoleID'], ClubID: row['ClubID'], Role: row['Role'], GroupIDs: row['GroupIDs'] });
    }

    /**
     * Take a club role away (or leave it). The last president cannot go. A PRESIDENT'S role needs the password step-up
     * (X-Reauth-Proof from POST /user/reauth): without it the answer is 46901 and nothing changes (presidentStepUp.ts).
     */
    @Delete('/roles/:ClubRoleID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiHeader({ name: 'X-Reauth-Proof', required: false, description: 'Needed when the role is a president\'s (46901 without it).' })
    @ApiOkResponse({ description: '{ ClubRoleID, ClubID, Role, StillInClub }' })
    @ApiNotAcceptableResponse({ description: 'The last president (117015), a president\'s role without the step-up (46901-46903), closed (117003), paused (117004).' })
    async roleRemove(@RequestID() requestID: string, @Param() param: ClubRoleIdParam, @Req() req: Request, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE clubs/roles/:id => validationOK' });
        const stepUp = await stepUpIfSent(this.reauth, this.audit, requestID, req, res, param.ClubRoleID);
        const ret = await this.clubs.roleRemove(requestID, uid(res), param.ClubRoleID, 0, stepUp);
        this.notify.afterRoleRemove(requestID, ret);
        const row = pickRow(ret['data'], 'removed') ?? {};
        res.json({ ClubRoleID: row['ClubRoleID'], ClubID: row['ClubID'], Role: row['Role'], StillInClub: row['StillInClub'] });
    }

    // ---- one club ----------------------------------------------------------------------------------------------

    @Get('/:ClubID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ club, my: { IsPresident, IsTreasurer, IsSecretary, IsCoach, IsTeamManager }, tax: { PlainCase, OffersBooks, FiscalNotice } | null (what the tax profile switches; the board), bankAccounts, seasons, sections, places, groups } -- the tax profile and the settings only for the board (null otherwise), the bank accounts only for the president and the treasurer, the groups a coach sees are their own.' })
    async get(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id => validationOK' });
        const ret = await this.clubs.get(requestID, uid(res), param.ClubID);
        const d = ret['data'];
        res.json({
            club: pickRow(d, 'club'), my: pickRow(d, 'my'), tax: pickRow(d, 'tax') ?? null, bankAccounts: pickSet(d, 'bankAccounts'),
            seasons: pickSet(d, 'seasons'), sections: pickSet(d, 'sections'), places: pickSet(d, 'places'), groups: pickSet(d, 'groups'),
            features: pickSet(d, 'features'),
        });
    }

    /**
     * Postavke kluba › Moduli (task 69, PLAN §4.17): THE PRESIDENT switches a feature the club's sports offer off, or on
     * again. Audited ('club.feature'), a refusal too.
     */
    @Put('/:ClubID/features/:Feature')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Feature, Task, Offered, Enabled, IsOn }' })
    @ApiNotAcceptableResponse({ description: 'Not the president (117002), closed (117003), paused (117004), no such feature (42206, 118035), not offered to the club (118036), 42207.' })
    async featureSet(@RequestID() requestID: string, @Param() param: FeatureParam, @Body() body: FeatureSetDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/features/:feature => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.feature', targetType: 'club', targetID: param.ClubID },
            async () => pickRow((await this.clubs.featureSet(requestID, actor, param.ClubID, param.Feature, body.Enabled))['data'], 'feature') ?? {},
            (r) => ({
                summary: `Club #${String(param.ClubID)}: ${param.Feature} ${body.Enabled === 1 ? 'on' : 'off'} (the president)`,
                details: { feature: param.Feature, from: Number(r['Before'] ?? 1), to: body.Enabled },
            }));
        this.notify.afterClubChange(requestID, param.ClubID, 'data');
        // Before is the audit's only (what the switch was): the answer is the feature's row as it is now.
        res.json(Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'Before')));
    }

    /**
     * The president changes the club's data, the tax profile and the settings. Only the fields sent change. Turning
     * "the secretary sees criminal-record certificates" on or off needs the step-up (task 21; PLAN §2.5): it changes who sees them.
     */
    @Put('/:ClubID')
    @Roles('user')
    @RequireReauth({ action: 'club.background-switch', targetType: 'club', targetParam: 'ClubID', when: (b) => b !== null && typeof b === 'object' && 'SecretarySeesBackground' in b })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID }' })
    @ApiNotAcceptableResponse({ description: 'Closed (117003), paused (117004), nothing to change (117020), a bad field (42010-42021, 42173), the step-up for SecretarySeesBackground (46901-46903).' })
    async update(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: UpdateClubDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id => validationOK' });
        const ret = await this.clubs.update(requestID, uid(res), param.ClubID, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'data');
        res.json(pickRow(ret['data'], 'club'));
    }

    /** The club's plan, for the president and the treasurer (117002): on paper, and what it may use now (the one gate). The rest: GET /:ClubID/subscription (task 84). */
    @Get('/:ClubID/plan')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PlanID, PlanKey, PlanName, EffectivePlanID, EffectivePlanKey, IsBeta, MaxMembers, EffectiveCourts }' })
    async plan(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/plan => validationOK' });
        const ret = await this.clubs.plan(requestID, uid(res), param.ClubID);
        res.json(pickRow(ret['data'], 'plan'));
    }

    // ---- onboarding (task 07): the checklist, "go active", sports, places, the safeguarding contact --------------

    /** The onboarding checklist (PLAN §3.1): the board. Each line is green from the club's data. */
    @Get('/:ClubID/checklist')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ lines: [{ Ord, Key, Required (the ●), Task (0 = built; else "comes with task N"), Done, State: done | todo | later, Missing: "address,bankAccount" }], Status, Blocking, CanGoActive, MayGoActive }' })
    async checklist(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/checklist => validationOK' });
        const d = (await this.clubs.checklist(requestID, uid(res), param.ClubID, 0))['data'];
        res.json({ lines: pickSet(d, 'checklist'), ...(pickRow(d, 'summary') ?? {}) });
    }

    /**
     * "Go active" (PLAN §3.1 step 11): the president, from setup, only when every ● line that can be checked is green.
     * From then on the club sends to parents. Audited ('club.go-active'), a refusal too.
     */
    @Post('/:ClubID/go-active')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, Status: active, OldStatus: setup }' })
    @ApiNotAcceptableResponse({ description: 'The checklist is not green (117025), the club is not in setup (117026), closed (117003), paused (117004).' })
    async goActive(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/go-active => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'club.go-active', targetType: 'club', targetID: param.ClubID },
            async () => pickRow((await this.clubs.goActive(requestID, actor, param.ClubID))['data'], 'club') ?? {},
            () => ({ summary: `Club #${String(param.ClubID)}: setup -> active (the president)`, details: { from: 'setup', to: 'active' } }));
        this.notify.afterClubChange(requestID, param.ClubID, 'status');
        res.json(out);
    }

    /** A sport of the club with its medical interval (12 or 24 months, or shorter): the president or the secretary. */
    @Post('/:ClubID/sections')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SectionID }' })
    @ApiNotAcceptableResponse({ description: 'No name or months outside 1-24 (42045, 42046, 117006), that sport is there (117028), closed (117003), paused (117004).' })
    async sectionAdd(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: SectionDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/sections => validationOK' });
        const ret = await this.clubs.sectionSave(requestID, uid(res), param.ClubID, 0, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'data');
        res.json(pickRow(ret['data'], 'section'));
    }

    @Put('/:ClubID/sections/:SectionID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SectionID }' })
    @ApiNotAcceptableResponse({ description: 'No such section of this club (117019), 42045, 42046, 117028.' })
    async sectionUpdate(@RequestID() requestID: string, @Param() param: SectionParam, @Body() body: SectionDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/sections/:id => validationOK' });
        const ret = await this.clubs.sectionSave(requestID, uid(res), param.ClubID, param.SectionID, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'data');
        res.json(pickRow(ret['data'], 'section'));
    }

    /** A place of the club (a field, a hall): the president or the secretary. */
    @Post('/:ClubID/places')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PlaceID }' })
    @ApiNotAcceptableResponse({ description: 'No name or an unknown kind (42047), that name is there (117028), closed (117003), paused (117004).' })
    async placeAdd(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: PlaceDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/places => validationOK' });
        const ret = await this.clubs.placeSave(requestID, uid(res), param.ClubID, 0, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'data');
        res.json(pickRow(ret['data'], 'place'));
    }

    @Put('/:ClubID/places/:PlaceID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PlaceID }' })
    @ApiNotAcceptableResponse({ description: 'No such place of this club (117019), 42047, 117028.' })
    async placeUpdate(@RequestID() requestID: string, @Param() param: PlaceParam, @Body() body: PlaceDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/places/:id => validationOK' });
        const ret = await this.clubs.placeSave(requestID, uid(res), param.ClubID, param.PlaceID, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'data');
        res.json(pickRow(ret['data'], 'place'));
    }

    /**
     * The safeguarding contact: the president names somebody with a role in the club (UserID 0 = nobody). NAMING SOMEBODY
     * NEEDS THE PASSWORD STEP-UP (task 32): the contact reads the chat's reports, the kept copies and the concerns.
     */
    @Put('/:ClubID/safeguarding')
    @Roles('user')
    @RequireReauth({ action: 'club.safeguarding', targetType: 'club', targetParam: 'ClubID', when: namesSafeguardingContact })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, SafeguardingUserID, SafeguardingName }' })
    @ApiNotAcceptableResponse({ description: 'That person has no role in the club (117027), closed (117003), paused (117004), naming somebody without the step-up (46901-46903).' })
    async safeguarding(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: SafeguardingDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/safeguarding => validationOK' });
        const ret = await this.clubs.safeguardingSet(requestID, uid(res), param.ClubID, body.UserID);
        this.notify.afterClubChange(requestID, param.ClubID, 'data');
        res.json(pickRow(ret['data'], 'club'));
    }

    // ---- the club's people -------------------------------------------------------------------------------------

    @Get('/:ClubID/roles')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ roles: [{ ClubRoleID, UserID, Name, Surname, Email, Role, GroupIDs, FromDate }], invites: [{ InviteID, Email, Name, Role, GroupIDs, ExpiresAt, InviterName }] } -- the board only.' })
    async roles(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/roles => validationOK' });
        const ret = await this.clubs.roles(requestID, uid(res), param.ClubID);
        res.json({ roles: pickSet(ret['data'], 'roles'), invites: pickSet(ret['data'], 'invites') });
    }

    /**
     * Give a role by e-mail: an account with that verified e-mail gets it at once (alert + mail); a new e-mail gets
     * <web>/invite/<token> (14 days) and the role attaches only when the address is verified. The president gives any
     * role; the secretary a coach's or a team manager's, per group. GIVING THE PRESIDENT'S, THE TREASURER'S OR THE
     * SECRETARY'S ROLE needs the password step-up (`Password` in the body, or X-Reauth-Proof; task 32): they open the
     * club, its money, or its sensitive data (presidentStepUp.ts, STEP_UP_ROLES).
     */
    @Post('/:ClubID/roles/invite')
    @Roles('user')
    @RequireReauth({ action: ROLE_GRANT_ACTION, targetType: 'club', targetParam: 'ClubID', when: givesStepUpRole })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Result: added | invited, AlreadyHad, ClubID, Role, GroupIDs, UserID, InviteID, ExpiresAt } -- never the link.' })
    @ApiNotAcceptableResponse({ description: 'Unknown role (117006), a coach / team manager without a group of this club (117007 / 42009), the club may not send (117009), closed (117003), paused (117004), a president / treasurer / secretary without the step-up (46901-46903).' })
    async roleInvite(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: RoleInviteDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/roles/invite => validationOK' });
        if (needsGroups(body.Role) && (body.GroupIDs ?? []).length === 0) throw new HttpException('42009', HttpStatus.NOT_ACCEPTABLE);
        const { token, hash } = newInviteToken();
        const ret = await this.clubs.roleInvite(requestID, uid(res), param.ClubID, body.Email, body.Name ?? '', body.Role,
            needsGroups(body.Role) ? body.GroupIDs ?? [] : [], hash, INVITE_EXPIRES_DAYS, 0);
        const out = await this.notify.afterInvite(requestID, ret, token);
        this.notify.afterClubChange(requestID, param.ClubID, 'roles');
        res.json(out);
    }

    // ---- bank accounts (the president, behind the password step-up) --------------------------------------------

    @Post('/:ClubID/bank-accounts')
    @Roles('user')
    @RequireReauth({ action: 'club.bank-account', targetType: 'club', targetParam: 'ClubID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BankAccountID } -- send `Password` in the body (or X-Reauth-Proof): the step-up.' })
    @ApiNotAcceptableResponse({ description: 'Not a valid HR IBAN (42022), already one of the club\'s (117018), the step-up (46901-46903), closed (117003), paused (117004).' })
    async bankAccountAdd(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: BankAccountDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/bank-accounts => validationOK' });
        const ret = await this.clubs.bankAccountSave(requestID, uid(res), param.ClubID, 0, body);
        res.json(pickRow(ret['data'], 'bankAccount'));
    }

    @Put('/:ClubID/bank-accounts/:BankAccountID')
    @Roles('user')
    @RequireReauth({ action: 'club.bank-account', targetType: 'club', targetParam: 'ClubID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BankAccountID }' })
    @ApiNotAcceptableResponse({ description: 'No such account of this club (117019), not a valid HR IBAN (42022), already one of the club\'s (117018), the step-up (46901-46903).' })
    async bankAccountUpdate(@RequestID() requestID: string, @Param() param: BankAccountParam, @Body() body: BankAccountDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/bank-accounts/:id => validationOK' });
        const ret = await this.clubs.bankAccountSave(requestID, uid(res), param.ClubID, param.BankAccountID, body);
        res.json(pickRow(ret['data'], 'bankAccount'));
    }

    // ---- the logo (private: only through the API) --------------------------------------------------------------

    @Post('/:ClubID/logo')
    @Roles('user')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: CLUB_IMAGE_MAX_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, HasLogo: 1 }' })
    @ApiNotAcceptableResponse({ description: 'Not a JPEG, PNG or WebP of at most 5 MB (42026), not stored (117016).' })
    async logoSet(@RequestID() requestID: string, @Param() param: ClubIdParam, @UploadedFile() file: Upload, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/logo => validationOK' });
        const sniffed = file && file.size > 0 && file.size <= CLUB_IMAGE_MAX_BYTES ? sniffFileType(file.buffer) : null;
        if (!file || !sniffed || !(CLUB_IMAGE_MIMES as readonly string[]).includes(sniffed.mime)) throw new HttpException('42026', HttpStatus.NOT_ACCEPTABLE);
        if (!this.s3.isEnabled()) throw new HttpException('117016', HttpStatus.NOT_ACCEPTABLE);
        const key = `clubs/${String(param.ClubID)}/logo-${randomUUID()}.${sniffed.ext}`;
        if (!(await this.s3.putPrivate(key, file.buffer, sniffed.mime, requestID))) throw new HttpException('117016', HttpStatus.NOT_ACCEPTABLE);
        let old: string | null;
        try {
            // The proc decides who may (the president) AFTER the file is stored: a refusal takes the file away again.
            const ret = await this.clubs.logoSet(requestID, uid(res), param.ClubID, key);
            old = cellText(pickRow(ret['data'], 'logo')?.['OldKey']) || null;
        } catch (err) {
            await this.s3.deleteByKey(key, requestID);
            throw err;
        }
        await this.s3.deleteByKey(old, requestID);
        this.notify.afterClubChange(requestID, param.ClubID, 'logo');
        res.json({ ClubID: param.ClubID, HasLogo: 1 });
    }

    @Get('/:ClubID/logo')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The image.' })
    @ApiNotAcceptableResponse({ description: 'No logo (117017).' })
    async logoGet(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/logo => validationOK' });
        const ret = await this.clubs.logoGet(requestID, uid(res), param.ClubID);
        const key = cellText(pickRow(ret['data'], 'logo')?.['S3Key']);
        const stream = key ? await this.s3.getStream(key, requestID) : null;
        if (!stream) throw new HttpException('117017', HttpStatus.NOT_ACCEPTABLE);
        const ext = key.split('.').pop() ?? '';
        res.setHeader('Content-Type', ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg');
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        stream.pipe(res);
    }
}
