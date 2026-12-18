import { centsText } from '../slips/slipRules';
import { addMonths, cashDocLabel, lastDayOf, monthOf } from '../treasury/treasuryRules';
import { type BookColumn, type BookField, type BookId, type BookLang } from './definitions';

/**
 * THE BOOKS AS PURE FUNCTIONS (knjiga blagajne, knjiga primitaka i izdataka; PLAN §4.14 step 6, §5.9; task 23). The proc
 * ClubTreasuryBooksGet hands over the club's header, the cash box's start, the accounts, the types, the YEAR'S entries up to the
 * period's end and the statements; everything a book prints is worked out here, ONCE, and both the PDF (booksPdf.ts) and the
 * Excel (booksXlsx.ts) print these rows -- so the Excel's totals are the PDF's.
 *
 *   a year's book    rows are numbered from the first day of the year's book (1 January, or the cash box's opening day when it is
 *                    later): a period's print shows the same numbers as the whole year's. A book's period is within ONE calendar
 *                    year (the books close at the year's end: PNR čl. 54 st. 7).
 *   knjiga blagajne  every entry that moves the cash box (in, out, a transfer to or from the bank), in date order, with its
 *                    uplatnica / isplatnica, the receipt and the payment, and THE RUNNING BALANCE from the balance carried in
 *   knjiga primitaka every receipt and expenditure, cash AND bank, on the cash basis, with its type; TRANSFERS ARE IN NEITHER
 *   i izdataka       TOTAL (not in the book); a storno is the same kind with a negative amount, so a pair nets to zero
 *   a page           ends with "Prijenos" (the columns' sums so far and the balance) and the next starts with "Donos": the same
 *   the checks       a month not closed, a cash day below zero, an entry with no type, a statement gap or missing, the header,
 *                    entries before the opening: a LIST, NEVER BLOCKING
 * Amounts are integer euro cents; days 'YYYY-MM-DD' (Zagreb's), months 'YYYYMM'.
 */

export interface BookEntry {
    EntryID: number;
    EntryDate: string;
    AccountID: number;
    ToAccountID: number | null;
    Kind: string;
    AmountCents: number;
    Type: string;
    Status: string;
    Source: string;
    Description: string;
    PartnerName: string;
    DocumentNo: string;
    CashDocKind: string | null;
    CashDocYear: number | null;
    CashDocNo: number | null;
    /** the bank statement the entry's line came from ('' when none or the file had no number) */
    StatementNo: string;
    StatementID: number | null;
    StornoOfEntryID: number | null;
    /** the reversed entry's cash document / day / the reason (kept on the original) -- for a storno's description */
    StornoOfDoc: string;
    StornoOfDate: string | null;
    StornoReason: string;
}
export interface BookType { Direction: string; Code: string; NameHr: string; NameEn: string; Sort: number }
export interface BookAccount { AccountID: number; Kind: string; Iban: string | null; BankName: string | null }

/** One printed row: every value a column may ask for (definitions/bookDefinition.ts `BookField`). */
export interface BookRow {
    entryID: number;
    no: number;
    date: string;
    document: string;
    docNumber: string;
    description: string;
    type: string;
    typeCode: string;
    means: string;
    account: string;
    in: number | null;
    out: number | null;
    amount: number;
    balance: number | null;
    direction: 'in' | 'out';
    cash: boolean;
    storno: boolean;
    untyped: boolean;
}

const WORDS: Record<BookLang, Record<string, string>> = {
    hr: {
        uplatnica: 'Uplatnica', isplatnica: 'Isplatnica', statementNo: 'Izvod br.', statement: 'Izvod banke', bill: 'račun', storno: 'STORNO',
        deposit: 'Polog gotovine na žiro-račun', withdrawal: 'Podizanje gotovine sa žiro-računa', transfer: 'prijenos', untyped: 'bez vrste (dovršite u Blagajni)',
        cash: 'Gotovina', bank: 'Banka', cashBox: 'Blagajna', hand: 'Ručni unos', of: 'od',
    },
    en: {
        uplatnica: 'Receipt voucher', isplatnica: 'Payment voucher', statementNo: 'Statement no.', statement: 'Bank statement', bill: 'bill', storno: 'REVERSAL',
        deposit: 'Cash deposited to the bank account', withdrawal: 'Cash withdrawn from the bank account', transfer: 'transfer', untyped: 'no type (complete it in Blagajna)',
        cash: 'Cash', bank: 'Bank', cashBox: 'Cash box', hand: 'Entry', of: 'of',
    },
};

