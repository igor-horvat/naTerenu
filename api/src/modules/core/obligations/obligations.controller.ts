import { Response } from 'express';
import { Body, Controller, Get, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { AuditService } from '../audit/audit.service';
import { ObligationClubParam, ObligationDecideDto, ObligationIdParam, ObligationsListQuery } from './dto';
import { ObligationsService } from './obligations.service';

type Decoded = { userID?: unknown; jti?: unknown };
const uid = (res: Response): number => Number((res.locals as { decoded?: Decoded }).decoded?.userID ?? 0);
/** The session's id (the token's jti): the sensitive-data log finds the app (UserSessions.AppName) by it. */
const jtiOf = (res: Response): string => cellText((res.locals as { decoded?: Decoded }).decoded?.jti).slice(0, 36);

/**
 * OBVEZE -- THE CLUB'S OBLIGATIONS (PLAN §4.16, §2.2, §2.5; task 25): what the law still wants from the club, from its data and from
 * the calendar of the law, for the board (each kind to its roles: ObligationKinds.Roles), in the console's Uprava › Obveze and the
 * app's "Klub" ☰ › Obveze. Raised by the daily step `obligations` (obligations.step.ts) and by "Osvježite"; each marked done or
 * dismissed (a sensitive one with a reason from the list and no note).
 *
 * NO AUTHORISATION IN HERE AND NO LOGGING IN HERE: every proc takes the token's user and decides; THE LIST WRITES THE
 * SENSITIVE-DATA LOG ITSELF when it returns a member's certificate or a person's check (SensitiveAccessLogAdd, context
 * 'obligations'). A decision is audited (obligation.decide: the ids and the status, never a note). A screen re-reads the list
 * ONLY when somebody opens it or presses "Osvježite" (each read of such a line is a logged look): no socket event asks for it.
 */
@ApiTags('obligations')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not the board (117991), no such obligation for your role (117992).' })
@Controller()
export class ObligationsController {
    private readonly logger = new Logger(ObligationsController.name);

    constructor(
        private readonly svc: ObligationsService,
        private readonly audit: AuditService,
        private readonly realtime: RealtimeGateway,
    ) { }

    private clubChanged(requestID: string, clubID: number): void {
        if (!clubID) return;
        try {
            this.realtime.emitToClub(clubID, 'club:changed', { ClubID: clubID, What: 'obligations' });
        } catch (err) {
            this.logger.warn({ requestID, message: '|realtime emit failed', err });
        }
    }

    @Get('/clubs/:ClubID/obligations')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { ClubID, ClubName, ClubStatus, Today, IsPresident, IsTreasurer, IsSecretary }, kinds [{ Code, Source, Sensitive, Regulation, RegulationUrl, Confirmed, Note, SortOrder, Open, Overdue }], obligations [{ ObligationID, Kind, Source, Sensitive, MemberID, UserID, PersonID, SubjectName, Detail, DueDate, Status, FirstSeenOn, ResolvedOn, Reason, Note, DecidedByName, DecidedAt, Overdue }], counts { Open, Overdue, DueSoon, Done, Dismissed, Resolved } } -- a look at medical / criminal-record lines is LOGGED.' })
    @ApiNotAcceptableResponse({ description: 'The filter (42198).' })
    async list(@RequestID() requestID: string, @Param() p: ObligationClubParam, @Query() q: ObligationsListQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/obligations => validationOK' });
        const d = (await this.svc.list(requestID, uid(res), p.ClubID, q.Status ?? 'open', jtiOf(res)))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, kinds: pickSet(d, 'kinds'), obligations: pickSet(d, 'obligations'), counts: pickRow(d, 'counts') ?? {} });
    }

    /** "Osvježite": today's fill for this club now (an active club only). */
    @Post('/clubs/:ClubID/obligations/refresh')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result { Active, Opened, Resolved } }' })
    @ApiNotAcceptableResponse({ description: 'SQL (117996).' })
    async refresh(@RequestID() requestID: string, @Param() p: ObligationClubParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/obligations/refresh => validationOK' });
        const result = pickRow((await this.svc.refresh(requestID, uid(res), p.ClubID))['data'], 'result') ?? {};
        if (Number(result['Opened'] ?? 0) + Number(result['Resolved'] ?? 0) > 0) this.clubChanged(requestID, p.ClubID);
        res.json({ result });
    }

    /** Done, dismissed (a reason or a note; a sensitive kind: a reason from the list, no note), or taken back. */
    @Put('/obligations/:ObligationID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ obligation { ObligationID, ClubID, Kind, Status, Reason, Note, DecidedByName, DecidedAt } } -- a decision on a medical / criminal-record line is LOGGED (change).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42196, 42197), a sensitive kind takes a reason and no note (117993), not in a state for that (117994), a dismissal needs a reason or a note (117995), closed (117003), paused (117004), SQL (117996).' })
    async decide(@RequestID() requestID: string, @Param() p: ObligationIdParam, @Body() b: ObligationDecideDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT obligations/:id => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'obligation.decide', targetType: 'obligation', targetID: p.ObligationID },
            async () => pickRow((await this.svc.decide(requestID, actor, p.ObligationID, b.Status, b.Reason ?? '', b.Note ?? '', jtiOf(res)))['data'], 'obligation') ?? {},
            (o) => ({ summary: `Obligation #${String(p.ObligationID)} (${cellText(o['Kind'])}) of club #${cellText(o['ClubID'])}: ${cellText(o['Status'])}`,
                details: { clubID: Number(o['ClubID'] ?? 0), kind: cellText(o['Kind']), status: cellText(o['Status']), reason: cellText(o['Reason']) } }));
        this.clubChanged(requestID, Number(ret['ClubID'] ?? 0));
        res.json({ obligation: ret });
    }
}
