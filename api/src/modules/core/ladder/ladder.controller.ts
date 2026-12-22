import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { ClubIdParam } from '../clubs/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import {
    ChallengeAnswerDto, ChallengeBookingDto, ChallengeCreateDto, ChallengeIdParam, ChallengePickDto, DisputeDecideDto, LadderIdParam,
    LadderJoinDto, LadderLeaveDto, LadderMoveDto, LadderPlayerIdParam, LadderSaveDto, MatchResultDto, ResultDisputeDto, setsShapeOk,
} from './dto';
import { LadderService } from './ladder.service';

type Decoded = { userID?: unknown };
const uid = (res: Response): number => Number((res.locals as { decoded?: Decoded }).decoded?.userID ?? 0);
/** 'YYYY-MM-DD HH:MM' (or with T, or :00) as the procs take a wall-clock time. */
const local = (s: string): string => s.replace('T', ' ').slice(0, 16);

/** The sets as the procs take them (JSON from side 1's view), or null; a set that is not two whole numbers 0..30 is 42228. */
function setsJson(b: MatchResultDto): string | null {
    if (!setsShapeOk(b.Sets)) throw new HttpException('42228', HttpStatus.NOT_ACCEPTABLE);
    return b.Sets && b.Sets.length > 0 ? JSON.stringify(b.Sets) : null;
}

/** A JSON column read from the procs: mysql2 gives it parsed, a string from an older driver is parsed here. */
const jsonCell = (v: unknown): unknown => {
    if (typeof v !== 'string') return v ?? null;
    try { return JSON.parse(v) as unknown; } catch { return null; }
};
const withSets = (row: Record<string, unknown>): Record<string, unknown> => ({ ...row, Sets: jsonCell(row['Sets']) });

/**
 * THE LADDER AND CHALLENGES (PLAN §4.20; task 73). The board (the president, the secretary) makes a ladder for a racket section with
 * its rules; a member joins (a guardian for their child -- never a helper), the new player at the bottom; a player challenges someone
 * up to RangeUp places above, the challenged answers Prihvaćam with up to three times or Odbijam; a court is booked from the
 * challenge (task 70's booking, linked here); one side enters the result as tennis writes it, the other confirms within 48 hours or
 * disputes, and the board decides; THE ONE MOVE RULE moves the ladder (a challenger who wins takes the place, everyone between down
 * one); the board moves a player by hand with a reason. THE DEADLINES RUN BY THEMSELVES (ladder.step.ts).
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. NO CHAT: a challenge's times, answers and result are fields, so no
 * private conversation opens between an adult and a minor (PLAN §4.9 rule 1); for a child, the guardians act and see everything.
 * WHAT GOES OUT is the procs' decision (only an active club: ClubSendCheck): the alerts on the socket and as a push. A ladder's save,
 * the board's decision on a dispute and a move by hand are AUDITED.
 */
@ApiTags('ladder')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not this role (117002), not yours to act for (118106), no such ladder (118109) or challenge (118116) for you.' })
@Controller()
export class LadderController {
    private readonly logger = new Logger(LadderController.name);

    constructor(
        private readonly ladder: LadderService,
        private readonly notify: ClubsNotifyService,
        private readonly audit: AuditService,
    ) { }

    /** A write that changed a ladder: everybody with a role in the club reads again (the members' screens read on their alerts). */
    private changed(requestID: string, clubID: unknown): void {
        this.notify.afterClubChange(requestID, Number(clubID ?? 0), 'ladder');
    }

    // ================================================================================================================
    // THE MEMBERS' SIDE (declared before /ladders/:LadderID)
    // ================================================================================================================

    @Get('/ladders/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ladders, mine, members, challenges }: the ladders of my clubs (the feature on), my people\'s places, whom I may put on one, our live challenges (LaddersMine).' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET ladders/mine => validationOK' });
        const d = (await this.ladder.call(requestID, 'LaddersMine', [uid(res)]))['data'];
        res.json({ ladders: pickSet(d, 'ladders'), mine: pickSet(d, 'mine'), members: pickSet(d, 'members'), challenges: pickSet(d, 'challenges') });
    }

