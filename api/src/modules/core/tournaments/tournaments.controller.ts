import { randomBytes } from 'crypto';
import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { ReturnData } from '../../../common/database/mysql.db.return';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { PdfService } from '../../../common/pdf/pdf.service';
import { AuditService } from '../audit/audit.service';
import { ClubIdParam } from '../clubs/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { CourtsService } from '../courts/courts.service';
import { MatchResultDto, ResultDisputeDto, setsShapeOk } from '../ladder/dto';
import { attachmentHeader } from '../members/membersRegister';
import { SlipMailWorker } from '../slips/slipMail.worker';
import {
    ClubTournamentParams, TournamentDayQuery, TournamentEnterDto, TournamentEntryIdParam, TournamentEventIdParam, TournamentEventParams, TournamentEventSaveDto,
    TournamentEventStatusDto, TournamentIdParam, TournamentMatchIdParam, TournamentPartnerAnswerDto, TournamentSaveDto, TournamentScheduleDto,
    TournamentSeedsDto, TournamentWithdrawDto,
} from './dto';
import { drawPdfName, orderOfPlayPdfName, renderDrawPdf, renderOrderOfPlayPdf } from './tournamentPdf';
import { DrawEntry, DrawFormat, makeDraw, makeKnockoutFromGroups, roundsOf } from './tournamentRules';
import { eventPage, withSets } from './tournamentViews';
import { TournamentsService } from './tournaments.service';

type Row = Record<string, unknown>;
type Decoded = { userID?: unknown };
const uid = (res: Response): number => Number((res.locals as { decoded?: Decoded }).decoded?.userID ?? 0);
/** 'YYYY-MM-DD HH:MM' (or with T, or :00) as the procs take a wall-clock time. */
const local = (s: string): string => s.replace('T', ' ').slice(0, 16);
/** The draw's random part: 32 bits from the system's generator (kept with the draw: TournamentDraws.RandomSeed). */
const randomSeed = (): number => randomBytes(4).readUInt32BE(0);
/** The reason a member's booking is cancelled for a tournament match (the booker's alert carries it). */
const CANCEL_REASON = 'Teren je potreban za meč turnira kluba.';

/** The sets as the procs take them (JSON from the first side's view), or null; a set that is not two whole numbers 0..30 is 42228. */
function setsJson(b: MatchResultDto): string | null {
    if (!setsShapeOk(b.Sets)) throw new HttpException('42228', HttpStatus.NOT_ACCEPTABLE);
    return b.Sets && b.Sets.length > 0 ? JSON.stringify(b.Sets) : null;
}

/**
 * CLUB TOURNAMENTS (PLAN §4.21; task 74). The board (the president, the secretary) makes a tournament with its events (singles or
 * doubles, who may enter, the field, the deadline, the entry fee on the member's account), enters guests and pairs by hand, sets the
 * seeds (by hand or from a ladder), MAKES THE DRAW (here: tournamentRules.ts, from a random seed kept with it; the proc checks it
 * against the entries, and it can be made again until the first result) and the order of play on the club's courts (a court is held
 * through task 70's blocks; members' bookings in the way are listed and cancelled on the board's yes). A member enters (a guardian for
 * their child; a doubles partner confirms); a side enters the result as tennis writes it and the other confirms within 48 hours (or the
 * board / a coach from the court side): THE WINNER MOVES ON BY ITSELF (TournamentMatchFinish), the groups' tables count wins, sets,
 * games. srv prints the draw and the order of play for the notice board.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. THE NAMES are the club members' only: no public route. WHAT GOES OUT is
 * the procs' decision (only an active club: ClubSendCheck): the alerts on the socket and as a push. The board's changes (a tournament, an
 * event, its state, the seeds, the draw, the order of play, a withdrawal) are AUDITED.
 */
@ApiTags('tournaments')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not this role (117002), no such tournament (118128), event (118130) or match (118147) for you, not yours to enter (118134) or to answer (118138).' })
@Controller()
export class TournamentsController {
    private readonly logger = new Logger(TournamentsController.name);

