import { Response } from 'express';
import { Body, Controller, Delete, Get, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { RequestID, Roles } from '../../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { EventIdParam } from '../calendar/dto';
import { ClubIdParam } from '../clubs/dto';
import { MemberIdParam } from '../members/dto';
import { attachmentHeader } from '../members/membersRegister';
import { MedicalCheckDto, MedicalCheckIdParam, MedicalDayQuery, MedicalGroupParam, MedicalListQuery, MedicalMemberCheckParam, SensitiveLogQuery } from './dto';
import { medicalFileBase, medicalXlsx } from './medicalExport';
import { MedicalService } from './medical.service';

type Decoded = { userID?: unknown; jti?: unknown };
const uid = (res: Response): number => Number((res.locals as { decoded?: Decoded }).decoded?.userID ?? 0);
/** The session's id (the token's jti): the log finds the app (UserSessions.AppName) by it. */
const jtiOf = (res: Response): string => cellText((res.locals as { decoded?: Decoded }).decoded?.jti).slice(0, 36);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** One member's medical page, in one shape for the read and after every write. */
const memberOf = (d: unknown): Record<string, unknown> => ({
    member: pickRow(d, 'member') ?? null, status: pickRow(d, 'status') ?? null, checks: pickSet(d, 'checks'), my: pickRow(d, 'my') ?? {},
});
/** A list's icons: `my.CanSee 0` = this role sees no medical data here (the icon stays grey). */
const iconsOf = (d: unknown): Record<string, unknown> => ({ my: pickRow(d, 'my') ?? { CanSee: 0 }, members: pickSet(d, 'members') });

/**
 * MEDICAL CERTIFICATES AND THE SENSITIVE-DATA LOG (PLAN §4.11, §5.8; task 20): the status icons on a roster, an RSVP list
 * and an attendance sheet; one member's dates for staff and for the member's own adults; recording an exam (staff, or a
 * guardian: "unio roditelj" until confirmed), confirming, deleting a mistake; my people's statuses (Početna); the list
 * with its Excel (Uprava); who looked -- the president's log of the club, "who looked at mine", our admin's counts.
 *
 * NO AUTHORISATION IN HERE, AND NO LOGGING IN HERE: every proc takes the token's user and the session's jti, decides
 * (MedicalMemberAccess / MedicalStaffAccess) and WRITES THE SENSITIVE-DATA LOG ITSELF in the same call
 * (SensitiveAccessLogAdd; bin/CheckSensitiveProcs.sh). A route therefore cannot read health data without a trace. The
 * Excel is also audited (medical.export: the club, the group, the count; never a name). Nothing here sends anything.
 * A screen re-reads medical data ONLY when somebody opens it (each staff read is a logged look): no socket event asks
 * for a re-read.
 */
@ApiTags('medical')
@ApiForbiddenResponse({ description: 'Not a member of yours (117501), your club role does not see medical data (117871: the treasurer, a team manager), a helper does not (117872), no such exam (117875), the log is the president\'s (117878), no such group (117881) / event (117882) of a club of yours, no role in that club (117001).' })
@Controller()
export class MedicalController {
    private readonly logger = new Logger(MedicalController.name);

    constructor(
        private readonly medical: MedicalService,
        private readonly audit: AuditService,
    ) { }

    // ================================================================================================================
    // THE ICONS: a roster, an occurrence's list (RSVP and the attendance sheet)
    // ================================================================================================================

    @Get('/medical/groups/:GroupID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { CanSee, Role }, members [{ MemberID, Status: valid | expiring | expired | missing, Icon: ok | warn | bad, FitUntil, DueBy, DaysLeft, Unconfirmed }] } -- LOGGED once per call (a list opened) for staff.' })
    async group(@RequestID() requestID: string, @Param() p: MedicalGroupParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET medical/groups/:id => validationOK' });
        res.json(iconsOf((await this.medical.groupStatus(requestID, uid(res), p.GroupID, jtiOf(res)))['data']));
    }

    @Get('/medical/events/:EventID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { CanSee, Role }, members [...] } for the occurrence\'s list and its sheet\'s guests -- LOGGED once per call for staff.' })
    @ApiNotAcceptableResponse({ description: 'The day (42160), not a day of it (117707).' })
    async event(@RequestID() requestID: string, @Param() p: EventIdParam, @Query() q: MedicalDayQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET medical/events/:id => validationOK' });
        res.json(iconsOf((await this.medical.eventStatus(requestID, uid(res), p.EventID, q.Date, jtiOf(res)))['data']));
    }

    // ================================================================================================================
    // ONE MEMBER
    // ================================================================================================================

    @Get('/members/:MemberID/medical')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member { MemberID, ClubID, ClubName, Name, Surname, JoinedDate, LeftDate, IsMinor }, status { Status, Icon, ExamDate, FitUntil, DueBy, DaysLeft, Months, Unconfirmed, ConsentMissing }, checks [{ MedicalCheckID, ExamDate, FitUntil, IntervalMonths, Shortened, GuardianConsent, EnteredBy, EnteredRole, EnteredByName, EnteredAt, ChangedAt, ConfirmedByName, ConfirmedAt, Mine }], my { View: staff | parent, Role, CanWrite, WriteCode, CanConfirm } } -- a staff read is LOGGED (view).' })
    async member(@RequestID() requestID: string, @Param() p: MemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/:id/medical => validationOK' });
        res.json(memberOf((await this.medical.member(requestID, uid(res), p.MemberID, jtiOf(res)))['data']));
    }

    /** Record an exam: staff (confirmed by them) or the member's guardian / the member ("unio roditelj" until confirmed). */
    @Post('/members/:MemberID/medical')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result { MedicalCheckID, Created }, member, status, checks, my } -- a staff write is LOGGED (create).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42160-42162), the exam day in the future or over 5 years back (117873), "fit until" longer than worked out or before the exam (117874), the member left (117879), closed (117003), paused (117004).' })
    async add(@RequestID() requestID: string, @Param() p: MemberIdParam, @Body() b: MedicalCheckDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/:id/medical => validationOK' });
        const d = (await this.medical.save(requestID, uid(res), p.MemberID, 0, b.ExamDate, b.FitUntil ?? null, b.GuardianConsent ?? null, jtiOf(res)))['data'];
        res.json({ result: pickRow(d, 'result') ?? {}, ...memberOf(d) });
    }

    /** Change an exam: staff any (it is then confirmed); a parent only their own unconfirmed entry (117876). */
    @Put('/members/:MemberID/medical/:CheckID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result, member, status, checks, my } -- a staff write is LOGGED (change).' })
    @ApiNotAcceptableResponse({ description: 'As POST; not your entry or already confirmed (117876).' })
    async change(@RequestID() requestID: string, @Param() p: MedicalMemberCheckParam, @Body() b: MedicalCheckDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT members/:id/medical/:check => validationOK' });
        const d = (await this.medical.save(requestID, uid(res), p.MemberID, p.CheckID, b.ExamDate, b.FitUntil ?? null, b.GuardianConsent ?? null, jtiOf(res)))['data'];
        res.json({ result: pickRow(d, 'result') ?? {}, ...memberOf(d) });
    }

    /** Staff confirm a guardian's / the member's entry from the paper: "unio roditelj" goes. */
    @Post('/medical/checks/:CheckID/confirm')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result, member, status, checks, my } -- LOGGED (change).' })
    @ApiNotAcceptableResponse({ description: 'Only staff confirm (117876), nothing to confirm (117877).' })
    async confirm(@RequestID() requestID: string, @Param() p: MedicalCheckIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST medical/checks/:id/confirm => validationOK' });
        const d = (await this.medical.confirm(requestID, uid(res), p.CheckID, jtiOf(res)))['data'];
        res.json({ result: pickRow(d, 'result') ?? {}, ...memberOf(d) });
    }

    /** An exam recorded by mistake: staff any; a parent their own unconfirmed entry. */
    @Delete('/medical/checks/:CheckID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result, member, status, checks, my } -- a staff delete is LOGGED (delete).' })
    @ApiNotAcceptableResponse({ description: 'Not your entry or already confirmed (117876), closed (117003), paused (117004).' })
    async remove(@RequestID() requestID: string, @Param() p: MedicalCheckIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE medical/checks/:id => validationOK' });
        const d = (await this.medical.remove(requestID, uid(res), p.CheckID, jtiOf(res)))['data'];
        res.json({ result: pickRow(d, 'result') ?? {}, ...memberOf(d) });
    }

    /** My people's statuses (my own record, the children I am a full guardian of): Početna's warnings. Not logged (own). */
    @Get('/medical/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ members [{ MemberID, ClubID, ClubName, PersonID, Name, Surname, Status, Icon, FitUntil, DueBy, DaysLeft, Unconfirmed }] }' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET medical/mine => validationOK' });
        res.json({ members: pickSet((await this.medical.mine(requestID, uid(res)))['data'], 'members') });
    }

    // ================================================================================================================
    // THE LIST (Uprava)
    // ================================================================================================================

    @Get('/clubs/:ClubID/medical')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { Role, IsBoard, GroupID, Status }, club { ShortName }, groups [{ GroupID, Name }], counts { Total, Valid, Expiring, Expired, Missing, InGrace, Unconfirmed, ConsentMissing }, members [{ MemberID, MemberNo, Name, Surname, BirthDate, JoinedDate, Groups, Status, Icon, ExamDate, FitUntil, DueBy, DaysLeft, Months, Unconfirmed, ConsentMissing, EnteredBy }] } -- LOGGED (list).' })
    @ApiNotAcceptableResponse({ description: 'The filter (42163 / 117884), not in the club\'s plan (117401).' })
    async list(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: MedicalListQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/medical => validationOK' });
        const d = (await this.medical.list(requestID, uid(res), p.ClubID, Number(q.GroupID ?? 0), q.Status ?? '', false, jtiOf(res)))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, club: pickRow(d, 'club') ?? {}, groups: pickSet(d, 'groups'), counts: pickRow(d, 'counts') ?? {}, members: pickSet(d, 'members') });
    }

    /** The list as Excel (per group or the whole club). LOGGED (export) by the proc and AUDITED here (medical.export). */
    @Get('/clubs/:ClubID/medical/export')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The .xlsx file, as an attachment; X-Rows = how many members.' })
    async exportFile(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: MedicalListQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/medical/export => validationOK' });
        const actor = uid(res);
        const groupID = Number(q.GroupID ?? 0);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'medical.export', targetType: 'club', targetID: p.ClubID },
            async () => {
                const d = (await this.medical.list(requestID, actor, p.ClubID, groupID, q.Status ?? '', true, jtiOf(res)))['data'];
                const clubName = cellText(pickRow(d, 'club')?.['ShortName']);
                const groupName = cellText(pickSet(d, 'groups').find((g) => Number(g['GroupID']) === groupID)?.['Name']);
                const day = zagrebToday();
                const members = pickSet(d, 'members');
                const file = await medicalXlsx({ clubName, groupName, day, members });
                return { file, rows: members.length, base: medicalFileBase(clubName, groupName, day) };
            },
            (r) => ({ summary: `Medical certificates of club #${String(p.ClubID)} exported${groupID ? ` (group #${String(groupID)})` : ''}: ${String(r.rows)} member(s)`,
                details: { clubID: p.ClubID, groupID, status: q.Status ?? '', rows: r.rows } }));
        res.setHeader('Content-Type', XLSX);
        res.setHeader('Content-Disposition', attachmentHeader(`${out.base}.xlsx`));
        res.setHeader('X-Rows', String(out.rows));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Rows');
        res.setHeader('Cache-Control', 'no-store');
        res.end(out.file);
    }

    // ================================================================================================================
    // WHO LOOKED
    // ================================================================================================================

    /** The club's sensitive-data log: the president only. */
    @Get('/clubs/:ClubID/sensitive-log')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ rows [{ LogID, At, ByUserID, ByName, ByRole, Kind, Action, Context, GroupID, GroupName, EventID, EventTitle, EventKind, OccurDate, Subjects, App, Names [{ MemberID, PersonID, Name, Surname }] }] -- a person subject (task 21: criminal-record data) has MemberID null, people [{ ByUserID, ByName, ByRole, Looks, Changes, LastAt }], counts { Rows, Truncated } }' })
    @ApiNotAcceptableResponse({ description: 'The window (42164 / 117883: at most 366 days).' })
    async clubLog(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: SensitiveLogQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/sensitive-log => validationOK' });
        const d = (await this.medical.clubLog(requestID, uid(res), p.ClubID, q.From, q.To, Number(q.MemberID ?? 0), q.Kind ?? ''))['data'];
        const names = new Map<number, Record<string, unknown>[]>();
        for (const s of pickSet(d, 'subjects')) {
            const k = Number(s['LogID']);
            if (!names.has(k)) names.set(k, []);
            names.get(k)?.push({ MemberID: s['MemberID'] ?? null, PersonID: s['PersonID'] ?? null, Name: s['Name'], Surname: s['Surname'] });
        }
        res.json({
            rows: pickSet(d, 'rows').map((r) => ({ ...r, Names: names.get(Number(r['LogID'])) ?? [] })),
            people: pickSet(d, 'people'), counts: pickRow(d, 'counts') ?? {},
        });
    }

    /** "Who looked at mine": the member themself and their guardians. */
    @Get('/members/:MemberID/sensitive-log')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member { MemberID, Name, Surname, ClubName }, rows [{ LogID, At, ByName, ByRole, Kind, Action, Context, GroupName, EventTitle, EventKind, OccurDate, App }] } -- never another member\'s name.' })
    async memberLog(@RequestID() requestID: string, @Param() p: MemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/:id/sensitive-log => validationOK' });
        const d = (await this.medical.memberLog(requestID, uid(res), p.MemberID))['data'];
        res.json({ member: pickRow(d, 'member') ?? null, rows: pickSet(d, 'rows') });
    }

    /** Our admin: COUNTS ONLY (PLAN §5.8). */
    @Get('/medical/admin/clubs/:ClubID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ months [{ Month, Kind, Action, Rows, Subjects }], totals { Rows, LastAt } } -- no name, no member, no date of an exam.' })
    async adminCounts(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET medical/admin/clubs/:id => validationOK' });
        const d = (await this.medical.adminCounts(requestID, uid(res), p.ClubID))['data'];
        res.json({ months: pickSet(d, 'months'), totals: pickRow(d, 'totals') ?? {} });
    }
}
