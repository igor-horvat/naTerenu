import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { EventIdParam } from '../calendar/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { attachmentHeader } from '../members/membersRegister';
import { MemberIdParam } from '../members/dto';
import { MAX_STATS_DAYS, daysBetween, normTappedAt } from './attendanceRules';
import { attendanceFileBase, attendanceXlsx } from './attendanceExport';
import { AttendanceService, type MarkParam } from './attendance.service';
import { AttendanceDayQuery, AttendanceExportQuery, AttendanceGuestsQuery, AttendanceSaveDto, AttendanceStatsQuery } from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** A window of days the numbers take: From <= To, at most a year (42137; the procs again: 117729). */
function windowOf(from: string, to: string): void {
    const span = daysBetween(from, to);
    if (span < 0 || span > MAX_STATS_DAYS) throw new HttpException('42137', HttpStatus.NOT_ACCEPTABLE);
}

/** The sheet's answer, in one shape for GET and after a save. */
const sheetOf = (d: unknown): Record<string, unknown> => ({
    occurrence: pickRow(d, 'occurrence') ?? null, my: pickRow(d, 'my') ?? {}, players: pickSet(d, 'players'), coaches: pickSet(d, 'coaches'),
    counts: pickRow(d, 'counts') ?? {}, changes: pickSet(d, 'changes'),
});

/**
 * ATTENDANCE (PLAN §4.8, §5.6; task 17): the sheet of an occurrence opened from "Danas" -- the roster with each player's
 * RSVP, "Svi prisutni", then a tap per player (absent / excused / late), a guest from another group, the coaches present
 * -- SAVED PER TAP, and sent again by a phone that was offline (the same taps twice change nothing: AttendanceMarkApply);
 * the numbers per player, group, event kind and coach; a player's numbers for staff and for the player's own adults; the
 * Excel per group and period.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. A sheet is AttendanceAccessCheck's (the board any time
 * after its day; a coach of one of its groups -- a team manager while the club allows it -- until 7 days after); the
 * numbers the board's and a coach's own groups'; a player's numbers MemberAccessCheck's for the parents' side (own child
 * only). A sheet is never deleted; every change after the first save is logged in AttendanceChanges, so the taps are not
 * audited one by one; the Excel export is (attendance.export).
 */
@ApiTags('attendance')
@ApiForbiddenResponse({ description: 'Not a sheet of your groups (117721), not your groups\' numbers (117728), not a member of yours (117501), no role in that club (117001).' })
@Controller()
export class AttendanceController {
    private readonly logger = new Logger(AttendanceController.name);

    constructor(
        private readonly attendance: AttendanceService,
        private readonly audit: AuditService,
        private readonly notify: ClubsNotifyService,
    ) { }

    // ================================================================================================================
    // ONE SHEET
    // ================================================================================================================

