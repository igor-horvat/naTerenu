import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import {
    type BookAccount, type BookCheck, type BookEntry, type BookType, type CashBook, type CheckAccount, type CheckStatement, type ReceiptsBook,
    bookChecks, cashBook, receiptsBook,
} from './booksRules';
import { BOOKS, type BookDefinition, type BookId, type BookLang, confirmKeyOf, isConfirmed } from './definitions';

/**
 * THE BOOKS OF A PERIOD, BUILT ONCE from ClubTreasuryBooksGet's sets (task 23): the header, both books (booksRules.ts), the
 * checks and whether each book's columns are confirmed. The preview, the PDF and the Excel all read this -- one set of numbers.
 */
type Row = Record<string, unknown>;
const n = (v: unknown): number => Number(v ?? 0) || 0;
const nn = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));
const s = (v: unknown): string => cellText(v);
const sn = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : cellText(v));

export interface BookHeader {
    ClubID: number; Status: string; LegalName: string; ShortName: string; Oib: string; RnoNumber: string; ActivityCode: string;
    Address: string; PostalCode: string; City: string; Bookkeeping: string; OffersBooks: number; FiscalNotice: number; Today: string;
}
export interface BooksModel {
    header: BookHeader;
    from: string;
    to: string;
    lang: BookLang;
    cashAccountID: number;
    cashOpening: { cents: number; day: string | null; bookStart: string; startCents: number };
    accounts: Array<BookAccount & CheckAccount>;
    cash: CashBook;
    receipts: ReceiptsBook;
    checks: BookCheck[];
    /** per book: the stored confirmed version, and whether it is the definition's (no "Nacrt") */
    confirmed: Record<BookId, { version: string; stored: string; confirmed: boolean; since: string | null }>;
}

export function entryOf(r: Row): BookEntry {
    return {
        EntryID: n(r['EntryID']), EntryDate: s(r['EntryDate']), AccountID: n(r['AccountID']), ToAccountID: nn(r['ToAccountID']), Kind: s(r['Kind']),
        AmountCents: n(r['AmountCents']), Type: s(r['Type']), Status: s(r['Status']), Source: s(r['Source']), Description: s(r['Description']),
        PartnerName: s(r['PartnerName']), DocumentNo: s(r['DocumentNo']), CashDocKind: sn(r['CashDocKind']), CashDocYear: nn(r['CashDocYear']),
        CashDocNo: nn(r['CashDocNo']), StatementNo: s(r['StatementNo']), StatementID: nn(r['StatementID']), StornoOfEntryID: nn(r['StornoOfEntryID']),
        StornoOfDoc: s(r['StornoOfDoc']), StornoOfDate: sn(r['StornoOfDate']), StornoReason: s(r['StornoReason']),
    };
}

