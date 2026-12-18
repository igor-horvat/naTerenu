import { type PdfDoc, PdfService } from '../../../common/pdf/pdf.service';
import { type BooksModel } from './booksModel';
import { AMOUNT_FIELDS, type BookRow, type Carry, bookDay, carryCell, cellOf, moneyText, paginate, pageCarries } from './booksRules';
import { BOOK_WORDS as WORDS, fill } from './booksWords';
import { type BookColumn, type BookDefinition, type BookHeaderField, type BookLang } from './definitions';

/**
 * A BOOK AS PDF (task 23; PLAN §4.14 step 6, §5.9): pdfkit with the embedded Noto Sans (č ć đ š ž), A4 LANDSCAPE, drawn when asked,
 * never stored. Page 1 carries the header the law asks (PNR čl. 54 st. 6: naziv, adresa, OIB, RNO broj, šifra djelatnosti) and the
 * period; every later page a running header. THE COLUMNS ARE THE DEFINITION'S (definitions/): their headings, widths and order.
 * The cash book starts with the balance carried in; EVERY PAGE BUT THE LAST ENDS WITH "PRIJENOS" (the columns' sums so far and the
 * balance) AND THE NEXT STARTS WITH "DONOS" -- the same numbers (booksRules.ts pageCarries). The totals, the closing balance /
 * višak or manjak primitaka, the receipts book's recapitulation by type, the notes and two signature lines close the book.
 * "NACRT" is on every page until our admin has recorded the accountant's confirmation of THIS version of the columns.
 */
const LEFT = 15;
const WIDTH = 267;
const BOTTOM = 196;
const SIZE = 7.5;
const PAD = 1;
const GREY = '#555555';
const LINE = '#BBBBBB';
const RED = '#B91C1C';


/** "01.01.2026. – 31.12.2026." */
export const periodText = (m: BooksModel): string => `${bookDay(m.from, m.lang)} – ${bookDay(m.to, m.lang)}`;

export function headerValue(m: BooksModel, f: BookHeaderField): string {
    const w = WORDS[m.lang];
    const h = m.header;
    switch (f) {
        case 'name': return h.LegalName || h.ShortName;
        case 'address': return [h.Address, [h.PostalCode, h.City].filter(Boolean).join(' ')].filter(Boolean).join(', ') || w.missing;
        case 'oib': return h.Oib || w.missing;
        case 'rno': return h.RnoNumber || w.missing;
        case 'activity': return h.ActivityCode || w.missing;
        case 'period': return periodText(m);
        case 'account': return m.cashOpening.day || m.cashOpening.cents
            ? fill(w.opening, { amount: moneyText(m.cashOpening.cents, m.lang), day: bookDay(m.cashOpening.day, m.lang) || '—' }) : w.noOpening;
        default: return '';
    }
}

/** A cell's text: amounts as "1.234,56" (a storno with a minus), the rest as the model gives it. */
function cellString(r: BookRow, col: BookColumn, lang: BookLang): string {
    const v = cellOf(r, col.field, lang);
    if (AMOUNT_FIELDS.has(col.field)) return v === null ? '' : moneyText(Number(v), lang);
    return v === null ? '' : String(v);
}

interface Drawn { pdf: PdfDoc; def: BookDefinition; m: BooksModel; draft: boolean; title: string }

/** The light "NACRT" across the page (drawn first: behind the table) and nothing when confirmed. */
function watermark(d: Drawn): void {
    if (!d.draft) return;
    d.pdf.text(WORDS[d.m.lang].draft, LEFT, 70, { size: 120, bold: true, color: '#F0F0F0', width: WIDTH, align: 'center' });
}

