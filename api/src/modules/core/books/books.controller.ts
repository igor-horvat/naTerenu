import { Response } from 'express';
import { Body, Controller, Get, Logger, Param, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { cellText, pickRow } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { AuditService } from '../audit/audit.service';
import { ClubIdParam } from '../clubs/dto';
import { attachmentHeader } from '../members/membersRegister';
import { sendPdf } from '../slips/slipViews';
import { type BooksModel, booksSummary, buildBooks } from './booksModel';
import { renderBookPdf } from './booksPdf';
import { bookFileBase } from './booksRules';
import { renderBookXlsx } from './booksXlsx';
import { BooksService } from './books.service';
import { BOOKS, BOOK_IDS, confirmKeyOf, isConfirmed } from './definitions';
import { BookConfirmDto, BookFileParam, BookFileQuery, BookIdParam, BooksQuery } from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * THE BOOKS (task 23; PLAN §4.14 step 6, §3.1 step 2, §5.9): KNJIGA BLAGAJNE and KNJIGA PRIMITAKA I IZDATAKA of a single-entry club,
 * generated from the treasury's entries for a year or a period, as PDF and Excel; "Nacrt" until our admin records that the
 * accountant confirmed the columns. THE TREASURER AND THE PRESIDENT, (Uprava). A double-entry club gets 117951: its accountant takes
 * the entries' export (GET /clubs/:id/treasury/export).
 *
 * NO AUTHORISATION IN HERE: ClubTreasuryBooksGet takes the token's user (TreasuryAccess, the gate, the period). The PREVIEW (the
 * checks before printing, the sums) is a read like Blagajna's; every FILE is AUDITED (treasury.books: the book, the format, the
 * period, the rows -- never a partner or a member). Nothing is stored: a book is drawn when asked.
 */
@ApiTags('treasury')
@ApiForbiddenResponse({ description: 'No role in that club (117001), not the president or the treasurer (117002); our admin\'s route: staff only.' })
@Controller()
export class BooksController {
    private readonly logger = new Logger(BooksController.name);

    constructor(
        private readonly books: BooksService,
        private readonly audit: AuditService,
        private readonly pdfs: PdfService,
    ) { }

    private async model(requestID: string, userID: number, clubID: number, q: BooksQuery): Promise<BooksModel> {
        const d = (await this.books.books(requestID, userID, clubID, q.From, q.To))['data'];
        return buildBooks(d, q.From, q.To, q.Lang ?? 'hr');
    }

