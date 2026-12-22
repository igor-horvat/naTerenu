import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { ClubIdParam } from '../clubs/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { attachmentHeader } from '../members/membersRegister';
import { SlipMailWorker } from '../slips/slipMail.worker';
import {
    ClubTypeIdParam, LessonBookDto, LessonCancelDto, LessonCoachDto, LessonFreeQuery, LessonHoursQuery, LessonIdParam, LessonMarkDto,
    LessonPackCancelDto, LessonSettingsDto, LessonSlotRemoveDto, LessonSlotsDto, LessonsRangeQuery, LessonTypeDto, PackIdParam, SlotIdParam,
} from './dto';
import { addDays, hoursCsv, type HoursRow } from './lessonRules';
import { LessonsService } from './lessons.service';

type Decoded = { userID?: unknown; jti?: unknown };
const uid = (res: Response): number => Number((res.locals as { decoded?: Decoded }).decoded?.userID ?? 0);
/** The session's id (the token's jti): the sensitive-data log finds the app by it (MedicalLessonStatus). */
const jtiOf = (res: Response): string => cellText((res.locals as { decoded?: Decoded }).decoded?.jti).slice(0, 36);
/** 'YYYY-MM-DD HH:MM' (or with T, or :00) as the procs take a DATETIME. */
const local = (s: string): string => `${s.replace('T', ' ').slice(0, 16)}:00`;

/** A window of days: From <= To, at most `max` days (42221; the procs again: 118087). */
function windowOf(from: string, to: string, max: number): void {
    if (to < from || addDays(from, max) < to) throw new HttpException('42221', HttpStatus.NOT_ACCEPTABLE);
}

/**
 * PRIVATE LESSONS WITH A COACH (PLAN §4.19; task 72): the board marks who gives them (Daje privatne sate), the coach (or the board)
 * sets the types with their packs and opens free times -- one-off or weekly, on a court (which the slot then HOLDS: task 70's rules,
 * BookingCreate refuses it) or without one --, a member books one for themselves or their child (never as a helper), from a pack or
 * not, and the coach marks it Održan / Nije došao; the money is the member's account (task 71's charges and slips); the coach hours
 * per month, with a CSV.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. A minor's lesson needs the coach's clearance (the rules of tasks 21 and
 * 25: LessonCoachMinorsOk; the refusal 118094 names none of it); the coach's own page says why. WHAT GOES OUT is the procs' decision
 * (only an active club: ClubSendCheck): the alerts on the socket and as a push. The settings, the types' prices, the coach mark and a
 * pack's cancel are AUDITED (as the court prices).
 */
@ApiTags('lessons')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not this role (117002), no such slot (118090), lesson (118096) or pack (118101) for you, not yours to book for (118103).' })
@Controller()
export class LessonsController {
    private readonly logger = new Logger(LessonsController.name);

    constructor(
        private readonly lessons: LessonsService,
        private readonly notify: ClubsNotifyService,
        private readonly audit: AuditService,
        private readonly slipMails: SlipMailWorker,
    ) { }

    /** A write that made or dropped charges or slips: the money screens hear it, the slips go out. */
    private afterMoney(requestID: string, clubID: number, slips: number): void {
        if (slips > 0) this.slipMails.kick();
        this.notify.afterClubChange(requestID, clubID, 'fees');
    }

    // ================================================================================================================
    // THE MEMBERS' SIDE (declared before /lessons/:LessonID)
    // ================================================================================================================

