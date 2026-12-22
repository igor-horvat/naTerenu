import { Response } from 'express';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { CodedException } from '../../../common/errors/codedException';
import { AuditService } from '../audit/audit.service';
import { ClubIdParam } from '../clubs/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { SlipMailWorker } from '../slips/slipMail.worker';
import { addDays } from './bookingRules';
import { PriceRule, priceRuleClash, ruleWord } from './courtPriceRules';
import {
    BlockIdParam, BookingCancelDto, BookingCreateDto, BookingIdParam, BookingNoShowDto, BookingPlayersQuery, BookingsCancelDto, BookingsMineQuery,
    BookingsRangeQuery, ClubPeriodIdParam, CourtBlockDto, CourtDayQuery, CourtIdParam, CourtPeriodDto, CourtPriceRuleDto, CourtPriceSettingsDto,
    CourtRulesDto, CourtSaveDto, PeriodIdParam, PriceRuleIdParam,
} from './dto';
import { CourtsService } from './courts.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/** 'YYYY-MM-DD HH:MM' (or with T, or :00) as the procs take a DATETIME. */
const local = (s: string): string => `${s.replace('T', ' ').slice(0, 16)}:00`;

/** A price rule as the procs send it, for priceRuleClash. */
const ruleOf = (r: Record<string, unknown>): PriceRule => ({
    RuleID: Number(r['RuleID'] ?? 0), PlaceID: r['PlaceID'] === null || r['PlaceID'] === undefined ? null : Number(r['PlaceID']),
    Label: cellText(r['Label']), Days: Number(r['Days'] ?? 0), FromTime: cellText(r['FromTime']), ToTime: cellText(r['ToTime']),
    FromDate: r['FromDate'] ? cellText(r['FromDate']).slice(0, 10) : null, ToDate: r['ToDate'] ? cellText(r['ToDate']).slice(0, 10) : null,
    MemberCents: Number(r['MemberCents'] ?? 0), GuestCents: Number(r['GuestCents'] ?? 0), LightsCents: Number(r['LightsCents'] ?? 0),
});
const dayOrNull = (d: string | null | undefined): string | null => (d ? d : null);

/** A window of days: From <= To, at most 100 days (42211). */
function windowOf(from: string, to: string): void {
    if (to < from || addDays(from, 100) < to) throw new HttpException('42211', HttpStatus.NOT_ACCEPTABLE);
}

/**
 * COURTS AND THE BOOKING CALENDAR (PLAN §4.18; task 70): the club's courts with their surface, lights and the sports they
 * serve, the opening hours in periods (the club's, a court's own), the booking rules, the board's blocks; members book a
 * court for themselves or their child, staff for anyone; never two bookings on one court at one time (BookingCreate locks
 * the court); a club event on a court blocks it by itself.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. The settings are the president's and the secretary's
 * (blocks: the board), reading them the club's staff; booking ClubAccessGet + MemberAccessCheck (own, full -- never a
 * helper); the features 'courts' and 'booking' are ClubFeatureCheck's (a club without a racket sport: 118036).
 * WHAT GOES OUT is the procs' decision (BookingCancel: only an active club): the alert on the socket and as a push.
 *
 * THE PRICES (task 71, PLAN §4.18 steps 11-16; the feature 'courtPrices'): the price rules and the billing are the president's
 * and the treasurer's (Tereni › Cijene; AUDITED, as the fees: a rule, the settings, the month's run); a priced booking freezes its
 * price and becomes a charge on the member's account (BookingCreate; per booking at once, or the month's run) -- its slip is
 * mailed by the slips' worker (kicked here); a cancel follows the late rule (BookingCancel, the staff may waive); the staff mark
 * a no-show (BookingNoShowSet). An overlapping rule is refused NAMING the rule it meets (118078 with {{rule}}: CodedException).
 */
@ApiTags('courts')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not this role (117002), not yours to book for (118062), no such booking for you (118065), no such period or block (118071).' })
@Controller()
export class CourtsController {
    private readonly logger = new Logger(CourtsController.name);

    constructor(
        private readonly courts: CourtsService,
        private readonly notify: ClubsNotifyService,
        private readonly audit: AuditService,
        private readonly slipMails: SlipMailWorker,
    ) { }

