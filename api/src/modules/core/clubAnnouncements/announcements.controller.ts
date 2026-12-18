import { randomUUID } from 'crypto';
import { Response } from 'express';
import {
    Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { RequestID, Roles } from '../../../common/decorators';
import { sniffFileType } from '../../../common/s3/fileType';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { attachmentHeader } from '../members/membersRegister';
import {
    Audience, FILE_MIMES, MAX_FILES, MAX_FILE_BYTES, Scope, announcementFileKey, audienceOk, bodyOk, fileNameFor, idList, titleOk, viaOf,
} from './announcementRules';
import { AnnouncementMailWorker } from './announcementMail.worker';
import { AnnouncementNotifyService } from './announcementNotify.service';
import { ClubAnnouncementsService, StoredFile } from './announcements.service';
import {
    AnnouncementAudienceDto, AnnouncementCorrectDto, AnnouncementCreateDto, AnnouncementFileParam, AnnouncementIdParam, AnnouncementPrefsDto,
    AnnouncementWithdrawDto, AnnouncementsClubParam, AnnouncementsMineQuery, ClubAnnouncementsQuery,
} from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Row = Record<string, unknown>;
/** The part of multer's file object used here. */
interface UploadedFileShape { originalname?: string; size: number; buffer: Buffer }

const audienceOf = (b: AnnouncementAudienceDto): Audience => ({
    scope: b.Scope as Scope, sectionIDs: b.Scope === 'sections' ? idList(b.SectionIDs) : [], groupIDs: b.Scope === 'groups' ? idList(b.GroupIDs) : [],
    toParents: Number(b.ToParents ?? 0) === 1, toPlayers: Number(b.ToPlayers ?? 0) === 1, toCoaches: Number(b.ToCoaches ?? 0) === 1,
    toBoard: Number(b.ToBoard ?? 0) === 1,
});
const num = (r: Row | null | undefined, k: string): number => Number(r?.[k] ?? 0);
const withVia = (r: Row): Row => ({ ...r, Via: viaOf(r['Via']) });

/**
 * A CLUB'S ANNOUNCEMENTS (obavijesti; PLAN §4.10, §5.6; task 19): one-way news of the board or a coach -- written, SENT AT
 * ONCE (the in-app alert, the push by the person's switch, the mail by the minute job), opened ("seen by"), corrected (never
 * silently) and withdrawn. NOT the platform's announcements to all users (modules/core/announcements).
 *
 * NO AUTHORISATION IN HERE: ClubAnnouncementWriteCheck (who writes to whom), ClubAnnouncementAudienceFill (who it reaches),
 * ClubAnnouncementAccess (who reads one, who sees "seen by"). This controller checks the files (what the bytes ARE, how many,
 * how big), stores them under the club's prefix only AFTER the preview said the caller may send, and deletes them again if the
 * send is refused. AUDITED (runAudited, refusals too): announcement.send, announcement.correct, announcement.withdraw -- the
 * summary names ids and counts, never a text or a person.
 */
@ApiTags('club-announcements')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not a writer there (117851), a coach writes to their own groups only (117852), no such announcement for you (117856), only its author or the president / secretary (117857, 117859), no such file for you (117860), not a club of yours (117861).' })
@Controller()
export class ClubAnnouncementsController {
    private readonly logger = new Logger(ClubAnnouncementsController.name);

    constructor(
        private readonly announcements: ClubAnnouncementsService,
        private readonly notify: AnnouncementNotifyService,
        private readonly worker: AnnouncementMailWorker,
        private readonly s3: S3Service,
        private readonly audit: AuditService,
    ) { }

    // ================================================================================================================
    // MINE (Poruke, Početna) AND MY SWITCHES -- declared before /club-announcements/:id
    // ================================================================================================================

    @Get('/club-announcements/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ announcements [{ AnnouncementID, ClubID, ClubName, Title, Excerpt, IsImportant, AuthorName, AuthorRole, SentAt, CorrectedAt, WithdrawnAt, Files, IsMine, IsRecipient, SeenAt, Kinds, Via [{ MemberID, PersonID, Name, Relation }], Recipients, Seen }], unread { Unread, Important } } -- what reached me and what I wrote; ClubID filters.' })
    async mine(@RequestID() requestID: string, @Query() q: AnnouncementsMineQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET club-announcements/mine => validationOK' });
        const d = (await this.announcements.mine(requestID, uid(res), Number(q.ClubID ?? 0)))['data'];
        const u = pickRow(d, 'unread');
        res.json({ announcements: pickSet(d, 'announcements').map(withVia), unread: { Unread: num(u, 'Unread'), Important: num(u, 'Important') } });
    }

    @Get('/club-announcements/settings')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ prefs [{ ClubID, ClubName, PushOn, EmailOn, HasEmail }] } -- my switches per club (no row = on); important ones always come by mail.' })
    async prefs(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET club-announcements/settings => validationOK' });
        res.json({ prefs: pickSet((await this.announcements.prefsGet(requestID, uid(res)))['data'], 'prefs') });
    }

    @Put('/club-announcements/settings')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'As GET. Body { ClubID, PushOn?, EmailOn? } -- an absent switch stays.' })
    @ApiNotAcceptableResponse({ description: 'The switches (42157).' })
    async prefsSave(@RequestID() requestID: string, @Body() body: AnnouncementPrefsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT club-announcements/settings => validationOK' });
        const ret = await this.announcements.prefsSave(requestID, uid(res), body.ClubID, body.PushOn ?? null, body.EmailOn ?? null);
        res.json({ prefs: pickSet(ret['data'], 'prefs') });
    }

    // ================================================================================================================
    // ONE ANNOUNCEMENT
    // ================================================================================================================

    @Get('/club-announcements/:AnnouncementID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ announcement { …, Hidden (a withdrawn one for a recipient: no text) }, targets [{ Kind, RefID, Name }], files [{ FileID, FileName, MimeType, SizeBytes }], edits [{ EditID, OldTitle, OldBody, ByName, EditedAt }], my { IsRecipient, IsAuthor, IsBoard, CanManage, CanSeeSeen, SeenAt, Kinds, Via }, counts? { Recipients, Seen, Mailed } }' })
    async one(@RequestID() requestID: string, @Param() p: AnnouncementIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET club-announcements/:id => validationOK' });
        const d = (await this.announcements.get(requestID, uid(res), p.AnnouncementID))['data'];
        const my = pickRow(d, 'my') ?? {};
        res.json({
            announcement: pickRow(d, 'announcement'), targets: pickSet(d, 'targets'), files: pickSet(d, 'files'), edits: pickSet(d, 'edits'),
            my: withVia(my), counts: pickRow(d, 'counts') ?? null,
        });
    }

    @Post('/club-announcements/:AnnouncementID/seen')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ AnnouncementID, Counted (1 = a recipient: it counts in "seen by"), SeenAt, First } -- the app opened it.' })
    async seen(@RequestID() requestID: string, @Param() p: AnnouncementIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST club-announcements/:id/seen => validationOK' });
        const userID = uid(res);
        const ret = await this.announcements.seen(requestID, userID, p.AnnouncementID);
        this.notify.readMarks(userID, ret);
        const s = pickRow(ret['data'], 'seen') ?? {};
        // the author's open "seen by" moves at once
        if (num(s, 'First') === 1) this.notify.changed(requestID, [num(s, 'AuthorUserID')], p.AnnouncementID, 0);
        res.json({ AnnouncementID: p.AnnouncementID, Counted: num(s, 'Counted'), SeenAt: s['SeenAt'] ?? null, First: num(s, 'First') });
    }

    @Get('/club-announcements/:AnnouncementID/seen-by')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ counts { Recipients, Seen, Mailed, MailQueued, MailFailed, MailOff, NoEmail, Contacts, Push }, people [{ RecipientID, Kind account|contact, Name, Kinds, Via, SeenAt, MailState, MailedAt, Push }] } -- names, kinds and the children\'s names only, never a contact.' })
    async seenBy(@RequestID() requestID: string, @Param() p: AnnouncementIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET club-announcements/:id/seen-by => validationOK' });
        const d = (await this.announcements.seenBy(requestID, uid(res), p.AnnouncementID))['data'];
        res.json({ counts: pickRow(d, 'counts') ?? {}, people: pickSet(d, 'people').map(withVia) });
    }

    @Get('/club-announcements/:AnnouncementID/files/:FileID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The attachment, streamed (inline), for whoever may read the announcement.' })
    async file(@RequestID() requestID: string, @Param() p: AnnouncementFileParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET club-announcements/:id/files/:fileID => validationOK' });
        const f = pickRow((await this.announcements.file(requestID, uid(res), p.FileID))['data'], 'file');
        if (!f || num(f, 'AnnouncementID') !== p.AnnouncementID) throw new HttpException('117860', HttpStatus.FORBIDDEN);
        const stream = await this.s3.getStream(cellText(f['S3Key']), requestID);
        if (!stream) throw new HttpException('117863', HttpStatus.NOT_ACCEPTABLE);
        const name = cellText(f['FileName']) || 'privitak';
        res.setHeader('Content-Type', cellText(f['MimeType']) || 'application/octet-stream');
        res.setHeader('Content-Disposition', attachmentHeader(name).replace(/^attachment/, 'inline'));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
        stream.pipe(res);
    }

    @Put('/club-announcements/:AnnouncementID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ announcement { AnnouncementID, ClubID, CorrectedAt, Changed } } -- a CORRECTION: the old text is kept, "ispravljeno" with the time; those who had opened it get an alert.' })
    @ApiNotAcceptableResponse({ description: 'Title 3..120 (42153), text 1..5000 (42154), withdrawn (117858), the club read-only (117003 / 117004).' })
    async correct(@RequestID() requestID: string, @Param() p: AnnouncementIdParam, @Body() body: AnnouncementCorrectDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT club-announcements/:id => validationOK' });
        const actor = uid(res);
        if (!titleOk(body.Title)) throw new HttpException('42153', HttpStatus.NOT_ACCEPTABLE);
        if (!bodyOk(body.Body)) throw new HttpException('42154', HttpStatus.NOT_ACCEPTABLE);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'announcement.correct', targetType: 'announcement', targetID: p.AnnouncementID },
            () => this.announcements.correct(requestID, actor, p.AnnouncementID, body.Title.trim(), body.Body),
            (r) => {
                const a = pickRow(r['data'], 'announcement') ?? {};
                return {
                    summary: `Announcement #${String(p.AnnouncementID)} of club #${cellText(a['ClubID'])} ${num(a, 'Changed') ? 'corrected' : 'unchanged'}`,
                    details: { clubID: num(a, 'ClubID'), changed: num(a, 'Changed'), told: pickSet(r['data'], 'alerts').length },
                };
            });
        const a = pickRow(ret['data'], 'announcement') ?? {};
        this.notify.alerts(requestID, ret, p.AnnouncementID);
        this.notify.changed(requestID, pickSet(ret['data'], 'watchers').map((w) => num(w, 'UserID')), p.AnnouncementID, num(a, 'ClubID'));
        res.json({ announcement: a, Told: pickSet(ret['data'], 'alerts').length });
    }

    @Post('/club-announcements/:AnnouncementID/withdraw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ announcement { AnnouncementID, ClubID, WithdrawnAt, Already } } -- it says so from then on; its recipients no longer get the text or the files; queued mails are dropped. Twice = once.' })
    @ApiNotAcceptableResponse({ description: 'The reason, at most 200 characters (42155); the club read-only (117003 / 117004).' })
    async withdraw(@RequestID() requestID: string, @Param() p: AnnouncementIdParam, @Body() body: AnnouncementWithdrawDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST club-announcements/:id/withdraw => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'announcement.withdraw', targetType: 'announcement', targetID: p.AnnouncementID },
            () => this.announcements.withdraw(requestID, actor, p.AnnouncementID, body.Reason ?? ''),
            (r) => {
                const a = pickRow(r['data'], 'announcement') ?? {};
                return {
                    summary: `Announcement #${String(p.AnnouncementID)} of club #${cellText(a['ClubID'])} ${num(a, 'Already') ? 'was already withdrawn' : 'withdrawn'}`,
                    details: { clubID: num(a, 'ClubID'), already: num(a, 'Already') },
                };
            });
        const a = pickRow(ret['data'], 'announcement') ?? {};
        this.notify.changed(requestID, pickSet(ret['data'], 'watchers').map((w) => num(w, 'UserID')), p.AnnouncementID, num(a, 'ClubID'));
        res.json({ announcement: a });
    }

    // ================================================================================================================
    // THE CLUB'S SIDE: the list, the picker, the preview, the send
    // ================================================================================================================

    @Get('/clubs/:ClubID/announcements')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ access { CanWrite, Role, ClubStatus }, total, announcements [{ AnnouncementID, Title, Scope, Targets, ToParents, ToPlayers, ToCoaches, ToBoard, IsImportant, AuthorName, AuthorRole, IsMine, SentAt, CorrectedAt, WithdrawnAt, Files, Recipients, Seen, Mailed }] } -- the president / secretary every one, a coach their own. ?Q=&Limit=&Offset=' })
    async clubList(@RequestID() requestID: string, @Param() p: AnnouncementsClubParam, @Query() q: ClubAnnouncementsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/announcements => validationOK' });
        const d = (await this.announcements.clubList(requestID, uid(res), p.ClubID, q.Q ?? '', q.Limit ?? 50, q.Offset ?? 0))['data'];
        res.json({ access: pickRow(d, 'access') ?? {}, total: num(pickRow(d, 'total'), 'Total'), announcements: pickSet(d, 'announcements') });
    }

    @Get('/clubs/:ClubID/announcements/options')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ access { Role, Scopes, MayBoard, ClubStatus, CanSend }, sections [{ SectionID, Sport }], groups [{ GroupID, Name, SectionID, Members }] } -- what the caller may pick.' })
    async options(@RequestID() requestID: string, @Param() p: AnnouncementsClubParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/announcements/options => validationOK' });
        const d = (await this.announcements.options(requestID, uid(res), p.ClubID))['data'];
        res.json({ access: pickRow(d, 'access') ?? {}, sections: pickSet(d, 'sections'), groups: pickSet(d, 'groups') });
    }

    @Post('/clubs/:ClubID/announcements/preview')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ preview { People, Parents, Helpers, Players, Coaches, Board, Contacts, Push, Mails, MailOff, NoEmail, SendCode } } -- who it would reach; nothing is written.' })
    @ApiNotAcceptableResponse({ description: 'The audience (42151, 42152), no audience (117854), a section / group not of the club (117853).' })
    async preview(@RequestID() requestID: string, @Param() p: AnnouncementsClubParam, @Body() body: AnnouncementAudienceDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/announcements/preview => validationOK' });
        const a = audienceOf(body);
        if (!audienceOk(a)) throw new HttpException('117854', HttpStatus.NOT_ACCEPTABLE);
        const d = (await this.announcements.create(requestID, uid(res), p.ClubID, '', '', a, Number(body.Important ?? 0) === 1, [], 0))['data'];
        res.json({ preview: pickRow(d, 'preview') ?? {} });
    }

    @Post('/clubs/:ClubID/announcements')
    @Roles('user')
    @UseInterceptors(FilesInterceptor('files', MAX_FILES, { limits: { fileSize: MAX_FILE_BYTES + 1, files: MAX_FILES } }))
    @ApiConsumes('multipart/form-data', 'application/json')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ announcement { AnnouncementID, ClubID, Title, Scope, IsImportant, RecipientCount, AuthorRole, SentAt }, counts { People, Push, Mails, MailOff, NoEmail, Contacts } }. Multipart: files (0..5, PDF or a picture, 10 MB each) + Title, Body, Scope, SectionIDs, GroupIDs, ToParents, ToPlayers, ToCoaches, ToBoard, Important.' })
    @ApiNotAcceptableResponse({ description: 'Title (42153), text (42154), the audience (42151, 42152, 117853, 117854), nobody in it (117855), setup (117009), read-only (117003 / 117004), a file (117862), storage (117863).' })
    async create(
        @RequestID() requestID: string, @Param() p: AnnouncementsClubParam, @Body() body: AnnouncementCreateDto,
        @UploadedFiles() files: UploadedFileShape[] | undefined, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/announcements => validationOK' });
        const actor = uid(res);
        if (!titleOk(body.Title)) throw new HttpException('42153', HttpStatus.NOT_ACCEPTABLE);
        if (!bodyOk(body.Body)) throw new HttpException('42154', HttpStatus.NOT_ACCEPTABLE);
        const a = audienceOf(body);
        if (!audienceOk(a)) throw new HttpException('117854', HttpStatus.NOT_ACCEPTABLE);
        const important = Number(body.Important ?? 0) === 1;
        // the files: what they ARE, how big
        const checked = (files ?? []).map((f) => {
            const type = f?.buffer && f.size > 0 && f.size <= MAX_FILE_BYTES ? sniffFileType(f.buffer) : null;
            if (!type || !FILE_MIMES.has(type.mime)) throw new HttpException('117862', HttpStatus.NOT_ACCEPTABLE);
            return { f, type };
        });
        const stored: StoredFile[] = [];
        const ret: ReturnData = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'announcement.send', targetType: 'club', targetID: p.ClubID },
            async () => {
                // may this caller send THIS to THESE, now? -- asked before a byte is stored
                const pre = pickRow((await this.announcements.create(requestID, actor, p.ClubID, '', '', a, important, [], 0))['data'], 'preview') ?? {};
                if (num(pre, 'SendCode') !== 0) throw new HttpException(String(num(pre, 'SendCode')), HttpStatus.NOT_ACCEPTABLE);
                if (num(pre, 'People') === 0) throw new HttpException('117855', HttpStatus.NOT_ACCEPTABLE);
                try {
                    if (checked.length > 0 && !this.s3.isEnabled()) throw new HttpException('117863', HttpStatus.NOT_ACCEPTABLE);
                    for (const { f, type } of checked) {
                        const key = announcementFileKey(p.ClubID, randomUUID(), type.ext);
                        if (!(await this.s3.putPrivate(key, f.buffer, type.mime, requestID))) throw new HttpException('117863', HttpStatus.NOT_ACCEPTABLE);
                        stored.push({ Key: key, Name: fileNameFor(f.originalname, type.ext), Mime: type.mime, Size: f.size });
                    }
                    return await this.announcements.create(requestID, actor, p.ClubID, body.Title.trim(), body.Body, a, important, stored, 1);
                } catch (err) {
                    for (const st of stored) await this.s3.deleteByKey(st.Key, requestID);
                    throw err;
                }
            },
            (r) => {
                const x = pickRow(r['data'], 'announcement') ?? {};
                const c = pickRow(r['data'], 'counts') ?? {};
                return {
                    summary: `Announcement #${cellText(x['AnnouncementID'])} sent in club #${String(p.ClubID)} (${a.scope}) to ${String(num(c, 'People'))} people, ${String(num(c, 'Mails'))} mail(s)`,
                    details: {
                        announcementID: num(x, 'AnnouncementID'), scope: a.scope, sections: a.sectionIDs, groups: a.groupIDs, important,
                        parents: a.toParents, players: a.toPlayers, coaches: a.toCoaches, board: a.toBoard, people: num(c, 'People'), mails: num(c, 'Mails'), files: stored.length,
                    },
                };
            });
        const x = pickRow(ret['data'], 'announcement') ?? {};
        const id = num(x, 'AnnouncementID');
        this.notify.alerts(requestID, ret, id);
        this.notify.club(requestID, p.ClubID);
        this.worker.kick();
        res.json({ announcement: x, counts: pickRow(ret['data'], 'counts') ?? {} });
    }
}