    constructor(
        private readonly svc: TournamentsService,
        private readonly courts: CourtsService,
        private readonly notify: ClubsNotifyService,
        private readonly audit: AuditService,
        private readonly slipMails: SlipMailWorker,
        private readonly pdfs: PdfService,
    ) { }

    /** A write that changed a tournament: everybody with a role in the club reads again (the members' screens read on their alerts). */
    private changed(requestID: string, clubID: unknown): void {
        this.notify.afterClubChange(requestID, Number(clubID ?? 0), 'tournaments');
    }

    /** An entry fee charged: its slip goes out with the slips' worker, the club's money screens read again. */
    private afterMoney(requestID: string, row: Row): void {
        if (Number(row['Slips'] ?? 0) > 0) this.slipMails.kick();
        if (row['ChargeID'] || row['PartnerChargeID']) this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
    }

    // ================================================================================================================
    // THE MEMBERS' SIDE: ☰ › Turniri (declared before /tournaments/:TournamentID)
    // ================================================================================================================

    @Get('/tournaments/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ tournaments, matches, partner, toConfirm }: my clubs\' tournaments (the feature on), my people\'s matches of the next 14 days, the doubles entries waiting for my answer, the results waiting for my confirmation (TournamentsMine).' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET tournaments/mine => validationOK' });
        const d = (await this.svc.call(requestID, 'TournamentsMine', [uid(res)]))['data'];
        res.json({ tournaments: pickSet(d, 'tournaments'), matches: pickSet(d, 'matches'), partner: pickSet(d, 'partner'), toConfirm: pickSet(d, 'toConfirm') });
    }

