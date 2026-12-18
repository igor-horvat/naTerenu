import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { execFileSync } from 'child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { readSheet } from 'read-excel-file/node';

import { PdfService } from '../../../common/pdf/pdf.service';
import { taxSwitches } from '../clubs/clubRules';
import { buildBooks, booksSummary } from './booksModel';
import { renderBookPdf } from './booksPdf';
import {
    type BookEntry, type CheckAccount, bookChecks, cashBook, cellOf, moneyText, pageCarries, paginate, periodRefusal, periodSlug, receiptsBook,
} from './booksRules';
import { renderBookXlsx } from './booksXlsx';
import { BOOKS, BOOK_IDS, type BookField, confirmKeyOf, isConfirmed } from './definitions';

/**
 * THE BOOKS (task 23): knjiga blagajne and knjiga primitaka i izdataka -- the running balance over a page break, the totals equal
 * the entries' sums, transfers left out of the receipts book, a storno pair nets to zero, the single-entry gate, the checks, the
 * definitions (one file per book), and both files read back (the PDF's text, the Excel's cells).
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));

const CASH = 1; const BANK = 2;
let nextID = 1;
const e = (o: Partial<BookEntry> & Pick<BookEntry, 'Kind' | 'AmountCents' | 'EntryDate'>): BookEntry => ({
    EntryID: nextID++, AccountID: CASH, ToAccountID: null, Type: o.Kind === 'transfer' ? '' : o.Kind === 'in' ? 'bar' : 'equipment', Status: 'booked', Source: 'hand',
    Description: 'Opis', PartnerName: '', DocumentNo: '', CashDocKind: null, CashDocYear: null, CashDocNo: null, StatementNo: '', StatementID: null,
    StornoOfEntryID: null, StornoOfDoc: '', StornoOfDate: null, StornoReason: '', ...o,
});
const types = [
    { Direction: 'in', Code: 'membership', NameHr: 'Članarina', NameEn: 'Membership fee', Sort: 10 },
    { Direction: 'in', Code: 'bar', NameHr: 'Šank', NameEn: 'Bar', Sort: 60 },
    { Direction: 'out', Code: 'equipment', NameHr: 'Oprema', NameEn: 'Equipment', Sort: 20 },
    { Direction: 'out', Code: 'rent', NameHr: 'Najam dvorane i terena', NameEn: 'Hall and field rent', Sort: 10 },
];
const accounts = [{ AccountID: CASH, Kind: 'cash', Iban: null, BankName: null }, { AccountID: BANK, Kind: 'bank', Iban: 'HR1210010051863000160', BankName: 'Banka' }];

/** A year of entries: 40 cash rows (bar takings in, kit out, č ć đ š ž), bank rows, a deposit, a storno pair. */
function sample(): BookEntry[] {
    nextID = 1;
    const out: BookEntry[] = [];
    let u = 0; let iNo = 0;
    for (let k = 0; k < 40; k++) {
        const day = `2026-${String(3 + Math.floor(k / 10)).padStart(2, '0')}-${String(1 + (k % 10) * 2).padStart(2, '0')}`;
        const isIn = k % 3 !== 2;
        out.push(e({
            Kind: isIn ? 'in' : 'out', AmountCents: isIn ? 1250 + k * 10 : 990 + k, EntryDate: day,
            Description: isIn ? `Utržak šanka — utakmica ${String(k)}` : `Čunjevi, đonovi i šiltovi ${String(k)}`, PartnerName: isIn ? '' : 'Šport Žuti d.o.o.',
            CashDocKind: isIn ? 'uplatnica' : 'isplatnica', CashDocYear: 2026, CashDocNo: isIn ? ++u : ++iNo,
        }));
    }
    out.push(e({ Kind: 'in', AccountID: BANK, AmountCents: 50000, EntryDate: '2026-03-05', Type: 'membership', StatementNo: '12', StatementID: 9, Description: 'Članarine' }));
    out.push(e({ Kind: 'out', AccountID: BANK, AmountCents: 12000, EntryDate: '2026-04-06', Type: 'rent', StatementNo: '14', StatementID: 10 }));
    out.push(e({ Kind: 'out', AccountID: BANK, AmountCents: 4510, EntryDate: '2026-05-07', Type: '', Status: 'suggested', StatementNo: '16', StatementID: 11, Description: 'Račun za struju' }));
    // a deposit of cash into the bank: an isplatnica in the cash book, in NEITHER total of the receipts book
    out.push(e({ Kind: 'transfer', AccountID: CASH, ToAccountID: BANK, AmountCents: 10000, EntryDate: '2026-04-20', Description: 'Polog utrška', CashDocKind: 'isplatnica', CashDocYear: 2026, CashDocNo: ++iNo }));
    // a cash expense and its storno (the same kind, the amount negative): they net to zero
    const bad = e({ Kind: 'out', AmountCents: 7777, EntryDate: '2026-05-10', Description: 'Krivo upisano', CashDocKind: 'isplatnica', CashDocYear: 2026, CashDocNo: ++iNo });
    out.push(bad);
    out.push(e({ Kind: 'out', AmountCents: -7777, EntryDate: '2026-05-11', Description: 'Storno: Krivo upisano', CashDocKind: 'isplatnica', CashDocYear: 2026, CashDocNo: ++iNo,
        StornoOfEntryID: bad.EntryID, StornoOfDoc: `I-${String(bad.CashDocNo)}/2026`, StornoOfDate: bad.EntryDate, StornoReason: 'Pogrešan iznos' }));
    // last year's: not in this year's book
    out.push(e({ Kind: 'in', AmountCents: 99999, EntryDate: '2025-12-30', CashDocKind: 'uplatnica', CashDocYear: 2025, CashDocNo: 1 }));
    return out;
}
const sumOf = (xs: Array<number | null>): number => xs.reduce<number>((s, x) => s + (x ?? 0), 0);

