import { Response } from 'express';
import { Body, Controller, Delete, Get, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { ChatJobsWorker } from '../chat/chatJobs.worker';
import { ClubIdParam } from '../clubs/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { BackgroundService } from './background.service';
import {
    BackgroundCheckDto, BackgroundCheckIdParam, BackgroundClubCheckParam, BackgroundOptionsQuery, BackgroundPersonAddDto, BackgroundPersonParam,
    BanIdParam, BanLiftDto, BanStepDto, BgPersonIdParam, ChildWorkBanDto,
} from './dto';

type Decoded = { userID?: unknown; jti?: unknown };
const uid = (res: Response): number => Number((res.locals as { decoded?: Decoded }).decoded?.userID ?? 0);
/** The session's id (the token's jti): the sensitive-data log finds the app (UserSessions.AppName) by it. */
const jtiOf = (res: Response): string => cellText((res.locals as { decoded?: Decoded }).decoded?.jti).slice(0, 36);
type Row = Record<string, unknown>;
/** One person's page, in one shape for the read and after every write. */
const personOf = (d: unknown): Row => ({
    person: pickRow(d, 'person') ?? null, status: pickRow(d, 'status') ?? null, checks: pickSet(d, 'checks'), bans: pickSet(d, 'bans'), my: pickRow(d, 'my') ?? {},
});
const CHECK_REAUTH = { action: 'background.check', targetType: 'club', targetParam: 'ClubID' } as const;

/**
 * CRIMINAL-RECORD CERTIFICATES (posebna uvjerenja; PLAN §4.13, §5.8, §2.5; task 21): who needs a check (the coaches and team
 * managers of the groups with minors, and whoever the president adds), the checks -- ONLY DATES AND "CLEAR: YES" --, the
 * child-work bans with their three dated steps, a person's own record and who looked at it.
 *
 * NO AUTHORISATION IN HERE, AND NO LOGGING IN HERE: every proc takes the token's user and the session's jti, decides
 * (BackgroundAccess: the president; the secretary only with the club's switch; 117891 "not found" to anybody else; the bans
 * the president's alone, 117892) and WRITES THE SENSITIVE-DATA LOG ITSELF in the same call. EVERY WRITE OF A CHECK OR A BAN
 * NEEDS THE STEP-UP (@RequireReauth: the password again, or X-Reauth-Proof) and is AUDITED (background.check | ban | ban-step
 * | ban-lift | person: ids only, never a date or a kind in the summary). A ban takes the person out of every group with
 * minors and their conversations IN THE SAME CALL; the club's screens re-read (`club:changed` 'structure') and the chat's
 * rosters are told at once. Nothing here is ever sent to a parent.
 */
@ApiTags('background')
@ApiForbiddenResponse({ description: 'No role in that club (117001), "not found" -- your role does not see criminal-record data (117891: everybody but the president, and the secretary without the club\'s switch), only the president records a ban or adds a person (117892), not a person of the club (117893), no such check / ban of a club of yours (117894).' })
@Controller()
export class BackgroundController {
    private readonly logger = new Logger(BackgroundController.name);

    constructor(
        private readonly svc: BackgroundService,
        private readonly audit: AuditService,
        private readonly notify: ClubsNotifyService,
        private readonly chatJobs: ChatJobsWorker,
    ) { }

    // ================================================================================================================
    // READS (each one a row in the sensitive-data log, written by the proc)
    // ================================================================================================================

    @Get('/clubs/:ClubID/background')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { Role, IsPresident, CanWrite, CanBan, Months, SecretarySees }, counts { Total, Valid, Due, Expired, Pending, Missing, Banned, StepsOpen }, people [{ UserID, Name, Surname, Roles, Why: coach | team_manager | added | former, Groups, AddedKind, BgPersonID, Status: valid | due | expired | pending | missing, Icon, IssuedOn, NextCheckOn, DaysLeft, ConsentOn, RequestedOn, BanID, BanKind }], bans [...] } -- LOGGED (list).' })
    @ApiNotAcceptableResponse({ description: 'Not in the club\'s plan (117401).' })
    async list(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/background => validationOK' });
        const d = (await this.svc.list(requestID, uid(res), p.ClubID, jtiOf(res)))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, counts: pickRow(d, 'counts') ?? {}, people: pickSet(d, 'people'), bans: pickSet(d, 'bans') });
    }

    /** Whom the president may add: the club's accounts (names and how each is tied to the club; never a contact). */
    @Get('/clubs/:ClubID/background/options')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ people [{ UserID, Name, Surname, Roles, Guardian, Helper, Member, OnList }] }' })
    async options(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: BackgroundOptionsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/background/options => validationOK' });
        res.json({ people: pickSet((await this.svc.options(requestID, uid(res), p.ClubID, (q.Search ?? '').trim()))['data'], 'people') });
    }

    @Get('/clubs/:ClubID/background/people/:SubjectUserID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ person, status, checks [{ BackgroundCheckID, ConsentOn, RequestedOn, IssuedOn, Clear, NextCheckOn, IntervalMonths, EnteredRole, EnteredByName, EnteredAt, ChangedAt, ChangedByName }], bans [{ BanID, Kind, FromDate, RemovedOn, RemovedGroups, ConvictionOn, RemovedBy, ContractBy, ContractStep, ContractDoneOn, OfficeBy, OfficeStep, OfficeDoneOn, LiftedAt, LiftReason, Active, ... }], my } -- LOGGED (view).' })
    async person(@RequestID() requestID: string, @Param() p: BackgroundPersonParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/background/people/:user => validationOK' });
        res.json(personOf((await this.svc.person(requestID, uid(res), p.ClubID, p.SubjectUserID, jtiOf(res)))['data']));
    }

    /** My own record in every club (dates, "clear", a ban's steps) and WHO LOOKED at it. Not logged (own). */
    @Get('/background/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ checks [...], bans [...], lists [{ BgPersonID, ClubID, ClubName, Kind, AddedAt }], looks [{ LogID, ClubID, ClubName, At, ByName, ByRole, Action, Context, App }] }' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET background/mine => validationOK' });
        const d = (await this.svc.mine(requestID, uid(res)))['data'];
        res.json({ checks: pickSet(d, 'checks'), bans: pickSet(d, 'bans'), lists: pickSet(d, 'lists'), looks: pickSet(d, 'looks') });
    }

    // ================================================================================================================
    // THE PRESIDENT'S LIST (who else needs a check: a volunteer, a driver) -- no criminal-record data, audited
    // ================================================================================================================

    @Post('/clubs/:ClubID/background/people')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ added { BgPersonID, UserID, Kind } }' })
    @ApiNotAcceptableResponse({ description: 'Already on the list (117910), the kind (42169), closed (117003), paused (117004).' })
    async personAdd(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: BackgroundPersonAddDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/background/people => validationOK' });
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'background.person', targetType: 'club', targetID: p.ClubID },
            () => this.svc.personAdd(requestID, uid(res), p.ClubID, b.UserID, b.Kind),
            () => ({ summary: `User #${String(b.UserID)} added to club #${String(p.ClubID)}'s list of people who need a criminal-record check`, details: { clubID: p.ClubID, userID: b.UserID } }));
        res.json({ added: pickRow(ret['data'], 'added') ?? {} });
    }

    @Delete('/background/people/:BgPersonID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ended { BgPersonID, UserID, ClubID } }' })
    async personEnd(@RequestID() requestID: string, @Param() p: BgPersonIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE background/people/:id => validationOK' });
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'background.person', targetType: 'background-person', targetID: p.BgPersonID },
            () => this.svc.personEnd(requestID, uid(res), p.BgPersonID),
            () => ({ summary: `Taken off the list of people who need a criminal-record check (#${String(p.BgPersonID)})`, details: { bgPersonID: p.BgPersonID } }));
        res.json({ ended: pickRow(ret['data'], 'ended') ?? {} });
    }

    // ================================================================================================================
    // A CHECK: the president, the secretary by the switch -- THE STEP-UP, AUDITED, LOGGED by the proc
    // ================================================================================================================

    @Post('/clubs/:ClubID/background/checks')
    @Roles('user')
    @RequireReauth(CHECK_REAUTH)
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result { BackgroundCheckID, Created, UserID }, person, status, checks, bans, my } -- send `Password` (or X-Reauth-Proof): the step-up.' })
    @ApiNotAcceptableResponse({ description: 'The step-up (46901-46903), the DTO (42165-42170), a day (117896), the request without the person\'s consent (117899), issued but not "clear" (117897: record a ban instead), the next check later than the interval (117898), closed (117003), paused (117004).' })
    async checkAdd(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: BackgroundCheckDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/background/checks => validationOK' });
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'background.check', targetType: 'club', targetID: p.ClubID },
            () => this.svc.checkSave(requestID, uid(res), p.ClubID, 0, Number(b.UserID ?? 0), b, jtiOf(res)),
            (r) => ({ summary: `Criminal-record check #${String(pickRow(r['data'], 'result')?.['BackgroundCheckID'] ?? '')} recorded in club #${String(p.ClubID)} for user #${String(b.UserID ?? '')}`,
                details: { clubID: p.ClubID, userID: b.UserID ?? null, checkID: pickRow(r['data'], 'result')?.['BackgroundCheckID'] ?? null } }));
        res.json({ result: pickRow(ret['data'], 'result') ?? {}, ...personOf(ret['data']) });
    }

    @Put('/clubs/:ClubID/background/checks/:CheckID')
    @Roles('user')
    @RequireReauth(CHECK_REAUTH)
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result, person, status, checks, bans, my }' })
    @ApiNotAcceptableResponse({ description: 'As POST.' })
    async checkChange(@RequestID() requestID: string, @Param() p: BackgroundClubCheckParam, @Body() b: BackgroundCheckDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/background/checks/:check => validationOK' });
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'background.check', targetType: 'club', targetID: p.ClubID },
            () => this.svc.checkSave(requestID, uid(res), p.ClubID, p.CheckID, 0, b, jtiOf(res)),
            () => ({ summary: `Criminal-record check #${String(p.CheckID)} changed in club #${String(p.ClubID)}`, details: { clubID: p.ClubID, checkID: p.CheckID } }));
        res.json({ result: pickRow(ret['data'], 'result') ?? {}, ...personOf(ret['data']) });
    }

    @Delete('/background/checks/:CheckID')
    @Roles('user')
    @RequireReauth({ action: 'background.check', targetType: 'background-check', targetParam: 'CheckID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result { BackgroundCheckID, Deleted }, person, status, checks, bans, my }' })
    async checkDelete(@RequestID() requestID: string, @Param() p: BackgroundCheckIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE background/checks/:id => validationOK' });
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'background.check', targetType: 'background-check', targetID: p.CheckID },
            () => this.svc.checkDelete(requestID, uid(res), p.CheckID, jtiOf(res)),
            () => ({ summary: `Criminal-record check #${String(p.CheckID)} deleted (a mistake)`, details: { checkID: p.CheckID } }));
        res.json({ result: pickRow(ret['data'], 'result') ?? {}, ...personOf(ret['data']) });
    }

    // ================================================================================================================
    // A CHILD-WORK BAN: THE PRESIDENT ONLY -- THE STEP-UP, AUDITED, LOGGED by the proc
    // ================================================================================================================

    /** "Ne smije raditi s djecom od <date>": IN THE SAME CALL out of every group with minors and its conversations. */
    @Post('/clubs/:ClubID/background/bans')
    @Roles('user')
    @RequireReauth({ action: 'background.ban', targetType: 'club', targetParam: 'ClubID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ban { BanID, Created, Kind, FromDate, RemovedOn, ConvictionOn, RemovedBy, ContractBy, ContractStep, OfficeBy, OfficeStep }, removed [{ GroupID, Name }], person, status, checks, bans, my }' })
    @ApiNotAcceptableResponse({ description: 'The step-up (46901-46903), the DTO (42165-42168), an open ban already (117900), a day (117901), closed (117003), paused (117004).' })
    async banCreate(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: ChildWorkBanDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/background/bans => validationOK' });
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'background.ban', targetType: 'club', targetID: p.ClubID },
            () => this.svc.banCreate(requestID, uid(res), p.ClubID, b.UserID, b.Kind, b.FromDate ?? null, b.ConvictionOn ?? null, jtiOf(res)),
            (r) => ({ summary: `Child-work ban #${String(pickRow(r['data'], 'ban')?.['BanID'] ?? '')} in club #${String(p.ClubID)} for user #${String(b.UserID)}: out of ${String(pickSet(r['data'], 'removed').length)} group(s) with minors`,
                details: { clubID: p.ClubID, userID: b.UserID, banID: pickRow(r['data'], 'ban')?.['BanID'] ?? null, groups: pickSet(r['data'], 'removed').length } }));
        this.notify.afterClubChange(requestID, p.ClubID, 'structure');
        this.chatJobs.kick();
        res.json({ ban: pickRow(ret['data'], 'ban') ?? {}, removed: pickSet(ret['data'], 'removed'), ...personOf(ret['data']) });
    }

    /** A conviction's step: the contract ended / the office left -- done (on a day), n/a, or open again. */
    @Put('/background/bans/:BanID/step')
    @Roles('user')
    @RequireReauth({ action: 'background.ban-step', targetType: 'ban', targetParam: 'BanID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result { BanID }, person, status, checks, bans, my }' })
    @ApiNotAcceptableResponse({ description: 'Lifted (117902), not a conviction\'s step (117903), the day (117901).' })
    async banStep(@RequestID() requestID: string, @Param() p: BanIdParam, @Body() b: BanStepDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT background/bans/:id/step => validationOK' });
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'background.ban-step', targetType: 'ban', targetID: p.BanID },
            () => this.svc.banStep(requestID, uid(res), p.BanID, b.Step, b.State, b.DoneOn ?? null, jtiOf(res)),
            () => ({ summary: `Child-work ban #${String(p.BanID)}: a step marked`, details: { banID: p.BanID, step: b.Step, state: b.State } }));
        res.json({ result: pickRow(ret['data'], 'result') ?? {}, ...personOf(ret['data']) });
    }

    /** A ban lifted (a reason from the list, never a text): the conversations follow the roles again; groups by hand. */
    @Post('/background/bans/:BanID/lift')
    @Roles('user')
    @RequireReauth({ action: 'background.ban-lift', targetType: 'ban', targetParam: 'BanID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result { BanID, LiftedAt }, person, status, checks, bans, my }' })
    @ApiNotAcceptableResponse({ description: 'Lifted already (117902), the reason (42168).' })
    async banLift(@RequestID() requestID: string, @Param() p: BanIdParam, @Body() b: BanLiftDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST background/bans/:id/lift => validationOK' });
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'background.ban-lift', targetType: 'ban', targetID: p.BanID },
            () => this.svc.banLift(requestID, uid(res), p.BanID, b.Reason, jtiOf(res)),
            () => ({ summary: `Child-work ban #${String(p.BanID)} lifted (${b.Reason})`, details: { banID: p.BanID, reason: b.Reason } }));
        const clubID = Number(pickRow(ret['data'], 'result')?.['ClubID'] ?? 0);
        this.notify.afterClubChange(requestID, clubID, 'structure');
        this.chatJobs.kick();
        res.json({ result: pickRow(ret['data'], 'result') ?? {}, ...personOf(ret['data']) });
    }
}