/** Page 1: the title, the period, the law's header, the basis, the draft line. Returns the y where the table starts. */
function firstHeader(d: Drawn): number {
    const { pdf, def, m } = d;
    const w = WORDS[m.lang];
    pdf.text(d.title, LEFT, 10, { size: 15, bold: true, width: 160 });
    pdf.text(`${w.period}: ${periodText(m)}`, LEFT + 160, 11, { size: 10.5, bold: true, width: WIDTH - 160, align: 'right' });
    let y = 18.5;
    const lines = def.header.filter((hl) => hl.field !== 'period');
    const half = Math.ceil(lines.length / 2);
    let yl = y; let yr = y;
    lines.forEach((hl, k) => {
        const text = `${m.lang === 'en' ? hl.en : hl.hr}: ${headerValue(m, hl.field)}`;
        if (k < half) yl += pdf.text(text, LEFT, yl, { size: 9, width: 150 }) + 0.6;
        else yr += pdf.text(text, LEFT + 155, yr, { size: 9, width: WIDTH - 155 }) + 0.6;
    });
    y = Math.max(yl, yr) + 0.5;
    y += pdf.text(`${w.basis}: ${m.lang === 'en' ? def.basisEn : def.basisHr}`, LEFT, y, { size: 7, color: GREY, width: WIDTH }) + 0.8;
    if (d.draft) y += pdf.text(w.draftLine, LEFT, y, { size: 7.5, bold: true, color: RED, width: WIDTH }) + 0.8;
    return y + 1.5;
}

const runningLine = (d: Drawn): string => `${d.title} · ${d.m.header.LegalName || d.m.header.ShortName} · OIB ${d.m.header.Oib} · ${WORDS[d.m.lang].period}: ${periodText(d.m)}`;

/** Every later page: one running line (the book, the club, OIB, the period) and the draft line. Returns the y below it. */
function runningHeader(d: Drawn): number {
    const { pdf, m } = d;
    let y = 10;
    y += pdf.text(runningLine(d), LEFT, y, { size: 8.5, bold: true, width: WIDTH }) + 0.8;
    if (d.draft) y += pdf.text(WORDS[m.lang].draftLine, LEFT, y, { size: 7, bold: true, color: RED, width: WIDTH }) + 0.5;
    return y + 1.5;
}

/** Where runningHeader() ends, measured without drawing (the room of a later page). */
function runningHeaderEnd(d: Drawn): number {
    const { pdf, m } = d;
    return 10 + pdf.textHeight(runningLine(d), WIDTH, { size: 8.5, bold: true }) + 0.8
        + (d.draft ? pdf.textHeight(WORDS[m.lang].draftLine, WIDTH, { size: 7, bold: true }) + 0.5 : 0) + 1.5;
}

function headRowHeight(d: Drawn): number {
    return Math.max(6, ...d.def.columns.map((c) => d.pdf.textHeight(d.m.lang === 'en' ? c.en : c.hr, c.pdfMm - 2 * PAD, { size: 7, bold: true }) + 2 * PAD));
}

function tableHead(d: Drawn, y: number, h: number): number {
    const { pdf, def, m } = d;
    pdf.rect(LEFT, y, WIDTH, h, { fill: '#EDEDED', stroke: LINE, width: 0.3 });
    let x = LEFT;
    for (const c of def.columns) {
        pdf.text(m.lang === 'en' ? c.en : c.hr, x + PAD, y + PAD, { size: 7, bold: true, width: c.pdfMm - 2 * PAD, align: c.align ?? 'left' });
        x += c.pdfMm;
    }
    return y + h;
}

function rowHeight(d: Drawn, r: BookRow): number {
    return Math.max(5.2, ...d.def.columns.map((c) => d.pdf.textHeight(cellString(r, c, d.m.lang) || ' ', c.pdfMm - 2 * PAD, { size: SIZE, bold: c.field === 'balance' }) + 2 * PAD));
}

function drawRow(d: Drawn, r: BookRow, y: number, h: number): number {
    const { pdf, def, m } = d;
    let x = LEFT;
    for (const c of def.columns) {
        const t = cellString(r, c, m.lang);
        const neg = AMOUNT_FIELDS.has(c.field) && t.startsWith('-');
        pdf.text(t, x + PAD, y + PAD, { size: SIZE, width: c.pdfMm - 2 * PAD, align: c.align ?? 'left', bold: c.field === 'balance', color: neg || (r.untyped && c.field === 'type') ? RED : '#000000' });
        x += c.pdfMm;
    }
    pdf.line(LEFT, y + h, LEFT + WIDTH, y + h, { width: 0.2, color: LINE });
    return y + h;
}