/** A book's period: two days of ONE calendar year, from <= to (117952 otherwise; the proc says the same). */
export function periodRefusal(from: unknown, to: unknown): number {
    const day = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
    if (typeof from !== 'string' || typeof to !== 'string' || !day.test(from) || !day.test(to)) return 117952;
    const real = (d: string): boolean => new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
    if (!real(from) || !real(to) || from > to || from.slice(0, 4) !== to.slice(0, 4)) return 117952;
    return 0;
}

/** '2026-01-01' .. '2026-12-31' -> '2026'; any other period -> '2026-03-01_2026-03-31' (a file name's part). */
export const periodSlug = (from: string, to: string): string =>
    from.slice(5) === '01-01' && to.slice(5) === '12-31' && from.slice(0, 4) === to.slice(0, 4) ? from.slice(0, 4) : `${from}_${to}`;

/** The day before 'YYYY-MM-DD'. */
export function dayBefore(day: string): string {
    const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
}

/** 123456 -> '1.234,56' ('-' for a storno); en: '1,234.56'. */
export function moneyText(cents: number | null | undefined, lang: BookLang = 'hr'): string {
    if (cents === null || cents === undefined) return '';
    return `${cents < 0 ? '-' : ''}${centsText(Math.abs(cents), lang)}`;
}

/** 'YYYY-MM-DD' -> '05.11.2026.' (hr) | '05/11/2026' (en). */
export function bookDay(day: string | null | undefined, lang: BookLang = 'hr'): string {
    const m = day ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
    if (!m) return '';
    return lang === 'hr' ? `${m[3]}.${m[2]}.${m[1]}.` : `${m[3]}/${m[2]}/${m[1]}`;
}

const typeName = (types: BookType[], direction: 'in' | 'out', code: string, lang: BookLang): string => {
    if (!code) return WORDS[lang].untyped;
    const t = types.find((x) => x.Direction === direction && x.Code === code);
    return t ? (lang === 'en' ? t.NameEn : t.NameHr) : code;
};

/** "Blagajna" | "HR12 1001 … (Banka)" */
export function accountText(accounts: BookAccount[], id: number | null, lang: BookLang = 'hr'): string {
    const a = accounts.find((x) => x.AccountID === id);
    if (!a) return '';
    if (a.Kind === 'cash') return WORDS[lang].cashBox;
    const iban = (a.Iban ?? '').replace(/(.{4})/g, '$1 ').trim();
    return `${iban}${a.BankName ? ` (${a.BankName})` : ''}`;
}

const byDay = (a: BookEntry, b: BookEntry): number => (a.EntryDate < b.EntryDate ? -1 : a.EntryDate > b.EntryDate ? 1 : a.EntryID - b.EntryID);

/** The description a row prints: the entry's own, the partner, the bill; a storno names what it reverses and why. */
function describe(e: BookEntry, lang: BookLang, transferText?: string): string {
    const w = WORDS[lang];
    // a storno's own text is "Storno: <the original's>" (TreasuryEntryStornoDo): the row says STORNO once, with the document
    const text = (e.Description ?? '').trim().replace(e.StornoOfEntryID ? /^storno:\s*/i : /$^/, '');
    const own = [transferText ?? '', text].filter(Boolean).join(': ');
    const partner = (e.PartnerName ?? '').trim();
    const main = [own, partner && !own.includes(partner) ? partner : ''].filter(Boolean).join(' · ');
    if (!e.StornoOfEntryID) return main;
    const what = [e.StornoOfDoc, e.StornoOfDate ? `${w.of} ${bookDay(e.StornoOfDate, lang)}` : ''].filter(Boolean).join(' ');
    return [`${w.storno}${what ? ` ${what}` : ''}`, e.StornoReason ? `(${e.StornoReason.trim()})` : '', main ? `— ${main}` : ''].filter(Boolean).join(' ');
}

