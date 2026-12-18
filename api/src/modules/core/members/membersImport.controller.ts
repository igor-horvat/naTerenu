import { randomUUID } from 'crypto';
import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { ImportApplyDto, ImportBatchParam, ImportDryRunDto } from './dto';
import {
    type CheckResult, type ExistingContact, type ExistingGroup, type ExistingMember, type RefusedRow, checkRows, refineMapping, refusedRows,
    unmappedHeaders,
} from './import/importCheck';
import { IMPORT_FIELDS, type ImportField, guessMapping, isImportField, mappingProblem, mappingToRemember, normHeader } from './import/importColumns';
import { TEMPLATE_FILE_NAME, importTemplateXlsx, refusedXlsx } from './import/importFiles';
import { ImportFileError, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, type ParsedTable, parseImportFile } from './import/importParse';
import { dayOf, memberOibScope } from './memberRules';
import { MembersService } from './members.service';
import { attachmentHeader } from './membersRegister';

type Row = Record<string, unknown>;
type Upload = { size: number; buffer: Buffer; originalname?: string } | undefined;
const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SAMPLE_ROWS = 5;

/**
 * THE IMPORT OF MEMBERS FROM EXCEL AND CSV (PLAN §4.1 step 3, §5.4, §5.12; task 09; the console's "Članovi -> Uvoz").
 *
 *   upload    the file is parsed in memory (import/importParse.ts) and KEPT privately (imports/<ClubID>/<uuid>); the
 *             answer is the headers, a few rows and the guessed mapping (the club's remembered one first)
 *   dry run   the kept file against the members as they are, with the mapping the secretary confirmed: per row new /
 *             changed / duplicate / wrong (import/importCheck.ts); the mapping is remembered for the club
 *   apply     THE CHECK RUNS AGAIN on the kept file -- the console sends no rows, only the dry run's fingerprint -- and
 *             its rows go in through ClubImportApply, in one transaction. NOTHING IS SENT TO ANYBODY.
 *   the log   the club's applied imports, and a batch's refused rows as Excel (every cell through safeCell)
 *
 * NO AUTHORISATION IN HERE: every proc decides (the president or the secretary of the club; a batch's club comes from
 * the batch's row). THE OIB: each one is hashed with the club's key to find the member, and encrypted before the proc
 * (as members.controller.ts does); no OIB and no cell of the file is logged.
 */
@ApiTags('members-import')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001, 117002), or no such import of a club of yours (117525).' })
@Controller()
export class MembersImportController {
    private readonly logger = new Logger(MembersImportController.name);

    constructor(
        private readonly members: MembersService,
        private readonly notify: ClubsNotifyService,
        private readonly crypto: FieldCryptoService,
        private readonly s3: S3Service,
        private readonly audit: AuditService,
    ) { }

    private static async parse(buffer: Buffer): Promise<ParsedTable> {
        try {
            return await parseImportFile(buffer);
        } catch (err) {
            if (err instanceof ImportFileError) throw new HttpException(err.code, HttpStatus.NOT_ACCEPTABLE);
            throw err;
        }
    }

    /** The kept file of a batch, parsed again: the dry run and "apply" read the same bytes. */
    private async keptFile(requestID: string, batch: Row | null): Promise<ParsedTable> {
        const key = cellText(batch?.['FileS3Key']);
        if (!key) throw new HttpException('117530', HttpStatus.NOT_ACCEPTABLE);
        const stream = await this.s3.getStream(key, requestID);
        if (!stream) throw new HttpException('117530', HttpStatus.NOT_ACCEPTABLE);
        const chunks: Buffer[] = [];
        for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
        return MembersImportController.parse(Buffer.concat(chunks));
    }

