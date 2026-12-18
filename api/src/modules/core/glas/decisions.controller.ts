import { randomUUID } from 'crypto';
import { Response } from 'express';
import {
    Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { PdfService } from '../../../common/pdf/pdf.service';
import { sniffFileType } from '../../../common/s3/fileType';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { fileNameFor } from '../clubAnnouncements/announcementRules';
import { attachmentHeader } from '../members/membersRegister';
import { FILE_MIMES, MAX_FILES, MAX_FILE_BYTES, decisionFileKey, replaceOk, sessionDateOk, textOk, titleOk } from './decisionRules';
import { type GlasLang, registerFileBase, registerPdfName, renderRegisterPdf, renderRegisterXlsx } from './glasExport';
import { GlasNotifyService } from './glasNotify.service';
import { type DecisionInput, GlasService, type StoredFile } from './glas.service';
import { DecisionCreateDto, DecisionFileParam, DecisionIdParam, DecisionsExportQuery, DecisionsListQuery, GlasClubParam } from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Row = Record<string, unknown>;
const num = (r: Row | null | undefined, k: string): number => Number(r?.[k] ?? 0);
/** The part of multer's file object used here. */
interface UploadedFileShape { originalname?: string; size: number; buffer: Buffer }
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * THE REGISTER OF DECISIONS -- GLAS KLUBA, FIRST STEP (knjiga odluka; PLAN §4.15 "The register of decisions"; task 24): the president
 * or the secretary ENTERS a decision (the body, the day and session, the title, the text, the signed minutes as a scan, the poll
 * that advised it, who sees it); it gets the next number of its year from the locked counter ("7/2027", no gaps) and IS NEVER
 * EDITED -- PUT and DELETE answer 117979, and no proc changes a row: a correction or a repeal is a new decision naming the old one
 * (the old one then shows "zamijenjena odlukom 9/2027"). A scan may be ADDED later (append-only). Members read the published ones
 * (the app's ☰ › Odluke); the board sees all; the register exports as PDF and Excel (Uprava).
 *
 * NO AUTHORISATION IN HERE: DecisionAccess (who reads, who enters). This controller checks the files (what the bytes ARE, how many,
 * how big), stores them under the club's prefix only AFTER the proc's check said the caller may enter it, and deletes them again
 * if the entry is refused. AUDITED (runAudited, refusals too): decision.enter, decision.file-add, decisions.export, and the refused
 * edit (decision.edit) -- ids, numbers and counts, never a text.
 */
@ApiTags('decisions')
@ApiForbiddenResponse({ description: 'No standing in that club (117001), only the president and the secretary enter (117976), no such decision for you (117977), only the board exports (117978), no such file for you (117987).' })
@Controller()
export class DecisionsController {
    private readonly logger = new Logger(DecisionsController.name);

    constructor(
        private readonly glas: GlasService,
        private readonly notify: GlasNotifyService,
        private readonly s3: S3Service,
        private readonly pdfs: PdfService,
        private readonly audit: AuditService,
    ) { }

    private checkFiles(files: UploadedFileShape[] | undefined): Array<{ f: UploadedFileShape; type: { mime: string; ext: string } }> {
        return (files ?? []).map((f) => {
            const type = f?.buffer && f.size > 0 && f.size <= MAX_FILE_BYTES ? sniffFileType(f.buffer) : null;
            if (!type || !FILE_MIMES.has(type.mime)) throw new HttpException('117985', HttpStatus.NOT_ACCEPTABLE);
            return { f, type };
        });
    }

    /** Store the checked files under decisions/<ClubID>/, run `then`, and delete them again when it throws. */
    private async withStored(requestID: string, clubID: number, checked: ReturnType<DecisionsController['checkFiles']>,
        then: (stored: StoredFile[]) => Promise<ReturnData>): Promise<ReturnData> {
        const stored: StoredFile[] = [];
        try {
            if (checked.length > 0 && !this.s3.isEnabled()) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
            for (const { f, type } of checked) {
                const key = decisionFileKey(clubID, randomUUID(), type.ext);
                if (!(await this.s3.putPrivate(key, f.buffer, type.mime, requestID))) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
                stored.push({ Key: key, Name: fileNameFor(f.originalname, type.ext), Mime: type.mime, Size: f.size });
            }
            return await then(stored);
        } catch (err) {
            for (const st of stored) await this.s3.deleteByKey(st.Key, requestID);
            throw err;
        }
    }

    // ================================================================================================================
    // MINE (the app's ☰ › Odluke) -- declared before /decisions/:DecisionID
    // ================================================================================================================

    @Get('/decisions/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ clubs [{ ClubID, ClubName, Board, CanEnter }], decisions [{ DecisionID, ClubID, ClubName, Year, Number, Label, Body, SessionDate, Session, Title, Text (the first 240 characters), Visibility, ReplaceKind, ReplacesLabel, ReplacedByLabel, ReplacedByKind, Files }] } -- every club where I may read decisions (a role; my own record; a full guardian of a member).' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET decisions/mine => validationOK' });
        const d = (await this.glas.decisionsMine(requestID, uid(res)))['data'];
        res.json({ clubs: pickSet(d, 'clubs'), decisions: pickSet(d, 'decisions') });
    }

    // ================================================================================================================
    // ONE DECISION
    // ================================================================================================================

    @Get('/decisions/:DecisionID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ decision { DecisionID, ClubID, ClubName, Year, Number, Label, Body, SessionDate, Session, Title, Text, Visibility, ReplaceKind, EnteredByName, EnteredByRole, EnteredAt }, files [{ FileID, FileName, MimeType, SizeBytes, AddedByName, AddedAt }], replaces { DecisionID, Label, Title, Visible } | null, replacedBy { DecisionID, Label, ReplaceKind, Title, Visible } | null, poll { PollID, Question, IsClosed, Recipients, Answered, CanOpen } | null, my { Board, CanEnter } }' })
    async one(@RequestID() requestID: string, @Param() p: DecisionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET decisions/:id => validationOK' });
        const d = (await this.glas.decision(requestID, uid(res), p.DecisionID))['data'];
        res.json({
            decision: pickRow(d, 'decision'), files: pickSet(d, 'files'), replaces: pickRow(d, 'replaces') ?? null,
            replacedBy: pickRow(d, 'replacedBy') ?? null, poll: pickRow(d, 'poll') ?? null, my: pickRow(d, 'my') ?? {},
        });
    }

    /** NEVER EDITED (PLAN §4.15 step 2): every edit is refused -- a correction or a repeal is a new decision naming this one. */
    @Put('/decisions/:DecisionID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiNotAcceptableResponse({ description: 'ALWAYS 117979: a decision in the register is never edited; enter a new decision that corrects or repeals it (POST /clubs/:id/decisions with ReplacesDecisionID + ReplaceKind).' })
    async edit(@RequestID() requestID: string, @Param() p: DecisionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT decisions/:id => refused (never edited)' });
        await this.refuseChange(requestID, uid(res), p.DecisionID);
        res.status(HttpStatus.NOT_ACCEPTABLE).end();
    }

    @Delete('/decisions/:DecisionID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiNotAcceptableResponse({ description: 'ALWAYS 117979: nothing in the register is deleted.' })
    async remove(@RequestID() requestID: string, @Param() p: DecisionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE decisions/:id => refused (never deleted)' });
        await this.refuseChange(requestID, uid(res), p.DecisionID);
        res.status(HttpStatus.NOT_ACCEPTABLE).end();
    }

    /** The refusal, audited as decision.edit (so a try shows in the log); the same answer for every id: nothing is learned. */
    private async refuseChange(requestID: string, actor: number, decisionID: number): Promise<never> {
        await this.audit.logRefusal(requestID, { actorUserID: actor, action: 'decision.edit', targetType: 'decision', targetID: decisionID }, '117979', {});
        throw new HttpException('117979', HttpStatus.NOT_ACCEPTABLE);
    }

    @Get('/decisions/:DecisionID/files/:FileID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The attachment (the signed minutes), streamed inline, for whoever may read the decision.' })
    async file(@RequestID() requestID: string, @Param() p: DecisionFileParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET decisions/:id/files/:fileID => validationOK' });
        const f = pickRow((await this.glas.file(requestID, uid(res), p.FileID))['data'], 'file');
        if (!f || num(f, 'DecisionID') !== p.DecisionID) throw new HttpException('117987', HttpStatus.FORBIDDEN);
        const stream = await this.s3.getStream(cellText(f['S3Key']), requestID);
        if (!stream) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
        const name = cellText(f['FileName']) || 'odluka';
        res.setHeader('Content-Type', cellText(f['MimeType']) || 'application/octet-stream');
        res.setHeader('Content-Disposition', attachmentHeader(name).replace(/^attachment/, 'inline'));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
        stream.pipe(res);
    }

    @Post('/decisions/:DecisionID/files')
    @Roles('user')
    @UseInterceptors(FilesInterceptor('files', MAX_FILES, { limits: { fileSize: MAX_FILE_BYTES + 1, files: MAX_FILES } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ files { DecisionID, ClubID, Files, Added } } -- a scan ADDED to a decision in the register (append-only: never removed). Multipart: files (1..10, PDF or a picture, 20 MB each).' })
    @ApiNotAcceptableResponse({ description: 'A file (117985), storage (117986), the club read-only (117003 / 117004).' })
    async fileAdd(@RequestID() requestID: string, @Param() p: DecisionIdParam, @UploadedFiles() files: UploadedFileShape[] | undefined, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST decisions/:id/files => validationOK' });
        const actor = uid(res);
        const checked = this.checkFiles(files);
        if (checked.length === 0) throw new HttpException('117985', HttpStatus.NOT_ACCEPTABLE);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'decision.file-add', targetType: 'decision', targetID: p.DecisionID },
            async () => {
                const pre = pickRow((await this.glas.fileAdd(requestID, actor, p.DecisionID, [], 0))['data'], 'files') ?? {};
                return this.withStored(requestID, num(pre, 'ClubID'), checked, (stored) => this.glas.fileAdd(requestID, actor, p.DecisionID, stored, 1));
            },
            (r) => {
                const x = pickRow(r['data'], 'files') ?? {};
                return { summary: `Decision #${String(p.DecisionID)} of club #${cellText(x['ClubID'])}: ${String(num(x, 'Added'))} file(s) added`,
                    details: { clubID: num(x, 'ClubID'), added: num(x, 'Added'), files: num(x, 'Files') } };
            });
        const x = pickRow(ret['data'], 'files') ?? {};
        this.notify.club(requestID, num(x, 'ClubID'), 'decisions');
        res.json({ files: x });
    }

    // ================================================================================================================
    // THE CLUB'S REGISTER
    // ================================================================================================================

    @Get('/clubs/:ClubID/decisions')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ access { Board, CanEnter, ClubName, ClubStatus }, years [{ Year, Count }], decisions [{ DecisionID, Year, Number, Label, Body, SessionDate, Session, Title, Text (240), Visibility, PollID, PollQuestion, ReplacesDecisionID, ReplaceKind, ReplacesLabel, ReplacedByID, ReplacedByLabel, ReplacedByKind, ReplacedByVisible, Files, EnteredByName, EnteredByRole, EnteredAt }] } -- the board every decision, a reader the published ones. ?Year=&Q=' })
    async list(@RequestID() requestID: string, @Param() p: GlasClubParam, @Query() q: DecisionsListQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/decisions => validationOK' });
        const d = (await this.glas.decisions(requestID, uid(res), p.ClubID, Number(q.Year ?? 0), q.Q ?? '', 0))['data'];
        res.json({ access: pickRow(d, 'access') ?? {}, years: pickSet(d, 'years'), decisions: pickSet(d, 'decisions') });
    }

    @Get('/clubs/:ClubID/decisions/export')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The register as a PDF (landscape: the table, then the texts) or .xlsx; X-Rows = how many decisions. The board; an (Uprava) feature. Audited decisions.export. ?Format=pdf|xlsx&Year=(0 = all)&Lang=hr|en' })
    async exportFile(@RequestID() requestID: string, @Param() p: GlasClubParam, @Query() q: DecisionsExportQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/decisions/export => validationOK' });
        const actor = uid(res);
        const lang: GlasLang = q.Lang === 'en' ? 'en' : 'hr';
        const year = Number(q.Year ?? 0);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'decisions.export', targetType: 'club', targetID: p.ClubID },
            async () => {
                const d = (await this.glas.decisions(requestID, actor, p.ClubID, year, '', 1))['data'];
                const club = pickRow(d, 'club') ?? {};
                const decisions = pickSet(d, 'decisions');
                const input = { club, decisions, year, lang, today: zagrebToday() };
                const file = q.Format === 'pdf' ? await renderRegisterPdf(this.pdfs, input) : await renderRegisterXlsx(input);
                return { file, rows: decisions.length, short: cellText(club['ShortName']) };
            },
            (r) => ({ summary: `The register of decisions of club #${String(p.ClubID)} exported (${q.Format}, ${year > 0 ? String(year) : 'all years'}): ${String(r.rows)} decision(s)`,
                details: { clubID: p.ClubID, format: q.Format, year, rows: r.rows } }));
        res.setHeader('Content-Type', q.Format === 'pdf' ? 'application/pdf' : XLSX);
        res.setHeader('Content-Disposition', attachmentHeader(q.Format === 'pdf' ? registerPdfName(out.short, year, lang) : `${registerFileBase(out.short, year, lang)}.xlsx`));
        res.setHeader('X-Rows', String(out.rows));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Rows');
        res.setHeader('Cache-Control', 'no-store');
        res.end(out.file);
    }

    @Post('/clubs/:ClubID/decisions')
    @Roles('user')
    @UseInterceptors(FilesInterceptor('files', MAX_FILES, { limits: { fileSize: MAX_FILE_BYTES + 1, files: MAX_FILES } }))
    @ApiConsumes('multipart/form-data', 'application/json')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ decision { DecisionID, ClubID, Year, Number, Label, Visibility, ReplacesDecisionID, ReplacesLabel, ReplaceKind, Files } } -- ENTERED: the next number of the year of its day, never edited after. Multipart: files (0..10, PDF or a picture, 20 MB each) + Body, SessionDate, Session, Title, Text, Visibility, PollID, ReplacesDecisionID, ReplaceKind.' })
    @ApiNotAcceptableResponse({ description: 'The fields (42192-42194, 117984), the day (117983), the poll (117982), the decision it replaces (117980, 117981, 117988), a file (117985), storage (117986), read-only (117003 / 117004).' })
    async create(
        @RequestID() requestID: string, @Param() p: GlasClubParam, @Body() body: DecisionCreateDto,
        @UploadedFiles() files: UploadedFileShape[] | undefined, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/decisions => validationOK' });
        const actor = uid(res);
        if (!titleOk(body.Title) || !textOk(body.Text)) throw new HttpException('42193', HttpStatus.NOT_ACCEPTABLE);
        if (!sessionDateOk(body.SessionDate, zagrebToday())) throw new HttpException('117983', HttpStatus.NOT_ACCEPTABLE);
        const input: DecisionInput = {
            body: body.Body, sessionDate: body.SessionDate, session: (body.Session ?? '').trim(), title: body.Title.trim(), text: body.Text,
            visibility: body.Visibility, pollID: Number(body.PollID ?? 0), replacesID: Number(body.ReplacesDecisionID ?? 0), replaceKind: body.ReplaceKind ?? '',
        };
        if (!replaceOk(input.replacesID, input.replaceKind)) throw new HttpException('117988', HttpStatus.NOT_ACCEPTABLE);
        const checked = this.checkFiles(files);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'decision.enter', targetType: 'club', targetID: p.ClubID },
            async () => {
                // may this caller enter THIS, now? -- asked before a byte is stored
                await this.glas.decisionCreate(requestID, actor, p.ClubID, input, [], 0);
                return this.withStored(requestID, p.ClubID, checked, (stored) => this.glas.decisionCreate(requestID, actor, p.ClubID, input, stored, 1));
            },
            (r) => {
                const x = pickRow(r['data'], 'decision') ?? {};
                return {
                    summary: `Decision ${cellText(x['Label'])} (#${cellText(x['DecisionID'])}) entered in club #${String(p.ClubID)}${num(x, 'ReplacesDecisionID') ? ` (${cellText(x['ReplaceKind'])} of ${cellText(x['ReplacesLabel'])})` : ''}`,
                    details: {
                        decisionID: num(x, 'DecisionID'), label: cellText(x['Label']), body: input.body, visibility: input.visibility, pollID: input.pollID,
                        replaces: input.replacesID, replaceKind: input.replaceKind, files: num(x, 'Files'),
                    },
                };
            });
        this.notify.club(requestID, p.ClubID, 'decisions');
        res.json({ decision: pickRow(ret['data'], 'decision') ?? {} });
    }
}