    @Get('/events/:EventID/attendance')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ occurrence, my { CanWrite, WriteCode, IsBoard, Until, Taken, FirstSavedAt, ManagersTakeAttendance }, players [{ MemberID, MemberNo, Name, Surname, GroupID, GroupName, OnList, Guest, Rsvp, RsvpReason, Status, Reason, FromRsvp, MarkedAt, ByName, Suggest, Via, ScanMark }], coaches [{ UserID, Name, Role, OfGroup, Status, MarkedAt }], counts { Listed, Marked, Present, Late, Excused, Absent, Guests, CoachesPresent }, changes [{ ChangeID, Kind, MemberID, CoachUserID, Who, OldStatus, NewStatus, OldReason, NewReason, ByName, AfterDays, TappedAt, ChangedAt, Outcome: changed | lost, Via, PrevByName, PrevMarkedAt }] }' })
    @ApiNotAcceptableResponse({ description: 'The day (42139), not a day of it (117707).' })
    async sheet(@RequestID() requestID: string, @Param() param: EventIdParam, @Query() query: AttendanceDayQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET events/:id/attendance => validationOK' });
        const d = (await this.attendance.sheet(requestID, uid(res), param.EventID, query.Date))['data'];
        res.json(sheetOf(d));
    }

    /** Taps on one sheet: "Svi prisutni" and / or marks in tap order. Sent again (a phone that was offline) it changes nothing. */
    @Put('/events/:EventID/attendance')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ results [{ Idx, Result: new | changed | same | stale | refused, Code }], saved { AllPresentNew, New, Changed }, sheet (as GET) }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42136), not a day of it (117707), cancelled (117722), before its day (117723), team managers do not take attendance here (117724), a coach after 7 days (117725), too many marks (117733), closed (117003), paused (117004).' })
    async save(@RequestID() requestID: string, @Param() param: EventIdParam, @Body() body: AttendanceSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT events/:id/attendance => validationOK' });
        const actor = uid(res);
        const marks: MarkParam[] = body.Marks.map((m) => ({
            MemberID: m.MemberID ? Number(m.MemberID) : null, CoachUserID: m.CoachUserID ? Number(m.CoachUserID) : null, Status: m.Status,
            Reason: m.Reason ?? '', Guest: Number(m.Guest ?? 0) === 1 ? 1 : 0, TappedAt: normTappedAt(m.TappedAt),
            Via: m.Via === 'scan' ? 'scan' : 'tap', ScanMark: m.Via === 'scan' && m.ScanMark === 'offline' ? 'offline' : '',
        }));
        const allAt = body.AllPresentAt ? (normTappedAt(body.AllPresentAt) ?? null) : null;
        const ret = await this.attendance.save(requestID, actor, param.EventID, body.Date, allAt, marks);
        const ev = pickRow(ret['data'], 'event') ?? {};
        const saved = pickRow(ret['data'], 'saved') ?? {};
        const clubID = Number(ev['ClubID'] ?? 0);
        if (clubID && (Number(saved['AllPresentNew'] ?? 0) + Number(saved['New'] ?? 0) + Number(saved['Changed'] ?? 0)) > 0) {
            this.notify.afterClubChange(requestID, clubID, 'attendance');
        }
        const sheet = (await this.attendance.sheet(requestID, actor, param.EventID, body.Date))['data'];
        res.json({ results: pickSet(ret['data'], 'results'), saved, sheet: sheetOf(sheet) });
    }

    /** "+ Gost": a member of the club from another group, by name or member number (at most 20). */
    @Get('/events/:EventID/attendance/guests')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ guests [{ MemberID, MemberNo, Name, Surname, GroupName }] }' })
    @ApiNotAcceptableResponse({ description: 'The search (42138 / 117734), the write codes (117722-117725).' })
    async guests(@RequestID() requestID: string, @Param() param: EventIdParam, @Query() query: AttendanceGuestsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET events/:id/attendance/guests => validationOK' });
        const d = (await this.attendance.guests(requestID, uid(res), param.EventID, query.Date, query.Q))['data'];
        res.json({ guests: pickSet(d, 'guests') });
    }

    // ================================================================================================================
    // THE NUMBERS
    // ================================================================================================================

    @Get('/clubs/:ClubID/attendance')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { IsBoard, From, To, GroupID }, totals, groups, kinds, players, coaches, sheets }: each with Present, Late, Excused, Absent, Guest and Percent = (present + late) / (present + late + absent).' })
    @ApiNotAcceptableResponse({ description: 'A bad window (42137 / 117729: at most a year).' })
    async stats(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: AttendanceStatsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/attendance => validationOK' });
        windowOf(query.From, query.To);
        const d = (await this.attendance.stats(requestID, uid(res), param.ClubID, query.From, query.To, Number(query.GroupID ?? 0)))['data'];
        res.json({
            my: pickRow(d, 'my') ?? {}, totals: pickRow(d, 'totals') ?? {}, groups: pickSet(d, 'groups'), kinds: pickSet(d, 'kinds'),
            players: pickSet(d, 'players'), coaches: pickSet(d, 'coaches'), sheets: pickSet(d, 'sheets'),
        });
    }

    /** One group's attendance for a period as Excel. Audited as attendance.export (the club, the group, the period, the counts; never a name). */
    @Get('/clubs/:ClubID/attendance/export')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The .xlsx file, as an attachment; X-Rows = how many players, X-Sheets = how many sessions.' })
    @ApiNotAcceptableResponse({ description: 'A bad window or no group (42137 / 117729 / 117735).' })
    async exportFile(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: AttendanceExportQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/attendance/export => validationOK' });
        windowOf(query.From, query.To);
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'attendance.export', targetType: 'club', targetID: param.ClubID },
            async () => {
                const d = (await this.attendance.exportGrid(requestID, actor, param.ClubID, query.GroupID, query.From, query.To))['data'];
                const clubName = cellText(pickRow(d, 'club')?.['ShortName']);
                const groupName = cellText(pickRow(d, 'group')?.['Name']);
                const input = { clubName, groupName, from: query.From, to: query.To, sheets: pickSet(d, 'sheets'), players: pickSet(d, 'players'), cells: pickSet(d, 'cells'), coaches: pickSet(d, 'coaches') };
                const file = await attendanceXlsx(input);
                return { file, players: input.players.length, sheets: input.sheets.length, base: attendanceFileBase(clubName, groupName, query.From, query.To) };
            },
            (r) => ({ summary: `Attendance of group #${String(query.GroupID)} of club #${String(param.ClubID)} exported (${query.From}..${query.To}): ${String(r.players)} player(s), ${String(r.sheets)} session(s)`,
                details: { clubID: param.ClubID, groupID: query.GroupID, from: query.From, to: query.To, players: r.players, sheets: r.sheets } }));
        res.setHeader('Content-Type', XLSX);
        res.setHeader('Content-Disposition', attachmentHeader(`${out.base}.xlsx`));
        res.setHeader('X-Rows', String(out.players));
        res.setHeader('X-Sheets', String(out.sheets));
        // a browser's fetch reads only the headers it is allowed to (the console shows the counts)
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Rows, X-Sheets');
        res.setHeader('Cache-Control', 'no-store');
        res.end(out.file);
    }

    /** One player's numbers: staff (the board; a coach of a group they are in) or their own adults (own, guardian, helper). */
    @Get('/members/:MemberID/attendance')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member { MemberID, Name, Surname, ClubID, ClubName, View: staff | parent }, season { Name, From, To, MonthFrom }, totals [{ Scope: month | season, Present, Late, Excused, Absent, Guest, Percent }], kinds, recent [{ EventID, OccurDate, StartLocal, Title, Kind, Status, Reason, Guest, ByName (staff) }] }' })
    async member(@RequestID() requestID: string, @Param() param: MemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/:id/attendance => validationOK' });
        const d = (await this.attendance.member(requestID, uid(res), param.MemberID))['data'];
        res.json({ member: pickRow(d, 'member') ?? {}, season: pickRow(d, 'season') ?? {}, totals: pickSet(d, 'totals'), kinds: pickSet(d, 'kinds'), recent: pickSet(d, 'recent') });
    }
}