    @Get('/ladders/:LadderID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ladder, groups, players, mine, safe, joinable, challenges, results }: the ladder\'s page, names, places and results only.' })
    async get(@RequestID() requestID: string, @Param() p: LadderIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET ladders/:id => validationOK' });
        const d = (await this.ladder.call(requestID, 'LadderGet', [uid(res), p.LadderID]))['data'];
        res.json({ ladder: pickRow(d, 'ladder') ?? {}, groups: pickSet(d, 'groups'), players: pickSet(d, 'players'), mine: pickSet(d, 'mine'),
            safe: pickSet(d, 'safe'), joinable: pickSet(d, 'joinable'), challenges: pickSet(d, 'challenges'), results: pickSet(d, 'results') });
    }

    /** Upiši me / Upiši dijete: at the bottom of the ladder. */
    @Post('/ladders/:LadderID/join')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ LadderPlayerID, LadderID, ClubID, Position }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42225), not in the ladder\'s groups or not a current member (118107), already on it (118108), closed (118110), setup (117009), closed or paused club, the feature.' })
    async join(@RequestID() requestID: string, @Param() p: LadderIdParam, @Body() b: LadderJoinDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladders/:id/join => validationOK' });
        const row = pickRow((await this.ladder.call(requestID, 'LadderJoin', [uid(res), p.LadderID, b.MemberID]))['data'], 'player') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ LadderPlayerID: row['LadderPlayerID'] ?? null, LadderID: row['LadderID'] ?? null, ClubID: row['ClubID'] ?? null, Position: row['Position'] ?? null });
    }

    @Get('/ladders/:LadderID/moves')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ moves [{ MoveID, LadderPlayerID, Name, FromPos, ToPos, Reason, Main, ChallengeID, ByName, Note, At }] }: every move, the newest first (the club\'s staff).' })
    async moves(@RequestID() requestID: string, @Param() p: LadderIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET ladders/:id/moves => validationOK' });
        const d = (await this.ladder.call(requestID, 'LadderMovesList', [uid(res), p.LadderID]))['data'];
        res.json({ moves: pickSet(d, 'moves') });
    }

    @Get('/ladder-players/:PlayerID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ player, results, moves }: a player\'s matches on the ladder and their moves.' })
    async player(@RequestID() requestID: string, @Param() p: LadderPlayerIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET ladder-players/:id => validationOK' });
        const d = (await this.ladder.call(requestID, 'LadderPlayerGet', [uid(res), p.PlayerID]))['data'];
        res.json({ player: pickRow(d, 'player') ?? {}, results: pickSet(d, 'results').map(withSets), moves: pickSet(d, 'moves') });
    }

    /** Odjavi s rang-liste: the player's own adult, or the board with a reason. The history stays. */
    @Post('/ladder-players/:PlayerID/leave')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ LadderPlayerID, LadderID, ClubID, Status }' })
    @ApiNotAcceptableResponse({ description: 'In a live challenge (118111), not on the ladder (118112), the board\'s reason (118121), closed or paused club.' })
    async leave(@RequestID() requestID: string, @Param() p: LadderPlayerIdParam, @Body() b: LadderLeaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder-players/:id/leave => validationOK' });
        const row = pickRow((await this.ladder.call(requestID, 'LadderLeave', [uid(res), p.PlayerID, b.Reason ?? '']))['data'], 'player') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ LadderPlayerID: row['LadderPlayerID'] ?? null, LadderID: row['LadderID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null });
    }

    /** The board's move by hand: a place and a reason, audited; the player's adults are told. */
    @Post('/ladder-players/:PlayerID/move')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ LadderID, ClubID, LadderPlayerID, FromPos, ToPos }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42225 / 42229), the place or the reason (118122), not on the ladder (118112), closed or paused club.' })
    async move(@RequestID() requestID: string, @Param() p: LadderPlayerIdParam, @Body() b: LadderMoveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder-players/:id/move => validationOK' });
        const actor = uid(res);
        let ret: Awaited<ReturnType<LadderService['call']>> | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'ladder.move', targetType: 'ladder-player', targetID: p.PlayerID },
            async () => { ret = await this.ladder.call(requestID, 'LadderHandMove', [actor, p.PlayerID, b.ToPos, b.Reason]); return pickRow(ret['data'], 'move') ?? {}; },
            (r) => ({
                summary: `Ladder #${cellText(r['LadderID'])}: player #${String(p.PlayerID)} moved by hand from ${cellText(r['FromPos'])} to ${cellText(r['ToPos'])}`,
                details: { ladderID: Number(r['LadderID'] ?? 0), playerID: p.PlayerID, from: Number(r['FromPos'] ?? 0), to: Number(r['ToPos'] ?? 0) },
            }));
        if (ret) this.notify.fanOut(requestID, ret);
        this.changed(requestID, row['ClubID']);
        res.json({ LadderID: row['LadderID'] ?? null, ClubID: row['ClubID'] ?? null, LadderPlayerID: row['LadderPlayerID'] ?? null,
            FromPos: row['FromPos'] ?? null, ToPos: row['ToPos'] ?? null });
    }

    // ================================================================================================================
    // A CHALLENGE
    // ================================================================================================================

    /** Izazovi: the challenged side's adults get the alert and a push. No conversation is made. */
    @Post('/ladder/challenges')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChallengeID, LadderID, ClubID, AnswerBy }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42225), closed (118110), not on the ladder (118112), out of range (118113), one of the two busy (118114), the safe days (118115), setup (117009), closed or paused club, the feature.' })
    async challenge(@RequestID() requestID: string, @Body() b: ChallengeCreateDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder/challenges => validationOK' });
        const ret = await this.ladder.call(requestID, 'LadderChallengeCreate', [uid(res), b.ChallengerID, b.ChallengedID]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'challenge') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ ChallengeID: row['ChallengeID'] ?? null, LadderID: row['LadderID'] ?? null, ClubID: row['ClubID'] ?? null, AnswerBy: cellText(row['AnswerBy']).slice(0, 10) || null });
    }

    @Get('/ladder/challenges/:ChallengeID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ challenge, my { Sides, Board, Staff, CanAnswer, CanPick, CanWithdraw, CanBook, CanEnter, CanConfirm, CanDispute, CanDecide }, result, booking }' })
    async challengeGet(@RequestID() requestID: string, @Param() p: ChallengeIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET ladder/challenges/:id => validationOK' });
        const d = (await this.ladder.call(requestID, 'LadderChallengeGet', [uid(res), p.ChallengeID]))['data'];
        const result = pickRow(d, 'result');
        res.json({ challenge: pickRow(d, 'challenge') ?? {}, my: pickRow(d, 'my') ?? {}, result: result ? withSets(result) : null, booking: pickRow(d, 'booking') ?? null });
    }

    /** Prihvaćam (with one to three times) or Odbijam (counts as the ladder's Unanswered rule). */
    @Post('/ladder/challenges/:ChallengeID/answer')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChallengeID, LadderID, ClubID, Status, PlayBy, Moved }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42227), not waiting for an answer (118117), the times (118118), closed or paused club, setup, the feature.' })
    async answer(@RequestID() requestID: string, @Param() p: ChallengeIdParam, @Body() b: ChallengeAnswerDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder/challenges/:id/answer => validationOK' });
        if (b.Accept === 1 && (!b.Times || b.Times.length === 0)) throw new HttpException('42227', HttpStatus.NOT_ACCEPTABLE);
        const times = b.Accept === 1 ? JSON.stringify((b.Times ?? []).map(local)) : null;
        const ret = await this.ladder.call(requestID, 'LadderChallengeAnswer', [uid(res), p.ChallengeID, b.Accept, times]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'challenge') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ ChallengeID: row['ChallengeID'] ?? null, LadderID: row['LadderID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null,
            PlayBy: cellText(row['PlayBy']).slice(0, 10) || null, Moved: Number(row['Moved'] ?? 0) });
    }

    @Post('/ladder/challenges/:ChallengeID/pick')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChallengeID, ClubID, PickedTime, PickedLocal }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42227), not waiting for a pick (118117), no such time (118118).' })
    async pick(@RequestID() requestID: string, @Param() p: ChallengeIdParam, @Body() b: ChallengePickDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder/challenges/:id/pick => validationOK' });
        const ret = await this.ladder.call(requestID, 'LadderChallengePick', [uid(res), p.ChallengeID, b.Pick]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'challenge') ?? {};
        res.json({ ChallengeID: row['ChallengeID'] ?? null, ClubID: row['ClubID'] ?? null, PickedTime: row['PickedTime'] ?? null, PickedLocal: row['PickedLocal'] ?? null });
    }

    @Post('/ladder/challenges/:ChallengeID/withdraw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChallengeID, ClubID, Status }' })
    @ApiNotAcceptableResponse({ description: 'Not open any more (118117).' })
    async withdraw(@RequestID() requestID: string, @Param() p: ChallengeIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder/challenges/:id/withdraw => validationOK' });
        const ret = await this.ladder.call(requestID, 'LadderChallengeWithdraw', [uid(res), p.ChallengeID]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'challenge') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ ChallengeID: row['ChallengeID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null });
    }

    /** Rezerviraj teren: the booking made from the challenge (POST /clubs/:ClubID/bookings with both players), linked here. */
    @Post('/ladder/challenges/:ChallengeID/booking')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChallengeID, ClubID, BookingID, StartLocal }' })
    @ApiNotAcceptableResponse({ description: 'Not accepted (118117), the booking not this challenge\'s (118123).' })
    async booking(@RequestID() requestID: string, @Param() p: ChallengeIdParam, @Body() b: ChallengeBookingDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder/challenges/:id/booking => validationOK' });
        const row = pickRow((await this.ladder.call(requestID, 'LadderChallengeBookingSet', [uid(res), p.ChallengeID, b.BookingID]))['data'], 'challenge') ?? {};
        res.json({ ChallengeID: row['ChallengeID'] ?? null, ClubID: row['ClubID'] ?? null, BookingID: row['BookingID'] ?? null, StartLocal: row['StartLocal'] ?? null });
    }

    /** Upiši rezultat: a side's entry waits 48 hours for the other side; the board's is confirmed at once. */
    @Post('/ladder/challenges/:ChallengeID/result')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ResultID, ChallengeID, ClubID, Status, WinnerSide, ScoreText, ConfirmBy, Moved }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42228), not accepted (118117), not a tennis score (118119), a result already waiting (118124), closed or paused club, setup, the feature.' })
    async result(@RequestID() requestID: string, @Param() p: ChallengeIdParam, @Body() b: MatchResultDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder/challenges/:id/result => validationOK' });
        const ret = await this.ladder.call(requestID, 'LadderResultEnter', [uid(res), p.ChallengeID, b.Kind, setsJson(b), Number(b.WinnerSide ?? 0), Number(b.RetiredSide ?? 0)]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'result') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ ResultID: row['ResultID'] ?? null, ChallengeID: row['ChallengeID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null,
            WinnerSide: row['WinnerSide'] ?? null, ScoreText: row['ScoreText'] ?? '', ConfirmBy: row['ConfirmBy'] ?? null, Moved: Number(row['Moved'] ?? 0) });
    }

    /** Potvrđujem: the other side; the ladder moves. */
    @Post('/ladder/challenges/:ChallengeID/confirm')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ResultID, ChallengeID, ClubID, Status, WinnerSide, ScoreText, Moved }' })
    @ApiNotAcceptableResponse({ description: 'No result waiting (118117), not the other side (118120), closed or paused club.' })
    async confirm(@RequestID() requestID: string, @Param() p: ChallengeIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder/challenges/:id/confirm => validationOK' });
        const ret = await this.ladder.call(requestID, 'LadderResultConfirm', [uid(res), p.ChallengeID]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'result') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ ResultID: row['ResultID'] ?? null, ChallengeID: row['ChallengeID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null,
            WinnerSide: row['WinnerSide'] ?? null, ScoreText: row['ScoreText'] ?? '', Moved: Number(row['Moved'] ?? 0) });
    }

    /** Ne slažem se: the other side, with a reason; the board decides. */
    @Post('/ladder/challenges/:ChallengeID/dispute')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ResultID, ChallengeID, ClubID, Status }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42229), no result waiting (118117), not the other side (118120), the reason (118121).' })
    async dispute(@RequestID() requestID: string, @Param() p: ChallengeIdParam, @Body() b: ResultDisputeDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder/challenges/:id/dispute => validationOK' });
        const ret = await this.ladder.call(requestID, 'LadderResultDispute', [uid(res), p.ChallengeID, b.Reason]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'result') ?? {};
        this.changed(requestID, row['ClubID']);
        res.json({ ResultID: row['ResultID'] ?? null, ChallengeID: row['ChallengeID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null });
    }

    /** The board decides a dispute (the president, the secretary): audited. */
    @Post('/ladder/challenges/:ChallengeID/decide')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ResultID, ChallengeID, ClubID, Decision, Status, ScoreText, Moved }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42228 / 42229), no dispute or a bad decision (118125), the board\'s score (118119), the note (118121), closed or paused club.' })
    async decide(@RequestID() requestID: string, @Param() p: ChallengeIdParam, @Body() b: DisputeDecideDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST ladder/challenges/:id/decide => validationOK' });
        const actor = uid(res);
        const sets = b.Decision === 'replaced' ? setsJson(b) : null;
        let ret: Awaited<ReturnType<LadderService['call']>> | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'ladder.decide', targetType: 'ladder-challenge', targetID: p.ChallengeID },
            async () => {
                ret = await this.ladder.call(requestID, 'LadderDisputeDecide', [actor, p.ChallengeID, b.Decision, b.Kind, sets, Number(b.WinnerSide ?? 0),
                    Number(b.RetiredSide ?? 0), b.Note]);
                return pickRow(ret['data'], 'result') ?? {};
            },
            (r) => ({
                summary: `Ladder challenge #${String(p.ChallengeID)}: the dispute decided (${b.Decision}${b.Decision === 'replaced' ? `: ${cellText(r['ScoreText'])}` : ''})`,
                details: { challengeID: p.ChallengeID, decision: b.Decision, moved: Number(r['Moved'] ?? 0) },
            }));
        if (ret) this.notify.fanOut(requestID, ret);
        this.changed(requestID, row['ClubID']);
        res.json({ ResultID: row['ResultID'] ?? null, ChallengeID: row['ChallengeID'] ?? null, ClubID: row['ClubID'] ?? null, Decision: row['Decision'] ?? null,
            Status: row['Status'] ?? null, ScoreText: row['ScoreText'] ?? '', Moved: Number(row['Moved'] ?? 0) });
    }

    // ================================================================================================================
    // THE CLUB'S SIDE: "Klub" › Rang-liste and the console
    // ================================================================================================================

    @Get('/clubs/:ClubID/ladders')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { CanEdit, Staff }, ladders, disputes, sections, groups }' })
    @ApiNotAcceptableResponse({ description: 'The feature (118035-118037).' })
    async clubLadders(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/ladders => validationOK' });
        const d = (await this.ladder.call(requestID, 'ClubLaddersGet', [uid(res), p.ClubID]))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, ladders: pickSet(d, 'ladders'), disputes: pickSet(d, 'disputes'), sections: pickSet(d, 'sections'), groups: pickSet(d, 'groups') });
    }

    /** A ladder, new or changed (the president, the secretary): audited. */
    @Post('/clubs/:ClubID/ladders')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ LadderID, ClubID, Created }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42225 / 42226), the values (118104), not a racket section (118105), no such ladder (118109), closed or paused club, the feature.' })
    async save(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: LadderSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/ladders => validationOK' });
        const actor = uid(res);
        const ladderID = Number(b.LadderID ?? 0);
        const groups = b.JoinScope === 'groups' ? JSON.stringify(b.GroupIDs ?? []) : null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: ladderID ? 'ladder.change' : 'ladder.add', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.ladder.call(requestID, 'LadderSave', [actor, p.ClubID, ladderID, b.SectionID, b.Name, b.JoinScope, groups,
                b.RangeUp, b.AnswerDays, b.PlayDays, b.Unanswered, b.SafeDays, b.DropPlaces, b.DropDays, b.Status ?? 'open']))['data'], 'ladder') ?? {},
            (r) => ({
                summary: `Ladder #${cellText(r['LadderID'])} of club #${String(p.ClubID)}: ${b.Name}, ${b.Status ?? 'open'}, range ${String(b.RangeUp)}, answer ${String(b.AnswerDays)} d, play ${String(b.PlayDays)} d, unanswered ${b.Unanswered}, safe ${String(b.SafeDays)} d, drop ${String(b.DropPlaces)} after ${String(b.DropDays)} d`,
                details: { clubID: p.ClubID, ladderID: Number(r['LadderID'] ?? 0), joinScope: b.JoinScope, groups: (b.GroupIDs ?? []).length },
            }));
        this.changed(requestID, p.ClubID);
        res.json({ LadderID: row['LadderID'] ?? null, ClubID: row['ClubID'] ?? null, Created: Number(row['Created'] ?? 0) });
    }
}
