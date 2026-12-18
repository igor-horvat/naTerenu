import { randomUUID } from 'crypto';
import { Response } from 'express';
import {
    Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { PdfService } from '../../../common/pdf/pdf.service';
import { sniffFileType } from '../../../common/s3/fileType';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { attachmentHeader } from '../members/membersRegister';
import { sendPdf } from '../slips/slipViews';
import { cashDocFileName, renderCashDocumentPdf } from './cashDocument';
import {
    TreasuryAccountParam, TreasuryClubEntryParam, TreasuryCloseDto, TreasuryDocumentQuery, TreasuryEntriesQuery, TreasuryEntryCreateDto, TreasuryEntryIdParam,
    TreasuryEntryUpdateDto, TreasuryExportQuery, TreasuryFileIdParam, TreasuryOpeningDto, TreasuryStornoDto,
} from './dto';
import { exportFileBase, treasuryCsv, treasuryXlsx, treasuryZip } from './treasuryExport';
import { ENTRY_KINDS, TREASURY_FILE_MIMES, TREASURY_LIMITS, cashDocLabel, treasuryFileKey, treasuryOibScope } from './treasuryRules';
import { type EntryWrite, TreasuryService } from './treasury.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Row = Record<string, unknown>;
type Upload = { size: number; buffer: Buffer; originalname?: string } | undefined;
const num = (r: Row | null | undefined, k: string): number => Number(r?.[k] ?? 0);

/**
 * THE TREASURY (Blagajna; PLAN §4.0, §4.14 steps 1-5 and 7, §5.9, §5.12; task 22): THE TREASURER AND THE PRESIDENT keep every euro
 * in and out of the cash box and the bank accounts, each with a TYPE. Entries come from the payments (task 14's hook), from the
 * statement's lines ("not a fee", outgoing = a suggested expense) and by hand (cash, and transfers between the cash box and a
 * bank account). Each cash entry gets its uplatnica / isplatnica number (no gaps) and a printable PDF; a mistake is a STORNO
 * (both rows stay); a CLOSED MONTH changes only by storno; the cash box below zero on a day is WARNED, never refused. The
 * bill's photo or PDF is attached to an entry. For the accountant: the period as CSV, Excel and a ZIP with the attachments.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user and asks TreasuryAccess (president or treasurer, (Uprava), the
 * status guard). A partner's OIB is checked and ENCRYPTED HERE before the proc (context treasury-oib:<ClubID>), opened only in
 * the answers of the treasurer's own reads and in the accountant's export, never logged. AUDITED (runAudited, refusals too):
 * every write, the export. A summary names ids, kinds and amounts, never a partner or a member.
 */
@ApiTags('treasury')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not the president or the treasurer (117002), no such entry / file of a club of yours (117921).' })
@Controller()
export class TreasuryController {
    private readonly logger = new Logger(TreasuryController.name);

    constructor(
        private readonly treasury: TreasuryService,
        private readonly audit: AuditService,
        private readonly notify: ClubsNotifyService,
        private readonly s3: S3Service,
        private readonly crypto: FieldCryptoService,
        private readonly pdfs: PdfService,
    ) { }

    /** The OIB of a write: absent = unchanged (0), null = clear (1, nulls), a value = its ciphertext and keyed hash. */
    private oibWrite(clubID: number, oib: string | null | undefined): Pick<EntryWrite, 'OibSet' | 'OibEnc' | 'OibHash'> {
        if (oib === undefined) return { OibSet: 0, OibEnc: null, OibHash: null };
        if (oib === null) return { OibSet: 1, OibEnc: null, OibHash: null };
        // never a plain value in the database: without the key the OIB is refused, not stored
        if (!this.crypto.ready()) throw new HttpException('117944', HttpStatus.NOT_ACCEPTABLE);
        const scope = treasuryOibScope(clubID);
        return { OibSet: 1, OibEnc: this.crypto.encrypt(scope, oib), OibHash: this.crypto.oibHash(scope, oib) };
    }

    /** `PartnerOibEnc` -> `PartnerOib` (null when there is none or it does not open: `OibUnreadable` 1). */
    private openOib(row: Row): Row {
        const { PartnerOibEnc: enc, ...rest } = row;
        if (enc === null || enc === undefined || enc === '') return { ...rest, PartnerOib: null };
        const oib = this.crypto.decrypt(treasuryOibScope(num(row, 'ClubID')), enc);
        return oib === null ? { ...rest, PartnerOib: null, OibUnreadable: 1 } : { ...rest, PartnerOib: oib };
    }

    /** The club's open screens hear at once (Blagajna; the money screens). Best effort. */
    private changed(requestID: string, clubID: number): void {
        this.notify.afterClubChange(requestID, clubID, 'treasury');
    }

    // ================================================================================================================
    // BLAGAJNA
    // ================================================================================================================

    @Get('/clubs/:ClubID/treasury')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ club { ClubID, Status, PlainCase, OffersBooks, FiscalNotice, CanWrite, Today, LastEndedMonth }, accounts [{ AccountID, Kind, BankAccountID, Iban, BankName, Active, IsDefault, OpeningCents, OpeningDate, BalanceCents, LastClosedMonth, Entries, Suggested, NegativeDays, FirstNegativeDay, LowestCents }], types [{ Direction, Code, NameHr, NameEn, Source, Sort, Active }], counts { Suggested, TransfersOpen, LinesWaiting, LinesIgnored, Entries }, closings [{ AccountID, Month, BalanceCents, ClosedByName, ClosedAt }], limits }' })
    async get(@RequestID() requestID: string, @Param() p: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/treasury => validationOK' });
        const d = (await this.treasury.get(requestID, uid(res), p.ClubID))['data'];
        res.json({
            club: pickRow(d, 'club'), accounts: pickSet(d, 'accounts'), types: pickSet(d, 'types'), counts: pickRow(d, 'counts') ?? {},
            closings: pickSet(d, 'closings'), limits: { ...TREASURY_LIMITS, Kinds: ENTRY_KINDS, FileMimes: [...TREASURY_FILE_MIMES] },
        });
    }

    @Get('/clubs/:ClubID/treasury/entries')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ entries [{ EntryID, AccountID, ToAccountID, EntryDate, Kind, AmountCents, Type, TypeNameHr, TypeNameEn, Status, Source, Description, PartnerName, HasOib, DocumentNo, MemberID, MemberNo, MemberName, PaymentID, TransactionID, CashDocKind, CashDocYear, CashDocNo, CashDoc, StornoOfEntryID, StornoByEntryID, StornoReason, CreatedByName, CreatedAt, Files, Locked, MovementCents, BalanceCents }], totals { Count, InCents, OutCents, TransferCents, TransferInCents, TransferOutCents, Suggested, OpeningCents, ClosingCents } } -- in date order; MovementCents / BalanceCents only with AccountID.' })
    async list(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: TreasuryEntriesQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/treasury/entries => validationOK' });
        const d = (await this.treasury.list(requestID, uid(res), p.ClubID, q))['data'];
        res.json({
            entries: pickSet(d, 'entries').map((e) => ({ ...e, CashDoc: cashDocLabel(e['CashDocKind'], e['CashDocNo'], e['CashDocYear']) })),
            totals: pickRow(d, 'totals') ?? {},
        });
    }

    /** A NEW ENTRY BY HAND: cash in / out (a type), or a transfer between the cash box and a bank account. */
    @Post('/clubs/:ClubID/treasury/entries')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ entry { EntryID, ClubID, AccountID, ToAccountID, EntryDate, Kind, AmountCents, Type, Status, Source, CashDocKind, CashDocYear, CashDocNo, CashDoc }, cash { NegativeDays, FirstNegativeDay, LowestCents } } -- NegativeDays > 0: the cash box goes below zero on a day (a warning, the entry is saved).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42175-42177), a bank account (117923), the type (117924), the amount (117925), the day (117926), a closed month (117927), the transfer (117928), no field key for the OIB (117944), closed (117003), paused (117004).' })
    async create(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: TreasuryEntryCreateDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/treasury/entries => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'treasury.entry-add', targetType: 'club', targetID: p.ClubID },
            async () => {
                ret = await this.treasury.save(requestID, actor, p.ClubID, 0, {
                    AccountID: b.AccountID, ToAccountID: b.ToAccountID ?? null, EntryDate: b.EntryDate, Kind: b.Kind, AmountCents: b.AmountCents,
                    Type: b.Kind === 'transfer' ? '' : (b.Type ?? ''), Description: b.Description ?? '', PartnerName: b.PartnerName ?? '',
                    ...this.oibWrite(p.ClubID, b.PartnerOib ?? undefined), DocumentNo: b.DocumentNo ?? '', MemberID: b.MemberID ?? 0,
                });
                return pickRow(ret['data'], 'entry') ?? {};
            },
            (r) => ({
                summary: `Treasury entry #${cellText(r['EntryID'])} added in club #${String(p.ClubID)}: ${cellText(r['Kind'])} ${cellText(r['AmountCents'])} cents${r['CashDocNo'] ? `, ${cashDocLabel(r['CashDocKind'], r['CashDocNo'], r['CashDocYear'])}` : ''}`,
                details: { entryID: num(r, 'EntryID'), kind: cellText(r['Kind']), type: cellText(r['Type']), amountCents: num(r, 'AmountCents'), cashDoc: cashDocLabel(r['CashDocKind'], r['CashDocNo'], r['CashDocYear']) },
            }));
        this.changed(requestID, p.ClubID);
        res.json({ entry: { ...row, CashDoc: cashDocLabel(row['CashDocKind'], row['CashDocNo'], row['CashDocYear']) }, cash: (ret ? pickRow((ret as ReturnData)['data'], 'cash') : null) ?? {} });
    }

    @Get('/treasury/entries/:EntryID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ entry { ..., PartnerOib, TypeNameHr, TypeNameEn, AccountKind, AccountIban, ToAccountKind, ToAccountIban, Locked, CanStorno, CashDoc }, files [{ FileID, FileName, MimeType, Bytes, UploadedByName, CreatedAt }], pair [{ EntryID, Role: original | storno, CashDoc, ... }], line, payment, transfers (a suggested expense: the hand-typed withdrawals it may be) }' })
    async entry(@RequestID() requestID: string, @Param() p: TreasuryEntryIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET treasury/entries/:id => validationOK' });
        const d = (await this.treasury.entry(requestID, uid(res), p.EntryID))['data'];
        const e = pickRow(d, 'entry');
        if (!e) throw new HttpException('117921', HttpStatus.FORBIDDEN);
        res.json({
            entry: { ...this.openOib(e), CashDoc: cashDocLabel(e['CashDocKind'], e['CashDocNo'], e['CashDocYear']) },
            files: pickSet(d, 'files'),
            pair: pickSet(d, 'pair').map((x) => ({ ...x, CashDoc: cashDocLabel(x['CashDocKind'], x['CashDocNo'], x['CashDocYear']) })),
            line: pickRow(d, 'line'), payment: pickRow(d, 'payment'),
            transfers: pickSet(d, 'transfers').map((x) => ({ ...x, CashDoc: cashDocLabel(x['CashDocKind'], x['CashDocNo'], x['CashDocYear']) })),
        });
    }

    /** A CORRECTION while the month is open (only what is sent); Type 'transfer' on a suggested bank expense = the withdrawal into the cash box. */
    @Put('/clubs/:ClubID/treasury/entries/:EntryID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ entry, cash } as POST (a suggested expense typed transfer answers the transfer entry).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42176, 42177), the type (117924), a closed month (117927), storno\'d (117929), a payment\'s entry (117930), what does not change (117932), not a member (117937), that transfer (117942), closed / paused (117003 / 117004).' })
    async update(@RequestID() requestID: string, @Param() p: TreasuryClubEntryParam, @Body() b: TreasuryEntryUpdateDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/treasury/entries/:entryID => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'treasury.entry-edit', targetType: 'treasury_entry', targetID: p.EntryID },
            async () => {
                ret = await this.treasury.save(requestID, actor, p.ClubID, p.EntryID, {
                    Type: b.Type ?? null, Description: b.Description ?? null, PartnerName: b.PartnerName ?? null, ...this.oibWrite(p.ClubID, b.PartnerOib),
                    DocumentNo: b.DocumentNo ?? null, MemberID: b.MemberID === undefined ? null : (b.MemberID ?? 0), LinkEntryID: b.LinkEntryID ?? 0,
                });
                return pickRow(ret['data'], 'entry') ?? {};
            },
            (r) => ({
                summary: `Treasury entry #${String(p.EntryID)} corrected in club #${String(p.ClubID)}${num(r, 'EntryID') !== p.EntryID ? ` -> transfer #${cellText(r['EntryID'])}` : ''}: ${Object.keys(b).filter((k) => k !== 'PartnerOib').join(', ')}${b.PartnerOib !== undefined ? ', the partner\'s OIB' : ''}`,
                details: { entryID: p.EntryID, resultID: num(r, 'EntryID'), fields: Object.keys(b), type: b.Type ?? null },
            }));
        this.changed(requestID, p.ClubID);
        res.json({ entry: { ...row, CashDoc: cashDocLabel(row['CashDocKind'], row['CashDocNo'], row['CashDocYear']) }, cash: (ret ? pickRow((ret as ReturnData)['data'], 'cash') : null) ?? {} });
    }

    /** STORNO with a reason: a new entry with the amount negative, dated today; both rows stay. */
    @Post('/treasury/entries/:EntryID/storno')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ entry (the original, with StornoByEntryID), storno { EntryID, EntryDate, AmountCents (negative), CashDoc, ... }, cash }' })
    @ApiNotAcceptableResponse({ description: 'The reason (42180, 117931), storno\'d / a storno (117929), a payment\'s entry: undo the payment (117930), a suggested expense (117932), closed / paused.' })
    async storno(@RequestID() requestID: string, @Param() p: TreasuryEntryIdParam, @Body() b: TreasuryStornoDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST treasury/entries/:id/storno => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'treasury.storno', targetType: 'treasury_entry', targetID: p.EntryID },
            async () => { ret = await this.treasury.storno(requestID, actor, p.EntryID, b.Reason); return pickRow(ret['data'], 'storno') ?? {}; },
            (r) => ({
                // the reason is the treasurer's own sentence about the entry: it is the audit's point
                summary: `Treasury entry #${String(p.EntryID)} storno'd by #${cellText(r['EntryID'])} (${cellText(r['AmountCents'])} cents${r['CashDocNo'] ? `, ${cashDocLabel(r['CashDocKind'], r['CashDocNo'], r['CashDocYear'])}` : ''}): ${b.Reason.slice(0, 200)}`,
                details: { entryID: p.EntryID, stornoID: num(r, 'EntryID'), clubID: num(r, 'ClubID'), amountCents: num(r, 'AmountCents'), reason: b.Reason },
            }));
        const d = ret ? (ret as ReturnData)['data'] : null;
        this.changed(requestID, num(row, 'ClubID'));
        res.json({ entry: pickRow(d, 'entry'), storno: { ...row, CashDoc: cashDocLabel(row['CashDocKind'], row['CashDocNo'], row['CashDocYear']) }, cash: pickRow(d, 'cash') ?? {} });
    }

    /** THE CASH DOCUMENT (uplatnica / isplatnica) of a cash entry as a PDF. */
    @Get('/treasury/entries/:EntryID/document')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF, as an attachment.' })
    @ApiNotAcceptableResponse({ description: 'The entry does not move the cash box: it has no cash document (117939).' })
    async document(@RequestID() requestID: string, @Param() p: TreasuryEntryIdParam, @Query() q: TreasuryDocumentQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET treasury/entries/:id/document => validationOK' });
        const d = (await this.treasury.entry(requestID, uid(res), p.EntryID))['data'];
        const e = pickRow(d, 'entry');
        if (!e) throw new HttpException('117921', HttpStatus.FORBIDDEN);
        if (!e['CashDocNo']) throw new HttpException('117939', HttpStatus.NOT_ACCEPTABLE);
        const pdf = await renderCashDocumentPdf(this.pdfs, { entry: e, club: pickRow(d, 'club'), pair: pickSet(d, 'pair') }, q.Lang === 'en' ? 'en' : 'hr', zagrebToday());
        sendPdf(res, pdf, cashDocFileName(e));
    }

    // ================================================================================================================
    // ATTACHMENTS
    // ================================================================================================================

    /** The bill's photo (also from the phone's camera) or PDF: multipart `file`, at most 10 MB, PDF or a picture. */
    @Post('/treasury/entries/:EntryID/files')
    @Roles('user')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: TREASURY_LIMITS.MaxFileBytes + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ file { FileID, EntryID, ClubID, FileName, MimeType, Bytes } }' })
    @ApiNotAcceptableResponse({ description: 'Not a PDF or a picture, too big, or ten already (117938), a closed month (117927), storage (117945), closed / paused.' })
    async fileAdd(@RequestID() requestID: string, @Param() p: TreasuryEntryIdParam, @UploadedFile() file: Upload, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST treasury/entries/:id/files => validationOK' });
        const actor = uid(res);
        const type = file?.buffer && file.size > 0 && file.size <= TREASURY_LIMITS.MaxFileBytes ? sniffFileType(file.buffer) : null;
        let key = '';
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'treasury.file-add', targetType: 'treasury_entry', targetID: p.EntryID },
            async () => {
                // may this caller attach here now? -- asked before a byte is stored
                const ok = pickRow((await this.treasury.fileCheck(requestID, actor, p.EntryID))['data'], 'ok');
                const clubID = num(ok, 'ClubID');
                if (!file || !type || !TREASURY_FILE_MIMES.has(type.mime)) throw new HttpException('117938', HttpStatus.NOT_ACCEPTABLE);
                if (!this.s3.isEnabled()) throw new HttpException('117945', HttpStatus.NOT_ACCEPTABLE);
                key = treasuryFileKey(clubID, randomUUID(), type.ext);
                if (!(await this.s3.putPrivate(key, file.buffer, type.mime, requestID))) throw new HttpException('117945', HttpStatus.NOT_ACCEPTABLE);
                try {
                    const name = (file.originalname ?? '').normalize('NFC').replace(/[\\/\u0000-\u001f]+/g, '_').slice(0, 150).replace(/\.[^.]*$/, '') || 'racun';
                    return pickRow((await this.treasury.fileAdd(requestID, actor, p.EntryID, key, `${name}.${type.ext}`, type.mime, file.size))['data'], 'file') ?? {};
                } catch (err) {
                    await this.s3.deleteByKey(key, requestID);
                    throw err;
                }
            },
            (r) => ({
                summary: `File #${cellText(r['FileID'])} (${cellText(r['MimeType'])}, ${cellText(r['Bytes'])} bytes) attached to treasury entry #${String(p.EntryID)}`,
                details: { entryID: p.EntryID, fileID: num(r, 'FileID'), mime: cellText(r['MimeType']), bytes: num(r, 'Bytes') },
            }));
        this.changed(requestID, num(row, 'ClubID'));
        res.json({ file: row });
    }

    @Get('/treasury/files/:FileID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The attachment, streamed (inline).' })
    async file(@RequestID() requestID: string, @Param() p: TreasuryFileIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET treasury/files/:id => validationOK' });
        const f = pickRow((await this.treasury.file(requestID, uid(res), p.FileID))['data'], 'file');
        if (!f) throw new HttpException('117921', HttpStatus.FORBIDDEN);
        const stream = await this.s3.getStream(cellText(f['S3Key']), requestID);
        if (!stream) throw new HttpException('117945', HttpStatus.NOT_ACCEPTABLE);
        res.setHeader('Content-Type', cellText(f['MimeType']) || 'application/octet-stream');
        res.setHeader('Content-Disposition', attachmentHeader(cellText(f['FileName']) || 'prilog').replace(/^attachment/, 'inline'));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
        stream.pipe(res);
    }

    @Delete('/treasury/files/:FileID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ FileID, EntryID }' })
    @ApiNotAcceptableResponse({ description: 'The entry\'s month is closed (117940), closed / paused.' })
    async fileDelete(@RequestID() requestID: string, @Param() p: TreasuryFileIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE treasury/files/:id => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'treasury.file-delete', targetType: 'treasury_file', targetID: p.FileID },
            async () => pickRow((await this.treasury.fileDelete(requestID, actor, p.FileID))['data'], 'file') ?? {},
            (r) => ({ summary: `File #${String(p.FileID)} taken off treasury entry #${cellText(r['EntryID'])}`, details: { fileID: p.FileID, entryID: num(r, 'EntryID') } }));
        await this.s3.deleteByKey(cellText(row['S3Key']), requestID);
        this.changed(requestID, num(row, 'ClubID'));
        res.json({ FileID: p.FileID, EntryID: num(row, 'EntryID') });
    }

    // ================================================================================================================
    // ACCOUNTS, CLOSING, THE ACCOUNTANT'S EXPORT
    // ================================================================================================================

    /** An account's opening balance and its day (the cash box's here; a bank account's on the bank account). */
    @Put('/clubs/:ClubID/treasury/accounts/:AccountID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ AccountID, Kind, OpeningCents, OpeningDate }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42182), not an account of the club (117922), below zero for the cash box (117925), the day (117926), a closed month (117936).' })
    async opening(@RequestID() requestID: string, @Param() p: TreasuryAccountParam, @Body() b: TreasuryOpeningDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/treasury/accounts/:accountID => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'treasury.opening', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.treasury.opening(requestID, actor, p.ClubID, p.AccountID, b.OpeningCents, b.OpeningDate))['data'], 'account') ?? {},
            (r) => ({
                summary: `Opening balance of treasury account #${String(p.AccountID)} (${cellText(r['Kind'])}) set: ${String(b.OpeningCents)} cents on ${b.OpeningDate}`,
                details: { accountID: p.AccountID, kind: cellText(r['Kind']), openingCents: b.OpeningCents, openingDate: b.OpeningDate },
            }));
        this.changed(requestID, p.ClubID);
        res.json(row);
    }

    /** CLOSING A MONTH: Apply 0 = the check (what would be closed, what blocks, the warnings), Apply 1 = close. */
    @Post('/clubs/:ClubID/treasury/close')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ accounts [{ AccountID, Kind, Iban, LastClosedMonth, FromMonth, ToMonth, Already, Suggested, NegativeDays, StatementMissing, TransfersOpen, BalanceCents }], result { Month, Applied, Blocked, Closed } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42178), a month that has not ended (117933), a suggested expense to type first (117934), already closed (117935), closed / paused.' })
    async close(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: TreasuryCloseDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/treasury/close => validationOK' });
        const actor = uid(res);
        const apply = Number(b.Apply ?? 0) === 1 ? 1 : 0;
        const run = async () => (await this.treasury.close(requestID, actor, p.ClubID, b.AccountID ?? 0, b.Month, apply))['data'];
        const d = apply === 0 ? await run() : (await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'treasury.month-close', targetType: 'club', targetID: p.ClubID },
            async () => ({ data: await run() }),
            (r) => {
                const x = pickRow(r['data'], 'result') ?? {};
                return {
                    summary: `Treasury of club #${String(p.ClubID)} closed up to ${b.Month}${b.AccountID ? ` (account #${String(b.AccountID)})` : ' (every account)'}: ${cellText(x['Closed'])} month row(s)`,
                    details: { month: b.Month, accountID: b.AccountID ?? 0, closed: num(x, 'Closed') },
                };
            }))['data'];
        if (apply === 1) this.changed(requestID, p.ClubID);
        res.json({ accounts: pickSet(d, 'accounts'), result: pickRow(d, 'result') ?? {} });
    }

    /** FOR THE ACCOUNTANT: every entry of a period as CSV, Excel, or a ZIP with both and the attachments. (Uprava) */
    @Get('/clubs/:ClubID/treasury/export')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The file, as an attachment (text/csv, the Excel, or application/zip). X-Rows = the entries.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42181), the period (117943: at most about three years).' })
    async export(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: TreasuryExportQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/treasury/export => validationOK' });
        const actor = uid(res);
        const d = (await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'treasury.export', targetType: 'club', targetID: p.ClubID },
            async () => ({ data: (await this.treasury.exportData(requestID, actor, p.ClubID, q.From, q.To))['data'] }),
            (r) => ({
                summary: `Treasury of club #${String(p.ClubID)} exported as ${q.Format}: ${q.From} - ${q.To}, ${String(pickSet(r['data'], 'entries').length)} entries, ${String(pickSet(r['data'], 'files').length)} attachment(s)`,
                details: { format: q.Format, from: q.From, to: q.To, entries: pickSet(r['data'], 'entries').length, files: pickSet(r['data'], 'files').length },
            })))['data'];
        const club = pickRow(d, 'club') ?? {};
        const input = {
            club, accounts: pickSet(d, 'accounts'), entries: pickSet(d, 'entries').map((e) => this.openOib({ ...e, ClubID: p.ClubID })), files: pickSet(d, 'files'),
            from: q.From, to: q.To, printedOn: zagrebToday(),
        };
        const base = exportFileBase(cellText(club['ShortName']) || 'klub', q.From, q.To);
        res.setHeader('X-Rows', String(input.entries.length));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Rows');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (q.Format === 'csv') {
            const buf = treasuryCsv(input);
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', attachmentHeader(`${base}.csv`));
            res.end(buf);
            return;
        }
        if (q.Format === 'xlsx') {
            const buf = await treasuryXlsx(input);
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', attachmentHeader(`${base}.xlsx`));
            res.end(buf);
            return;
        }
        const zip = await treasuryZip(input, (key) => this.s3.getStream(key, requestID));
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', attachmentHeader(`${base}.zip`));
        zip.on('error', (err: Error) => {
            this.logger.error({ requestID, message: `|treasury zip failed: ${err.message}` });
            res.destroy(err);
        });
        zip.pipe(res);
    }
}