/** The document's name and number (the receipts book's column) and the number alone (the cash book's). */
function documentOf(e: BookEntry, cashAccountID: number, lang: BookLang): { document: string; docNumber: string } {
    const w = WORDS[lang];
    const label = cashDocLabel(e.CashDocKind, e.CashDocNo, e.CashDocYear);
    const bill = e.DocumentNo ? `${w.bill} ${e.DocumentNo}` : '';
    if (label) {
        return { document: [`${e.CashDocKind === 'uplatnica' ? w.uplatnica : w.isplatnica} ${label}`, bill].filter(Boolean).join('\n'), docNumber: label };
    }
    if (e.AccountID !== cashAccountID && (e.StatementID || e.StatementNo)) {
        return { document: [e.StatementNo ? `${w.statementNo} ${e.StatementNo}` : w.statement, bill].filter(Boolean).join('\n'), docNumber: '' };
    }
    return { document: bill || w.hand, docNumber: '' };
}

// ---- knjiga blagajne ---------------------------------------------------------------------------------------------------

export interface CashBookInput {
    entries: BookEntry[];
    cashAccountID: number;
    accounts: BookAccount[];
    types: BookType[];
    /** the first day of the year's book: 1 January, or the cash box's opening day when that is later */
    bookStart: string;
    /** the cash box's balance at the start of bookStart (its opening, plus what moved from the opening up to the year) */
    startCents: number;
    from: string;
    to: string;
    lang?: BookLang;
}
export interface CashBook {
    /** the balance carried into the period (Početno stanje / donos) */
    carryInCents: number;
    rows: BookRow[];
    inCents: number;
    outCents: number;
    closingCents: number;
    /** cash entries of the period dated before the cash box's opening day: not in the book (a check) */
    beforeOpening: number;
    /** the days of the period that end below zero ("the app warns") */
    negativeDays: Array<{ day: string; balance: number }>;
}

/** KNJIGA BLAGAJNE: the cash box's movements of the period, numbered from the year's book, with the running balance. */
export function cashBook(i: CashBookInput): CashBook {
    const lang = i.lang ?? 'hr';
    const w = WORDS[lang];
    const touches = (e: BookEntry): boolean => e.AccountID === i.cashAccountID || (e.Kind === 'transfer' && e.ToAccountID === i.cashAccountID);
    const mine = i.entries.filter(touches).sort(byDay);
    const year = mine.filter((e) => e.EntryDate >= i.bookStart && e.EntryDate <= i.to);
    let balance = i.startCents;
    let carryIn = i.startCents;
    const rows: BookRow[] = [];
    year.forEach((e, k) => {
        const into = e.Kind === 'in' || (e.Kind === 'transfer' && e.ToAccountID === i.cashAccountID);
        const amount = into ? e.AmountCents : -e.AmountCents;
        balance += amount;
        if (e.EntryDate < i.from) { carryIn = balance; return; }
        const transfer = e.Kind === 'transfer';
        const other = transfer ? accountText(i.accounts, into ? e.AccountID : e.ToAccountID, lang) : '';
        const doc = documentOf(e, i.cashAccountID, lang);
        rows.push({
            entryID: e.EntryID, no: k + 1, date: e.EntryDate, document: doc.document, docNumber: doc.docNumber,
            description: describe(e, lang, transfer ? `${into ? w.withdrawal : w.deposit}${other ? ` ${other}` : ''}` : undefined),
            type: transfer ? w.transfer : typeName(i.types, e.Kind === 'in' ? 'in' : 'out', e.Type, lang), typeCode: transfer ? '' : e.Type,
            means: w.cash, account: w.cashBox,
            in: into ? e.AmountCents : null, out: into ? null : e.AmountCents, amount, balance,
            direction: into ? 'in' : 'out', cash: true, storno: Boolean(e.StornoOfEntryID), untyped: !transfer && !e.Type,
        });
    });
    const sum = (k: 'in' | 'out'): number => rows.reduce((s, r) => s + (r[k] ?? 0), 0);
    const ends = new Map<string, number>();
    for (const r of rows) ends.set(r.date, r.balance ?? 0);
    return {
        carryInCents: carryIn, rows, inCents: sum('in'), outCents: sum('out'), closingCents: rows.length ? (rows[rows.length - 1].balance ?? carryIn) : carryIn,
        beforeOpening: mine.filter((e) => e.EntryDate >= i.from && e.EntryDate <= i.to && e.EntryDate < i.bookStart).length,
        negativeDays: [...ends.entries()].filter(([, b]) => b < 0).map(([day, b]) => ({ day, balance: b })),
    };
}

// ---- knjiga primitaka i izdataka ---------------------------------------------------------------------------------------