    /** The batch, its file and the check of it against the club's members as they are now. */
    private async check(requestID: string, userID: number, batchID: number, mapping: Array<ImportField | null> | null, skip: number[] | undefined) {
        const d = (await this.members.importContext(requestID, userID, batchID, 1))['data'];
        const batch = pickRow(d, 'batch');
        if (!batch) throw new HttpException('117525', HttpStatus.FORBIDDEN);
        if (!['uploaded', 'checked'].includes(cellText(batch['Status']))) throw new HttpException('117526', HttpStatus.NOT_ACCEPTABLE);
        const clubID = Number(batch['ClubID']);
        const table = await this.keptFile(requestID, batch);
        // "Apply" uses the mapping the dry run stored on the batch.
        const stored = batch['Mapping'];
        const fromBatch = (Array.isArray(stored) ? stored : typeof stored === 'string' ? JSON.parse(stored) as unknown[] : [])
            .map((f) => (isImportField(f) ? f : null));
        const use = mapping ?? fromBatch;
        if (mappingProblem(table.headers.length, use)) throw new HttpException('117527', HttpStatus.NOT_ACCEPTABLE);

        const contacts = new Map<number, ExistingContact[]>();
        for (const c of pickSet(d, 'contacts')) {
            const id = Number(c['MemberID']);
            contacts.set(id, [...(contacts.get(id) ?? []), {
                ContactID: Number(c['ContactID']), Name: cellText(c['Name']), Relation: cellText(c['Relation']), Email: cellText(c['Email']),
                Phone: cellText(c['Phone']), IsPayer: Number(c['IsPayer']),
            }]);
        }
        const groupsOf = new Map<number, number[]>();
        for (const g of pickSet(d, 'memberGroups')) {
            const id = Number(g['MemberID']);
            groupsOf.set(id, [...(groupsOf.get(id) ?? []), Number(g['GroupID'])]);
        }
        const members: ExistingMember[] = pickSet(d, 'members').map((m) => {
            const id = Number(m['MemberID']);
            return {
                MemberID: id, MemberNo: Number(m['MemberNo']), Name: cellText(m['Name']), Surname: cellText(m['Surname']),
                OibHash: cellText(m['OibHash']) || null, BirthDate: dayOf(m['BirthDate']), Sex: cellText(m['Sex']), Address: cellText(m['Address']),
                PostalCode: cellText(m['PostalCode']), City: cellText(m['City']), JoinedDate: dayOf(m['JoinedDate']), Category: cellText(m['Category']),
                Note: cellText(m['Note']), LeftDate: dayOf(m['LeftDate']), GroupIDs: groupsOf.get(id) ?? [], Contacts: contacts.get(id) ?? [],
            };
        });
        const groups: ExistingGroup[] = pickSet(d, 'groups').map((g) => ({ GroupID: Number(g['GroupID']), Name: cellText(g['Name']) }));
        const scope = memberOibScope(clubID);
        const result = checkRows({
            headers: table.headers, rows: table.rows, mapping: use, members, groups, today: zagrebToday(), skip: new Set(skip ?? []),
            oibHash: (oib) => {
                // Without the key no OIB can be matched or stored: the import says so instead of guessing.
                if (!this.crypto.ready()) throw new HttpException('117516', HttpStatus.NOT_ACCEPTABLE);
                return this.crypto.oibHash(scope, oib);
            },
        });
        return { batch, clubID, table, mapping: use, result, scope };
    }

    // ---- the log and the template ----------------------------------------------------------------------------------

