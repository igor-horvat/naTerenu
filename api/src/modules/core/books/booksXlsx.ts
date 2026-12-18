import writeXlsxFile from 'write-excel-file/node';

import { safeCell } from '../members/memberRules';
import { type BooksModel } from './booksModel';
import { headerValue, periodText } from './booksPdf';
import { AMOUNT_FIELDS, type BookRow, type Carry, bookDay, carryCell, cellOf, moneyText } from './booksRules';
import { BOOK_WORDS, fill } from './booksWords';
import { type BookDefinition } from './definitions';

/**
 * A BOOK AS EXCEL (task 23; PLAN §4.14 step 6): the same model as the PDF (booksModel.ts), so THE EXCEL'S TOTALS ARE THE PDF'S.
 * Sheet 1 = the book: the header the law asks, the draft line, the definition's columns, the balance carried in (the cash book),
 * every row, the totals and the closing balance / the result, the notes. The receipts book has a second sheet, the
 * recapitulation by type. Amounts are NUMBERS in euros (#,##0.00, a storno negative); every text cell is escaped (= + - @).
 * There are no page breaks in a sheet, so no "Donos" / "Prijenos" lines: the PDF is the printed book.
 */
type Cell = Record<string, unknown> | null;
const text = (v: string, bold = false): Cell => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });
const money = (cents: number | null, bold = false): Cell => (cents === null ? null : { value: cents / 100, type: Number, format: '#,##0.00', ...(bold ? { fontWeight: 'bold' } : {}) });

/** The label goes in the description column (or the first one); the carried values in their columns. */
function carryLine(def: BookDefinition, label: string, c: Carry, balanceOnly = false): Cell[] {
    const at = Math.max(0, def.columns.findIndex((x) => x.field === 'description'));
    return def.columns.map((col, k) => {
        if (k === at) return text(label, true);
        const v = col.carry && (!balanceOnly || col.carry === 'last') ? carryCell(col, c) : null;
        return v === null ? null : money(v, true);
    });
}

function rowCells(def: BookDefinition, r: BookRow, lang: BooksModel['lang']): Cell[] {
    return def.columns.map((col) => {
        const v = cellOf(r, col.field, lang);
        if (AMOUNT_FIELDS.has(col.field)) return v === null ? null : money(Number(v));
        if (col.field === 'no') return { value: Number(v), type: Number };
        return text(v === null ? '' : String(v).replace(/\n/g, ' · '));
    });
}

export async function renderBookXlsx(def: BookDefinition, m: BooksModel, o: { draft: boolean; printedOn: string }): Promise<Buffer> {
    const w = BOOK_WORDS[m.lang];
    const en = m.lang === 'en';
    const title = en ? def.titleEn : def.titleHr;
    const rows = def.id === 'cash' ? m.cash.rows : m.receipts.rows;
    const total: Carry = { in: rows.reduce((s, r) => s + (r.in ?? 0), 0), out: rows.reduce((s, r) => s + (r.out ?? 0), 0), balance: null };
    const data: Cell[][] = [
        [text(`${title}${o.draft ? ` — ${w.draft}` : ''}`, true)],
        ...def.header.map((h) => [text(`${en ? h.en : h.hr}: ${h.field === 'period' ? periodText(m) : headerValue(m, h.field)}`)]),
        [text(`${w.basis}: ${en ? def.basisEn : def.basisHr}`)],
        ...(o.draft ? [[text(w.draftLine, true)]] : []),
        [text(`${w.made}, ${w.printed} ${bookDay(o.printedOn, m.lang)}`)],
        [],
        def.columns.map((c) => text(en ? c.en : c.hr, true)),
    ];
    const sticky = data.length;
    if (def.id === 'cash') data.push(carryLine(def, w.carryIn, { in: 0, out: 0, balance: m.cash.carryInCents }, true));
    for (const r of rows) data.push(rowCells(def, r, m.lang));
    if (rows.length === 0) data.push([text(w.none)]);
    data.push(carryLine(def, w.total, total));
    if (def.id === 'cash') {
        data.push(carryLine(def, w.closing, { in: 0, out: 0, balance: m.cash.closingCents }, true));
    } else {
        const r = m.receipts.resultCents;
        const at = Math.max(0, def.columns.findIndex((x) => x.field === 'description'));
        const inAt = def.columns.findIndex((x) => x.field === 'in');
        data.push(def.columns.map((_, k) => (k === at ? text(r >= 0 ? w.surplus : w.deficit, true) : k === inAt ? money(Math.abs(r), true) : null)));
        if (m.receipts.transfers.count !== 0 || m.receipts.transfers.cents !== 0) {
            data.push([text(fill(w.transfers, { n: m.receipts.transfers.count, amount: moneyText(m.receipts.transfers.cents, m.lang) }))]);
        }
    }
    data.push([]);
    for (const note of en ? def.notesEn : def.notesHr) data.push([text(note)]);

    const sheets: Array<Record<string, unknown>> = [{
        data, sheet: (en ? def.fileEn : def.fileHr).replace(/-/g, ' ').slice(0, 31), columns: def.columns.map((c) => ({ width: c.xlsx })), stickyRowsCount: sticky,
    }];
    if (def.id === 'receipts') {
        const R = m.receipts;
        const recap: Cell[][] = [
            [text(`${title} · ${w.recap}${o.draft ? ` — ${w.draft}` : ''}`, true)],
            [text(`${m.header.LegalName} · OIB ${m.header.Oib} · ${w.period}: ${periodText(m)}`)],
            [],
            [text(w.typeCol, true), text(w.cashCol, true), text(w.bankCol, true), text(w.totalCol, true)],
        ];
        for (const dir of ['in', 'out'] as const) {
            const list = R.byType.filter((t) => t.direction === dir);
            recap.push([text(dir === 'in' ? w.inH : w.outH, true)]);
            for (const t of list) recap.push([text(t.name), money(t.cashCents), money(t.bankCents), money(t.totalCents)]);
            const sum = (k: 'cashCents' | 'bankCents' | 'totalCents'): number => list.reduce((s, t) => s + t[k], 0);
            recap.push([text(dir === 'in' ? w.sumIn : w.sumOut, true), money(sum('cashCents'), true), money(sum('bankCents'), true), money(sum('totalCents'), true)]);
        }
        recap.push([text(R.resultCents >= 0 ? w.surplus : w.deficit, true), null, null, money(Math.abs(R.resultCents), true)]);
        sheets.push({ data: recap, sheet: w.recap.slice(0, 31), columns: [{ width: 40 }, { width: 16 }, { width: 16 }, { width: 16 }] });
    }
    return writeXlsxFile(sheets as never).toBuffer();
}