const CARRY_H = 6;
/** A carry / total line: the label over the text columns, the carried values in their columns. */
function carryRow(d: Drawn, y: number, label: string, c: Carry, opts: { fill?: string; balanceOnly?: boolean } = {}): number {
    const { pdf, def, m } = d;
    pdf.rect(LEFT, y, WIDTH, CARRY_H, { fill: opts.fill ?? '#F6F6F6', stroke: LINE, width: 0.3 });
    const firstCarry = def.columns.findIndex((x) => x.carry);
    const labelW = def.columns.slice(0, firstCarry < 0 ? def.columns.length : firstCarry).reduce((s, x) => s + x.pdfMm, 0);
    pdf.text(label, LEFT + PAD, y + 1.4, { size: SIZE, bold: true, width: labelW - 2 * PAD, ellipsis: true });
    let x = LEFT;
    for (const col of def.columns) {
        const v = carryCell(col, c);
        if (v !== null && col.carry && (!opts.balanceOnly || col.carry === 'last')) pdf.text(moneyText(v, m.lang), x + PAD, y + 1.4, { size: SIZE, bold: true, width: col.pdfMm - 2 * PAD, align: 'right', color: v < 0 ? RED : '#000000' });
        x += col.pdfMm;
    }
    return y + CARRY_H;
}

/** The receipts book's recapitulation by type: one small table (receipts, then expenditures), on a new page when it must. */
function recap(d: Drawn, y0: number): number {
    const { pdf, m } = d;
    const w = WORDS[m.lang];
    const R = m.receipts;
    const cols = [{ w: 95, t: w.typeCol }, { w: 32, t: w.cashCol }, { w: 32, t: w.bankCol }, { w: 32, t: w.totalCol }];
    const need = 14 + (R.byType.length + 4) * 5.2;
    let y = y0;
    if (y + need > BOTTOM) { d.pdf.page({ landscape: true }); watermark(d); y = runningHeader(d); }
    y += pdf.text(w.recap, LEFT, y, { size: 10, bold: true, width: 190 }) + 1;
    const row = (cells: string[], bold = false, shade = false): void => {
        if (shade) pdf.rect(LEFT, y, 191, 5.2, { fill: '#EDEDED', stroke: LINE, width: 0.3 });
        let x = LEFT;
        cells.forEach((t, k) => {
            pdf.text(t, x + PAD, y + 1.1, { size: SIZE, bold, width: cols[k].w - 2 * PAD, align: k === 0 ? 'left' : 'right', ellipsis: true });
            x += cols[k].w;
        });
        pdf.line(LEFT, y + 5.2, LEFT + 191, y + 5.2, { width: 0.2, color: LINE });
        y += 5.2;
    };
    row(cols.map((c) => c.t), true, true);
    for (const dir of ['in', 'out'] as const) {
        const list = R.byType.filter((t) => t.direction === dir);
        row([dir === 'in' ? w.inH : w.outH, '', '', ''], true);
        for (const t of list) row([`   ${t.name}`, moneyText(t.cashCents, m.lang), moneyText(t.bankCents, m.lang), moneyText(t.totalCents, m.lang)]);
        const sum = (k: 'cashCents' | 'bankCents' | 'totalCents'): number => list.reduce((s, t) => s + t[k], 0);
        row([dir === 'in' ? w.sumIn : w.sumOut, moneyText(sum('cashCents'), m.lang), moneyText(sum('bankCents'), m.lang), moneyText(sum('totalCents'), m.lang)], true);
    }
    return y + 2;
}

