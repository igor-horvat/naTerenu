import { createHash, randomUUID } from 'crypto';
import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { PdfService } from '../../../common/pdf/pdf.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { FeeMemberIdParam } from '../fees/dto';
import { attachmentHeader } from '../members/membersRegister';
import { dayText } from '../slips/slipPdf';
import { centsText, memberShort } from '../slips/slipRules';
import { sendPdf } from '../slips/slipViews';
import { mailLangOf } from '../user/templates/mailChrome';
import { looksLikeXml, parseCamt053 } from './camt053';
import {
    BankLineAssignDto, BankLineIdParam, BankLineNotFeeDto, CashPaymentDto, ConfirmationQuery, PaymentIdParam, PaymentsQuery, ReasonDto, StatementIdParam,
    StatementImportDto,
} from './dto';
import { type ConfirmationLang, confirmationFileName, confirmationNumber, renderConfirmationPdf } from './paymentConfirmation';
import { CSV_FIELDS, type CsvColumns, csvLines, guessColumns, headerKey, isCsvField, mappingProblem, readCsvTable } from './statementCsv';
import {
    LINE_STATUSES, MAX_STATEMENT_BYTES, MAX_STATEMENT_LINES, NOT_FEE_TYPES, type ParsedStatement, StatementFileError, SUGGEST_WHY, lineRows, lineTotals,
    normalizeIban, payerIbanScope,
} from './statementRules';
import { StatementsService } from './statements.service';
import { giveMeMailTemplatePayment, paymentMailSubject } from './templates/paymentMail.template';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Upload = { size: number; buffer: Buffer; originalname?: string } | undefined;
type Row = Record<string, unknown>;
/** A JSON column arrives parsed or as text, by the driver's mood. */
const json = (v: unknown): unknown => {
    if (typeof v !== 'string') return v ?? null;
    try { return JSON.parse(v) as unknown; } catch { return null; }
};
const SAMPLE_ROWS = 6;

/**
 * BANK STATEMENTS, MATCHING AND CASH (izvadci i uplate; PLAN §4.5, §5.5, §5.12; task 14): THE TREASURER AND THE PRESIDENT
 * import the bank's statement -- camt.053 (camt053.ts: a safe event reader, no DTD, no entities, never rendered) or a
 * bank's CSV / Excel export with its columns mapped once and remembered (statementCsv.ts) -- and every incoming line is
 * matched by ONE PROC PER LINE (BankLineMatch): the exact HR01 reference = a payment at once, no click; a member found =
 * suggested; nothing = unmatched. Then the lines' decisions (accept, pick by hand, not a fee, ignore, reopen), the
 * payments (bank and cash) with undo, and CASH FOR A FEE with its numbered confirmation (PDF) mailed to the payers.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user (ClubAccessGet: president or treasurer, PLAN §9 question 13
 * for cash; MemberFeesAccessCheck for a parent's confirmation). The file is parsed in memory, then stored PRIVATELY as the
 * bank's proof (statements/<ClubID>/<uuid>.<ext>, never swept) only after the proc said who may.
 *
 * AFTER A CHANGE: the parents who see the paid members' fees get `fees:changed` on their own socket room (the "Plaćeno"
 * of PLAN §4.5 step 6; the procs answer them as `watchers`, only for an active club), the club's open screens
 * `club:changed` ('fees', 'statements'). AUDITED (AuditService.runAudited, refusals too): the import, each decision, a
 * rematch, an undo, cash, a statement file's download. A summary names ids and amounts, never a person.
 */
@ApiTags('statements')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001, 117002), no such statement / line / payment of a club of yours (117631, 117635, 117642), no such member (117501), a helper who is not the payer (117302).' })
@Controller()
export class StatementsController {
    private readonly logger = new Logger(StatementsController.name);

    constructor(
        private readonly statements: StatementsService,
        private readonly audit: AuditService,
        private readonly notify: ClubsNotifyService,
        private readonly realtime: RealtimeGateway,
        private readonly s3: S3Service,
        private readonly crypto: FieldCryptoService,
        private readonly pdfs: PdfService,
        private readonly mail: MailService,
    ) { }