    @Get('/lessons/options')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ clubs, members, coaches, types, offers, packs }: where, with whom and for whom I may book a lesson (LessonOptionsMine).' })
    async options(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET lessons/options => validationOK' });
        const d = (await this.lessons.call(requestID, 'LessonOptionsMine', [uid(res)]))['data'];
        res.json({ clubs: pickSet(d, 'clubs'), members: pickSet(d, 'members'), coaches: pickSet(d, 'coaches'), types: pickSet(d, 'types'),
            offers: pickSet(d, 'offers'), packs: pickSet(d, 'packs') });
    }

    @Get('/lessons/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ lessons [{ LessonID, ClubID, ClubName, Role, MemberID, ForName, TypeName, CoachName, PlaceName, StartLocal, EndLocal, Status, Players, PackLeft }] }: Raspored\'s lessons -- my people\'s and, for a coach, the ones I give.' })
    @ApiNotAcceptableResponse({ description: 'A bad window (42221 / 118087: at most 62 days).' })
    async mine(@RequestID() requestID: string, @Query() q: LessonsRangeQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET lessons/mine => validationOK' });
        windowOf(q.From, q.To, 62);
        const d = (await this.lessons.call(requestID, 'LessonsMine', [uid(res), q.From, q.To]))['data'];
        res.json({ lessons: pickSet(d, 'lessons') });
    }

    /** Rezerviraj: one seat of a lesson in a coach's free time (the first makes the lesson). The coach is told. */
    @Post('/lessons')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ LessonID, LessonPlayerID, ClubID, PackID, PackLeft, PriceCents, BillCents, ChargeID, PackChargeID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42219 / 42223), the type (118085), the coach (118084), taken (118092), already in it (118093), a minor\'s coach (118094), the pack (118095), started (118055), setup (117009), closed, paused, the feature.' })
    async book(@RequestID() requestID: string, @Body() b: LessonBookDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST lessons => validationOK' });
        if (Number(b.PackID ?? 0) > 0 && Number(b.OfferID ?? 0) > 0) throw new HttpException('42223', HttpStatus.NOT_ACCEPTABLE);
        const ret = await this.lessons.call(requestID, 'LessonBook', [uid(res), b.SlotID, b.TypeID, b.ForMemberID, Number(b.PackID ?? 0), Number(b.OfferID ?? 0)]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'lesson') ?? {};
        const clubID = Number(row['ClubID'] ?? 0);
        this.notify.afterClubChange(requestID, clubID, 'lessons');
        this.afterMoney(requestID, clubID, Number(row['Slips'] ?? 0));
        res.json({ LessonID: row['LessonID'] ?? null, LessonPlayerID: row['LessonPlayerID'] ?? null, ClubID: row['ClubID'] ?? null,
            PackID: row['PackID'] ?? null, PackLeft: row['PackLeft'] ?? null, PriceCents: Number(row['PriceCents'] ?? 0),
            BillCents: Number(row['BillCents'] ?? 0), ChargeID: row['ChargeID'] ?? null, PackChargeID: Number(row['PackChargeID'] ?? 0) || null });
    }

    @Get('/lessons/:LessonID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ lesson, my { Staff, IsCoach, CanCancel, CancelUntil, CanCancelAny, CanMark, CancelHours, LateCancel }, players, club { ClubID, ClubName, ContactPhone, ContactEmail }, charges }' })
    async get(@RequestID() requestID: string, @Param() p: LessonIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET lessons/:id => validationOK' });
        const d = (await this.lessons.call(requestID, 'LessonGet', [uid(res), p.LessonID]))['data'];
        res.json({ lesson: pickRow(d, 'lesson') ?? {}, my: pickRow(d, 'my') ?? {}, players: pickSet(d, 'players'), club: pickRow(d, 'club') ?? {},
            charges: pickSet(d, 'charges') });
    }

    /** Otkaži sat: a member's adult their player's place until the club's time; the coach or the board any time, with a reason. */
    @Post('/lessons/:LessonID/cancel')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ LessonID, ClubID, Status, Cancelled, Late }' })
    @ApiNotAcceptableResponse({ description: 'Too late (118097: the club\'s contact), cancelled or over (118098), no reason (118068), closed (117003), paused (117004).' })
    async cancel(@RequestID() requestID: string, @Param() p: LessonIdParam, @Body() b: LessonCancelDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST lessons/:id/cancel => validationOK' });
        const ret = await this.lessons.call(requestID, 'LessonCancel', [uid(res), p.LessonID, Number(b.MemberID ?? 0), b.Reason ?? '', Number(b.Waive ?? 0)]);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'lesson') ?? {};
        const clubID = Number(row['ClubID'] ?? 0);
        this.notify.afterClubChange(requestID, clubID, 'lessons');
        this.afterMoney(requestID, clubID, Number(row['Slips'] ?? 0));
        res.json({ LessonID: row['LessonID'] ?? null, ClubID: row['ClubID'] ?? null, Status: row['Status'] ?? null,
            Cancelled: Number(row['Cancelled'] ?? 0), Late: Number(row['Late'] ?? 0) });
    }

    /** Održan / Nije došao (or taken back): the lesson's coach, the president or the secretary, once it started. */
    @Post('/lessons/:LessonID/mark')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ LessonPlayerID, MemberID, Outcome, BillCents, ChargeID, FeeChargeID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42224), not started, cancelled or no such player (118099), closed (117003), paused (117004).' })
    async mark(@RequestID() requestID: string, @Param() p: LessonIdParam, @Body() b: LessonMarkDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST lessons/:id/mark => validationOK' });
        const ret = await this.lessons.call(requestID, 'LessonMark', [uid(res), p.LessonID, b.MemberID, b.Outcome]);
        const row = pickRow(ret['data'], 'player') ?? {};
        const d = (await this.lessons.call(requestID, 'LessonGet', [uid(res), p.LessonID]))['data'];
        const clubID = Number(pickRow(d, 'lesson')?.['ClubID'] ?? 0);
        this.notify.afterClubChange(requestID, clubID, 'lessons');
        this.afterMoney(requestID, clubID, Number(row['Slips'] ?? 0));
        res.json({ LessonPlayerID: row['LessonPlayerID'] ?? null, MemberID: row['MemberID'] ?? null, Outcome: cellText(row['Outcome']),
            BillCents: Number(row['BillCents'] ?? 0), ChargeID: row['ChargeID'] ?? null, FeeChargeID: row['FeeChargeID'] ?? null });
    }

    /** The players' medical icons on the lesson's page (the coach of the lesson, the president, the secretary): LOGGED by the proc. */
    @Get('/lessons/:LessonID/medical')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { CanSee, Role }, members [{ MemberID, Status, Icon, FitUntil, DueBy, DaysLeft, Unconfirmed }] }' })
    async medical(@RequestID() requestID: string, @Param() p: LessonIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET lessons/:id/medical => validationOK' });
        const d = (await this.lessons.call(requestID, 'MedicalLessonStatus', [uid(res), p.LessonID, jtiOf(res)]))['data'];
        res.json({ my: pickRow(d, 'my') ?? { CanSee: 0 }, members: pickSet(d, 'members') });
    }

    @Get('/clubs/:ClubID/lessons/free')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ slots [{ SlotID, StartLocal, EndLocal, PlaceID, PlaceName, LessonID, SeatsLeft }] }: Kada? -- a coach\'s free times for one type.' })
    @ApiNotAcceptableResponse({ description: 'A bad window (42221 / 118087), the coach (118084), the type (118085), a minor\'s coach (118094).' })
    async free(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: LessonFreeQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/lessons/free => validationOK' });
        windowOf(q.From, q.To, 62);
        const d = (await this.lessons.call(requestID, 'LessonFreeGet', [uid(res), p.ClubID, q.CoachUserID, q.TypeID, Number(q.ForMemberID ?? 0), q.From, q.To]))['data'];
        res.json({ slots: pickSet(d, 'slots') });
    }

    // ================================================================================================================
    // THE COACH'S SIDE (Klub › Privatni sati, Moj profil trenera)
    // ================================================================================================================

    @Get('/clubs/:ClubID/lessons/me')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ me { CoachUserID, GivesLessons, MinorsOk, MinorsWhy, ClubStatus }, slots, types, offers, places, month { Month, Held, NoShow, Unmarked, Minutes } }: my own.' })
    async me(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: LessonsRangeQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/lessons/me => validationOK' });
        windowOf(q.From, q.To, 62);
        const d = (await this.lessons.call(requestID, 'LessonsCoachGet', [uid(res), p.ClubID, q.From, q.To]))['data'];
        res.json({ me: pickRow(d, 'me') ?? {}, slots: pickSet(d, 'slots'), types: pickSet(d, 'types'), offers: pickSet(d, 'offers'),
            places: pickSet(d, 'places'), month: pickRow(d, 'month') ?? {} });
    }

    /** Otvori termine: the coach's own (or the board's for a coach); any taken week refuses the whole call. */
    @Post('/clubs/:ClubID/lessons/slots')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Created, SeriesID, FirstSlotID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42221), the times (118087), the court taken or closed (118088), the coach\'s own slot (118089), no such court (118051), not a coach who gives lessons (118084).' })
    async open(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: LessonSlotsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/lessons/slots => validationOK' });
        const ret = await this.lessons.call(requestID, 'LessonSlotsOpen', [uid(res), p.ClubID, b.CoachUserID, Number(b.PlaceID ?? 0),
            local(b.StartLocal), local(b.EndLocal), Number(b.SlotMinutes ?? 0), b.RepeatUntil ?? null]);
        const row = pickRow(ret['data'], 'slots') ?? {};
        this.notify.afterClubChange(requestID, p.ClubID, 'bookings');
        res.json({ Created: Number(row['Created'] ?? 0), SeriesID: row['SeriesID'] ?? null, FirstSlotID: row['FirstSlotID'] ?? null });
    }

    @Post('/lesson-slots/:SlotID/remove')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Removed }' })
    @ApiNotAcceptableResponse({ description: 'A lesson is booked in it (118091), closed (117003), paused (117004).' })
    async removeSlot(@RequestID() requestID: string, @Param() p: SlotIdParam, @Body() b: LessonSlotRemoveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST lesson-slots/:id/remove => validationOK' });
        const ret = await this.lessons.call(requestID, 'LessonSlotRemove', [uid(res), p.SlotID, Number(b.Series ?? 0)]);
        res.json({ Removed: Number(pickRow(ret['data'], 'slots')?.['Removed'] ?? 0) });
    }

    @Post('/clubs/:ClubID/lesson-types')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TypeID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42220), the values (118086), not a coach of the club (118084), closed, paused, the feature.' })
    async typeAdd(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: LessonTypeDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/lesson-types => validationOK' });
        res.json(await this.typeSave(requestID, uid(res), p.ClubID, 0, b));
    }

    @Put('/clubs/:ClubID/lesson-types/:TypeID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TypeID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42220), the values (118086), no such type for you (118085), closed, paused, the feature.' })
    async typeChange(@RequestID() requestID: string, @Param() p: ClubTypeIdParam, @Body() b: LessonTypeDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/lesson-types/:typeID => validationOK' });
        res.json(await this.typeSave(requestID, uid(res), p.ClubID, p.TypeID, b));
    }

    /** A type's price is the club's money: audited, as the court prices. */
    private async typeSave(requestID: string, actor: number, clubID: number, typeID: number, b: LessonTypeDto): Promise<{ TypeID: unknown }> {
        const offers = (b.Offers ?? []).map((o) => ({ OfferID: Number(o.OfferID ?? 0) || null, Lessons: o.Lessons, PriceCents: o.PriceCents, ValidWeeks: o.ValidWeeks }));
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: typeID ? 'lessons.type-change' : 'lessons.type-add', targetType: 'club', targetID: clubID },
            async () => pickRow((await this.lessons.call(requestID, 'LessonTypeSave', [actor, clubID, typeID, Number(b.CoachUserID ?? 0), b.Name, b.Minutes,
                b.MaxPlayers, b.PriceCents, Number(b.Active ?? 1), JSON.stringify(offers)]))['data'], 'type') ?? {},
            (r) => ({
                summary: `Lesson type #${cellText(r['TypeID'])} of club #${String(clubID)}: ${b.Name}, ${String(b.Minutes)} min, ${String(b.MaxPlayers)} player(s), ${String(b.PriceCents)} cents, ${String(offers.length)} pack(s)`,
                details: { clubID, typeID: Number(r['TypeID'] ?? 0), packs: offers.length },
            }));
        this.notify.afterClubChange(requestID, clubID, 'lessons');
        return { TypeID: row['TypeID'] ?? null };
    }

    // ================================================================================================================
    // THE BOARD'S SIDE (the console's Privatni sati)
    // ================================================================================================================

    @Get('/clubs/:ClubID/lessons')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { CanCoaches, CanSettings, CanTypes, SeesMinors }, coaches, types, offers, settings, packs, places }' })
    async club(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/lessons => validationOK' });
        const d = (await this.lessons.call(requestID, 'ClubLessonsGet', [uid(res), p.ClubID]))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, coaches: pickSet(d, 'coaches'), types: pickSet(d, 'types'), offers: pickSet(d, 'offers'),
            settings: pickRow(d, 'settings') ?? {}, packs: pickSet(d, 'packs'), places: pickSet(d, 'places') });
    }

    @Get('/clubs/:ClubID/lessons/list')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ lessons, players }: the club\'s lessons in a window (the board every coach\'s, a coach their own).' })
    async list(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: LessonsRangeQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/lessons/list => validationOK' });
        windowOf(q.From, q.To, 93);
        const d = (await this.lessons.call(requestID, 'ClubLessonsList', [uid(res), p.ClubID, q.From, q.To, Number(q.CoachUserID ?? 0)]))['data'];
        res.json({ lessons: pickSet(d, 'lessons'), players: pickSet(d, 'players') });
    }

    @Get('/clubs/:ClubID/lessons/hours')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ hours [{ CoachUserID, CoachName, Month, Held, Minutes, Players, NoShow, Unmarked, Cancelled }] }' })
    async hours(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: LessonHoursQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/lessons/hours => validationOK' });
        const d = (await this.lessons.call(requestID, 'ClubLessonHours', [uid(res), p.ClubID, q.Month, Number(q.CoachUserID ?? 0)]))['data'];
        res.json({ hours: pickSet(d, 'hours') });
    }

    @Get('/clubs/:ClubID/lessons/hours.csv')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The coach hours as CSV (text/csv; UTF-8 with a BOM, ";").' })
    async hoursFile(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: LessonHoursQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/lessons/hours.csv => validationOK' });
        const d = (await this.lessons.call(requestID, 'ClubLessonHours', [uid(res), p.ClubID, q.Month, Number(q.CoachUserID ?? 0)]))['data'];
        const rows: HoursRow[] = pickSet(d, 'hours').map((r) => ({
            CoachName: cellText(r['CoachName']), Month: cellText(r['Month']), Held: Number(r['Held'] ?? 0), Minutes: Number(r['Minutes'] ?? 0),
            Players: Number(r['Players'] ?? 0), NoShow: Number(r['NoShow'] ?? 0), Unmarked: Number(r['Unmarked'] ?? 0), Cancelled: Number(r['Cancelled'] ?? 0),
        }));
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', attachmentHeader(`sati-trenera-${q.Month.slice(0, 4)}-${q.Month.slice(4, 6)}.csv`));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(hoursCsv(rows));
    }

    /** Daje privatne sate: the president or the secretary. Taken away, the coach's future free times go. */
    @Put('/clubs/:ClubID/lesson-coaches')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ CoachUserID, GivesLessons, SlotsRemoved }' })
    @ApiNotAcceptableResponse({ description: 'Not a coach of the club (118084), closed, paused, the feature.' })
    async coachSet(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: LessonCoachDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/lesson-coaches => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'lessons.coach', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.lessons.call(requestID, 'ClubLessonCoachSet', [actor, p.ClubID, b.CoachUserID, b.Gives]))['data'], 'coach') ?? {},
            (r) => ({
                summary: `Coach #${String(b.CoachUserID)} of club #${String(p.ClubID)} ${b.Gives ? 'gives' : 'no longer gives'} private lessons (${cellText(r['SlotsRemoved'])} free time(s) removed)`,
                details: { clubID: p.ClubID, coachUserID: b.CoachUserID, gives: b.Gives },
            }));
        this.notify.afterClubChange(requestID, p.ClubID, 'lessons');
        res.json({ CoachUserID: row['CoachUserID'] ?? null, GivesLessons: Number(row['GivesLessons'] ?? 0), SlotsRemoved: Number(row['SlotsRemoved'] ?? 0) });
    }

    @Put('/clubs/:ClubID/lesson-settings')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ settings { BillAt, DueDays, CancelHours, LateCancel, NoShowCents } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42222), the settings (118100), the feature, closed, paused.' })
    async settings(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: LessonSettingsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/lesson-settings => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'lessons.settings', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.lessons.call(requestID, 'ClubLessonSettingsSave', [actor, p.ClubID, b.BillAt, b.DueDays, b.CancelHours,
                b.LateCancel, b.NoShowCents]))['data'], 'settings') ?? {},
            (r) => ({
                summary: `Lesson billing of club #${String(p.ClubID)}: ${cellText(r['BillAt'])}, due in ${cellText(r['DueDays'])} days, cancel ${cellText(r['CancelHours'])} h before, late ${cellText(r['LateCancel'])}, no-show ${cellText(r['NoShowCents'])} cents`,
                details: { clubID: p.ClubID },
            }));
        this.notify.afterClubChange(requestID, p.ClubID, 'lessons');
        res.json({ settings: row });
    }

    /** A pack goes back while none of its lessons was used: its charge goes with it (the president or the treasurer). */
    @Post('/lesson-packs/:PackID/cancel')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PackID, Status }' })
    @ApiNotAcceptableResponse({ description: 'A lesson was used (118102), no reason (118068), closed, paused.' })
    async packCancel(@RequestID() requestID: string, @Param() p: PackIdParam, @Body() b: LessonPackCancelDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST lesson-packs/:id/cancel => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'lessons.pack-cancel', targetType: 'lessonPack', targetID: p.PackID },
            async () => pickRow((await this.lessons.call(requestID, 'LessonPackCancel', [actor, p.PackID, b.Reason]))['data'], 'pack') ?? {},
            () => ({ summary: `Lesson pack #${String(p.PackID)} cancelled`, details: { packID: p.PackID } }));
        res.json({ PackID: row['PackID'] ?? null, Status: row['Status'] ?? null });
    }
}
