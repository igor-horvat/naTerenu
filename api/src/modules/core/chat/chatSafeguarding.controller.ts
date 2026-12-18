import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { ClubIdParam } from '../clubs/dto';
import { ChatService } from './chat.service';
import { ChatNotifyService } from './chatNotify.service';
import {
    ConcernDto, ConcernIdParam, HandleDto, KeptIdParam, KeptOpenDto, KeptPhotoParam, ReportIdParam, ReportPhotoParam, SafeguardingQuery,
} from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * SAFEGUARDING (PLAN §4.9 rules 7, 8, 10; task 18), for the club's SAFEGUARDING CONTACT and its PRESIDENTS -- nobody else,
 * our admin included (rule 9): the reported messages (each with the copy kept at the moment of the report), the concerns sent
 * from ☰, and -- for the contact ONLY -- the 90-day copies of messages deleted in conversations with minors, each opened
 * ONLY through a LOGGED request with a reason (MessageKeptOpens, written by the proc before the text leaves it; audited here
 * too as chat.kept-open). Handling a report or a concern is audited (chat.report-handle, chat.concern-handle). Texts are
 * decrypted here (ChatService) and never logged; an audit summary names ids and counts, never a text or a reason.
 * The concern form itself is anybody's with standing in the club (POST /chat/concerns).
 */
@ApiTags('chat')
@ApiForbiddenResponse({ description: 'Not the club\'s safeguarding contact or president (117839), no such report (117832), only the safeguarding contact opens a kept copy (117833), no such copy (117835), no such concern (117838), not in that club (117837).' })
@Controller('chat')
export class ChatSafeguardingController {
    private readonly logger = new Logger(ChatSafeguardingController.name);

    constructor(
        private readonly chat: ChatService,
        private readonly audit: AuditService,
        private readonly notify: ChatNotifyService,
    ) { }

