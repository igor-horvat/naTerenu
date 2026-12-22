import { Response } from 'express';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { ClubIdParam } from '../clubs/dto';
import { MAX_RANGE_DAYS, checkEventTimes, daysBetween, normLocal } from './calendarRules';
import {
    EventCancelDto, EventDataDto, EventDayQuery, EventIdParam, EventReplyDto, EventRestoreDto, EventUpdateDto, EventsMineQuery, EventsRangeQuery,
    GroupIdParamEvents,
} from './dto';
import { CalendarService, type EventFields } from './calendar.service';
import { EventNoticesService } from './eventNotices.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/** A window of days the lists take: From <= To, at most 100 days (42132). */
function windowOf(from: string, to: string): void {
    const span = daysBetween(from, to);
    if (span < 0 || span > MAX_RANGE_DAYS) throw new HttpException('42132', HttpStatus.NOT_ACCEPTABLE);
}

/** The form's data as the procs take it; the times checked first (117705 / 117706, the procs again). */
function fieldsOf(b: EventDataDto): EventFields {
    const start = normLocal(b.StartLocal);
    const end = normLocal(b.EndLocal);
    const repeat = Number(b.RepeatDays ?? 0);
    const f: EventFields = {
        Kind: b.Kind, Title: b.Title ?? '', GroupIDs: [...new Set(b.GroupIDs.map(Number))],
        PlaceID: b.PlaceID ? Number(b.PlaceID) : null, PlaceText: b.PlaceID ? '' : (b.PlaceText ?? ''),
        StartLocal: start ?? '', EndLocal: end ?? '', MeetMinutes: b.MeetMinutes ? Number(b.MeetMinutes) : null,
        RepeatDays: repeat, RepeatUntil: repeat ? (b.RepeatUntil ?? null) : null,
        RsvpOn: b.RsvpOn === undefined ? 1 : Number(b.RsvpOn), RsvpDeadlineHours: Number(b.RsvpDeadlineHours ?? 0),
        RsvpReasonNeeded: Number(b.RsvpReasonNeeded ?? 0), Note: b.Note ?? '', Opponent: b.Opponent ?? '',
    };
    const bad = checkEventTimes(f);
    if (bad !== null) throw new HttpException(String(bad), HttpStatus.NOT_ACCEPTABLE);
    return f;
}

/**
 * THE CALENDAR AND RSVP (PLAN §4.7, §2.3; task 16): the club's events and weekly series on groups and places, one
 * occurrence or "this and the following" changed, cancel with one tap, the clash warning, "Dolazim / Ne dolazim" per
 * member; the parents' "Raspored" across every club; the coach's "Danas"; the console's month.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. Writing is EventWriteCheck's (the president and the
 * secretary any event; a coach -- a team manager while the club allows it -- an event whose every group is theirs);
 * reading the club's calendar any club role (ClubAccessGet); the RSVP list the board and the coaches of a group of the
 * event; a parent's side MemberAccessCheck's rule (own, guardian, helper).
 *
 * WHAT GOES OUT is the procs' decision (EventNotify: only an active club, only occurrences still to come); this
 * controller hands it to EventNoticesService after the commit: the alert on the socket and as a push, a mail to those
 * without the app, `events:changed` to every adult who has the event on a screen. Not audited (a team's week is not an
 * admin action): every row keeps who made it, changed it, cancelled it and who answered.
 */
@ApiTags('calendar')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not your groups (117701), no such event of yours (117702), not yours to answer for (117712).' })
@Controller()
export class CalendarController {
    private readonly logger = new Logger(CalendarController.name);

    constructor(
        private readonly calendar: CalendarService,
        private readonly notices: EventNoticesService,
    ) { }

    // ================================================================================================================
    // THE PARENTS' SIDE (declared before /events/:EventID)
    // ================================================================================================================