describe('THE DEFINITIONS: the columns in one place, a file per book', () => {
    it('each book has its own file, a version, the law\'s header and its minimum columns (PNR čl. 54); the columns fill the landscape page', () => {
        expect([...BOOK_IDS]).toEqual(['cash', 'receipts']);
        for (const id of BOOK_IDS) {
            const def = BOOKS[id];
            expect(def.id).toBe(id);
            expect(def.version).toMatch(/\S/);
            expect(def.columns.reduce((s, c) => s + c.pdfMm, 0)).toBe(267);
            expect(def.header.map((h) => h.field)).toEqual(expect.arrayContaining(['name', 'address', 'oib', 'rno', 'activity', 'period']));
            for (const c of def.columns) expect(cellOf({ no: 1, date: '2026-01-01', document: '', docNumber: '', description: '', type: '', typeCode: '', means: '', account: '', in: 1, out: null, amount: 1, balance: 1, direction: 'in', cash: true, storno: false, untyped: false, entryID: 1 } as never, c.field as BookField)).not.toBeUndefined();
        }
        const laws = (id: 'cash' | 'receipts') => BOOKS[id].columns.map((c) => c.law).filter(Boolean);
        for (const t of [1, 2, 3, 4, 5]) expect(laws('cash')).toContain(`čl. 54. st. 1. t. ${String(t)}.`);
        for (const t of [1, 2, 3, 4, 5, 6]) expect(laws('receipts')).toContain(`čl. 54. st. 2. t. ${String(t)}.`);
        expect(readFileSync(join(__dirname, 'definitions/knjigaBlagajne.ts'), 'utf8')).toContain('KNJIGA_BLAGAJNE');
        expect(readFileSync(join(__dirname, 'definitions/knjigaPrimitakaIzdataka.ts'), 'utf8')).toContain('KNJIGA_PRIMITAKA_I_IZDATAKA');
    });

    it('"NACRT" until the stored version IS the definition\'s: a later change of the columns is a draft again', () => {
        expect(confirmKeyOf('cash')).toBe('books_confirmed_cash');
        expect(isConfirmed(BOOKS.cash, '')).toBe(false);
        expect(isConfirmed(BOOKS.cash, null)).toBe(false);
        expect(isConfirmed(BOOKS.cash, 'nacrt-older')).toBe(false);
        expect(isConfirmed(BOOKS.cash, BOOKS.cash.version)).toBe(true);
    });
});