    @Get('/safeguarding')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ me { IsContact, IsPresident, ContactName, ContactSet }, reports, concerns, kept (the contact only), opens } -- NO TEXT: a report or a concern opens one by one, a kept copy only through the logged request.' })
    async overview(@RequestID() requestID: string, @Query() q: SafeguardingQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/safeguarding => validationOK' });
        const d = (await this.chat.safeguarding(requestID, uid(res), q.ClubID))['data'];
        res.json({ me: pickRow(d, 'me') ?? {}, reports: pickSet(d, 'reports'), concerns: pickSet(d, 'concerns'), kept: pickSet(d, 'kept'), opens: pickSet(d, 'opens') });
    }

    // ---- rule 7: reports -------------------------------------------------------------------------------------------------

    @Get('/reports/:ReportID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ report { …, Body (the copy kept with the report), Note, HandledNote }, photos [{ PhotoID }] }' })
    async report(@RequestID() requestID: string, @Param() p: ReportIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/reports/:id => validationOK' });
        const d = (await this.chat.reportGet(requestID, uid(res), p.ReportID))['data'];
        const r = pickRow(d, 'report');
        if (!r) throw new HttpException('117832', HttpStatus.FORBIDDEN);
        const clubID = Number(r['ClubID']);
        const conv = Number(r['ConversationID']);
        const { BodyEnc, NoteEnc, HandledNoteEnc, ...rest } = r;
        res.json({
            report: {
                ...rest,
                Body: cellText(r['MsgKind']) === 'system' ? cellText(BodyEnc) : this.chat.openBody(conv, BodyEnc),
                Note: this.chat.openReport(clubID, NoteEnc), HandledNote: this.chat.openReport(clubID, HandledNoteEnc),
            },
            photos: pickSet(d, 'photos'),
        });
    }

    @Get('/reports/:ReportID/photos/:PhotoID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'A picture of the reported message.' })
    async reportPhoto(@RequestID() requestID: string, @Param() p: ReportPhotoParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/reports/:id/photos/:photo => validationOK' });
        const d = (await this.chat.reportPhoto(requestID, uid(res), p.ReportID, p.PhotoID))['data'];
        await this.notify.stream(requestID, cellText(pickRow(d, 'photo')?.['S3Key']), res, '117832');
    }

    @Post('/reports/:ReportID/handle')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ReportID, ClubID, Status }' })
    @ApiNotAcceptableResponse({ description: 'The note (42145).' })
    async reportHandle(@RequestID() requestID: string, @Param() p: ReportIdParam, @Body() body: HandleDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/reports/:id/handle => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID, { actorUserID: actor, action: 'chat.report-handle', targetType: 'chat_report', targetID: p.ReportID },
            async () => {
                const r = pickRow((await this.chat.reportGet(requestID, actor, p.ReportID))['data'], 'report');
                if (!r) throw new HttpException('117832', HttpStatus.FORBIDDEN);
                return pickRow((await this.chat.reportHandle(requestID, actor, p.ReportID, this.chat.sealReport(Number(r['ClubID']), body.Note)))['data'], 'report');
            },
            (row) => ({ summary: `Chat report #${String(p.ReportID)} of club #${String(row?.['ClubID'] ?? '')} handled`, details: { reportID: p.ReportID, clubID: row?.['ClubID'] ?? null } }));
        res.json(out);
    }

    // ---- rule 8: the 90-day copies ---------------------------------------------------------------------------------------

    /** Open a kept copy: the reason is required and LOGGED (MessageKeptOpens) before the text is given out; audited too. */
    @Post('/kept/:KeptID/open')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ kept { KeptID, ConversationKind, ConversationTitle, Kind, FromName, SentAt, DeletedAt, KeptUntil, Body, OpenID }, photos [{ PhotoID }] }' })
    @ApiNotAcceptableResponse({ description: 'The reason: 10 to 500 characters (42147 / 117834).' })
    async keptOpen(@RequestID() requestID: string, @Param() p: KeptIdParam, @Body() body: KeptOpenDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/kept/:id/open => validationOK' });
        const actor = uid(res);
        const d = await this.audit.runAudited(requestID, { actorUserID: actor, action: 'chat.kept-open', targetType: 'chat_kept', targetID: p.KeptID },
            async () => (await this.chat.keptOpen(requestID, actor, p.KeptID, body.Reason))['data'],
            (data) => {
                const k = pickRow(data, 'kept');
                // the reason is in MessageKeptOpens (the club's log); never in our audit's text
                return { summary: `Kept chat copy #${String(p.KeptID)} of club #${String(k?.['ClubID'] ?? '')} opened (logged as #${String(k?.['OpenID'] ?? '')})`,
                    details: { keptID: p.KeptID, clubID: k?.['ClubID'] ?? null, openID: k?.['OpenID'] ?? null } };
            });
        const k = pickRow(d, 'kept');
        if (!k) throw new HttpException('117835', HttpStatus.FORBIDDEN);
        const { BodyEnc, ...rest } = k;
        res.json({ kept: { ...rest, Body: this.chat.openBody(Number(k['ConversationID']), BodyEnc) }, photos: pickSet(d, 'photos') });
    }

    @Get('/kept/:KeptID/photos/:PhotoID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'A picture of a kept copy: within an hour of the contact\'s logged opening.' })
    async keptPhoto(@RequestID() requestID: string, @Param() p: KeptPhotoParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/kept/:id/photos/:photo => validationOK' });
        const d = (await this.chat.keptPhoto(requestID, uid(res), p.KeptID, p.PhotoID))['data'];
        await this.notify.stream(requestID, cellText(pickRow(d, 'photo')?.['S3Key']), res, '117833');
    }

    // ---- rule 10: concerns -----------------------------------------------------------------------------------------------

    @Get('/concern-clubs')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ clubs [{ ClubID, ClubName, ContactName, ContactSet }] } -- where a concern of mine can go, and who receives it there.' })
    async concernClubs(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/concern-clubs => validationOK' });
        res.json({ clubs: pickSet((await this.chat.concernClubs(requestID, uid(res)))['data'], 'clubs') });
    }

    /** "Prijavi zabrinutost": the text is encrypted for the club; the alert names the club only. */
    @Post('/concerns')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConcernID, ClubID, ToContact }' })
    @ApiNotAcceptableResponse({ description: 'The text: 10 to 4000 characters (42146 / 117836).' })
    async concern(@RequestID() requestID: string, @Body() body: ConcernDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/concerns => validationOK' });
        const ret = await this.chat.concern(requestID, uid(res), body.ClubID, this.chat.sealConcern(body.ClubID, body.Text));
        this.notify.alerts(requestID, ret);
        const row = pickRow(ret['data'], 'concern');
        res.status(HttpStatus.CREATED).json(row);
    }

    @Get('/concerns/:ConcernID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ concern { ConcernID, ClubID, ByName, Text, Status, HandledByName, HandledAt, HandledNote, CreatedAt } }' })
    async concernGet(@RequestID() requestID: string, @Param() p: ConcernIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/concerns/:id => validationOK' });
        const k = pickRow((await this.chat.concernGet(requestID, uid(res), p.ConcernID))['data'], 'concern');
        if (!k) throw new HttpException('117838', HttpStatus.FORBIDDEN);
        const clubID = Number(k['ClubID']);
        const { BodyEnc, HandledNoteEnc, ...rest } = k;
        res.json({ concern: { ...rest, Text: this.chat.openConcern(clubID, BodyEnc), HandledNote: this.chat.openConcern(clubID, HandledNoteEnc) } });
    }

    @Post('/concerns/:ConcernID/handle')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConcernID, ClubID, Status }' })
    async concernHandle(@RequestID() requestID: string, @Param() p: ConcernIdParam, @Body() body: HandleDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/concerns/:id/handle => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID, { actorUserID: actor, action: 'chat.concern-handle', targetType: 'chat_concern', targetID: p.ConcernID },
            async () => {
                const k = pickRow((await this.chat.concernGet(requestID, actor, p.ConcernID))['data'], 'concern');
                if (!k) throw new HttpException('117838', HttpStatus.FORBIDDEN);
                return pickRow((await this.chat.concernHandle(requestID, actor, p.ConcernID, this.chat.sealConcern(Number(k['ClubID']), body.Note)))['data'], 'concern');
            },
            (row) => ({ summary: `Concern #${String(p.ConcernID)} of club #${String(row?.['ClubID'] ?? '')} handled`, details: { concernID: p.ConcernID, clubID: row?.['ClubID'] ?? null } }));
        res.json(out);
    }

    // ---- our admin: counts only (rule 9) ---------------------------------------------------------------------------------

    @Get('/admin/clubs/:ClubID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ chat { Conversations, Groups, Parents, Custom, Player, Direct, Members, Messages, LastMessageAt, ReportsOpen, ReportsHandled, ConcernsOpen, ConcernsHandled, Kept } } -- COUNTS ONLY: our admin reads no conversation (rule 9).' })
    async adminCounts(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/admin/clubs/:id => validationOK' });
        res.json({ chat: pickRow((await this.chat.adminCounts(requestID, uid(res), p.ClubID))['data'], 'chat') ?? {} });
    }
}