    @Get('/events/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ events [{ EventID, OccurDate, ClubID, ClubName, Kind, Title, StartLocal, EndLocal, StartUtc, EndUtc, MeetMinutes, Place, Opponent, Note, Cancelled, CancelReason, Changed, RsvpOn, RsvpReasonNeeded, DeadlineUtc, GroupNames, MemberID, PersonID, MemberName, MemberSurname, Level, Answer, Reason, ByLevel, ByName, AnsweredAt, CanAnswer }] }: one row per occurrence and member of mine (all my people, all clubs).' })
    @ApiNotAcceptableResponse({ description: 'A bad window (42132: From..To, at most 100 days).' })
    async mine(@RequestID() requestID: string, @Query() query: EventsMineQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET events/mine => validationOK' });
        windowOf(query.From, query.To);
        const d = (await this.calendar.mine(requestID, uid(res), query.From, query.To))['data'];
        res.json({ events: pickSet(d, 'events') });
    }

    /** The roster's RSVP icon: the group's next occurrence with RSVP on, and each member's answer. */
    @Get('/events/groups/:GroupID/next')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ next: { EventID, OccurDate, Title, Kind, StartLocal } | null, replies [{ MemberID, Answer }] }' })
    async groupNext(@RequestID() requestID: string, @Param() param: GroupIdParamEvents, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET events/groups/:id/next => validationOK' });
        const d = (await this.calendar.groupNext(requestID, uid(res), param.GroupID))['data'];
        res.json({ next: pickRow(d, 'next') ?? null, replies: pickSet(d, 'replies') });
    }

    // ================================================================================================================
    // THE CLUB'S CALENDAR
    // ================================================================================================================

    @Get('/clubs/:ClubID/events')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { IsBoard, CanWriteAny, ManagersEditEvents, ClubStatus }, events [{ EventID, OccurDate, Kind, Title, StartLocal, EndLocal, StartUtc, EndUtc, MeetMinutes, PlaceID, Place, Opponent, Note, Cancelled, CancelReason, Changed, Series, RsvpOn, RsvpDeadlineHours, RsvpReasonNeeded, GroupIDs, GroupNames, CanWrite, CanSeeReplies, Listed, Yes, No }], groups [{ GroupID, Name, Mine, CanWrite }], places [{ PlaceID, Name, Kind, Address }] }' })
    @ApiNotAcceptableResponse({ description: 'A bad window (42132 / 117719).' })
    async list(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: EventsRangeQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/events => validationOK' });
        windowOf(query.From, query.To);
        const d = (await this.calendar.list(requestID, uid(res), param.ClubID, query.From, query.To, Number(query.Mine ?? 0),
            Number(query.GroupID ?? 0), Number(query.PlaceID ?? 0)))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, events: pickSet(d, 'events'), groups: pickSet(d, 'groups'), places: pickSet(d, 'places') });
    }

    /** A new event or weekly series. The clash warning comes back with it (it never stops the save). */
    @Post('/clubs/:ClubID/events')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ EventID, ClubID, clashes [{ OccurDate, StartLocal, EndLocal, Place, OtherEventID, OtherOccurDate, OtherStart, OtherEnd, OtherKind, OtherTitle, OtherGroups }], bookingClashes [{ BookingID, PlaceID, Court, StartLocal, EndLocal, ForName, BookedByName, Source }] (task 70: members\' bookings under it at a court) }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42131), a group (117703), the place (117704), the times (117705), the series (117706), the deadline or meeting time (117717), closed (117003), paused (117004).' })
    async create(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: EventDataDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/events => validationOK' });
        const ret = await this.calendar.create(requestID, uid(res), param.ClubID, fieldsOf(body));
        await this.notices.after(requestID, ret);
        const ev = pickRow(ret['data'], 'event') ?? {};
        res.status(HttpStatus.CREATED).json({ EventID: ev['EventID'] ?? null, ClubID: ev['ClubID'] ?? null, clashes: pickSet(ret['data'], 'clashes'),
            bookingClashes: pickSet(ret['data'], 'bookingClashes') });
    }

    // ================================================================================================================
    // ONE EVENT (both sides: the proc answers by standing)
    // ================================================================================================================

    @Get('/events/:EventID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ event, groups, occurrence (with ?Date), my { Staff, IsBoard, CanWrite, CanSeeReplies, CanAnswerStaff }, mine [my members on it: Answer, CanAnswer], replies + counts (the board and the coaches of its groups, with ?Date) }' })
    @ApiNotAcceptableResponse({ description: 'Not a day of it (117707).' })
    async get(@RequestID() requestID: string, @Param() param: EventIdParam, @Query() query: EventDayQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET events/:id => validationOK' });
        const d = (await this.calendar.get(requestID, uid(res), param.EventID, query.Date ?? null))['data'];
        const my = pickRow(d, 'my') ?? {};
        res.json({
            event: pickRow(d, 'event') ?? {}, groups: pickSet(d, 'groups'), occurrence: pickRow(d, 'occurrence') ?? null, my, mine: pickSet(d, 'mine'),
            ...(Number(my['CanSeeReplies'] ?? 0) === 1 && query.Date ? { replies: pickSet(d, 'replies'), counts: pickRow(d, 'counts') ?? {} } : {}),
        });
    }

    /** Change one occurrence, this and the following, or the whole event. */
    @Put('/events/:EventID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ EventID (the new one for "following"), ClubID, Scope, clashes, bookingClashes, Told, Mailed }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42131 / 42133), not a day of the series (117707), moved more than 7 days (117715), 117703-117706, 117717, closed (117003), paused (117004).' })
    async update(@RequestID() requestID: string, @Param() param: EventIdParam, @Body() body: EventUpdateDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT events/:id => validationOK' });
        const ret = await this.calendar.update(requestID, uid(res), param.EventID, body.Scope, body.Scope === 'all' ? null : (body.Date ?? null), fieldsOf(body));
        const out = await this.notices.after(requestID, ret);
        const ev = pickRow(ret['data'], 'event') ?? {};
        res.json({ EventID: ev['EventID'] ?? null, ClubID: ev['ClubID'] ?? null, Scope: ev['Scope'] ?? null, clashes: pickSet(ret['data'], 'clashes'),
            bookingClashes: pickSet(ret['data'], 'bookingClashes'), ...out });
    }

    /** "Trening otkazan" with one tap: one occurrence, this and the following, or the whole event. */
    @Post('/events/:EventID/cancel')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ EventID (the cancelled part), ClubID, Scope, Told, Mailed }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42133 / 42135), not a day of the series (117707), already cancelled (117716), no reason (117718), closed (117003), paused (117004).' })
    async cancel(@RequestID() requestID: string, @Param() param: EventIdParam, @Body() body: EventCancelDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST events/:id/cancel => validationOK' });
        const ret = await this.calendar.cancel(requestID, uid(res), param.EventID, body.Scope, body.Scope === 'all' ? null : (body.Date ?? null), body.Reason);
        const out = await this.notices.after(requestID, ret);
        const ev = pickRow(ret['data'], 'event') ?? {};
        res.json({ EventID: ev['EventID'] ?? null, ClubID: ev['ClubID'] ?? null, Scope: ev['Scope'] ?? null, ...out });
    }

    /** A cancellation taken back: one occurrence or the whole event. */
    @Post('/events/:EventID/restore')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ EventID, ClubID, Scope, Told, Mailed }' })
    @ApiNotAcceptableResponse({ description: 'Not cancelled (117716), not a day of the series (117707), closed (117003), paused (117004).' })
    async restore(@RequestID() requestID: string, @Param() param: EventIdParam, @Body() body: EventRestoreDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST events/:id/restore => validationOK' });
        const ret = await this.calendar.restore(requestID, uid(res), param.EventID, body.Scope, body.Scope === 'one' ? (body.Date ?? null) : null);
        const out = await this.notices.after(requestID, ret);
        const ev = pickRow(ret['data'], 'event') ?? {};
        res.json({ EventID: ev['EventID'] ?? null, ClubID: ev['ClubID'] ?? null, Scope: ev['Scope'] ?? null, ...out });
    }

    /** An event made by mistake, while nobody has answered (117714 otherwise: cancel it). */
    @Delete('/events/:EventID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ EventID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'Somebody answered (117714), closed (117003), paused (117004).' })
    async remove(@RequestID() requestID: string, @Param() param: EventIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE events/:id => validationOK' });
        const ret = await this.calendar.remove(requestID, uid(res), param.EventID);
        await this.notices.after(requestID, ret);
        const ev = pickRow(ret['data'], 'event') ?? {};
        res.json({ EventID: ev['EventID'] ?? null, ClubID: ev['ClubID'] ?? null });
    }

    /** "Dolazim / Ne dolazim" for one member: the member, a guardian, a helper (until the deadline), or the coach (until the end). */
    @Put('/events/:EventID/replies')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ EventID, OccurDate, MemberID, Answer, Reason, ByLevel: own | full | helper | staff, ByName, AnsweredAt }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42134), no such day (117707), cancelled (117708), RSVP off (117709), after the deadline (117710), after the end (117711), a reason is needed (117713), closed (117003), paused (117004).' })
    async reply(@RequestID() requestID: string, @Param() param: EventIdParam, @Body() body: EventReplyDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT events/:id/replies => validationOK' });
        const ret = await this.calendar.reply(requestID, uid(res), param.EventID, body.Date, body.MemberID, body.Answer, body.Reason ?? '');
        await this.notices.after(requestID, ret);
        res.json(pickRow(ret['data'], 'reply') ?? {});
    }
}