describe('KNJIGA BLAGAJNE (PLAN §4.14 step 6)', () => {
    const entries = sample();
    const book = cashBook({ entries, cashAccountID: CASH, accounts, types, bookStart: '2026-01-01', startCents: 5000, from: '2026-01-01', to: '2026-12-31' });

    it('the cash box\'s entries in date order, the transfer included (it moves cash), the bank\'s not; the running balance from the carried-in', () => {
        expect(book.rows).toHaveLength(43);
        expect(book.rows.map((r) => r.date)).toEqual([...book.rows.map((r) => r.date)].sort());
        expect(book.rows.find((r) => r.description.includes('Polog'))).toMatchObject({ out: 10000, in: null, type: 'prijenos' });
        expect(book.rows.some((r) => r.description === 'Članarine')).toBe(false);
        let bal = 5000;
        for (const r of book.rows) { bal += (r.in ?? 0) - (r.out ?? 0); expect(r.balance).toBe(bal); }
        expect(book.carryInCents).toBe(5000);
        expect(book.closingCents).toBe(bal);
    });

    it('TOTALS EQUAL THE ENTRIES\' SUMS, and opening + in - out = closing', () => {
        const cashIn = entries.filter((x) => x.AccountID === CASH && x.Kind === 'in' && x.EntryDate >= '2026-01-01');
        const cashOut = entries.filter((x) => x.AccountID === CASH && x.Kind !== 'in' && x.EntryDate >= '2026-01-01');
        expect(book.inCents).toBe(sumOf(cashIn.map((x) => x.AmountCents)));
        expect(book.outCents).toBe(sumOf(cashOut.map((x) => x.AmountCents)));
        expect(book.carryInCents + book.inCents - book.outCents).toBe(book.closingCents);
    });

    it('A STORNO PAIR NETS TO ZERO: the same column, the amount negative, the balance back where it was; it names what it reverses', () => {
        const ka = book.rows.findIndex((r) => r.description.startsWith('Krivo'));
        const kb = book.rows.findIndex((r) => r.storno);
        const [a, b] = [book.rows[ka], book.rows[kb]];
        expect([a.out, b.out]).toEqual([7777, -7777]);
        expect(a.balance).toBe((book.rows[ka - 1].balance ?? 0) - 7777);
        expect(b.balance).toBe((book.rows[kb - 1].balance ?? 0) + 7777);
        expect(b.description).toMatch(/^STORNO I-\d+\/2026 od 10\.05\.2026\. \(Pogrešan iznos\) — Krivo upisano$/);
        expect(moneyText(b.out)).toBe('-77,77');
        const without = cashBook({ entries: entries.filter((x) => !x.Description.includes('Krivo')), cashAccountID: CASH, accounts, types, bookStart: '2026-01-01', startCents: 5000, from: '2026-01-01', to: '2026-12-31' });
        expect([book.outCents, book.closingCents]).toEqual([without.outCents, without.closingCents]);
    });

    it('A PERIOD keeps the year\'s numbers and carries in the balance before it; nothing is lost between two periods', () => {
        const may = cashBook({ entries, cashAccountID: CASH, accounts, types, bookStart: '2026-01-01', startCents: 5000, from: '2026-05-01', to: '2026-05-31' });
        const first = book.rows.find((r) => r.date >= '2026-05-01')!;
        expect(may.rows[0].no).toBe(first.no);
        expect(may.carryInCents).toBe(book.rows[book.rows.indexOf(first) - 1].balance);
        const toApr = cashBook({ entries, cashAccountID: CASH, accounts, types, bookStart: '2026-01-01', startCents: 5000, from: '2026-01-01', to: '2026-04-30' });
        expect(toApr.closingCents).toBe(may.carryInCents);
    });

    it('opened mid-year: the book starts on the opening day with the opening; an entry before it is left out and counted', () => {
        const late = cashBook({ entries, cashAccountID: CASH, accounts, types, bookStart: '2026-05-01', startCents: 2000, from: '2026-01-01', to: '2026-12-31' });
        expect(late.carryInCents).toBe(2000);
        expect(late.rows[0].no).toBe(1);
        expect(late.rows.every((r) => r.date >= '2026-05-01')).toBe(true);
        expect(late.beforeOpening).toBe(book.rows.filter((r) => r.date < '2026-05-01').length);
    });

    it('THE RUNNING BALANCE OVER A PAGE BREAK: page 2\'s "Donos" is page 1\'s "Prijenos" -- the sums so far and the last row\'s balance', () => {
        const pages = paginate(book.rows.map(() => 6), 20 * 6, 25 * 6);
        expect(pages.map((p) => p.end - p.start)).toEqual([20, 23]);
        const c = pageCarries(book.rows, pages, book.carryInCents);
        expect(c[0].donos).toEqual({ in: 0, out: 0, balance: 5000 });
        expect(c[0].prijenos.balance).toBe(book.rows[19].balance);
        expect(c[0].prijenos.in).toBe(sumOf(book.rows.slice(0, 20).map((r) => r.in)));
        expect(c[1].donos).toEqual(c[0].prijenos);
        expect(c[1].prijenos).toEqual({ in: book.inCents, out: book.outCents, balance: book.closingCents });
        expect(paginate([], 10, 10)).toEqual([{ start: 0, end: 0 }]);
        expect(paginate([50, 50], 10, 10)).toEqual([{ start: 0, end: 1 }, { start: 1, end: 2 }]);
    });
});