export interface ReceiptsBookInput {
    entries: BookEntry[];
    cashAccountID: number;
    accounts: BookAccount[];
    types: BookType[];
    /** 1 January of the period's year: where the numbering starts */
    yearStart: string;
    from: string;
    to: string;
    lang?: BookLang;
}
export interface TypeTotal { direction: 'in' | 'out'; code: string; name: string; cashCents: number; bankCents: number; totalCents: number }
export interface ReceiptsBook {
    rows: BookRow[];
    inCents: number;
    outCents: number;
    /** višak (+) or manjak (-) primitaka (PNR čl. 57) */
    resultCents: number;
    /** rows with no type yet (a suggested bank expense): in the book, listed by the checks */
    untyped: number;
    /** the period's transfers between the cash box and the bank: NOT in the book (a line under the totals) */
    transfers: { count: number; cents: number };
    byType: TypeTotal[];
}

/** KNJIGA PRIMITAKA I IZDATAKA: every receipt and expenditure of the period, cash and bank, by type; transfers in neither total. */
export function receiptsBook(i: ReceiptsBookInput): ReceiptsBook {
    const lang = i.lang ?? 'hr';
    const w = WORDS[lang];
    const year = i.entries.filter((e) => (e.Kind === 'in' || e.Kind === 'out') && e.EntryDate >= i.yearStart && e.EntryDate <= i.to).sort(byDay);
    const rows: BookRow[] = [];
    year.forEach((e, k) => {
        if (e.EntryDate < i.from) return;
        const isIn = e.Kind === 'in';
        const cash = e.AccountID === i.cashAccountID;
        const doc = documentOf(e, i.cashAccountID, lang);
        const untyped = !e.Type || e.Status === 'suggested';
        rows.push({
            entryID: e.EntryID, no: k + 1, date: e.EntryDate, document: doc.document, docNumber: doc.docNumber, description: describe(e, lang),
            type: typeName(i.types, isIn ? 'in' : 'out', untyped ? '' : e.Type, lang), typeCode: untyped ? '' : e.Type,
            means: cash ? w.cash : w.bank, account: accountText(i.accounts, e.AccountID, lang),
            in: isIn ? e.AmountCents : null, out: isIn ? null : e.AmountCents, amount: isIn ? e.AmountCents : -e.AmountCents, balance: null,
            direction: isIn ? 'in' : 'out', cash, storno: Boolean(e.StornoOfEntryID), untyped,
        });
    });
    const inCents = rows.reduce((s, r) => s + (r.in ?? 0), 0);
    const outCents = rows.reduce((s, r) => s + (r.out ?? 0), 0);
    const transfers = i.entries.filter((e) => e.Kind === 'transfer' && e.EntryDate >= i.from && e.EntryDate <= i.to);
    // the recapitulation by type: the type's order of the list, the untyped last
    const totals = new Map<string, TypeTotal>();
    for (const r of rows) {
        const key = `${r.direction}:${r.typeCode}`;
        const t = totals.get(key) ?? { direction: r.direction, code: r.typeCode, name: r.type, cashCents: 0, bankCents: 0, totalCents: 0 };
        const cents = (r.direction === 'in' ? r.in : r.out) ?? 0;
        if (r.cash) t.cashCents += cents; else t.bankCents += cents;
        t.totalCents += cents;
        totals.set(key, t);
    }
    const sortOf = (t: TypeTotal): number => (t.code ? (i.types.find((x) => x.Direction === t.direction && x.Code === t.code)?.Sort ?? 9998) : 9999);
    const byType = [...totals.values()].sort((a, b) => (a.direction === b.direction ? sortOf(a) - sortOf(b) || (a.code < b.code ? -1 : 1) : a.direction === 'in' ? -1 : 1));
    return {
        rows, inCents, outCents, resultCents: inCents - outCents, untyped: rows.filter((r) => r.untyped).length,
        transfers: { count: transfers.filter((e) => !e.StornoOfEntryID).length - transfers.filter((e) => e.StornoOfEntryID).length, cents: transfers.reduce((s, e) => s + e.AmountCents, 0) },
        byType,
    };
}

// ---- pages: the balance carried over each page -------------------------------------------------------------------------

/**
 * The rows of each page, [start, end): rows go on a page while their heights fit its capacity (the first page has the big
 * header, so less room); a row taller than a page still gets one of its own. No rows = one empty page.
 */