    /** The import log: the club's applied imports, newest first; and what the import reads (fields, limits). */
    @Get('/clubs/:ClubID/imports')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ batches: [{ BatchID, FileName, Format, RowsTotal, RowsNew, RowsChanged, RowsDuplicate, RowsWrong, RowsSkipped, RowsWarning, RefusedRows, FileKept, ByName, AppliedAt }], fields: [...], limits: { Bytes, Rows } }' })
    async list(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/imports => validationOK' });
        const d = (await this.members.importsList(requestID, uid(res), param.ClubID))['data'];
        res.json({ batches: pickSet(d, 'batches'), fields: IMPORT_FIELDS, limits: { Bytes: MAX_IMPORT_BYTES, Rows: MAX_IMPORT_ROWS } });
    }

    /** The template: an Excel with the headers the import guesses, one example row and a sheet of hints. */
    @Get('/clubs/:ClubID/imports/template')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The Excel file, as an attachment.' })
    async template(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/imports/template => validationOK' });
        // The proc is asked only for its answer to "may this person import here".
        await this.members.importsList(requestID, uid(res), param.ClubID);
        const file = await importTemplateXlsx();
        res.setHeader('Content-Type', XLSX);
        res.setHeader('Content-Disposition', attachmentHeader(TEMPLATE_FILE_NAME));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(file);
    }

    // ---- upload -> dry run -> apply --------------------------------------------------------------------------------

    /**
     * UPLOAD: .xlsx or .csv (UTF-8 or Windows-1250; ; , or tab), at most 5 MB and 5000 rows, parsed in memory and kept.
     * Answers the headers, the first rows and the guessed mapping. Nothing of the members changes.
     */
    @Post('/clubs/:ClubID/imports')
    @Roles('user')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BatchID, ClubID, FileName, Format, Encoding, Rows, headers: [...], sample: [[...]], mapping: [Field | \'\'], remembered: [0 | 1], fields: [...] }' })
    @ApiNotAcceptableResponse({ description: 'No file or too big (42088), not readable (117521), empty (117522), too many rows (117523), an old .xls (117524), not stored (117531), closed (117003), paused (117004).' })
    async upload(@RequestID() requestID: string, @Param() param: ClubIdParam, @UploadedFile() file: Upload, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/imports => validationOK' });
        if (!file || file.size === 0 || file.size > MAX_IMPORT_BYTES) throw new HttpException('42088', HttpStatus.NOT_ACCEPTABLE);
        const table = await MembersImportController.parse(file.buffer);
        // multer reads the name as latin1; a Croatian letter in it is UTF-8 bytes.
        const rawName = String(file.originalname ?? '');
        const utf8 = Buffer.from(rawName, 'latin1').toString('utf8');
        const fileName = (utf8.includes('�') ? rawName : utf8).replace(/[\r\n\t]/g, ' ').slice(0, 200);
        const key = `imports/${String(param.ClubID)}/${randomUUID()}.${table.format}`;
        // The proc decides who may import; the file is stored only after it said yes.
        const d = (await this.members.importStart(requestID, uid(res), param.ClubID, fileName, key, table.format, table.encoding, table.rows.length))['data'];
        const batch = pickRow(d, 'batch') ?? {};
        const stored = await this.s3.putPrivate(key, file.buffer, table.format === 'xlsx' ? XLSX : 'text/csv', requestID);
        if (!stored) throw new HttpException('117531', HttpStatus.NOT_ACCEPTABLE);
        const remembered: Record<string, string> = {};
        for (const m of pickSet(d, 'mapping')) remembered[cellText(m['Header'])] = cellText(m['Field']);
        const rememberedHeaders = new Set(Object.keys(remembered));
        const known = table.headers.map((h) => rememberedHeaders.has(normHeader(h)));
        const mapping = refineMapping(guessMapping(table.headers, remembered), table.rows, known.map((k) => !k));
        res.json({
            BatchID: batch['BatchID'], ClubID: batch['ClubID'], FileName: fileName, Format: table.format, Encoding: table.encoding, Rows: table.rows.length,
            headers: table.headers, sample: table.rows.slice(0, SAMPLE_ROWS), mapping: mapping.map((f) => f ?? ''), remembered: known.map((k) => (k ? 1 : 0)),
            fields: IMPORT_FIELDS,
        });
    }

    private static rowsOut(result: CheckResult): Row[] {
        // `write` stays here: the console gets what a row is and why, never the rows to write.
        return result.rows.map((r) => ({
            Row: r.row, Status: r.status, MemberNo: r.MemberNo, Name: r.Name, Surname: r.Surname, BirthDate: r.BirthDate, MemberID: r.MemberID,
            Changes: r.changes, Errors: r.errors, Warnings: r.warnings, Of: r.of ?? null,
        }));
    }

    /**
     * THE DRY RUN: what applying the file with this mapping would do, per row. Nothing of the members changes; the
     * mapping is remembered for the club, and the batch keeps the counts and the result's fingerprint.
     */
    @Post('/imports/:BatchID/dry-run')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BatchID, ClubID, Fingerprint, counts: { Rows, New, Changed, Duplicate, Wrong, Skipped, Warnings }, rows: [{ Row, Status: new | changed | duplicate | wrong | skipped, MemberNo, Name, Surname, BirthDate, MemberID, Changes: [{ field, old, new }], Errors: [{ field, key, value }], Warnings: [...], Of: { kind: member | row, memberNo, row } }], missingGroups: [{ Name, Rows }], unmapped: [...] }' })
    @ApiNotAcceptableResponse({ description: 'A bad mapping (42089, 117527), applied or expired already (117526), the file is gone (117530), no encryption key (117516).' })
    async dryRun(@RequestID() requestID: string, @Param() param: ImportBatchParam, @Body() body: ImportDryRunDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST imports/:id/dry-run => validationOK' });
        const mapping = body.Mapping.map((f) => (isImportField(f) ? f : null));
        const c = await this.check(requestID, uid(res), param.BatchID, mapping, body.Skip);
        await this.members.importCheckSave(requestID, uid(res), param.BatchID, mapping.map((f) => f ?? ''),
            mappingToRemember(c.table.headers, mapping), c.result.counts, c.result.fingerprint);
        res.json({
            BatchID: param.BatchID, ClubID: c.clubID, Fingerprint: c.result.fingerprint, counts: c.result.counts,
            rows: MembersImportController.rowsOut(c.result), missingGroups: c.result.missingGroups, unmapped: unmappedHeaders(c.table.headers, mapping),
        });
    }

    /**
     * APPLY: the check runs again on the kept file; when its fingerprint is still the dry run's, the new and changed
     * rows go in, in one transaction. Audited as 'members.import' (the counts, never a name). Nothing is sent.
     */
    @Post('/imports/:BatchID/apply')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ BatchID, ClubID, FileName, RowsTotal, RowsNew, RowsChanged, RowsDuplicate, RowsWrong, RowsSkipped, RowsWarning, AppliedAt }' })
    @ApiNotAcceptableResponse({ description: 'The members changed since the check (117528), nothing to import (117529), applied already (117526), 42091, closed (117003), paused (117004).' })
    async apply(@RequestID() requestID: string, @Param() param: ImportBatchParam, @Body() body: ImportApplyDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST imports/:id/apply => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'members.import', targetType: 'import', targetID: param.BatchID },
            async () => {
                const c = await this.check(requestID, actor, param.BatchID, null, body.Skip);
                if (c.result.fingerprint !== body.Fingerprint) throw new HttpException('117528', HttpStatus.NOT_ACCEPTABLE);
                const rows = c.result.rows.filter((r) => r.write).map((r) => {
                    const { Oib: oib, ...rest } = r.write as NonNullable<typeof r.write>;
                    if (!oib) return rest;
                    // Never a plain OIB in the database: the ciphertext and the keyed hash, as ClubMemberSave gets them.
                    return { ...rest, OibEnc: this.crypto.encrypt(c.scope, oib), OibHash: this.crypto.oibHash(c.scope, oib) };
                });
                if (rows.length === 0) throw new HttpException('117529', HttpStatus.NOT_ACCEPTABLE);
                const refused: RefusedRow[] = refusedRows(c.result);
                const ret = await this.members.importApply(requestID, actor, param.BatchID, c.result.fingerprint, rows, refused);
                return pickRow(ret['data'], 'batch') ?? {};
            },
            (b) => ({
                summary: `Members import #${String(param.BatchID)} into club #${cellText(b['ClubID'])}: ${cellText(b['RowsNew'])} new, ${cellText(b['RowsChanged'])} changed, ${cellText(b['RowsDuplicate'])} duplicate, ${cellText(b['RowsWrong'])} refused`,
                details: { clubID: b['ClubID'] ?? null, rows: b['RowsTotal'] ?? null },
            }));
        this.notify.afterClubChange(requestID, Number(out['ClubID'] ?? 0), 'members');
        res.json(out);
    }

    /** A batch's refused rows (and the rows that went in with a warning) as Excel, while its file is kept. */
    @Get('/imports/:BatchID/refused')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The Excel file, as an attachment: the row number, the outcome, the reason, then the file\'s own columns.' })
    @ApiNotAcceptableResponse({ description: 'The file is no longer kept (117530).' })
    async refused(@RequestID() requestID: string, @Param() param: ImportBatchParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET imports/:id/refused => validationOK' });
        const batch = pickRow((await this.members.importContext(requestID, uid(res), param.BatchID, 0))['data'], 'batch');
        if (!batch) throw new HttpException('117525', HttpStatus.FORBIDDEN);
        const table = await this.keptFile(requestID, batch);
        const stored = batch['Refused'];
        const list = (Array.isArray(stored) ? stored : typeof stored === 'string' && stored ? JSON.parse(stored) as unknown[] : []) as RefusedRow[];
        const file = await refusedXlsx(table.headers, table.rows, list.filter((x) => Number.isInteger(x?.r) && Array.isArray(x?.e)));
        res.setHeader('Content-Type', XLSX);
        res.setHeader('Content-Disposition', attachmentHeader(`Uvoz članova ${String(param.BatchID)} - odbijeni retci.xlsx`));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(file);
    }
}