    @Get('/tournaments/:TournamentID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { Staff, CanEdit, Referee }, tournament, events, schedule, mine }: the tournament, its events and the order of play (names only).' })
    async get(@RequestID() requestID: string, @Param() p: TournamentIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET tournaments/:id => validationOK' });
        const d = (await this.svc.call(requestID, 'TournamentGet', [uid(res), p.TournamentID]))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, tournament: pickRow(d, 'tournament') ?? {}, events: pickSet(d, 'events'), schedule: pickSet(d, 'schedule'), mine: pickSet(d, 'mine') });
    }

    /** The order of play as a PDF for the notice board: one day (?Day=) or every day. */
    @Get('/tournaments/:TournamentID/order-of-play/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'application/pdf: a page per day, the courts one under another.' })
    async orderOfPlayPdf(@RequestID() requestID: string, @Param() p: TournamentIdParam, @Query() q: TournamentDayQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET tournaments/:id/order-of-play/pdf => validationOK' });
        const d = (await this.svc.call(requestID, 'TournamentGet', [uid(res), p.TournamentID]))['data'];
        const tournament = pickRow(d, 'tournament') ?? {};
        const rounds = new Map(pickSet(d, 'events').map((e) => [Number(e['TournamentEventID']), roundsOf(Number(e['DrawSize'] ?? 0))]));
        const file = await renderOrderOfPlayPdf(this.pdfs, { tournament, schedule: pickSet(d, 'schedule'), day: q.Day, rounds });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', attachmentHeader(orderOfPlayPdfName(cellText(tournament['Name']), q.Day)));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'no-store');
        res.end(file);
    }

    @Get('/tournament-events/:TournamentEventID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { Staff, CanEdit, Referee, CanEnter, SeeList }, event, entries, draw, matches, eligible, tables [{ GroupNo, rows }], rounds }: the event\'s page -- the entries (the board: all, with fees and reasons), the draw, its matches round by round, the groups\' tables, whom I may enter.' })
    async event(@RequestID() requestID: string, @Param() p: TournamentEventIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET tournament-events/:id => validationOK' });
        res.json(eventPage((await this.svc.call(requestID, 'TournamentEventGet', [uid(res), p.TournamentEventID]))['data']));
    }

    /** The draw as a PDF for the notice board: the groups with their tables, the knockout round by round. */
    @Get('/tournament-events/:TournamentEventID/draw/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'application/pdf' })
    async drawPdf(@RequestID() requestID: string, @Param() p: TournamentEventIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET tournament-events/:id/draw/pdf => validationOK' });
        const d = (await this.svc.call(requestID, 'TournamentEventGet', [uid(res), p.TournamentEventID]))['data'];
        const page = eventPage(d);
        const event = page['event'] as Row;
        const tour = (await this.svc.call(requestID, 'TournamentGet', [uid(res), Number(event['TournamentID'] ?? 0)]))['data'];
        const tRow = pickRow(tour, 'tournament') ?? {};
        const ev = pickSet(tour, 'events').find((e) => Number(e['TournamentEventID']) === p.TournamentEventID) ?? {};
        const file = await renderDrawPdf(this.pdfs, {
            clubName: cellText(tRow['ClubName']), event: { ...event, WinnerName: ev['WinnerName'] ?? '' },
            matches: page['matches'] as Row[], tables: page['tables'] as never, draw: page['draw'] as Row | null,
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', attachmentHeader(drawPdfName(cellText(event['TournamentName']), cellText(event['Name']))));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'no-store');
        res.end(file);
    }

    /** Prijavi se / Prijavi dijete; doubles names the partner, who confirms. The board: any member, a guest by name, a pair at once. */
    @Post('/tournament-events/:TournamentEventID/entries')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ EntryID, TournamentEventID, ClubID, Status (partner | entered), ChargeID, PartnerChargeID, Slips }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42233), not open (118132), full (118133), not eligible (118135), already entered (118136), singles / doubles (118137), setup (117009), closed or paused club, the feature.' })
    async enter(@RequestID() requestID: string, @Param() p: TournamentEventIdParam, @Body() b: TournamentEnterDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournament-events/:id/entries => validationOK' });
        const ret = await this.svc.call(requestID, 'TournamentEnter', [uid(res), p.TournamentEventID, Number(b.MemberID ?? 0), Number(b.PartnerMemberID ?? 0),
            b.GuestName ?? '', b.PartnerGuestName ?? '']);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'entry') ?? {};
        this.afterMoney(requestID, row);
        this.changed(requestID, row['ClubID']);
        res.json({ EntryID: row['EntryID'] ?? null, TournamentEventID: row['TournamentEventID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null,
            ChargeID: row['ChargeID'] ?? null, PartnerChargeID: row['PartnerChargeID'] ?? null, Slips: Number(row['Slips'] ?? 0) });
    }

    /** The doubles partner: Igram u paru (the entry stands, the fee on each account) or Ne mogu. */
    @Post('/tournament-entries/:EntryID/answer')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ EntryID, TournamentEventID, ClubID, Status (entered | declined), ChargeID, PartnerChargeID, Slips }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42233), already answered (118139), the draw made (118132), full (118133).' })
    async answer(@RequestID() requestID: string, @Param() p: TournamentEntryIdParam, @Body() b: TournamentPartnerAnswerDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournament-entries/:id/answer => validationOK' });
        const ret = await this.svc.call(requestID, 'TournamentPartnerAnswer', [uid(res), p.EntryID, b.Accept]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'entry') ?? {};
        this.afterMoney(requestID, row);
        this.changed(requestID, row['ClubID']);
        res.json({ EntryID: row['EntryID'] ?? null, TournamentEventID: row['TournamentEventID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null,
            ChargeID: row['ChargeID'] ?? null, PartnerChargeID: row['PartnerChargeID'] ?? null, Slips: Number(row['Slips'] ?? 0) });
    }

    /** Povuci prijavu: the player's adult while the entries are open; the board with a reason until the draw. Audited. */
    @Post('/tournament-entries/:EntryID/withdraw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ EntryID, TournamentEventID, ClubID, Status, FeeBack }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42233), too late (118140: after the draw a walkover is entered), the board\'s reason (118121).' })
    async withdraw(@RequestID() requestID: string, @Param() p: TournamentEntryIdParam, @Body() b: TournamentWithdrawDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournament-entries/:id/withdraw => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'tournament.withdraw', targetType: 'tournament-entry', targetID: p.EntryID },
            async () => { ret = await this.svc.call(requestID, 'TournamentEntryWithdraw', [actor, p.EntryID, b.Reason ?? '', Number(b.Waive ?? 0)]); return pickRow(ret['data'], 'entry') ?? {}; },
            (r) => ({ summary: `Tournament entry #${String(p.EntryID)} withdrawn (fee back: ${cellText(r['FeeBack']) || '0'})`,
                details: { entryID: p.EntryID, eventID: Number(r['TournamentEventID'] ?? 0), feeBack: Number(r['FeeBack'] ?? 0) } }));
        if (ret) this.notify.fanOut(requestID, ret);
        this.changed(requestID, row['ClubID']);
        if (Number(row['FeeBack'] ?? 0) > 0) this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json({ EntryID: row['EntryID'] ?? null, TournamentEventID: row['TournamentEventID'] ?? null, ClubID: row['ClubID'] ?? null,
            Status: row['Status'] ?? null, FeeBack: Number(row['FeeBack'] ?? 0) });
    }

    // ================================================================================================================
    // A MATCH: its page, the result (a side enters, the other confirms; the board or a coach from the court side)
    // ================================================================================================================

    @Get('/tournament-matches/:MatchID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { Sides, Referee, Board, Staff }, match, result }' })
    async match(@RequestID() requestID: string, @Param() p: TournamentMatchIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET tournament-matches/:id => validationOK' });
        const d = (await this.svc.call(requestID, 'TournamentMatchGet', [uid(res), p.MatchID]))['data'];
        const result = pickRow(d, 'result');
        res.json({ my: pickRow(d, 'my') ?? {}, match: pickRow(d, 'match') ?? {}, result: result ? withSets(result) : null });
    }

    /** Upiši rezultat: a side's entry waits 48 hours for the other side; the board's or a coach's is confirmed at once and the bracket moves. */
    @Post('/tournament-matches/:MatchID/result')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ResultID, MatchID, ClubID, Status, WinnerSide, ScoreText, ConfirmBy }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42228), the match not ready or a result already there (118151), not a tennis score (118119), closed or paused club, setup, the feature.' })
    async result(@RequestID() requestID: string, @Param() p: TournamentMatchIdParam, @Body() b: MatchResultDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournament-matches/:id/result => validationOK' });
        const ret = await this.svc.call(requestID, 'TournamentResultEnter', [uid(res), p.MatchID, b.Kind, setsJson(b), Number(b.WinnerSide ?? 0), Number(b.RetiredSide ?? 0)]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'result') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ ResultID: row['ResultID'] ?? null, MatchID: row['MatchID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null,
            WinnerSide: row['WinnerSide'] ?? null, ScoreText: row['ScoreText'] ?? '', ConfirmBy: row['ConfirmBy'] ?? null });
    }

    /** Potvrđujem: the other side, or the board (also a disputed result: upheld). The winner moves on. */
    @Post('/tournament-matches/:MatchID/confirm')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ResultID, MatchID, ClubID, Status, WinnerSide, ScoreText }' })
    @ApiNotAcceptableResponse({ description: 'No result waiting (118152), not the other side (118120), closed or paused club.' })
    async confirm(@RequestID() requestID: string, @Param() p: TournamentMatchIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournament-matches/:id/confirm => validationOK' });
        const ret = await this.svc.call(requestID, 'TournamentResultConfirm', [uid(res), p.MatchID]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'result') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ ResultID: row['ResultID'] ?? null, MatchID: row['MatchID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null,
            WinnerSide: row['WinnerSide'] ?? null, ScoreText: row['ScoreText'] ?? '' });
    }

    /** Ne slažem se: the other side, with a reason; the board decides (enters the right result, or confirms this one). */
    @Post('/tournament-matches/:MatchID/dispute')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ResultID, MatchID, ClubID, Status }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42229), no result waiting (118152), not the other side (118120), the reason (118121).' })
    async dispute(@RequestID() requestID: string, @Param() p: TournamentMatchIdParam, @Body() b: ResultDisputeDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournament-matches/:id/dispute => validationOK' });
        const ret = await this.svc.call(requestID, 'TournamentResultDispute', [uid(res), p.MatchID, b.Reason]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'result') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ ResultID: row['ResultID'] ?? null, MatchID: row['MatchID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null });
    }

    // ================================================================================================================
    // THE BOARD: srv's Turniri (and the app's Klub › Turniri reads the same)
    // ================================================================================================================

    @Get('/clubs/:ClubID/tournaments')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { CanEdit, Referee }, tournaments, sections, groups, ladders, courts }' })
    @ApiNotAcceptableResponse({ description: 'The feature (118035-118037).' })
    async clubTournaments(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/tournaments => validationOK' });
        const d = (await this.svc.call(requestID, 'ClubTournamentsGet', [uid(res), p.ClubID]))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, tournaments: pickSet(d, 'tournaments'), sections: pickSet(d, 'sections'), groups: pickSet(d, 'groups'),
            ladders: pickSet(d, 'ladders'), courts: pickSet(d, 'courts') });
    }

    private async saveTournament(requestID: string, res: Response, clubID: number, id: number, b: TournamentSaveDto): Promise<void> {
        const actor = uid(res);
        const status = b.Status ?? 'draft';
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: id ? 'tournament.change' : 'tournament.add', targetType: 'club', targetID: clubID },
            async () => pickRow((await this.svc.call(requestID, 'TournamentSave', [actor, clubID, id, b.SectionID, b.Name, b.StartDate, b.EndDate,
                Number(b.MatchMinutes ?? 90), b.Note ?? '', status]))['data'], 'tournament') ?? {},
            (r) => ({ summary: `Tournament #${cellText(r['TournamentID'])} of club #${String(clubID)}: ${b.Name}, ${b.StartDate} - ${b.EndDate}, ${status}`,
                details: { clubID, tournamentID: Number(r['TournamentID'] ?? 0), status } }));
        this.changed(requestID, clubID);
        res.json({ TournamentID: row['TournamentID'] ?? null, ClubID: row['ClubID'] ?? null, Created: Number(row['Created'] ?? 0) });
    }

    /** A new tournament (the president, the secretary): a draft until it is published. Audited. */
    @Post('/clubs/:ClubID/tournaments')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TournamentID, ClubID, Created }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42231), the values (118126), not a racket section (118127), closed or paused club, the feature.' })
    async create(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: TournamentSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/tournaments => validationOK' });
        await this.saveTournament(requestID, res, p.ClubID, 0, b);
    }

    /** A tournament changed: its values, published, finished or cancelled (its events cancelled, their fees back). Audited. */
    @Put('/clubs/:ClubID/tournaments/:TournamentID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TournamentID, ClubID, Created }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42231), the values (118126), the section (118127), back to a draft with entries (118131).' })
    async update(@RequestID() requestID: string, @Param() p: ClubTournamentParams, @Body() b: TournamentSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/tournaments/:id => validationOK' });
        await this.saveTournament(requestID, res, p.ClubID, p.TournamentID, b);
    }

    private async saveEvent(requestID: string, res: Response, tournamentID: number, eventID: number, b: TournamentEventSaveDto): Promise<void> {
        const actor = uid(res);
        const groups = b.JoinScope === 'groups' ? JSON.stringify(b.GroupIDs ?? []) : null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: eventID ? 'tournament.event-change' : 'tournament.event-add', targetType: 'tournament', targetID: tournamentID },
            async () => pickRow((await this.svc.call(requestID, 'TournamentEventSave', [actor, tournamentID, eventID, b.Name, b.Kind, b.JoinScope, groups,
                b.BornFrom ?? null, b.BornTo ?? null, b.MaxEntries, b.EntryDeadline, Number(b.FeeCents ?? 0), b.Format, Number(b.GroupCount ?? 0),
                Number(b.Advance ?? 0)]))['data'], 'event') ?? {},
            (r) => ({ summary: `Tournament #${String(tournamentID)}, event #${cellText(r['TournamentEventID'])}: ${b.Name}, ${b.Kind}, ${b.Format}, max ${String(b.MaxEntries)}, fee ${String(b.FeeCents ?? 0)} c, until ${b.EntryDeadline}`,
                details: { tournamentID, eventID: Number(r['TournamentEventID'] ?? 0), format: b.Format, kind: b.Kind } }));
        this.changed(requestID, row['ClubID']);
        res.json({ TournamentEventID: row['TournamentEventID'] ?? null, TournamentID: row['TournamentID'] ?? null, ClubID: row['ClubID'] ?? null, Created: Number(row['Created'] ?? 0) });
    }

    @Post('/tournaments/:TournamentID/events')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TournamentEventID, TournamentID, ClubID, Created }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42232), the values (118129), a group not of the club (118129).' })
    async eventCreate(@RequestID() requestID: string, @Param() p: TournamentIdParam, @Body() b: TournamentEventSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournaments/:id/events => validationOK' });
        await this.saveEvent(requestID, res, p.TournamentID, 0, b);
    }

    @Put('/tournaments/:TournamentID/events/:TournamentEventID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TournamentEventID, TournamentID, ClubID, Created }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42232), the values (118129), the kind after entries / the format after the draw / a finished event (118131).' })
    async eventUpdate(@RequestID() requestID: string, @Param() p: TournamentEventParams, @Body() b: TournamentEventSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT tournaments/:id/events/:id => validationOK' });
        await this.saveEvent(requestID, res, p.TournamentID, p.TournamentEventID, b);
    }

    /** Zatvori prijave / Otvori prijave / Otkaži disciplinu (the fees go back, its courts are freed). Audited. */
    @Post('/tournament-events/:TournamentEventID/status')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TournamentEventID, TournamentID, ClubID, Status }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42236), not from this state (118131).' })
    async eventStatus(@RequestID() requestID: string, @Param() p: TournamentEventIdParam, @Body() b: TournamentEventStatusDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournament-events/:id/status => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'tournament.event-status', targetType: 'tournament-event', targetID: p.TournamentEventID },
            async () => { ret = await this.svc.call(requestID, 'TournamentEventStatusSet', [actor, p.TournamentEventID, b.Status]); return pickRow(ret['data'], 'event') ?? {}; },
            () => ({ summary: `Tournament event #${String(p.TournamentEventID)}: ${b.Status}`, details: { eventID: p.TournamentEventID, status: b.Status } }));
        if (ret) this.notify.fanOut(requestID, ret);
        this.changed(requestID, row['ClubID']);
        if (b.Status === 'cancelled') this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json({ TournamentEventID: row['TournamentEventID'] ?? null, TournamentID: row['TournamentID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null });
    }

    /** Nositelji: by hand, or the first Count from a ladder of the club (singles). Before the draw. Audited. */
    @Put('/tournament-events/:TournamentEventID/seeds')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ seeds [{ EntryID, Seed }] }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42234), the seeds (118141), the draw made (118142).' })
    async seeds(@RequestID() requestID: string, @Param() p: TournamentEventIdParam, @Body() b: TournamentSeedsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT tournament-events/:id/seeds => validationOK' });
        const actor = uid(res);
        const ladder = Number(b.LadderID ?? 0);
        const seeds = ladder > 0 ? null : JSON.stringify((b.Seeds ?? []).map((s) => ({ e: s.EntryID, s: s.Seed })));
        const rows = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'tournament.seeds', targetType: 'tournament-event', targetID: p.TournamentEventID },
            async () => pickSet((await this.svc.call(requestID, 'TournamentSeedsSet', [actor, p.TournamentEventID, seeds, ladder, Number(b.Count ?? 0)]))['data'], 'seeds'),
            (r) => ({ summary: `Tournament event #${String(p.TournamentEventID)}: ${String(r.length)} seed(s) ${ladder > 0 ? `from ladder #${String(ladder)}` : 'by hand'}`,
                details: { eventID: p.TournamentEventID, seeds: r.length, ladderID: ladder } }));
        res.json({ seeds: rows });
    }

    /**
     * Napravi ždrijeb (again until the first result): the entered entries with their seeds, a new random seed, the draw made here
     * (tournamentRules.ts makeDraw) and checked by the proc against the entries under the event's lock. Audited.
     */
    @Post('/tournament-events/:TournamentEventID/draw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ DrawID, Version, TournamentEventID, ClubID, Matches, RandomSeed }' })
    @ApiNotAcceptableResponse({ description: 'Not now (118142: the entries open, or a result is in), the field (118144), the entries changed meanwhile (118143).' })
    async draw(@RequestID() requestID: string, @Param() p: TournamentEventIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournament-events/:id/draw => validationOK' });
        const actor = uid(res);
        const seed = randomSeed();
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'tournament.draw', targetType: 'tournament-event', targetID: p.TournamentEventID },
            async () => {
                const d = (await this.svc.call(requestID, 'TournamentEventGet', [actor, p.TournamentEventID]))['data'];
                const ev = pickRow(d, 'event') ?? {};
                const entries: DrawEntry[] = pickSet(d, 'entries').filter((e) => cellText(e['Status']) === 'entered')
                    .map((e) => ({ e: Number(e['EntryID']), s: e['Seed'] === null || e['Seed'] === undefined ? null : Number(e['Seed']) }))
                    .sort((a, b) => a.e - b.e);
                const plan = makeDraw(cellText(ev['Format']) as DrawFormat, entries, { groupCount: Number(ev['GroupCount'] ?? 2) }, seed);
                ret = await this.svc.call(requestID, 'TournamentDrawSave', [actor, p.TournamentEventID, 'main', seed, plan.size, JSON.stringify(entries),
                    plan.groups ? JSON.stringify(plan.groups) : null, JSON.stringify(plan.matches)]);
                return pickRow(ret['data'], 'draw') ?? {};
            },
            (r) => ({ summary: `Tournament event #${String(p.TournamentEventID)}: draw ${cellText(r['Version'])} made (random seed ${String(seed)}, ${cellText(r['Matches'])} match(es))`,
                details: { eventID: p.TournamentEventID, drawID: Number(r['DrawID'] ?? 0), version: Number(r['Version'] ?? 0), randomSeed: seed } }));
        if (ret) this.notify.fanOut(requestID, ret);
        this.changed(requestID, row['ClubID']);
        res.json({ DrawID: row['DrawID'] ?? null, Version: row['Version'] ?? null, TournamentEventID: row['TournamentEventID'] ?? null, ClubID: row['ClubID'] ?? null,
            Matches: Number(row['Matches'] ?? 0), RandomSeed: seed });
    }

    /** Ždrijeb završnice: once every group match is played, the knockout from the groups' tables (no random part). Audited. */
    @Post('/tournament-events/:TournamentEventID/knockout')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ DrawID, Version, TournamentEventID, ClubID, Matches }' })
    @ApiNotAcceptableResponse({ description: 'Not groups then a knockout, or done already (118142), a group match not played yet (118145).' })
    async knockout(@RequestID() requestID: string, @Param() p: TournamentEventIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST tournament-events/:id/knockout => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'tournament.knockout', targetType: 'tournament-event', targetID: p.TournamentEventID },
            async () => {
                const page = eventPage((await this.svc.call(requestID, 'TournamentEventGet', [actor, p.TournamentEventID]))['data']);
                const ev = page['event'] as Row;
                const standings = (page['tables'] as { rows: { entryId: number }[] }[]).map((t) => t.rows.map((r) => r.entryId));
                const plan = makeKnockoutFromGroups(standings, Math.max(1, Math.min(2, Number(ev['Advance'] ?? 2))));
                ret = await this.svc.call(requestID, 'TournamentDrawSave', [actor, p.TournamentEventID, 'knockout', 0, plan.size, null, null, JSON.stringify(plan.matches)]);
                return pickRow(ret['data'], 'draw') ?? {};
            },
            (r) => ({ summary: `Tournament event #${String(p.TournamentEventID)}: the knockout after the groups made (${cellText(r['Matches'])} match(es) in the draw)`,
                details: { eventID: p.TournamentEventID, drawID: Number(r['DrawID'] ?? 0) } }));
        if (ret) this.notify.fanOut(requestID, ret);
        this.changed(requestID, row['ClubID']);
        res.json({ DrawID: row['DrawID'] ?? null, Version: row['Version'] ?? null, TournamentEventID: row['TournamentEventID'] ?? null, ClubID: row['ClubID'] ?? null,
            Matches: Number(row['Matches'] ?? 0) });
    }

    /**
     * Raspored: a match on a court at a time (or a time only; StartLocal null takes it off). The court is held by a block; a club event,
     * a lesson or another block is refused (118148); members' bookings in the way come back as bookingClashes with Scheduled 0, and with
     * CancelBookings 1 they are cancelled (the bookers told, the fee waived) and the match is put on. Audited.
     */
    @Put('/tournament-matches/:MatchID/schedule')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MatchID, ClubID, Scheduled, PlaceID, StartLocal, BlockID, bookingClashes [{ BookingID, PlaceID, Court, StartLocal, EndLocal, ForName, BookedByName, Source }], cancelled [BookingID] }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42235), the values (118149), played or a bye (118150), the court taken (118148), closed or paused club, the feature.' })
    async schedule(@RequestID() requestID: string, @Param() p: TournamentMatchIdParam, @Body() b: TournamentScheduleDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT tournament-matches/:id/schedule => validationOK' });
        const actor = uid(res);
        const start = b.StartLocal ? local(b.StartLocal) : null;
        const params = [actor, p.MatchID, start ? Number(b.PlaceID ?? 0) : 0, start, start ? Number(b.NotBefore ?? 0) : 0];
        const cancelled: number[] = [];
        let last: ReturnData | null = null;
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'tournament.schedule', targetType: 'tournament-match', targetID: p.MatchID },
            async () => {
                last = await this.svc.call(requestID, 'TournamentMatchSchedule', params);
                let clashes = pickSet(last['data'], 'bookingClashes');
                if (Number(pickRow(last['data'], 'match')?.['Scheduled'] ?? 0) === 0 && clashes.length > 0 && b.CancelBookings === 1) {
                    for (const c of clashes) {
                        const cr = await this.courts.call(requestID, 'BookingCancel', [actor, Number(c['BookingID']), CANCEL_REASON, 1]);
                        this.notify.fanOut(requestID, cr);
                        cancelled.push(Number(c['BookingID']));
                    }
                    last = await this.svc.call(requestID, 'TournamentMatchSchedule', params);
                    clashes = pickSet(last['data'], 'bookingClashes');
                }
                return { row: pickRow(last['data'], 'match') ?? {}, clashes };
            },
            (r) => ({ summary: `Tournament match #${String(p.MatchID)}: ${start ? `${start}${Number(b.PlaceID ?? 0) ? ` on court #${String(b.PlaceID)}` : ''}` : 'off the order of play'}${Number(r.row['Scheduled'] ?? 0) ? '' : ` -- not set: ${String(r.clashes.length)} booking(s) in the way`}${cancelled.length ? `, ${String(cancelled.length)} booking(s) cancelled` : ''}`,
                details: { matchID: p.MatchID, placeID: Number(b.PlaceID ?? 0), start, scheduled: Number(r.row['Scheduled'] ?? 0), cancelled } }));
        if (last) this.notify.fanOut(requestID, last);
        const clubID = Number(out.row['ClubID'] ?? 0);
        this.changed(requestID, clubID);
        if (cancelled.length > 0) { this.notify.afterClubChange(requestID, clubID, 'bookings'); this.notify.afterClubChange(requestID, clubID, 'fees'); }
        res.json({ MatchID: out.row['MatchID'] ?? null, ClubID: out.row['ClubID'] ?? null, Scheduled: Number(out.row['Scheduled'] ?? 0), PlaceID: out.row['PlaceID'] ?? null,
            StartLocal: out.row['StartLocal'] ?? null, BlockID: out.row['BlockID'] ?? null, bookingClashes: out.clashes, cancelled });
    }
}