export function paginate(heights: number[], firstCapacity: number, nextCapacity: number): Array<{ start: number; end: number }> {
    const pages: Array<{ start: number; end: number }> = [];
    let start = 0; let used = 0; let cap = firstCapacity;
    for (let k = 0; k < heights.length; k++) {
        if (k > start && used + heights[k] > cap) {
            pages.push({ start, end: k });
            start = k; used = 0; cap = nextCapacity;
        }
        used += heights[k];
    }
    pages.push({ start, end: heights.length });
    return pages;
}

/** What a page's last line ("Prijenos") and the next page's first ("Donos") carry: the sums so far and the balance. */
export interface Carry { in: number; out: number; balance: number | null }

/**
 * The carry of every page: `donos` = before its first row (page 1: the period's start -- sums 0, the balance carried in),
 * `prijenos` = after its last row. Page n+1's donos IS page n's prijenos.
 */
export function pageCarries(rows: BookRow[], pages: Array<{ start: number; end: number }>, carryInBalance: number | null): Array<{ donos: Carry; prijenos: Carry }> {
    let c: Carry = { in: 0, out: 0, balance: carryInBalance };
    return pages.map((p) => {
        const donos = { ...c };
        for (let k = p.start; k < p.end; k++) {
            const r = rows[k];
            c = { in: c.in + (r.in ?? 0), out: c.out + (r.out ?? 0), balance: r.balance ?? c.balance };
        }
        return { donos, prijenos: { ...c } };
    });
}

/** A column's value on a carry line ('' for a text column). */
export function carryCell(col: BookColumn, c: Carry): number | null {
    if (col.carry === 'sum') return col.field === 'in' ? c.in : col.field === 'out' ? c.out : null;
    if (col.carry === 'last') return c.balance;
    return null;
}

/** A row's value for a column: a number of cents for an amount column (null = empty), else text. */
export function cellOf(r: BookRow, field: BookField, lang: BookLang = 'hr'): string | number | null {
    switch (field) {
        case 'no': return r.no;
        case 'date': return bookDay(r.date, lang);
        case 'in': return r.in;
        case 'out': return r.out;
        case 'amount': return r.amount;
        case 'balance': return r.balance;
        default: return r[field];
    }
}
export const AMOUNT_FIELDS: ReadonlySet<BookField> = new Set<BookField>(['in', 'out', 'amount', 'balance']);

// ---- the checks before printing: a list, never blocking ----------------------------------------------------------------

export type BookCheckCode = 'header' | 'month_open' | 'cash_negative' | 'untyped' | 'statement_gap' | 'statement_missing' | 'before_opening';
export const BOOK_CHECK_CODES: readonly BookCheckCode[] = ['header', 'month_open', 'cash_negative', 'untyped', 'statement_gap', 'statement_missing', 'before_opening'];
export interface BookCheck { code: BookCheckCode; books: BookId[]; count: number; items: Array<Record<string, unknown>> }

export interface CheckAccount {
    AccountID: number; Kind: string; Iban: string | null; BankName: string | null; Active: number;
    /** the opening day, else the first entry's day; null = nothing yet */
    StartDay: string | null;
    LastClosedMonth: string | null;
    /** the last day a statement of the account reaches (bank) */
    StatementsTo: string | null;
    /** the last booking day of the account's statement lines (bank) */
    LastLineDay: string | null;
}
export interface CheckStatement {
    StatementID: number; AccountID: number; StatementNo: string; FromDay: string | null; ToDay: string | null; GapBefore: number;
    OpeningCents: number | null; PrevClosingCents: number | null; PrevToDate: string | null;
}
export interface ChecksInput {
    from: string;
    to: string;
    /** Zagreb's today */
    today: string;
    club: { LegalName?: string; Address?: string; City?: string; Oib?: string; RnoNumber?: string; ActivityCode?: string };
    accounts: CheckAccount[];
    statements: CheckStatement[];
    /** the period's entries (all accounts) */
    entries: BookEntry[];
    cash: Pick<CashBook, 'negativeDays' | 'beforeOpening'>;
    cashOpeningDate: string | null;
}

const LIMIT = 50;