    /** What the console's Blagajna → Knjige shows before printing: the header, the confirmation, THE CHECKS (never blocking), the sums. */
    @Get('/clubs/:ClubID/treasury/books')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ club { …the header, OffersBooks, Today }, period { From, To }, books [{ Book, TitleHr, TitleEn, Version, Confirmed, ConfirmedSince, BasisHr, BasisEn, Columns [{ Field, Hr, En, Law }], Header }], cash { OpeningCents, OpeningDate, CarryInCents, Rows, InCents, OutCents, ClosingCents, FirstNo, LastNo }, receipts { Rows, InCents, OutCents, ResultCents, Untyped, TransfersCount, TransfersCents, FirstNo, LastNo, ByType [{ Direction, Code, Name, CashCents, BankCents, TotalCents }] }, checks [{ Code: header | month_open | cash_negative | untyped | statement_gap | statement_missing | before_opening, Books, Count, Items }] }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42183), double-entry bookkeeping (117951: use the export), the period (117952: within one calendar year).' })
    async preview(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: BooksQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/treasury/books => validationOK' });
        res.setHeader('Cache-Control', 'no-store');
        res.json(booksSummary(await this.model(requestID, uid(res), p.ClubID, q)));
    }

    /** ONE BOOK AS A FILE: the PDF (the printed book) or the Excel (the same numbers). Audited. */
    @Get('/clubs/:ClubID/treasury/books/:Book')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The file, as an attachment (application/pdf or the Excel). X-Rows = the book\'s rows in the period; X-Draft = 1 while the columns are not confirmed.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42183-42185), double-entry bookkeeping (117951), the period (117952).' })
    async file(@RequestID() requestID: string, @Param() p: BookFileParam, @Query() q: BookFileQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: `|router GET clubs/:id/treasury/books/${p.Book} => validationOK` });
        const actor = uid(res);
        const def = BOOKS[p.Book];
        const m = (await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'treasury.books', targetType: 'club', targetID: p.ClubID },
            async () => ({ model: await this.model(requestID, actor, p.ClubID, q) }),
            (r) => {
                const rows = p.Book === 'cash' ? r.model.cash.rows.length : r.model.receipts.rows.length;
                const draft = !r.model.confirmed[p.Book].confirmed;
                return {
                    summary: `${def.titleHr} of club #${String(p.ClubID)} as ${q.Format}: ${q.From} - ${q.To}, ${String(rows)} row(s)${draft ? ', NACRT' : ''}`,
                    details: { book: p.Book, format: q.Format, from: q.From, to: q.To, rows, version: def.version, draft },
                };
            })).model;
        const draft = !m.confirmed[p.Book].confirmed;
        const opts = { draft, printedOn: zagrebToday() };
        const base = bookFileBase(m.lang === 'en' ? def.fileEn : def.fileHr, m.header.ShortName || 'klub', q.From, q.To);
        res.setHeader('X-Rows', String(p.Book === 'cash' ? m.cash.rows.length : m.receipts.rows.length));
        res.setHeader('X-Draft', draft ? '1' : '0');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Rows, X-Draft');
        if (q.Format === 'pdf') {
            sendPdf(res, await renderBookPdf(this.pdfs, def, m, opts), pdfFileName(base));
            return;
        }
        const buf = await renderBookXlsx(def, m, opts);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', attachmentHeader(`${pdfFileName(base).replace(/\.pdf$/, '')}.xlsx`));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(buf);
    }

    /**
     * OUR ADMIN: the books' definitions and whether the accountant's confirmation of THIS version is recorded (AppConfig
     * books_confirmed_<book>; the switch is PUT /admin/books/:Book).
     */
    @Get('/admin/books')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ books [{ Book, TitleHr, TitleEn, Version, ConfigKey, Stored, Confirmed, Columns [{ Field, Hr, En, Law }], Header [{ Field, Hr, En, Law }], BasisHr }] }' })
    async adminBooks(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/books => validationOK' });
        const rows = ((await this.audit.configList(requestID, uid(res)))['data'][0] as Array<Record<string, unknown>> | undefined) ?? [];
        const stored = new Map(rows.map((r) => [cellText(r['ConfigKey']), cellText(r['ConfigValue'])]));
        res.json({
            books: BOOK_IDS.map((id) => {
                const def = BOOKS[id];
                const key = confirmKeyOf(id);
                return {
                    Book: id, TitleHr: def.titleHr, TitleEn: def.titleEn, Version: def.version, ConfigKey: key, Stored: stored.get(key) ?? '',
                    Confirmed: isConfirmed(def, stored.get(key)) ? 1 : 0, BasisHr: def.basisHr,
                    Columns: def.columns.map((c) => ({ Field: c.field, Hr: c.hr, En: c.en, Law: c.law })),
                    Header: def.header.map((h) => ({ Field: h.field, Hr: h.hr, En: h.en, Law: h.law })),
                };
            }),
        });
    }

    /**
     * OUR ADMIN RECORDS THE ACCOUNTANT'S ANSWER: Confirmed 1 = the club's accountant confirmed the book's CURRENT columns (the API
     * stores the definition's version: the client never sends one), 0 = "Nacrt" again. Confirming wants the password (it takes
     * "NACRT" off every club's book); audited (books.confirm) with the version before and after.
     */
    @Put('/admin/books/:Book')
    @Roles('admin')
    @RequireReauth({ action: 'books.confirm', targetType: 'system', when: (b) => Number(b.Confirmed) === 1 })
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConfigKey, Before, After }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42184, 42185), staff only (115202).' })
    async adminConfirm(@RequestID() requestID: string, @Param() p: BookIdParam, @Body() b: BookConfirmDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: `|router PUT admin/books/${p.Book} => validationOK` });
        const actor = uid(res);
        const def = BOOKS[p.Book];
        const row = await this.audit.runAudited(requestID, { actorUserID: actor, action: 'books.confirm', targetType: 'system', targetID: 0 },
            async () => pickRow((await this.books.confirm(requestID, actor, p.Book, b.Confirmed === 1 ? def.version : ''))['data'], 'confirm') ?? {},
            (r) => ({
                summary: `${def.titleHr}: ${b.Confirmed === 1 ? `the accountant's confirmation of the columns ${def.version} recorded` : 'back to NACRT'} (${cellText(r['Before']) || '-'} -> ${cellText(r['After']) || '-'})`,
                details: { book: p.Book, version: def.version, confirmed: b.Confirmed, before: cellText(r['Before']), after: cellText(r['After']) },
            }));
        res.json(row);
    }
}