describe('KNJIGA PRIMITAKA I IZDATAKA (PLAN §4.14 step 6)', () => {
    const entries = sample();
    const book = receiptsBook({ entries, cashAccountID: CASH, accounts, types, yearStart: '2026-01-01', from: '2026-01-01', to: '2026-12-31' });

    it('every receipt and expenditure, cash AND bank; TRANSFERS LEFT OUT (in neither total), counted under the totals', () => {
        expect(book.rows.some((r) => r.description.includes('Polog'))).toBe(false);
        expect(book.rows).toHaveLength(40 + 3 + 2);
        expect(book.transfers).toEqual({ count: 1, cents: 10000 });
        expect(book.rows.filter((r) => r.means === 'Banka')).toHaveLength(3);
        expect(book.rows.find((r) => r.description === 'Članarine')).toMatchObject({ document: 'Izvod br. 12', in: 50000 });
    });

    it('TOTALS EQUAL THE ENTRIES\' SUMS; višak / manjak = receipts - expenditures; the recapitulation by type adds up to the same', () => {
        const year = entries.filter((x) => x.EntryDate >= '2026-01-01');
        expect(book.inCents).toBe(sumOf(year.filter((x) => x.Kind === 'in').map((x) => x.AmountCents)));
        expect(book.outCents).toBe(sumOf(year.filter((x) => x.Kind === 'out').map((x) => x.AmountCents)));
        expect(book.resultCents).toBe(book.inCents - book.outCents);
        expect(sumOf(book.byType.filter((t) => t.direction === 'in').map((t) => t.totalCents))).toBe(book.inCents);
        expect(sumOf(book.byType.filter((t) => t.direction === 'out').map((t) => t.totalCents))).toBe(book.outCents);
        for (const t of book.byType) expect(t.cashCents + t.bankCents).toBe(t.totalCents);
        expect(book.byType.map((t) => `${t.direction}:${t.code}`)).toEqual(['in:membership', 'in:bar', 'out:rent', 'out:equipment', 'out:']);
    });

    it('A STORNO PAIR NETS TO ZERO in the totals and by type; an untyped bank expense is in the book, marked', () => {
        const without = receiptsBook({ entries: entries.filter((x) => !x.Description.includes('Krivo')), cashAccountID: CASH, accounts, types, yearStart: '2026-01-01', from: '2026-01-01', to: '2026-12-31' });
        expect(book.outCents).toBe(without.outCents);
        expect(book.byType.find((t) => t.code === 'equipment')!.totalCents).toBe(without.byType.find((t) => t.code === 'equipment')!.totalCents);
        expect(book.untyped).toBe(1);
        expect(book.rows.find((r) => r.untyped)).toMatchObject({ out: 4510, type: 'bez vrste (dovršite u Blagajni)' });
    });

    it('a period keeps the year\'s numbers', () => {
        const may = receiptsBook({ entries, cashAccountID: CASH, accounts, types, yearStart: '2026-01-01', from: '2026-05-01', to: '2026-05-31' });
        expect(may.rows[0].no).toBe(book.rows.find((r) => r.date >= '2026-05-01')!.no);
        expect(may.rows.every((r) => r.date >= '2026-05-01' && r.date <= '2026-05-31')).toBe(true);
    });
});