    /** The paid members' parents (the procs' `watchers`) and the club's screens hear at once. Best effort. */
    private afterChange(requestID: string, clubID: number, ret: ReturnData | null, what: string[] = ['fees', 'statements', 'treasury']): void {
        const seen = new Set<string>();
        for (const w of ret ? pickSet(ret['data'], 'watchers') : []) {
            const userID = Number(w['UserID'] ?? 0);
            const memberID = Number(w['MemberID'] ?? 0);
            const key = `${String(userID)}:${String(memberID)}`;
            if (!userID || seen.has(key)) continue;
            seen.add(key);
            try { this.realtime.emitToUser(userID, 'fees:changed', { MemberID: memberID }); } catch (err) {
                this.logger.warn({ requestID, message: '|realtime fees:changed failed', err });
            }
        }
        for (const w of what) this.notify.afterClubChange(requestID, clubID, w);
    }

    // ================================================================================================================
    // STATEMENTS ("Izvadci i uplate")
    // ================================================================================================================

    /** The accounts, the statements with their balance check and lines by status, the remembered CSV mappings; what the screen offers. */
    @Get('/clubs/:ClubID/statements')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ club, accounts: [{ BankAccountID, Iban, BankName, HolderName, IsDefault, Active, Statements, LastDay, LastImportAt }], statements: [{ StatementID, BankAccountID, Iban, Format, FileName, StatementNo, SeqNo, FromDate, ToDate, FirstDay, LastDay, OpeningCents, ClosingCents, CreditCents, DebitCents, LinesInFile, LinesNew, LinesKnown, LinesSkipped, Matched, Suggested, Unmatched, NotFee, Ignored, Outgoing, ImportedByName, ImportedAt, BalanceOk: 1 | 0 | null, PrevStatementID, PrevClosingCents, PrevToDate, PrevSeqNo, GapBefore: 1 | 0 }], totals: { Suggested, Unmatched, Outgoing, NotFee, Matched }, mappings, fields: { Csv, NotFeeTypes, Statuses, Why }, limits: { Bytes, Lines } }' })
    async list(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/statements => validationOK' });
        const d = (await this.statements.list(requestID, uid(res), param.ClubID))['data'];
        res.json({
            club: pickRow(d, 'club'), accounts: pickSet(d, 'accounts'), statements: pickSet(d, 'statements'), totals: pickRow(d, 'totals') ?? {},
            mappings: pickSet(d, 'mappings').map((m) => ({ ...m, Headers: json(m['Headers']) ?? [], Columns: json(m['Columns']) ?? {} })),
            fields: { Csv: CSV_FIELDS, NotFeeTypes: NOT_FEE_TYPES, Statuses: LINE_STATUSES, Why: SUGGEST_WHY },
            limits: { Bytes: MAX_STATEMENT_BYTES, Lines: MAX_STATEMENT_LINES },
        });
    }

    /**
     * IMPORT A STATEMENT (multipart `file`; at most 5 MB / 5000 lines). camt.053 names its account; a CSV / Excel export needs
     * BankAccountID (or the club's only active account) and, the first time its header is seen, the mapping. Answers one of:
     *   { Known: 1, StatementID }                     this very file was imported before: nothing is added
     *   { NeedsMapping: 1, ... }                      a CSV whose columns are not known yet (or a row the mapping cannot read:
     *                                                 Problem { Code: 117649, Row }): send the file again with Mapping
     *   { Known: 0, StatementID, LinesNew, Matched, Suggested, Unmatched, Outgoing, MatchedCents, ... }   imported and matched
     */
    @Post('/clubs/:ClubID/statements')
    @Roles('user')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_STATEMENT_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'See above. NeedsMapping: { NeedsMapping: 1, HeaderRow, headers, sample, rows (the first rows, to pick the header from), mapping (guessed or remembered: { field: column }), remembered: 0 | 1, fields, Problem: null | { Code, Row } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42120), not an account of the club (117632), the file is another account\'s (117633), not readable (117643, 117652), a DTD or an entity (117644), too big (117645), not EUR (117646), several accounts (117647), no line (117651), not stored (117650), closed (117003), paused (117004).' })
    async import(@RequestID() requestID: string, @Param() param: ClubIdParam, @UploadedFile() file: Upload, @Body() body: StatementImportDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/statements => validationOK' });
        const actor = uid(res);
        if (!file || file.size === 0) throw new HttpException('117651', HttpStatus.NOT_ACCEPTABLE);
        if (file.size > MAX_STATEMENT_BYTES) throw new HttpException('117645', HttpStatus.NOT_ACCEPTABLE);
        const sha = createHash('sha256').update(file.buffer).digest('hex');
        // The proc decides who may, before the file is read any further.
        const check = (await this.statements.check(requestID, actor, param.ClubID, sha))['data'];
        const known = pickRow(check, 'known');
        if (known) {
            res.json({ Known: 1, StatementID: Number(known['StatementID']), LinesNew: 0 });
            return;
        }
        const accounts = pickSet(check, 'accounts').filter((a) => Number(a['Active']) === 1);
        const rawName = String(file.originalname ?? '');
        const utf8 = Buffer.from(rawName, 'latin1').toString('utf8');
        const fileName = (utf8.includes('�') ? rawName : utf8).replace(/[\r\n\t]/g, ' ').slice(0, 200);

        const work = async (): Promise<Record<string, unknown>> => {
            let parsed: ParsedStatement;
            let account: Row | undefined;
            let mapping: CsvColumns | null = null;
            let csv: { headers: string[]; headerRow: number; key: string } | null = null;
            const xml = looksLikeXml(file.buffer);
            try {
                if (xml) {
                    parsed = parseCamt053(file.buffer);
                    account = accounts.find((a) => normalizeIban(a['Iban']) === parsed.iban);
                    if (!account || (body.BankAccountID && Number(account['BankAccountID']) !== body.BankAccountID)) throw new HttpException('117633', HttpStatus.NOT_ACCEPTABLE);
                } else {
                    account = body.BankAccountID ? accounts.find((a) => Number(a['BankAccountID']) === body.BankAccountID) : accounts.length === 1 ? accounts[0] : undefined;
                    if (!account) throw new HttpException(body.BankAccountID ? '117632' : '42120', HttpStatus.NOT_ACCEPTABLE);
                    const table = await readCsvTable(file.buffer, body.HeaderRow ?? null);
                    if (table.preambleIban && table.preambleIban !== normalizeIban(account['Iban'])) throw new HttpException('117633', HttpStatus.NOT_ACCEPTABLE);
                    const key = table.headerRow >= 0 ? headerKey(table.headers) : '';
                    const remembered = pickSet(check, 'mappings').find((m) => cellText(m['HeaderKey']) === key && Number(m['HeaderRow']) === table.headerRow);
                    const sent = body.Mapping ? StatementsController.mappingFrom(body.Mapping) : null;
                    const use = sent ?? (remembered ? StatementsController.mappingFrom(json(remembered['Columns'])) : null);
                    const needs = (problem: { Code: number; Row: number | null } | null) => ({
                        NeedsMapping: 1, HeaderRow: table.headerRow, headers: table.headers, rows: table.rows.slice(0, 15),
                        sample: table.headerRow >= 0 ? table.rows.slice(table.headerRow + 1, table.headerRow + 1 + SAMPLE_ROWS) : [],
                        mapping: use ?? (table.headerRow >= 0 ? guessColumns(table.headers) : {}), remembered: remembered ? 1 : 0, fields: CSV_FIELDS, Problem: problem,
                        BankAccountID: Number(account!['BankAccountID']),
                    });
                    if (!use || table.headerRow < 0 || mappingProblem(use, table.headers.length) !== '') return needs(null);
                    try {
                        parsed = csvLines(table, use);
                    } catch (err) {
                        if (err instanceof StatementFileError && (err.code === '117649' || err.code === '117648')) return needs({ Code: Number(err.code), Row: err.row });
                        throw err;
                    }
                    if (sent) mapping = sent;
                    csv = { headers: table.headers, headerRow: table.headerRow, key };
                }
            } catch (err) {
                if (err instanceof StatementFileError) throw new HttpException(err.code, HttpStatus.NOT_ACCEPTABLE);
                throw err;
            }
            const clubID = param.ClubID;
            const hashReady = this.crypto.ready();
            const rows = lineRows(parsed.lines, (iban) => (hashReady ? this.crypto.hash(payerIbanScope(clubID), iban) : ''));
            const totals = lineTotals(parsed.lines);
            const ext = xml ? 'xml' : file.buffer[0] === 0x50 && file.buffer[1] === 0x4b ? 'xlsx' : 'csv';
            const key = `statements/${String(clubID)}/${randomUUID()}.${ext}`;
            const stored = await this.s3.putPrivate(key, file.buffer, xml ? 'application/xml' : ext === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv', requestID);
            if (!stored) throw new HttpException('117650', HttpStatus.NOT_ACCEPTABLE);
            let ret: ReturnData;
            try {
                ret = await this.statements.import(requestID, actor, clubID, {
                    bankAccountID: Number(account['BankAccountID']), format: parsed.format, fileName, fileKey: key, sha, bytes: file.size,
                    iban: parsed.iban || normalizeIban(account['Iban']), statementNo: parsed.statementNo, seqNo: parsed.seqNo, fromDate: parsed.fromDate, toDate: parsed.toDate,
                    openingCents: parsed.openingCents, closingCents: parsed.closingCents, creditCents: totals.creditCents, debitCents: totals.debitCents,
                    skipped: parsed.skipped, lines: rows, mapping: mapping as Record<string, number> | null, headerKey: csv?.key ?? '', headers: csv?.headers ?? null,
                    headerRow: csv?.headerRow ?? 0,
                });
            } catch (err) {
                await this.s3.deleteByKey(key, requestID);
                throw err;
            }
            const row = pickRow(ret['data'], 'statement') ?? {};
            if (Number(row['Known'] ?? 0) === 1) await this.s3.deleteByKey(key, requestID);      // a race: the same file at the same time
            this.afterChange(requestID, clubID, ret);
            return { ...row, Known: Number(row['Known'] ?? 0), BalanceOk: parsed.openingCents === null || parsed.closingCents === null ? null
                : (parsed.openingCents + totals.creditCents - totals.debitCents === parsed.closingCents ? 1 : 0) };
        };
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statements.import', targetType: 'club', targetID: param.ClubID },
            work,
            (r) => ({
                summary: r['NeedsMapping'] ? `Statement file of club #${String(param.ClubID)} read: its columns are to be mapped (nothing imported)`
                    : `Statement #${cellText(r['StatementID'])} imported into club #${String(param.ClubID)}: ${cellText(r['LinesNew'])} new line(s), ${cellText(r['Matched'])} matched with no click, ${cellText(r['Suggested'])} suggested, ${cellText(r['Unmatched'])} unmatched`,
                details: { statementID: Number(r['StatementID'] ?? 0), linesNew: Number(r['LinesNew'] ?? 0), matched: Number(r['Matched'] ?? 0), matchedCents: Number(r['MatchedCents'] ?? 0), needsMapping: Number(r['NeedsMapping'] ?? 0) },
            }));
        res.json(out);
    }

    /** { field: column } from the client or a remembered row: only known fields, whole columns. */
    private static mappingFrom(v: unknown): CsvColumns | null {
        const o = typeof v === 'string' ? json(v) : v;
        if (!o || typeof o !== 'object' || Array.isArray(o)) throw new HttpException('42120', HttpStatus.NOT_ACCEPTABLE);
        const out: CsvColumns = {};
        for (const [k, c] of Object.entries(o as Record<string, unknown>)) {
            if (c === null || c === '' || c === undefined) continue;
            if (!isCsvField(k) || !Number.isInteger(Number(c)) || Number(c) < 0 || Number(c) > 59) throw new HttpException('42120', HttpStatus.NOT_ACCEPTABLE);
            out[k] = Number(c);
        }
        return out;
    }

    /** One statement: its lines with their status, what a suggestion would pay, what a match paid, an unmatched line's candidates. */
    @Get('/statements/:StatementID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ statement: { StatementID, ClubID, ClubStatus, BankAccountID, Iban, BankName, Format, FileName, StatementNo, SeqNo, FromDate, ToDate, OpeningCents, ClosingCents, CreditCents, DebitCents, LinesInFile, LinesNew, LinesKnown, LinesSkipped, ImportedByName, ImportedAt, FileKept, BalanceOk }, lines: [{ TransactionID, BookingDate, ValueDate, Direction, AmountCents, PartyName, PartyIban, Model, Reference, Description, BankRef, RefFound, RefSource, RefValid, Status, MatchKind, AutoOff, SuggestMemberID, SuggestMemberNo, SuggestName, SuggestSurname, SuggestChargeID, Why, SuggestCreditCents, PaymentID, PaidMemberID, PaidMemberNo, PaidName, PaidSurname, NotFeeType, Note, DecidedByName, DecidedAt, TreasuryEntryID, PaymentGroupID, FamilySlipID, SuggestCreditMemberID, RefundID, allocations: [{ Source, ChargeID, AmountCents, Kind, PlanName, Period, Reference, ChargeStatus, MemberID, MemberName, MemberSurname }], candidates: [{ MemberID, MemberNo, Name, Surname }], familyMembers: [{ MemberID, MemberNo, Name, Surname }] }] }' })
    async get(@RequestID() requestID: string, @Param() param: StatementIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET statements/:id => validationOK' });
        const d = (await this.statements.get(requestID, uid(res), param.StatementID))['data'];
        const alloc = pickSet(d, 'allocations');
        const cands = pickSet(d, 'candidates');
        // task 77: a family line's members (its slip's children: the treasurer picks whose the rest's credit is)
        const fam = pickSet(d, 'familyMembers');
        const lines = pickSet(d, 'lines').map((l) => ({
            ...l,
            allocations: alloc.filter((a) => Number(a['TransactionID']) === Number(l['TransactionID'])).map(({ TransactionID: _t, _set: _s, ...a }) => a),
            candidates: cands.filter((c) => Number(c['TransactionID']) === Number(l['TransactionID'])).map(({ TransactionID: _t, _set: _s, ...c }) => c),
            familyMembers: fam.filter((c) => Number(c['TransactionID']) === Number(l['TransactionID'])).map(({ TransactionID: _t, _set: _s, ...c }) => c),
        }));
        const statement = pickRow(d, 'statement');
        if (statement) delete statement['FileS3Key'];
        res.json({ statement, lines });
    }

    /** The statement's file as the bank gave it (a download, never shown in a page). Audited: it names payers and their IBANs. */
    @Get('/statements/:StatementID/file')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The file, as an attachment.' })
    async file(@RequestID() requestID: string, @Param() param: StatementIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET statements/:id/file => validationOK' });
        const actor = uid(res);
        const stream = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statements.file', targetType: 'statement', targetID: param.StatementID },
            async () => {
                const s = pickRow((await this.statements.get(requestID, actor, param.StatementID))['data'], 'statement');
                const key = cellText(s?.['FileS3Key']);
                const st = key ? await this.s3.getStream(key, requestID) : null;
                if (!st || !s) throw new HttpException('117650', HttpStatus.NOT_ACCEPTABLE);
                return { s, st };
            },
            (r) => ({ summary: `Statement #${String(param.StatementID)}'s file downloaded`, details: { clubID: Number(r.s['ClubID'] ?? 0) } }));
        const name = cellText(stream.s['FileName']) || `izvadak-${String(param.StatementID)}`;
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', attachmentHeader(name));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        stream.st.pipe(res);
    }

    /** Match the open lines again (after charges were issued, or payers were learned). An undone line only gets a suggestion. */
    @Post('/statements/:StatementID/rematch')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ StatementID, ClubID, Lines, Matched, Suggested, Unmatched }' })
    async rematch(@RequestID() requestID: string, @Param() param: StatementIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST statements/:id/rematch => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statements.rematch', targetType: 'statement', targetID: param.StatementID },
            async () => { ret = await this.statements.rematch(requestID, actor, param.StatementID); return pickRow(ret['data'], 'result') ?? {}; },
            (r) => ({ summary: `Statement #${String(param.StatementID)} matched again: ${cellText(r['Matched'])} of ${cellText(r['Lines'])} open line(s) paid`, details: { clubID: Number(r['ClubID'] ?? 0), matched: Number(r['Matched'] ?? 0) } }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret);
        res.json(row);
    }

    // ================================================================================================================
    // ONE LINE'S DECISION
    // ================================================================================================================

    private async decide(requestID: string, res: Response, id: number, action: string, call: (actor: number) => Promise<ReturnData>, describe: (r: Row) => string): Promise<void> {
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action, targetType: 'bank_line', targetID: id },
            async () => { ret = await call(actor); return pickRow(ret['data'], 'line') ?? {}; },
            (r) => ({ summary: describe(r), details: { clubID: Number(r['ClubID'] ?? 0), statementID: Number(r['StatementID'] ?? 0), status: cellText(r['Status']), paymentID: Number(r['PaymentID'] ?? 0), amountCents: Number(r['AmountCents'] ?? 0) } }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret);
        res.json(row);
    }

    /** Accept the suggestion: the member is paid by the default rule worked out now; the payer is remembered. */
    @Post('/bank-lines/:TransactionID/accept')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TransactionID, StatementID, ClubID, Status: matched, MatchKind, PaymentID, SuggestMemberID, AmountCents, PaidMemberID }' })
    @ApiNotAcceptableResponse({ description: 'Not a suggestion (117636), the charges changed (117641), closed (117003), paused (117004).' })
    async accept(@RequestID() requestID: string, @Param() param: BankLineIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST bank-lines/:id/accept => validationOK' });
        await this.decide(requestID, res, param.TransactionID, 'statements.line-accept', (a) => this.statements.accept(requestID, a, param.TransactionID),
            (r) => `Bank line #${String(param.TransactionID)}: the suggestion accepted -> payment #${cellText(r['PaymentID'])} for member #${cellText(r['PaidMemberID'])} (${cellText(r['AmountCents'])} cents)`);
    }

    /** Pick a member and charges by hand (no Allocations: the oldest open charges, the rest a credit). */
    @Post('/bank-lines/:TransactionID/assign')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TransactionID, StatementID, ClubID, Status: matched, MatchKind: manual, PaymentID, PaidMemberID, AmountCents }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42121, 42122), the line is decided (117636), not a member of that club (117637), the charges do not fit (117641).' })
    async assign(@RequestID() requestID: string, @Param() param: BankLineIdParam, @Body() body: BankLineAssignDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST bank-lines/:id/assign => validationOK' });
        await this.decide(requestID, res, param.TransactionID, 'statements.line-assign',
            (a) => this.statements.assign(requestID, a, param.TransactionID, body.MemberID, (body.Allocations ?? []).map((x) => ({ ChargeID: x.ChargeID, AmountCents: x.AmountCents }))),
            (r) => `Bank line #${String(param.TransactionID)} paired by hand with member #${String(body.MemberID)} -> payment #${cellText(r['PaymentID'])} (${cellText(r['AmountCents'])} cents, ${String((body.Allocations ?? []).length)} charge(s) picked)`);
    }

    /** Not a fee: a grant, a sponsor, a donation ... -- the line keeps the income type for task 22's treasury entry. */
    @Post('/bank-lines/:TransactionID/not-fee')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TransactionID, StatementID, ClubID, Status: not_fee, NotFeeType, Note }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42121), the line is decided (117636), the type (117638).' })
    async notFee(@RequestID() requestID: string, @Param() param: BankLineIdParam, @Body() body: BankLineNotFeeDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST bank-lines/:id/not-fee => validationOK' });
        await this.decide(requestID, res, param.TransactionID, 'statements.line-not-fee', (a) => this.statements.notFee(requestID, a, param.TransactionID, body.Type, body.Note ?? '', body.LinkEntryID ?? 0),
            (r) => `Bank line #${String(param.TransactionID)} marked as not a fee: ${body.Type} (${cellText(r['AmountCents'])} cents)`);
    }

    /** Ignore the line, with a reason. */
    @Post('/bank-lines/:TransactionID/ignore')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TransactionID, StatementID, ClubID, Status: ignored, Note }' })
    @ApiNotAcceptableResponse({ description: 'No reason (42124, 117612), the line is decided (117636).' })
    async ignore(@RequestID() requestID: string, @Param() param: BankLineIdParam, @Body() body: ReasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST bank-lines/:id/ignore => validationOK' });
        await this.decide(requestID, res, param.TransactionID, 'statements.line-ignore', (a) => this.statements.ignore(requestID, a, param.TransactionID, body.Reason),
            (r) => `Bank line #${String(param.TransactionID)} ignored (${cellText(r['AmountCents'])} cents): ${body.Reason.slice(0, 200)}`);
    }

    /** Take back "not a fee" or "ignored": the line is matched again, as a suggestion only. */
    @Post('/bank-lines/:TransactionID/reopen')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TransactionID, StatementID, ClubID, Status: suggested | unmatched }' })
    @ApiNotAcceptableResponse({ description: 'Not "not a fee" or "ignored", or task 22 made its entry (117636).' })
    async reopen(@RequestID() requestID: string, @Param() param: BankLineIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST bank-lines/:id/reopen => validationOK' });
        await this.decide(requestID, res, param.TransactionID, 'statements.line-reopen', (a) => this.statements.reopen(requestID, a, param.TransactionID),
            (r) => `Bank line #${String(param.TransactionID)} reopened -> ${cellText(r['Status'])}`);
    }

    // ================================================================================================================
    // PAYMENTS: the list, one, undo, cash, the confirmation
    // ================================================================================================================

    @Get('/clubs/:ClubID/payments')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ payments: [{ PaymentID, MemberID, MemberNo, Name, Surname, Method, AmountCents, PaidOn, PayerName, Note, TakenByName, Status, UndoneAt, UndoneByName, UndoReason, ConfirmationNo, ConfirmationYear, ConfirmationMailedAt, ConfirmationMails, TransactionID, StatementID, CreatedByName, CreatedAt, AllocatedCents, Paid }], totals: { Payments, AmountCents, BankCents, CashCents } }' })
    async payments(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: PaymentsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/payments => validationOK' });
        const d = (await this.statements.payments(requestID, uid(res), param.ClubID, query))['data'];
        res.json({ payments: pickSet(d, 'payments'), totals: pickRow(d, 'totals') ?? {} });
    }

    @Get('/payments/:PaymentID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ payment, member, club, allocations }' })
    async payment(@RequestID() requestID: string, @Param() param: PaymentIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET payments/:id => validationOK' });
        const d = (await this.statements.payment(requestID, uid(res), param.PaymentID))['data'];
        res.json({ payment: pickRow(d, 'payment'), member: pickRow(d, 'member'), club: pickRow(d, 'club'), allocations: pickSet(d, 'allocations') });
    }

    /** UNDO a payment (a bank line's match or cash), with a reason: the payment and its allocations reversed, the charges reopened. */
    @Post('/payments/:PaymentID/undo')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PaymentID, ClubID, MemberID, Method, AmountCents, TransactionID, ConfirmationNo, ConfirmationYear, Status: undone, PaidOn }' })
    @ApiNotAcceptableResponse({ description: 'No reason (42124, 117612), already undone (117639), closed (117003), paused (117004).' })
    async undo(@RequestID() requestID: string, @Param() param: PaymentIdParam, @Body() body: ReasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST payments/:id/undo => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statements.payment-undo', targetType: 'payment', targetID: param.PaymentID },
            async () => { ret = await this.statements.undo(requestID, actor, param.PaymentID, body.Reason); return pickRow(ret['data'], 'payment') ?? {}; },
            (r) => ({
                // the reason is the treasurer's own sentence about the payment: it is the audit's point
                summary: `Payment #${String(param.PaymentID)} (${cellText(r['Method'])}, ${cellText(r['AmountCents'])} cents) undone: ${body.Reason.slice(0, 200)}`,
                details: { clubID: Number(r['ClubID'] ?? 0), memberID: Number(r['MemberID'] ?? 0), transactionID: Number(r['TransactionID'] ?? 0), amountCents: Number(r['AmountCents'] ?? 0), reason: body.Reason },
            }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret);
        res.json(row);
    }

    /**
     * CASH FOR A FEE (the treasurer or the president; srv and the app's "Klub" mode): a payment with the next confirmation
     * number of the year (no gaps), the charges picked (or the default rule), and THE CONFIRMATION (PDF) MAILED to the
     * member's payers -- not while the club is in setup. The cash book's entry is task 22's (TreasuryPaymentHook).
     */
    @Post('/fees/members/:MemberID/cash')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PaymentID, ClubID, MemberID, AmountCents, PaidOn, ConfirmationNo, ConfirmationYear, AllocatedCents, Mailed (how many payers got the confirmation) }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42122, 42123), the amount (117618), the day (117640), the charges do not fit (117641), closed (117003), paused (117004).' })
    async cash(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Body() body: CashPaymentDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/members/:id/cash => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statements.cash', targetType: 'member', targetID: param.MemberID },
            async () => {
                ret = await this.statements.cash(requestID, actor, param.MemberID, {
                    AmountCents: body.AmountCents, PayerName: body.PayerName, PaidOn: body.PaidOn, Note: body.Note,
                    Allocations: (body.Allocations ?? []).map((x) => ({ ChargeID: x.ChargeID, AmountCents: x.AmountCents })),
                });
                return pickRow(ret['data'], 'payment') ?? {};
            },
            (r) => ({
                summary: `Cash payment #${cellText(r['PaymentID'])} for member #${String(param.MemberID)}: ${cellText(r['AmountCents'])} cents, confirmation ${confirmationNumber(r)}`,
                details: { paymentID: Number(r['PaymentID'] ?? 0), clubID: Number(r['ClubID'] ?? 0), amountCents: Number(r['AmountCents'] ?? 0), confirmation: confirmationNumber(r) },
            }));
        const mailed = ret ? await this.mailConfirmation(requestID, actor, Number(row['PaymentID'] ?? 0), pickSet((ret as ReturnData)['data'], 'mail')) : 0;
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret, ['fees', 'treasury']);
        res.json({ ...row, Mailed: mailed });
    }

    /** The confirmation PDF to each payer with an address, in their language. Best effort: the payment stands either way. */
    private async mailConfirmation(requestID: string, actor: number, paymentID: number, to: Row[]): Promise<number> {
        if (!paymentID || to.length === 0) return 0;
        let sent = 0;
        try {
            const d = (await this.statements.payment(requestID, actor, paymentID))['data'];
            const data = { payment: pickRow(d, 'payment') ?? {}, member: pickRow(d, 'member'), club: pickRow(d, 'club'), allocations: pickSet(d, 'allocations') };
            const pdfs = new Map<ConfirmationLang, Buffer>();
            for (const r of to) {
                const email = cellText(r['Email']);
                if (!email) continue;
                const lang = mailLangOf(r['LangID']);
                if (!pdfs.has(lang)) pdfs.set(lang, await renderConfirmationPdf(this.pdfs, data, lang, zagrebToday()));
                const input = {
                    clubName: cellText(data.club?.['ShortName']) || cellText(data.club?.['LegalName']),
                    member: memberShort(data.member?.['Name'], data.member?.['Surname']),
                    amount: `${centsText(Number(data.payment['AmountCents'] ?? 0), lang)} €`, day: dayText(data.payment['PaidOn'], lang),
                    number: confirmationNumber(data.payment), takenBy: cellText(data.payment['TakenByName']),
                };
                const html = giveMeMailTemplatePayment(input, lang);
                const ok = await this.mail.sendThatMail(requestID, email, paymentMailSubject(input, lang), htmlMailToTextMail(html), html,
                    { filename: confirmationFileName(data.payment), content: pdfs.get(lang)!, contentType: 'application/pdf' }, 'payment_confirmation');
                if (ok) sent++;
            }
            await this.statements.mailed(requestID, paymentID, sent);
        } catch (err) {
            this.logger.warn({ requestID, message: `|payment confirmation mail failed (the payment stands): ${err instanceof Error ? err.message : String(err)}` });
        }
        return sent;
    }

    private async sendConfirmation(res: Response, d: unknown, lang: ConfirmationLang): Promise<void> {
        const payment = pickRow(d, 'payment');
        if (!payment) throw new HttpException('117642', HttpStatus.FORBIDDEN);
        if (cellText(payment['Method']) !== 'cash') throw new HttpException('117653', HttpStatus.NOT_ACCEPTABLE);
        const pdf = await renderConfirmationPdf(this.pdfs, { payment, member: pickRow(d, 'member'), club: pickRow(d, 'club'), allocations: pickSet(d, 'allocations') }, lang, zagrebToday());
        sendPdf(res, pdf, confirmationFileName(payment));
    }

    /** The confirmation of a cash payment as a PDF (the club's side). */
    @Get('/payments/:PaymentID/confirmation')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF, as an attachment.' })
    @ApiNotAcceptableResponse({ description: 'Not a cash payment (117653).' })
    async confirmation(@RequestID() requestID: string, @Param() param: PaymentIdParam, @Query() query: ConfirmationQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET payments/:id/confirmation => validationOK' });
        let d = (await this.statements.payment(requestID, uid(res), param.PaymentID))['data'];
        // task 77: a payment of a family group: the group's one confirmation
        const groupID = Number(pickRow(d, 'payment')?.['GroupID'] ?? 0);
        if (groupID > 0) d = (await this.statements.group(requestID, uid(res), groupID))['data'];
        await this.sendConfirmation(res, d, query.Lang === 'en' ? 'en' : 'hr');
    }

    /** The same for who acts for the member (the app's Članarine): MemberFeesAccessCheck. */
    @Get('/fees/mine/payments/:PaymentID/confirmation')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF, as an attachment.' })
    @ApiNotAcceptableResponse({ description: 'Not a cash payment (117653).' })
    async confirmationMine(@RequestID() requestID: string, @Param() param: PaymentIdParam, @Query() query: ConfirmationQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/payments/:id/confirmation => validationOK' });
        let d = (await this.statements.paymentMine(requestID, uid(res), param.PaymentID))['data'];
        // task 77: a payment of a family group: the group's one confirmation (for a payer of every child on it: 118183 otherwise)
        const groupID = Number(pickRow(d, 'payment')?.['GroupID'] ?? 0);
        if (groupID > 0) d = (await this.statements.groupMine(requestID, uid(res), groupID))['data'];
        await this.sendConfirmation(res, d, query.Lang === 'en' ? 'en' : 'hr');
    }
}