/** What the books check before printing (task 23 step 5): shown as a list, NEVER BLOCKING. Only the checks that found something. */
export function bookChecks(i: ChecksInput): BookCheck[] {
    const out: BookCheck[] = [];
    const add = (code: BookCheckCode, books: BookId[], items: Array<Record<string, unknown>>, count = items.length): void => {
        if (count > 0) out.push({ code, books, count, items: items.slice(0, LIMIT) });
    };
    // the header the law asks (PNR čl. 54 st. 6)
    const missing = [
        ['name', i.club.LegalName], ['address', [i.club.Address, i.club.City].filter(Boolean).join('')], ['oib', i.club.Oib],
        ['rno', i.club.RnoNumber], ['activity', i.club.ActivityCode],
    ].filter(([, v]) => !String(v ?? '').trim()).map(([k]) => k as string);
    add('header', ['cash', 'receipts'], missing.length ? [{ Fields: missing }] : [], missing.length);

    // a month not closed: the ENDED months of the period after the account's last closed one
    const lastEnded = addMonths(monthOf(i.today), -1);
    const open: Array<Record<string, unknown>> = [];
    let openCount = 0;
    for (const a of i.accounts) {
        if (!a.StartDay) continue;
        const first = [monthOf(i.from), monthOf(a.StartDay)].sort()[1];
        const last = [monthOf(i.to), lastEnded].sort()[0];
        const months: string[] = [];
        for (let m = first; m <= last; m = addMonths(m, 1)) if (!a.LastClosedMonth || m > a.LastClosedMonth) months.push(m);
        if (months.length) { open.push({ AccountID: a.AccountID, Kind: a.Kind, Iban: a.Iban, Months: months }); openCount += months.length; }
    }
    add('month_open', ['cash', 'receipts'], open, openCount);

    add('cash_negative', ['cash'], i.cash.negativeDays.map((d) => ({ Day: d.day, BalanceCents: d.balance })));

    add('untyped', ['receipts'], i.entries
        .filter((e) => (e.Kind === 'in' || e.Kind === 'out') && e.EntryDate >= i.from && e.EntryDate <= i.to && (!e.Type || e.Status === 'suggested'))
        .sort(byDay).map((e) => ({ EntryID: e.EntryID, EntryDate: e.EntryDate, AccountID: e.AccountID, Kind: e.Kind, AmountCents: e.AmountCents, Description: e.Description })));

    // a statement missing between two (task 14's GapBefore: the balance does not carry on, or the bank's numbers jump)
    add('statement_gap', ['receipts'], i.statements
        .filter((s) => s.GapBefore === 1 && (s.FromDay ?? s.ToDay ?? '') <= i.to && (s.ToDay ?? s.FromDay ?? '') >= i.from)
        .map((s) => ({
            AccountID: s.AccountID, Iban: i.accounts.find((a) => a.AccountID === s.AccountID)?.Iban ?? null, StatementNo: s.StatementNo, FromDay: s.FromDay,
            PrevToDate: s.PrevToDate, Why: s.OpeningCents !== null && s.PrevClosingCents !== null && s.OpeningCents !== s.PrevClosingCents ? 'balance' : 'number',
        })));

    // the statements do not reach the period's end (up to the last ENDED month; the month close's rule)
    const end = [i.to, lastDayOf(lastEnded)].sort()[0];
    const short: Array<Record<string, unknown>> = [];
    if (end >= i.from) {
        for (const a of i.accounts) {
            if (a.Kind !== 'bank' || (!a.Active && !a.StartDay)) continue;
            if (a.StartDay && a.StartDay > end) continue;
            const covered = (a.StatementsTo !== null && a.StatementsTo >= end) || (a.LastLineDay !== null && a.LastLineDay > end);
            if (!covered) short.push({ AccountID: a.AccountID, Iban: a.Iban, StatementsTo: a.StatementsTo, Until: end });
        }
    }
    add('statement_missing', ['receipts'], short);

    add('before_opening', ['cash'], i.cash.beforeOpening > 0 ? [{ OpeningDate: i.cashOpeningDate, Entries: i.cash.beforeOpening }] : [], i.cash.beforeOpening);
    return out;
}

/** The day a book's statement-coverage check looks up to (exported for the screens' wording). */
export const checksEndDay = (to: string, today: string): string => [to, lastDayOf(addMonths(monthOf(today), -1))].sort()[0];

/** "Knjiga-blagajne-NK-Primjer-2026" (the PDF / Excel name, folded by the caller). */
export const bookFileBase = (fileWord: string, shortName: string, from: string, to: string): string => `${fileWord}-${shortName}-${periodSlug(from, to)}`;