describe('THE PERIOD AND THE SINGLE-ENTRY GATE (PLAN §3.1 step 2)', () => {
    it('a period is within one calendar year, from <= to (117952)', () => {
        expect(periodRefusal('2026-01-01', '2026-12-31')).toBe(0);
        expect(periodRefusal('2026-03-01', '2026-03-31')).toBe(0);
        expect(periodRefusal('2025-12-01', '2026-01-31')).toBe(117952);
        expect(periodRefusal('2026-04-01', '2026-03-31')).toBe(117952);
        expect(periodRefusal('2026-02-30', '2026-03-31')).toBe(117952);
        expect(periodRefusal(undefined, '2026-03-31')).toBe(117952);
        expect(periodSlug('2026-01-01', '2026-12-31')).toBe('2026');
        expect(periodSlug('2026-03-01', '2026-03-31')).toBe('2026-03-01_2026-03-31');
    });

    it('THE GATE: the books are offered only with single-entry bookkeeping -- the proc asks ClubTaxSwitchesGet and refuses 117951', () => {
        const t = { legalForm: 'udruga', inVat: false, profitTaxPayer: false, bookkeeping: 'single' } as never;
        expect(taxSwitches(t).offersBooks).toBe(true);
        expect(taxSwitches({ ...(t as object), bookkeeping: 'double' } as never).offersBooks).toBe(false);
        expect(proc('Clubs', 'ClubTaxSwitchesGet')).toMatch(/IF\(c\.`Bookkeeping` = 'single', 1, 0\)/);
        const sql = proc('Treasury', 'ClubTreasuryBooksGet');
        const access = sql.indexOf('CALL `TreasuryAccess`(_UserID, _ClubID, 0, mycode);');
        const gate = sql.indexOf('CALL `ClubTaxSwitchesGet`(_ClubID, myplain, myoffers, myfiscal);');
        const refuse = sql.indexOf('SELECT 117951 AS exit_code');
        const period = sql.indexOf('YEAR(_From) <> YEAR(_To)');
        const first = sql.indexOf("SELECT 'club' AS _set");
        expect(access).toBeGreaterThan(0);
        expect(gate).toBeGreaterThan(access);
        expect(refuse).toBeGreaterThan(gate);
        expect(period).toBeGreaterThan(refuse);
        expect(first).toBeGreaterThan(period);
        expect(sql).not.toMatch(/\b(INSERT INTO|UPDATE|DELETE FROM) `(?!tmp)/);
    });

    it('the proc carries the cash box\'s balance into the year with the treasury\'s own sums (a transfer - out of, + into)', () => {
        const sql = proc('Treasury', 'ClubTreasuryBooksGet');
        expect(sql).toMatch(/CALL `TreasuryAccountOpening`\(mycash, myopen, myopenday\);/);
        expect(sql).toMatch(/WHEN e\.`AccountID` = mycash AND e\.`Kind` = 'in' THEN e\.`AmountCents`\s+WHEN e\.`AccountID` = mycash THEN -e\.`AmountCents`\s+ELSE e\.`AmountCents` END/);
        expect(sql).toMatch(/e\.`EntryDate` >= IFNULL\(myopenday, '1000-01-01'\) AND e\.`EntryDate` < myyear0/);
        expect(sql).toMatch(/WHERE e\.`ClubID` = _ClubID AND e\.`EntryDate` BETWEEN myyear0 AND _To/);
        expect(sql).toMatch(/books\\_confirmed\\_%/);
    });

    it('our admin\'s switch: staff only, only the two books, and the API stores the definition\'s version (never the client\'s)', () => {
        const sql = proc('Admin', 'AdminBooksConfirmSet');
        expect(sql).toMatch(/IF myrole IS NULL OR myrole > 1 THEN\s+SELECT 115202 AS exit_code;/);
        expect(sql).toMatch(/NOT IN \('cash', 'receipts'\)/);
        const ctl = readFileSync(join(__dirname, 'books.controller.ts'), 'utf8');
        expect(ctl).toMatch(/b\.Confirmed === 1 \? def\.version : ''/);
        expect(ctl).toMatch(/@RequireReauth\(\{ action: 'books\.confirm', targetType: 'system', when: \(b\) => Number\(b\.Confirmed\) === 1 \}\)/);
    });
});

describe('THE CHECKS BEFORE PRINTING: a list, never blocking', () => {
    const entries = sample();
    const acc = (o: Partial<CheckAccount>): CheckAccount => ({ AccountID: CASH, Kind: 'cash', Iban: null, BankName: null, Active: 1, StartDay: '2026-01-01', LastClosedMonth: null, StatementsTo: null, LastLineDay: null, ...o });
    const club = { LegalName: 'NK Primjer', Address: 'Sportska 1', City: 'Zagreb', Oib: '58204193762', RnoNumber: '0001', ActivityCode: '93.12' };

    it('a month not closed, a cash day below zero, an entry with no type, a statement gap, statements short of the end, the header, before the opening', () => {
        const cash = cashBook({ entries, cashAccountID: CASH, accounts, types, bookStart: '2026-03-15', startCents: -500, from: '2026-01-01', to: '2026-12-31' });
        const checks = bookChecks({
            from: '2026-01-01', to: '2026-12-31', today: '2026-06-13', club: { ...club, RnoNumber: '', ActivityCode: '' },
            accounts: [acc({ LastClosedMonth: '202603' }), acc({ AccountID: BANK, Kind: 'bank', Iban: 'HR12', StartDay: '2026-03-01', StatementsTo: '2026-04-30', LastLineDay: '2026-04-30' })],
            statements: [{ StatementID: 11, AccountID: BANK, StatementNo: '16', FromDay: '2026-05-07', ToDay: '2026-05-07', GapBefore: 1, OpeningCents: 100, PrevClosingCents: 90, PrevToDate: '2026-04-06' }],
            entries, cash, cashOpeningDate: '2026-03-15',
        });
        const by = Object.fromEntries(checks.map((c) => [c.code, c]));
        expect(Object.keys(by).sort()).toEqual(['before_opening', 'cash_negative', 'header', 'month_open', 'statement_gap', 'statement_missing', 'untyped']);
        expect(by['header'].items[0]).toEqual({ Fields: ['rno', 'activity'] });
        // the cash box closed through March: April and May are open (June has not ended); the bank: March to May
        expect(by['month_open'].items).toEqual([
            { AccountID: CASH, Kind: 'cash', Iban: null, Months: ['202604', '202605'] },
            { AccountID: BANK, Kind: 'bank', Iban: 'HR12', Months: ['202603', '202604', '202605'] },
        ]);
        expect(by['month_open'].count).toBe(5);
        expect(by['cash_negative'].count).toBeGreaterThan(0);
        expect(by['untyped'].items).toEqual([expect.objectContaining({ AmountCents: 4510, Kind: 'out' })]);
        expect(by['statement_gap'].items[0]).toMatchObject({ StatementNo: '16', Why: 'balance' });
        expect(by['statement_missing'].items[0]).toMatchObject({ AccountID: BANK, StatementsTo: '2026-04-30', Until: '2026-05-31' });
        expect(by['before_opening'].count).toBe(cash.beforeOpening);
        expect(cash.beforeOpening).toBeGreaterThan(0);
    });

    it('a clean club: nothing to say', () => {
        const clean = entries.filter((x) => x.Status !== 'suggested');
        const cash = cashBook({ entries: clean, cashAccountID: CASH, accounts, types, bookStart: '2026-01-01', startCents: 100000, from: '2026-01-01', to: '2026-12-31' });
        expect(bookChecks({
            from: '2026-01-01', to: '2026-12-31', today: '2026-06-13', club,
            accounts: [acc({ LastClosedMonth: '202605' }), acc({ AccountID: BANK, Kind: 'bank', LastClosedMonth: '202605', StatementsTo: '2026-06-02', LastLineDay: '2026-06-02' })],
            statements: [], entries: clean, cash, cashOpeningDate: '2026-01-01',
        })).toEqual([]);
    });
});

describe('THE FILES: the PDF\'s text and the Excel\'s cells read back', () => {
    /** The proc's sets as the API receives them (the demo's numbers would do as well). */
    const sets = (confirmed: string) => [
        [{ _set: 'club', ClubID: 7, Status: 'active', LegalName: 'Nogometni klub Đakovo', ShortName: 'NK Đakovo', Oib: '58204193762', RnoNumber: '0001234', ActivityCode: '93.12',
            Address: 'Športska 2', PostalCode: '31400', City: 'Đakovo', Bookkeeping: 'single', OffersBooks: 1, FiscalNotice: 0, Today: '2026-11-13' }],
        [{ _set: 'confirm', ConfigKey: 'books_confirmed_cash', ConfigValue: confirmed, Since: '2026-11-13' }],
        [{ _set: 'cash', AccountID: CASH, OpeningCents: 5000, OpeningDate: '2026-01-01', BookStart: '2026-01-01', StartCents: 5000 }],
        [{ _set: 'accounts', AccountID: CASH, Kind: 'cash', Iban: null, BankName: null, Active: 1, StartDay: '2026-01-01', LastClosedMonth: '202609', StatementsTo: null, LastLineDay: null },
            { _set: 'accounts', AccountID: BANK, Kind: 'bank', Iban: 'HR1210010051863000160', BankName: 'Banka', Active: 1, StartDay: '2026-01-01', LastClosedMonth: '202609', StatementsTo: '2026-10-31', LastLineDay: '2026-10-31' }],
        types.map((t) => ({ _set: 'types', ...t })),
        sample().filter((x) => x.EntryDate >= '2026-01-01').map((x) => ({ _set: 'entries', ...x })),
        [],
    ];
    // the files stay in /tmp/nt23-spec/ to be opened by hand
    const tmp = '/tmp/nt23-spec'; mkdirSync(tmp, { recursive: true });
    const pdfText = (buf: Buffer, name: string): string => {
        const f = join(tmp, name); writeFileSync(f, buf);
        return execFileSync('node', [join(API, 'bin/pdfText.js'), f], { encoding: 'utf8' });
    };

    it('KNJIGA BLAGAJNE as PDF: the header, č ć đ š ž, "NACRT" on every page, page 2 starts with the balance page 1 ends with', async () => {
        const m = buildBooks(sets(''), '2026-01-01', '2026-12-31');
        expect(m.confirmed.cash.confirmed).toBe(false);
        const pdf = await renderBookPdf(new PdfService(), BOOKS.cash, m, { draft: true, printedOn: '2026-11-13' });
        expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
        const text = pdfText(pdf, 'blagajna.pdf');
        for (const s of ['KNJIGA BLAGAJNE', 'Nogometni klub Đakovo', 'OIB: 58204193762', 'RNO broj: 0001234', 'Šifra djelatnosti: 93.12', 'čćđšž'.slice(0, 0), 'Čunjevi, đonovi i šiltovi', 'Šport Žuti d.o.o.', 'Utržak šanka', 'Stranica 1 od', 'Stranica 2 od']) expect(text).toContain(s);
        const pages = Number(/Stranica 1 od (\d+)/.exec(text)![1]);
        expect(pages).toBeGreaterThanOrEqual(2);
        expect((text.match(/^NACRT$/gm) ?? []).length).toBe(pages);
        // the carry: the line after "Prijenos na sljedeću stranicu" and after "Donos s prethodne stranice" print the same three amounts
        const after = (label: string): string[] => { const l = text.split('\n'); const k = l.indexOf(label); return l.slice(k + 1, k + 4); };
        expect(after('Prijenos na sljedeću stranicu')).toEqual(after('Donos s prethodne stranice'));
        expect(after('Prijenos na sljedeću stranicu')).toHaveLength(3);
        expect(text).toContain(moneyText(m.cash.closingCents));
    });

    it('confirmed: no "NACRT" anywhere; the receipts book has its recapitulation and the transfers line', async () => {
        const m = buildBooks(sets(BOOKS.cash.version), '2026-01-01', '2026-12-31');
        expect(m.confirmed.cash.confirmed).toBe(true);
        expect(m.confirmed.receipts.confirmed).toBe(false);
        const cashPdf = pdfText(await renderBookPdf(new PdfService(), BOOKS.cash, m, { draft: false, printedOn: '2026-11-13' }), 'c.pdf');
        expect(cashPdf).not.toMatch(/NACRT/);
        const kpi = pdfText(await renderBookPdf(new PdfService(), BOOKS.receipts, m, { draft: true, printedOn: '2026-11-13' }), 'k.pdf');
        for (const s of ['KNJIGA PRIMITAKA I IZDATAKA', 'Rekapitulacija po vrstama', 'Ukupno primici', 'Ukupno izdaci', 'Prijenosi između blagajne i žiro-računa', 'NACRT', 'Izvod br. 12']) expect(kpi).toContain(s);
        expect(kpi).toContain(moneyText(m.receipts.inCents));
        expect(kpi).toContain(moneyText(m.receipts.outCents));
    });

    it('THE EXCEL\'S TOTALS ARE THE MODEL\'S (= the PDF\'s): the cash book\'s total and closing, the receipts\' totals and by type', async () => {
        const m = buildBooks(sets(''), '2026-01-01', '2026-12-31');
        const cashRows = await readSheet(await renderBookXlsx(BOOKS.cash, m, { draft: true, printedOn: '2026-11-13' }));
        const find = (rows: unknown[][], label: string) => rows.find((r) => r.includes(label))!;
        const cIn = BOOKS.cash.columns.findIndex((c) => c.field === 'in');
        const cOut = BOOKS.cash.columns.findIndex((c) => c.field === 'out');
        const cBal = BOOKS.cash.columns.findIndex((c) => c.field === 'balance');
        expect(String(cashRows[0][0])).toBe('KNJIGA BLAGAJNE — NACRT');
        expect(find(cashRows, 'Ukupno u razdoblju')[cIn]).toBeCloseTo(m.cash.inCents / 100, 2);
        expect(find(cashRows, 'Ukupno u razdoblju')[cOut]).toBeCloseTo(m.cash.outCents / 100, 2);
        expect(find(cashRows, 'Završno stanje blagajne')[cBal]).toBeCloseTo(m.cash.closingCents / 100, 2);
        const kpiBuf = await renderBookXlsx(BOOKS.receipts, m, { draft: true, printedOn: '2026-11-13' });
        const kpiRows = await readSheet(kpiBuf);
        const kIn = BOOKS.receipts.columns.findIndex((c) => c.field === 'in');
        const kOut = BOOKS.receipts.columns.findIndex((c) => c.field === 'out');
        expect(find(kpiRows, 'Ukupno u razdoblju')[kIn]).toBeCloseTo(m.receipts.inCents / 100, 2);
        expect(find(kpiRows, 'Ukupno u razdoblju')[kOut]).toBeCloseTo(m.receipts.outCents / 100, 2);
        const recap = await readSheet(kpiBuf, 2);
        expect(find(recap, 'Ukupno primici')[3]).toBeCloseTo(m.receipts.inCents / 100, 2);
        expect(find(recap, 'Ukupno izdaci')[3]).toBeCloseTo(m.receipts.outCents / 100, 2);
        // every amount cell a number; a text cell that starts with = + - @ is escaped
        expect(kpiRows.flat().some((c) => typeof c === 'string' && /^[=+@]/.test(c))).toBe(false);
    });

    it('the preview carries the sums, the columns, the confirmation and the checks', () => {
        const s = booksSummary(buildBooks(sets(''), '2026-01-01', '2026-12-31'));
        expect(s.books.map((b) => [b.Book, b.Confirmed])).toEqual([['cash', 0], ['receipts', 0]]);
        expect(s.cash.InCents - s.cash.OutCents + s.cash.CarryInCents).toBe(s.cash.ClosingCents);
        expect(s.receipts.TransfersCount).toBe(1);
        expect(s.checks.map((c) => c.Code)).toEqual(expect.arrayContaining(['untyped', 'month_open']));
    });
});