    /** A write that made charges or slips: the money screens hear it, the slips go out. */
    private afterMoney(requestID: string, clubID: number, row: Record<string, unknown>): void {
        if (Number(row['Slips'] ?? 0) > 0) this.slipMails.kick();
        if (row['ChargeID'] !== undefined || Number(row['Slips'] ?? 0) > 0) this.notify.afterClubChange(requestID, clubID, 'fees');
    }

    // ================================================================================================================
    // THE MEMBERS' SIDE (declared before /bookings/:BookingID)
    // ================================================================================================================

    @Get('/bookings/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ bookings [{ BookingID, ClubID, ClubName, PlaceID, Court, Day, StartLocal, EndLocal, StartUtc, EndUtc, ForMemberID, ForName, BookedByMe, Level, Status, CancelReason, CancelUntil, CanCancel }] }: mine and my people\'s, every club.' })
    @ApiNotAcceptableResponse({ description: 'A bad window (42211 / 117711: From..To, at most 100 days).' })
    async mine(@RequestID() requestID: string, @Query() q: BookingsMineQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET bookings/mine => validationOK' });
        windowOf(q.From, q.To);
        const d = (await this.courts.call(requestID, 'BookingsMine', [uid(res), q.From, q.To]))['data'];
        res.json({ bookings: pickSet(d, 'bookings') });
    }

    @Get('/bookings/options')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ clubs [{ ClubID, ClubName, Status, Staff, MembersSeeList }], members [{ ClubID, MemberID, Name, Surname, Level }] }: where and for whom I may book.' })
    async options(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET bookings/options => validationOK' });
        const d = (await this.courts.call(requestID, 'BookingOptionsMine', [uid(res)]))['data'];
        res.json({ clubs: pickSet(d, 'clubs'), members: pickSet(d, 'members') });
    }

    @Get('/bookings/:BookingID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ booking (with Priced, PriceCents, PriceGuest, PriceLines, BillCents, CancelLate, NoShow), players [{ Ord, MemberID, Name, Guest }], my { Staff, Mine, Level, CancelUntil, CancelHours, CanCancel, TooLate, Over, PricesOn, Billing, LateCancel, CancelLate, CanNoShow, NoShowCents }, club { ClubID, ClubName, ContactPhone, ContactEmail }, charges [{ ChargeID, For, PlanName, AmountCents, PaidCents, Status, DueDate, Reference }] }' })
    async get(@RequestID() requestID: string, @Param() p: BookingIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET bookings/:id => validationOK' });
        const d = (await this.courts.call(requestID, 'BookingGet', [uid(res), p.BookingID]))['data'];
        const booking = pickRow(d, 'booking') ?? {};
        if (typeof booking['PriceLines'] === 'string') booking['PriceLines'] = JSON.parse(booking['PriceLines']) as unknown;
        res.json({ booking, players: pickSet(d, 'players'), my: pickRow(d, 'my') ?? {}, club: pickRow(d, 'club') ?? {}, charges: pickSet(d, 'charges') });
    }

    /** Otkaži rezervaciju: the booker or the member until the rule's time; staff any time with a reason (the booker is told). */
    @Post('/bookings/:BookingID/cancel')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BookingID, ClubID, Status, Late, BillCents }: Late = inside the cancel window (the staff only), BillCents what it still owes by the club\'s rule (0 waived).' })
    @ApiNotAcceptableResponse({ description: 'Too late (118066: the club\'s contact), cancelled or over (118067), no reason (118068), closed (117003), paused (117004).' })
    async cancel(@RequestID() requestID: string, @Param() p: BookingIdParam, @Body() b: BookingCancelDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST bookings/:id/cancel => validationOK' });
        const ret = await this.courts.call(requestID, 'BookingCancel', [uid(res), p.BookingID, b.Reason ?? '', Number(b.Waive ?? 0)]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'booking') ?? {};
        const clubID = Number(row['ClubID'] ?? 0);
        this.notify.afterClubChange(requestID, clubID, 'bookings');
        this.afterMoney(requestID, clubID, row);
        res.json({ BookingID: row['BookingID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null,
            Late: Number(row['Late'] ?? 0), BillCents: Number(row['BillCents'] ?? 0) });
    }

    /** Nije došao: the staff, once the booking has started; it keeps its price, the club's no-show fee is its own charge. */
    @Post('/bookings/:BookingID/no-show')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BookingID, ClubID, NoShow, FeeChargeID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42218), not started or cancelled (118082), not staff (117002), closed (117003), paused (117004).' })
    async noShow(@RequestID() requestID: string, @Param() p: BookingIdParam, @Body() b: BookingNoShowDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST bookings/:id/no-show => validationOK' });
        const ret = await this.courts.call(requestID, 'BookingNoShowSet', [uid(res), p.BookingID, Number(b.On)]);
        const row = pickRow(ret['data'], 'booking') ?? {};
        const clubID = Number(row['ClubID'] ?? 0);
        this.notify.afterClubChange(requestID, clubID, 'bookings');
        this.afterMoney(requestID, clubID, { ...row, ChargeID: row['FeeChargeID'] });
        res.json({ BookingID: row['BookingID'] ?? null, ClubID: row['ClubID'] ?? null, NoShow: Number(row['NoShow'] ?? 0), FeeChargeID: row['FeeChargeID'] ?? null });
    }

    // ================================================================================================================
    // THE CLUB'S COURTS AND SETTINGS (the console's Tereni)
    // ================================================================================================================

    @Get('/clubs/:ClubID/courts')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { ClubID, CanEdit, CanBlock, ClubStatus, PricesOn, CanPrice }, courts, sections, rules, periods, hours, blocks }' })
    @ApiNotAcceptableResponse({ description: 'The feature is not offered (118036) or not on (118037).' })
    async courtsGet(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/courts => validationOK' });
        const d = (await this.courts.call(requestID, 'ClubCourtsGet', [uid(res), p.ClubID]))['data'];
        res.json({
            my: pickRow(d, 'my') ?? {}, courts: pickSet(d, 'courts'), sections: pickSet(d, 'sections'), rules: pickRow(d, 'rules') ?? {},
            periods: pickSet(d, 'periods'), hours: pickSet(d, 'hours'), blocks: pickSet(d, 'blocks'),
        });
    }

    /** The day's sheet: the courts with the day's hours, what takes them (names by the club's rule), the members I may book for. */
    @Get('/clubs/:ClubID/courts/day')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { ClubID, ClubName, ClubStatus, Staff, CanBlock, Day, Now, SlotMinutes, MinMinutes, MaxMinutes, DaysAhead, MaxOpen, CancelHours, MembersSeeNames, MembersSeeList, LastDay, PricesOn, Billing, DueDays, LateCancel, NoShowCents, StopOverdueCents, FiscalNotice }, courts [{ PlaceID, Name, Surface, Indoor, Lights, Bookable, Sports, OpensAt, ClosesAt, PeriodName }], busy [{ PlaceID, StartLocal, EndLocal, Kind, RefID, Mine, EventKind, Title, Players, Source, Priced, PriceCents, NoShow }], mine [{ MemberID, Name, Surname, Level, OpenCount, OverdueCents, Stopped }], priceRules [{ RuleID, PlaceID, Label, Days, FromTime, ToTime, FromDate, ToDate, MemberCents, GuestCents, LightsCents }] }' })
    @ApiNotAcceptableResponse({ description: 'The feature (118036 / 118037), the club in setup (117009).' })
    async day(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: CourtDayQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/courts/day => validationOK' });
        const d = (await this.courts.call(requestID, 'BookingDayGet', [uid(res), p.ClubID, q.Date ?? null]))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, courts: pickSet(d, 'courts'), busy: pickSet(d, 'busy'), mine: pickSet(d, 'mine'), priceRules: pickSet(d, 'priceRules') });
    }

    @Post('/clubs/:ClubID/courts')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PlaceID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42212), no name (118076), the surface or a section (118075), the name is there (117028), the feature (118036 / 118037), closed (117003), paused (117004).' })
    async courtAdd(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: CourtSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/courts => validationOK' });
        await this.courtSave(requestID, res, p.ClubID, 0, b, HttpStatus.CREATED);
    }

    @Put('/clubs/:ClubID/courts/:PlaceID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PlaceID }' })
    @ApiNotAcceptableResponse({ description: 'As POST; no such court of this club (118051).' })
    async courtChange(@RequestID() requestID: string, @Param() p: CourtIdParam, @Body() b: CourtSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/courts/:placeID => validationOK' });
        await this.courtSave(requestID, res, p.ClubID, p.PlaceID, b, HttpStatus.OK);
    }

    private async courtSave(requestID: string, res: Response, clubID: number, placeID: number, b: CourtSaveDto, status: number): Promise<void> {
        const ret = await this.courts.call(requestID, 'ClubCourtSave', [uid(res), clubID, placeID, b.Name, b.Address ?? '', b.Surface ?? '',
            Number(b.Indoor ?? 0), Number(b.Lights ?? 0), b.Bookable === undefined ? 1 : Number(b.Bookable), b.Active === undefined ? 1 : Number(b.Active),
            b.SectionIDs === undefined ? null : JSON.stringify([...new Set(b.SectionIDs.map(Number))])]);
        this.notify.afterClubChange(requestID, clubID, 'courts');
        res.status(status).json({ PlaceID: pickRow(ret['data'], 'court')?.['PlaceID'] ?? null });
    }

    @Put('/clubs/:ClubID/court-rules')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ rules { SlotMinutes, MinMinutes, MaxMinutes, DaysAhead, MaxOpen, CancelHours, MembersSeeNames } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42213), a rule out of range (118070), the feature, closed, paused.' })
    async rules(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: CourtRulesDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/court-rules => validationOK' });
        const ret = await this.courts.call(requestID, 'ClubCourtRulesSave', [uid(res), p.ClubID, b.SlotMinutes, b.MinMinutes, b.MaxMinutes, b.DaysAhead,
            b.MaxOpen, b.CancelHours, b.MembersSeeNames]);
        this.notify.afterClubChange(requestID, p.ClubID, 'courts');
        res.json({ rules: pickRow(ret['data'], 'rules') ?? {} });
    }

    @Post('/clubs/:ClubID/court-periods')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PeriodID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42211 / 42215), no such court (118051), the dates (118074), the hours (118069), the feature, closed, paused.' })
    async periodAdd(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: CourtPeriodDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/court-periods => validationOK' });
        await this.periodSave(requestID, res, p.ClubID, 0, b, HttpStatus.CREATED);
    }

    @Put('/clubs/:ClubID/court-periods/:PeriodID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PeriodID }' })
    @ApiNotAcceptableResponse({ description: 'As POST; no such period (118071).' })
    async periodChange(@RequestID() requestID: string, @Param() p: ClubPeriodIdParam, @Body() b: CourtPeriodDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/court-periods/:periodID => validationOK' });
        await this.periodSave(requestID, res, p.ClubID, p.PeriodID, b, HttpStatus.OK);
    }

    private async periodSave(requestID: string, res: Response, clubID: number, periodID: number, b: CourtPeriodDto, status: number): Promise<void> {
        const hours = b.Hours.map((h) => ({ Weekday: Number(h.Weekday), OpensAt: h.OpensAt, ClosesAt: h.ClosesAt }));
        const ret = await this.courts.call(requestID, 'ClubCourtPeriodSave', [uid(res), clubID, periodID, Number(b.PlaceID ?? 0), b.Name, b.FromDate, b.ToDate,
            JSON.stringify(hours)]);
        this.notify.afterClubChange(requestID, clubID, 'courts');
        res.status(status).json({ PeriodID: pickRow(ret['data'], 'period')?.['PeriodID'] ?? null });
    }

    @Delete('/court-periods/:PeriodID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PeriodID, ClubID }' })
    async periodDelete(@RequestID() requestID: string, @Param() p: PeriodIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE court-periods/:id => validationOK' });
        const row = pickRow((await this.courts.call(requestID, 'ClubCourtPeriodDelete', [uid(res), p.PeriodID]))['data'], 'period') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'courts');
        res.json({ PeriodID: row['PeriodID'] ?? null, ClubID: row['ClubID'] ?? null });
    }

    /** The board's block; the bookings already under it come back for the board to cancel with a reason. */
    @Post('/clubs/:ClubID/court-blocks')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BlockID, bookingClashes [{ BookingID, PlaceID, Court, StartLocal, EndLocal, ForName, BookedByName, Source }] }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42211 / 42215), no such court (118051), the times (118072), the feature, closed, paused.' })
    async blockAdd(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: CourtBlockDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/court-blocks => validationOK' });
        const repeat = Number(b.RepeatDays ?? 0);
        const ret = await this.courts.call(requestID, 'ClubCourtBlockAdd', [uid(res), p.ClubID, Number(b.PlaceID ?? 0), b.Reason, local(b.StartLocal), local(b.EndLocal),
            repeat, repeat ? (b.RepeatUntil ?? null) : null]);
        this.notify.afterClubChange(requestID, p.ClubID, 'bookings');
        res.status(HttpStatus.CREATED).json({ BlockID: pickRow(ret['data'], 'block')?.['BlockID'] ?? null, bookingClashes: pickSet(ret['data'], 'bookingClashes') });
    }

    @Delete('/court-blocks/:BlockID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BlockID, ClubID }' })
    async blockRemove(@RequestID() requestID: string, @Param() p: BlockIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE court-blocks/:id => validationOK' });
        const row = pickRow((await this.courts.call(requestID, 'CourtBlockRemove', [uid(res), p.BlockID]))['data'], 'block') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'bookings');
        res.json({ BlockID: row['BlockID'] ?? null, ClubID: row['ClubID'] ?? null });
    }

    // ================================================================================================================
    // BOOKINGS OF THE CLUB
    // ================================================================================================================

    @Get('/clubs/:ClubID/bookings')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ courts, bookings [{ BookingID, PlaceID, Court, StartLocal, EndLocal, ForMemberID, ForName, Players, BookedByName, Source, Status, CancelledBy, CancelledByName, CancelReason, CreatedAt, Priced, PriceCents, PriceGuest, BillCents, CancelLate, NoShow, ChargeStatus }], busy [events and blocks] }: the club\'s staff.' })
    @ApiNotAcceptableResponse({ description: 'A bad window (42211 / 117711), the feature (118036 / 118037).' })
    async list(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: BookingsRangeQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/bookings => validationOK' });
        windowOf(q.From, q.To);
        const d = (await this.courts.call(requestID, 'ClubBookingsList', [uid(res), p.ClubID, q.From, q.To, Number(q.PlaceID ?? 0)]))['data'];
        res.json({ courts: pickSet(d, 'courts'), bookings: pickSet(d, 'bookings'), busy: pickSet(d, 'busy') });
    }

    @Get('/clubs/:ClubID/bookings/players')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ players [{ MemberID, Name, Surname }] }: names only; members get the members\' list as members see it (118073 while it is closed).' })
    async players(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: BookingPlayersQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/bookings/players => validationOK' });
        const d = (await this.courts.call(requestID, 'BookingPlayersFind', [uid(res), p.ClubID, q.Q]))['data'];
        res.json({ players: pickSet(d, 'players') });
    }

    /** Rezerviraj: never two bookings on one court at one time (the proc locks the court). */
    @Post('/clubs/:ClubID/bookings')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BookingID, ClubID, Priced, PriceCents, BillCents, ChargeID }: the price frozen (task 71), the charge when billed per booking.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42210 / 42211 / 42214), the overdue stop (118080), no such court (118051), not bookable (118052), the times (118053), the length (118054), the past (118055), too far ahead (118056), the hours (118057), taken (118058), an event (118059), a block (118060), the open bookings (118061), not a current member (118063), a player (118064), the list closed (118073), a name (118076), the setup (117009), closed (117003), paused (117004), the feature (118036 / 118037).' })
    async create(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: BookingCreateDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/bookings => validationOK' });
        const players = (b.Players ?? []).map((x) => (x.MemberID ? { MemberID: Number(x.MemberID) } : { Name: String(x.Name ?? '') }));
        const ret = await this.courts.call(requestID, 'BookingCreate', [uid(res), p.ClubID, b.PlaceID, local(b.StartLocal), local(b.EndLocal),
            Number(b.ForMemberID ?? 0), b.ForName ?? '', JSON.stringify(players)]);
        this.notify.afterClubChange(requestID, p.ClubID, 'bookings');
        const row = pickRow(ret['data'], 'booking') ?? {};
        if (row['ChargeID']) this.afterMoney(requestID, p.ClubID, row);
        res.status(HttpStatus.CREATED).json({ BookingID: row['BookingID'] ?? null, ClubID: row['ClubID'] ?? null, Priced: Number(row['Priced'] ?? 0),
            PriceCents: Number(row['PriceCents'] ?? 0), BillCents: Number(row['BillCents'] ?? 0), ChargeID: row['ChargeID'] ?? null });
    }

    /**
     * The clash warning's "Otkaži rezervacije": each through BookingCancel with the board's reason (the bookers are told). The club
     * cancels for its own event or block, so a late cancel owes nothing (Waive 1, task 71).
     */
    @Post('/clubs/:ClubID/bookings/cancel')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ cancelled [BookingID], refused [{ BookingID, Code }] }' })
    async cancelMany(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: BookingsCancelDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/bookings/cancel => validationOK' });
        const cancelled: number[] = [];
        const refused: { BookingID: number; Code: string }[] = [];
        for (const id of [...new Set(b.BookingIDs.map(Number))]) {
            try {
                const ret = await this.courts.call(requestID, 'BookingCancel', [uid(res), id, b.Reason, 1]);
                const row = pickRow(ret['data'], 'booking') ?? {};
                if (Number(row['ClubID'] ?? 0) !== p.ClubID) {
                    refused.push({ BookingID: id, Code: '118065' });
                    continue;
                }
                this.notify.fanOut(requestID, ret);
                this.afterMoney(requestID, p.ClubID, row);
                cancelled.push(id);
            } catch (err) {
                if (!(err instanceof HttpException)) throw err;
                refused.push({ BookingID: id, Code: String(err.message) });
            }
        }
        this.notify.afterClubChange(requestID, p.ClubID, 'bookings');
        res.json({ cancelled, refused });
    }

    // ================================================================================================================
    // THE PRICES (the console's Tereni › Cijene; task 71)
    // ================================================================================================================

    @Get('/clubs/:ClubID/court-prices')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { ClubID, ClubName, ClubStatus, CanPrice, CanWrite, FiscalNotice, ChargeRunDay, Today, RunBefore }, rules [{ RuleID, PlaceID, Court, Label, Days, FromTime, ToTime, FromDate, ToDate, MemberCents, GuestCents, LightsCents }], settings { Billing, DueDays, LateCancel, NoShowCents, StopOverdueCents }, pending [{ MemberID, Name, Period, Bookings, Minutes, Cents, Ready }], charges [the last 100 court charges] }: the president and the treasurer.' })
    @ApiNotAcceptableResponse({ description: 'The feature (118036 / 118037).' })
    async pricesGet(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/court-prices => validationOK' });
        const d = (await this.courts.call(requestID, 'ClubCourtPricesGet', [uid(res), p.ClubID]))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, rules: pickSet(d, 'rules'), settings: pickRow(d, 'settings') ?? {}, pending: pickSet(d, 'pending'), charges: pickSet(d, 'charges') });
    }

    @Post('/clubs/:ClubID/court-prices')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RuleID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42216), the rule\'s data (118077), it overlaps a rule (118078, params { rule }), no such court (118051), the feature, closed, paused.' })
    async priceAdd(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: CourtPriceRuleDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/court-prices => validationOK' });
        await this.priceSave(requestID, res, p.ClubID, 0, b, HttpStatus.CREATED);
    }

    @Put('/clubs/:ClubID/court-prices/:RuleID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RuleID }' })
    @ApiNotAcceptableResponse({ description: 'As POST; no such rule (118081).' })
    async priceChange(@RequestID() requestID: string, @Param() p: PriceRuleIdParam, @Body() b: CourtPriceRuleDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/court-prices/:ruleID => validationOK' });
        await this.priceSave(requestID, res, p.ClubID, p.RuleID, b, HttpStatus.OK);
    }

    private async priceSave(requestID: string, res: Response, clubID: number, ruleID: number, b: CourtPriceRuleDto, status: number): Promise<void> {
        const actor = uid(res);
        const rule: PriceRule = {
            RuleID: ruleID, PlaceID: Number(b.PlaceID ?? 0) || null, Label: b.Label ?? '', Days: Number(b.Days), FromTime: b.FromTime, ToTime: b.ToTime,
            FromDate: dayOrNull(b.FromDate), ToDate: dayOrNull(b.ToDate), MemberCents: Number(b.MemberCents), GuestCents: Number(b.GuestCents),
            LightsCents: Number(b.LightsCents ?? 0),
        };
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: ruleID ? 'courts.price-change' : 'courts.price-add', targetType: 'club', targetID: clubID },
            async () => {
                try {
                    return pickRow((await this.courts.call(requestID, 'ClubCourtPriceRuleSave', [actor, clubID, ruleID, Number(b.PlaceID ?? 0), rule.Label,
                        rule.Days, rule.FromTime, rule.ToTime, rule.FromDate, rule.ToDate, rule.MemberCents, rule.GuestCents, rule.LightsCents]))['data'], 'rule') ?? {};
                } catch (err) {
                    // the overlap: say WHICH rule it meets (the proc refuses with the code only)
                    if (err instanceof HttpException && err.message === '118078') {
                        const d = (await this.courts.call(requestID, 'ClubCourtPricesGet', [actor, clubID]))['data'];
                        const met = priceRuleClash(pickSet(d, 'rules').map(ruleOf), rule);
                        throw new CodedException(118078, { rule: met ? ruleWord(met) : '?' });
                    }
                    throw err;
                }
            },
            (r) => ({
                summary: `Court price rule #${cellText(r['RuleID'])} of club #${String(clubID)} ${ruleID ? 'changed' : 'added'}: days ${String(rule.Days)}, ${rule.FromTime}-${rule.ToTime}, ${rule.FromDate ?? '…'}..${rule.ToDate ?? '…'}, member ${String(rule.MemberCents)} / guest ${String(rule.GuestCents)} / lights ${String(rule.LightsCents)} cents an hour`,
                details: { clubID, ruleID: Number(r['RuleID'] ?? 0), placeID: rule.PlaceID },
            }));
        this.notify.afterClubChange(requestID, clubID, 'courts');
        res.status(status).json({ RuleID: row['RuleID'] ?? null });
    }

    @Delete('/clubs/:ClubID/court-prices/:RuleID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RuleID }: the bookings it priced keep their price.' })
    @ApiNotAcceptableResponse({ description: 'No such rule (118081), the feature, closed, paused.' })
    async priceDelete(@RequestID() requestID: string, @Param() p: PriceRuleIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE clubs/:id/court-prices/:ruleID => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'courts.price-delete', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.courts.call(requestID, 'ClubCourtPriceRuleDelete', [actor, p.ClubID, p.RuleID]))['data'], 'rule') ?? {},
            () => ({ summary: `Court price rule #${String(p.RuleID)} of club #${String(p.ClubID)} deleted`, details: { clubID: p.ClubID, ruleID: p.RuleID } }));
        this.notify.afterClubChange(requestID, p.ClubID, 'courts');
        res.json({ RuleID: row['RuleID'] ?? null });
    }

    @Put('/clubs/:ClubID/court-price-settings')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ settings { Billing, DueDays, LateCancel, NoShowCents, StopOverdueCents } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42217), the settings (118079), the feature, closed, paused.' })
    async priceSettings(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: CourtPriceSettingsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/court-price-settings => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'courts.price-settings', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.courts.call(requestID, 'ClubCourtPriceSettingsSave', [actor, p.ClubID, b.Billing, b.DueDays, b.LateCancel,
                b.NoShowCents, b.StopOverdueCents]))['data'], 'settings') ?? {},
            (r) => ({
                summary: `Court billing of club #${String(p.ClubID)}: ${cellText(r['Billing'])}, due in ${cellText(r['DueDays'])} days, late cancel ${cellText(r['LateCancel'])}, no-show ${cellText(r['NoShowCents'])} cents, stop above ${cellText(r['StopOverdueCents'])} cents`,
                details: { clubID: p.ClubID },
            }));
        this.notify.afterClubChange(requestID, p.ClubID, 'courts');
        res.json({ settings: row });
    }

    /** Obračunaj tereni: the month's charges now (what the daily step does from the club's day); a second run adds nothing. */
    @Post('/clubs/:ClubID/court-charges/run')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, Charges, Cents, Slips }' })
    @ApiNotAcceptableResponse({ description: 'The feature (118036 / 118037), closed (117003), paused (117004).' })
    async chargesRun(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/court-charges/run => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'courts.charges-run', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.courts.call(requestID, 'ClubCourtChargesRun', [actor, p.ClubID]))['data'], 'run') ?? {},
            (r) => ({
                summary: `Court charges of club #${String(p.ClubID)}: ${cellText(r['Charges'])} charge(s), ${cellText(r['Cents'])} cents`,
                details: { clubID: p.ClubID, charges: Number(r['Charges'] ?? 0), cents: Number(r['Cents'] ?? 0), slips: Number(r['Slips'] ?? 0) },
            }));
        if (Number(row['Charges'] ?? 0) > 0) {
            if (Number(row['Slips'] ?? 0) > 0) this.slipMails.kick();
            this.notify.afterClubChange(requestID, p.ClubID, 'fees');
        }
        res.json({ ClubID: p.ClubID, Charges: Number(row['Charges'] ?? 0), Cents: Number(row['Cents'] ?? 0), Slips: Number(row['Slips'] ?? 0) });
    }
}
