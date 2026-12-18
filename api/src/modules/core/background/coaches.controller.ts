import { Response } from 'express';
import { Body, Controller, Get, Logger, Param, Post, Put, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { ClubIdParam } from '../clubs/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { BackgroundService } from './background.service';
import { changesOf } from './backgroundRules';
import { CoachGroupParam, CoachProfileDto, CoachProposalDecideDto, CoachUserParam, ProposalIdParam } from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
/** A JSON column arrives parsed or as text, by the driver's mood. */
const json = (v: unknown): unknown => {
    if (typeof v !== 'string') return v ?? null;
    try { return JSON.parse(v) as unknown; } catch { return null; }
};
type Row = Record<string, unknown>;
const proposals = (d: unknown): Row[] => pickSet(d, 'proposals').map((p) => ({ ...p, Changes: json(p['Changes']) ?? {} }));
/** One coach's page, in one shape for the read and after every write. */
const profileOf = (d: unknown): Row => ({
    coach: pickRow(d, 'coach') ?? null, profile: pickRow(d, 'profile') ?? null, groups: pickSet(d, 'groups'), warnings: pickSet(d, 'warnings'),
    proposals: proposals(d), my: pickRow(d, 'my') ?? {},
});
/**
 * THE COACH REGISTER (registar trenera; PLAN §4.12; task 21): Uprava › Treneri for the president and the secretary -- every
 * coach's and team manager's profile (the level, the Registar stručnih kadrova, the licence, the training hours, the
 * contract, the date of birth), the current groups with minors, THE FOUR WARNINGS (CoachWarningsFill: they never block), the
 * coaches' proposals; a coach's OWN profile in the app, and a proposal of changes to it; the warnings on a group's page.
 * NO AUTHORISATION IN HERE: every proc takes the token's user (ClubAccessGet). A coach profile holds no criminal-record data
 * (that is BackgroundController's) -- only the fourth warning's yes / no "a current check is on file". Writes are audited
 * (coach.profile, coach.proposal: ids and the keys, never a value).
 */
@ApiTags('coaches')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not a coach of the club or not yours (117904), only a coach proposes for themself (117906), no such proposal (117907), only the president and the secretary keep the register (117909), no such group (117881).' })
@Controller()
export class CoachesController {
    private readonly logger = new Logger(CoachesController.name);

    constructor(
        private readonly svc: BackgroundService,
        private readonly audit: AuditService,
        private readonly notify: ClubsNotifyService,
    ) { }

    @Get('/clubs/:ClubID/coaches')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { CanWrite, Role }, coaches [{ UserID, Name, Surname, Roles, Groups, Level, InRegister, RegisterNumber, Pedagogical, MentorName, MentorLevel, LicenceNumber, LicenceValidUntil, TrainingHours, TrainingFrom, HasContract, ContractFrom, BirthDate, Warnings, OpenProposalID }], groups [{ GroupID, Name, Minors, Under16, Coaches }], warnings [{ Kind: noCheck | level1Alone | notInRegister | licence, UserID, Name, Surname, GroupID, GroupName, DaysLeft, Unknown }], proposals [{ ProposalID, UserID, Name, Surname, Changes, CreatedAt }], counts { Coaches, Warnings, Proposals } }' })
    @ApiNotAcceptableResponse({ description: 'Not in the club\'s plan (117401).' })
    async list(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/coaches => validationOK' });
        const d = (await this.svc.coaches(requestID, uid(res), p.ClubID))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, coaches: pickSet(d, 'coaches'), groups: pickSet(d, 'groups'), warnings: pickSet(d, 'warnings'),
            proposals: proposals(d), counts: pickRow(d, 'counts') ?? {} });
    }

    /** My own coach profile in this club (a coach or team manager): what the club entered, my warnings, my proposals. */
    @Get('/clubs/:ClubID/coach-profile')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ coach, profile, groups, warnings, proposals, my { Self, IsBoard, CanWrite, CanPropose } }' })
    async mine(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/coach-profile => validationOK' });
        res.json(profileOf((await this.svc.coach(requestID, uid(res), p.ClubID, 0))['data']));
    }

    /** A coach proposes a change to their own profile: the board decides. */
    @Post('/clubs/:ClubID/coach-profile/proposals')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ proposal { ProposalID, ClubID, Status } } -- the president and the secretaries get the alert coach_proposal.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42165-42170), a value out of range (117905), a mentor below level 3 (117911), a date of birth (117912), closed (117003), paused (117004).' })
    async propose(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: CoachProfileDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/coach-profile/proposals => validationOK' });
        const ret = await this.svc.proposalCreate(requestID, uid(res), p.ClubID, changesOf(b));
        this.notify.fanOut(requestID, ret);
        res.json({ proposal: pickRow(ret['data'], 'proposal') ?? {} });
    }

    @Get('/clubs/:ClubID/coaches/:CoachUserID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ coach, profile, groups, warnings, proposals, my } -- the board any coach of the club, a coach themself.' })
    async one(@RequestID() requestID: string, @Param() p: CoachUserParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/coaches/:user => validationOK' });
        res.json(profileOf((await this.svc.coach(requestID, uid(res), p.ClubID, p.CoachUserID))['data']));
    }

    /** The president or the secretary writes a coach's profile: only the keys sent change (null empties one). AUDITED. */
    @Put('/clubs/:ClubID/coaches/:CoachUserID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ coach, profile, groups, warnings, proposals, my }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42165-42170), a value out of range (117905), a mentor below level 3 (117911), a date of birth (117912), closed (117003), paused (117004), the plan (117401).' })
    async save(@RequestID() requestID: string, @Param() p: CoachUserParam, @Body() b: CoachProfileDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/coaches/:user => validationOK' });
        const changes = changesOf(b);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'coach.profile', targetType: 'club', targetID: p.ClubID },
            () => this.svc.coachSave(requestID, uid(res), p.ClubID, p.CoachUserID, changes),
            () => ({ summary: `Coach profile of user #${String(p.CoachUserID)} in club #${String(p.ClubID)} saved: ${Object.keys(changes).join(', ') || 'nothing'}`,
                details: { clubID: p.ClubID, coachUserID: p.CoachUserID, keys: Object.keys(changes) } }));
        res.json(profileOf(ret['data']));
    }

    /** The board accepts (the fields are written) or refuses a coach's proposal. AUDITED. */
    @Post('/coach-proposals/:ProposalID/decide')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result { ProposalID, Status, ClubID, CoachUserID }, coach, profile, groups, warnings, proposals, my } -- the coach gets the alert coach_proposal_decided.' })
    @ApiNotAcceptableResponse({ description: 'Already decided (117908), a value out of range (117905 / 117911 / 117912), closed (117003), paused (117004).' })
    async decide(@RequestID() requestID: string, @Param() p: ProposalIdParam, @Body() b: CoachProposalDecideDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST coach-proposals/:id/decide => validationOK' });
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'coach.proposal', targetType: 'coach-proposal', targetID: p.ProposalID },
            () => this.svc.proposalDecide(requestID, uid(res), p.ProposalID, Number(b.Accept) === 1, (b.Reason ?? '').trim()),
            (r) => ({ summary: `Coach proposal #${String(p.ProposalID)} ${Number(b.Accept) === 1 ? 'accepted' : 'refused'}`,
                details: { proposalID: p.ProposalID, accept: Number(b.Accept), clubID: pickRow(r['data'], 'result')?.['ClubID'] ?? null } }));
        this.notify.fanOut(requestID, ret);
        res.json({ result: pickRow(ret['data'], 'result') ?? {}, ...profileOf(ret['data']) });
    }

    /** The coach register's warnings of one group, for the board (a group's page in the app); anybody else CanSee 0. */
    @Get('/coaches/groups/:GroupID/warnings')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { CanSee }, warnings [{ Kind, UserID, Name, Surname, DaysLeft, Unknown }] }' })
    async groupWarnings(@RequestID() requestID: string, @Param() p: CoachGroupParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET coaches/groups/:id/warnings => validationOK' });
        const d = (await this.svc.groupWarnings(requestID, uid(res), p.GroupID))['data'];
        res.json({ my: pickRow(d, 'my') ?? { CanSee: 0 }, warnings: pickSet(d, 'warnings') });
    }
}