/** The totals, the result, the notes, the signatures -- after the last row (a new page with the columns' head when they do not fit). */
function closing(d: Drawn, y0: number, rows: BookRow[], total: Carry, headH: number): void {
    const { pdf, def, m } = d;
    const w = WORDS[m.lang];
    let y = y0;
    if (y + 2 * CARRY_H + 14 > BOTTOM) { pdf.page({ landscape: true }); watermark(d); y = tableHead(d, runningHeader(d), headH); }
    y = carryRow(d, y, w.total, { ...total, balance: null }, { fill: '#E8E8E8' });
    if (def.id === 'cash') {
        y = carryRow(d, y, w.closing, { in: 0, out: 0, balance: m.cash.closingCents }, { fill: '#E8E8E8', balanceOnly: true });
    } else {
        const r = m.receipts.resultCents;
        y += 1.5;
        y += pdf.text(`${r >= 0 ? w.surplus : w.deficit}: ${moneyText(Math.abs(r), m.lang)} EUR`, LEFT, y, { size: 10, bold: true, width: WIDTH }) + 1;
        if (m.receipts.transfers.count !== 0 || m.receipts.transfers.cents !== 0) {
            y += pdf.text(fill(w.transfers, { n: m.receipts.transfers.count, amount: moneyText(m.receipts.transfers.cents, m.lang) }), LEFT, y, { size: 8, width: WIDTH }) + 1;
        }
    }
    if (rows.length > 0) {
        y += 1;
        y += pdf.text(fill(w.rows, { a: rows[0].no, b: rows[rows.length - 1].no, year: m.from.slice(0, 4) }), LEFT, y, { size: 7, color: GREY, width: WIDTH }) + 0.5;
    }
    for (const note of m.lang === 'en' ? def.notesEn : def.notesHr) y += pdf.text(note, LEFT, y, { size: 7, color: GREY, width: WIDTH }) + 0.5;
    if (def.id === 'receipts') y = recap(d, y + 3);
    if (y + 20 > BOTTOM) { pdf.page({ landscape: true }); watermark(d); y = runningHeader(d); }
    y += 8;
    pdf.text(w.compiled, LEFT, y, { size: 8, color: GREY, width: 110 });
    pdf.line(LEFT, y + 10, LEFT + 100, y + 10, { width: 0.4 });
    pdf.text(w.responsible, LEFT + 150, y, { size: 8, color: GREY, width: 117 });
    pdf.line(LEFT + 150, y + 10, LEFT + WIDTH, y + 10, { width: 0.4 });
}

export async function renderBookPdf(pdfs: PdfService, def: BookDefinition, m: BooksModel, o: { draft: boolean; printedOn: string }): Promise<Buffer> {
    const w = WORDS[m.lang];
    const title = m.lang === 'en' ? def.titleEn : def.titleHr;
    const pdf = pdfs.create({ title: `${title} ${m.header.ShortName} ${periodText(m)}`, subject: `${title}${o.draft ? ` (${w.draft})` : ''}` });
    const d: Drawn = { pdf, def, m, draft: o.draft, title };
    const rows = def.id === 'cash' ? m.cash.rows : m.receipts.rows;
    const carryIn = def.id === 'cash' ? m.cash.carryInCents : null;

    pdf.page({ landscape: true });
    watermark(d);
    const top1 = firstHeader(d);
    const headH = headRowHeight(d);
    // the room for rows: page 1 below its header; later pages below the running header -- each less the head, the donos and the prijenos
    const runningTop = runningHeaderEnd(d);
    const firstDonos = def.id === 'cash' ? CARRY_H : 0;
    const heights = rows.map((r) => rowHeight(d, r));
    const pages = paginate(heights, BOTTOM - top1 - headH - firstDonos - CARRY_H, BOTTOM - runningTop - headH - CARRY_H - CARRY_H);
    const carries = pageCarries(rows, pages, carryIn);

    let y = 0;
    pages.forEach((p, k) => {
        if (k > 0) { pdf.page({ landscape: true }); watermark(d); y = runningHeader(d); } else y = top1;
        y = tableHead(d, y, headH);
        if (k === 0 && def.id === 'cash') y = carryRow(d, y, w.carryIn, carries[0].donos, { balanceOnly: true });
        if (k > 0) y = carryRow(d, y, w.donos, carries[k].donos);
        for (let r = p.start; r < p.end; r++) y = drawRow(d, rows[r], y, heights[r]);
        if (rows.length === 0) y += pdf.text(w.none, LEFT + PAD, y + 1.5, { size: SIZE, color: GREY, width: WIDTH }) + 3;
        if (k < pages.length - 1) y = carryRow(d, y, w.prijenos, carries[k].prijenos);
    });
    const last = carries[carries.length - 1].prijenos;
    closing(d, y + 2, rows, last, headH);

    pdf.pageNumbers((p, t) => `${title} · ${m.header.ShortName} · ${w.made}, ${w.printed} ${bookDay(o.printedOn, m.lang)} · ${fill(w.page, { p, t })}`);
    return pdf.end();
}