export function buildBooks(d: unknown, from: string, to: string, lang: BookLang = 'hr'): BooksModel {
    const club = pickRow(d, 'club') ?? {};
    const header: BookHeader = {
        ClubID: n(club['ClubID']), Status: s(club['Status']), LegalName: s(club['LegalName']), ShortName: s(club['ShortName']), Oib: s(club['Oib']),
        RnoNumber: s(club['RnoNumber']), ActivityCode: s(club['ActivityCode']), Address: s(club['Address']), PostalCode: s(club['PostalCode']),
        City: s(club['City']), Bookkeeping: s(club['Bookkeeping']), OffersBooks: n(club['OffersBooks']), FiscalNotice: n(club['FiscalNotice']), Today: s(club['Today']),
    };
    const cashRow = pickRow(d, 'cash') ?? {};
    const cashAccountID = n(cashRow['AccountID']);
    const cashOpening = { cents: n(cashRow['OpeningCents']), day: sn(cashRow['OpeningDate']), bookStart: s(cashRow['BookStart']) || `${from.slice(0, 4)}-01-01`, startCents: n(cashRow['StartCents']) };
    const accounts = pickSet(d, 'accounts').map((a) => ({
        AccountID: n(a['AccountID']), Kind: s(a['Kind']), Iban: sn(a['Iban']), BankName: sn(a['BankName']), Active: n(a['Active']), StartDay: sn(a['StartDay']),
        LastClosedMonth: sn(a['LastClosedMonth']), StatementsTo: sn(a['StatementsTo']), LastLineDay: sn(a['LastLineDay']),
    }));
    const types: BookType[] = pickSet(d, 'types').map((t) => ({ Direction: s(t['Direction']), Code: s(t['Code']), NameHr: s(t['NameHr']), NameEn: s(t['NameEn']), Sort: n(t['Sort']) }));
    const entries = pickSet(d, 'entries').map(entryOf);
    const statements: CheckStatement[] = pickSet(d, 'statements').map((x) => ({
        StatementID: n(x['StatementID']), AccountID: n(x['AccountID']), StatementNo: s(x['StatementNo']), FromDay: sn(x['FromDay']), ToDay: sn(x['ToDay']),
        GapBefore: n(x['GapBefore']), OpeningCents: nn(x['OpeningCents']), PrevClosingCents: nn(x['PrevClosingCents']), PrevToDate: sn(x['PrevToDate']),
    }));
    const cash = cashBook({ entries, cashAccountID, accounts, types, bookStart: cashOpening.bookStart, startCents: cashOpening.startCents, from, to, lang });
    const receipts = receiptsBook({ entries, cashAccountID, accounts, types, yearStart: `${from.slice(0, 4)}-01-01`, from, to, lang });
    const checks = bookChecks({
        from, to, today: header.Today, club: header, accounts, statements,
        entries: entries.filter((e) => e.EntryDate >= from && e.EntryDate <= to), cash, cashOpeningDate: cashOpening.day,
    });
    const stored = new Map(pickSet(d, 'confirm').map((c) => [s(c['ConfigKey']), { value: s(c['ConfigValue']), since: sn(c['Since']) }]));
    const conf = (def: BookDefinition) => {
        const x = stored.get(confirmKeyOf(def.id));
        const ok = isConfirmed(def, x?.value);
        return { version: def.version, stored: x?.value ?? '', confirmed: ok, since: ok ? (x?.since ?? null) : null };
    };
    return { header, from, to, lang, cashAccountID, cashOpening, accounts, cash, receipts, checks, confirmed: { cash: conf(BOOKS.cash), receipts: conf(BOOKS.receipts) } };
}

/** What the console's Knjige shows: the header, the confirmation, the checks and each book's sums (no rows). */
export function booksSummary(m: BooksModel) {
    return {
        club: m.header,
        period: { From: m.from, To: m.to },
        books: (['cash', 'receipts'] as BookId[]).map((id) => {
            const def = BOOKS[id];
            return {
                Book: id, TitleHr: def.titleHr, TitleEn: def.titleEn, Version: def.version, Confirmed: m.confirmed[id].confirmed ? 1 : 0, ConfirmedSince: m.confirmed[id].since,
                BasisHr: def.basisHr, BasisEn: def.basisEn,
                Columns: def.columns.map((c) => ({ Field: c.field, Hr: c.hr, En: c.en, Law: c.law })),
                Header: def.header.map((h) => ({ Field: h.field, Hr: h.hr, En: h.en, Law: h.law })),
            };
        }),
        cash: {
            AccountID: m.cashAccountID, OpeningCents: m.cashOpening.cents, OpeningDate: m.cashOpening.day, CarryInCents: m.cash.carryInCents,
            Rows: m.cash.rows.length, InCents: m.cash.inCents, OutCents: m.cash.outCents, ClosingCents: m.cash.closingCents,
            FirstNo: m.cash.rows[0]?.no ?? null, LastNo: m.cash.rows[m.cash.rows.length - 1]?.no ?? null,
        },
        receipts: {
            Rows: m.receipts.rows.length, InCents: m.receipts.inCents, OutCents: m.receipts.outCents, ResultCents: m.receipts.resultCents,
            Untyped: m.receipts.untyped, TransfersCount: m.receipts.transfers.count, TransfersCents: m.receipts.transfers.cents,
            FirstNo: m.receipts.rows[0]?.no ?? null, LastNo: m.receipts.rows[m.receipts.rows.length - 1]?.no ?? null,
            ByType: m.receipts.byType.map((t) => ({ Direction: t.direction, Code: t.code, Name: t.name, CashCents: t.cashCents, BankCents: t.bankCents, TotalCents: t.totalCents })),
        },
        checks: m.checks.map((c) => ({ Code: c.code, Books: c.books, Count: c.count, Items: c.items })),
    };
}
