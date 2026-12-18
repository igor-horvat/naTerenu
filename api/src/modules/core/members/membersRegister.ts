import writeXlsxFile from 'write-excel-file/node';

import { PdfService } from '../../../common/pdf/pdf.service';
import { categoryLabel, hrDate, safeCell } from './memberRules';

/**
 * THE STATUTORY MEMBERS LIST AS A FILE (popis članova; Zakon o udrugama čl. 12; PLAN §4.2): PDF and Excel, drawn when
 * asked for from the database's values and never stored. EXACTLY THE ČL. 12 FIELDS -- name, OIB, date of birth, joining
 * date, category, end date -- after a row number; no member number, no address, no contact.
 * The document is Croatian whatever the reader's language: it is a record a Croatian law asks for.
 * PDF through common/pdf (pdfkit + Noto Sans: č ć đ š ž), Excel through write-excel-file (as iZgrada's
 * buildings/import/spreadsheetOut.ts). Every text cell goes through safeCell (PLAN §5.12).
 */

export interface RegisterClub { LegalName: string; Oib: string; Address: string; PostalCode: string; City: string }
export interface RegisterRow {
    Name: string; Surname: string; Oib: string; BirthDate: string | null; JoinedDate: string | null; Category: string; LeftDate: string | null;
}
export interface RegisterInput { club: RegisterClub; rows: RegisterRow[]; onDate: string; withFormer: boolean; printedOn: string }

export const REGISTER_TITLE = 'Popis članova';
export const REGISTER_HEADERS = ['R. br.', 'Ime i prezime', 'OIB', 'Datum rođenja', 'Datum pristupanja', 'Kategorija članstva', 'Datum prestanka članstva'];

const clubAddress = (c: RegisterClub): string => [c.Address, [c.PostalCode, c.City].filter(Boolean).join(' ')].filter(Boolean).join(', ');
const fullName = (r: RegisterRow): string => `${r.Surname} ${r.Name}`.trim();
export const registerSubtitle = (i: Pick<RegisterInput, 'onDate' | 'withFormer'>): string =>
    `Stanje na dan ${hrDate(i.onDate)}${i.withFormer ? ' (s bivšim članovima)' : ''}`;
/** One row's seven cells, as text. */
export const registerCells = (r: RegisterRow, n: number): string[] =>
    [String(n), fullName(r), r.Oib, hrDate(r.BirthDate), hrDate(r.JoinedDate), categoryLabel(r.Category, 'hr'), hrDate(r.LeftDate)];

/** "Popis-clanova-NK-Primjer-2026-11-12" (the extension is the caller's). */
export const registerFileBase = (shortName: string, onDate: string): string => `Popis članova ${shortName} ${onDate}`;

// Column widths in mm on an A4 portrait page with 15 mm margins (180 mm).
const COLS = [12, 60, 24, 20, 22, 20, 22];
const LEFT = 15;
const ROW = 6;
/** The table's header row: its longest title ("Datum prestanka članstva") takes three lines. */
const HEAD = 12;
const BOTTOM = 276;

/** The PDF: the club's name, OIB and address and the day in the header of every page; numbered pages. */
export async function registerPdf(pdf: PdfService, i: RegisterInput): Promise<Buffer> {
    const doc = pdf.create({ title: `${REGISTER_TITLE} - ${i.club.LegalName}`, subject: registerSubtitle(i) });
    let y = 0;
    const header = (): void => {
        doc.page();
        doc.text(i.club.LegalName, LEFT, 14, { size: 12, bold: true, width: 180 });
        doc.text(`OIB: ${i.club.Oib}${clubAddress(i.club) ? `  ·  ${clubAddress(i.club)}` : ''}`, LEFT, 20.5, { size: 8.5, width: 180 });
        doc.text(REGISTER_TITLE.toUpperCase(), LEFT, 28, { size: 11, bold: true, width: 110 });
        doc.text(registerSubtitle(i), LEFT + 70, 28.6, { size: 9, width: 110, align: 'right' });
        y = 36;
        doc.rect(LEFT, y, 180, HEAD, { fill: '#eeeeee', stroke: '#888888', width: 0.3 });
        let x = LEFT;
        REGISTER_HEADERS.forEach((h, k) => {
            doc.text(h, x + 1, y + 1, { size: 7, bold: true, width: COLS[k] - 2, lineGap: 0 });
            x += COLS[k];
        });
        y += HEAD;
    };
    header();
    i.rows.forEach((r, idx) => {
        if (y + ROW > BOTTOM) header();
        let x = LEFT;
        registerCells(r, idx + 1).forEach((c, k) => {
            doc.text(c, x + 1, y + 1.4, { size: 8, width: COLS[k] - 2, ellipsis: true, align: k === 0 ? 'right' : 'left' });
            x += COLS[k];
        });
        y += ROW;
        doc.line(LEFT, y, LEFT + 180, y, { width: 0.2, color: '#bbbbbb' });
    });
    if (y + 10 > BOTTOM) header();
    const former = i.rows.filter((r) => r.LeftDate).length;
    doc.text(`Ukupno upisanih: ${String(i.rows.length)}${i.withFormer ? ` (od toga bivših članova: ${String(former)})` : ''}`,
        LEFT, y + 3, { size: 8.5, bold: true, width: 180 });
    const pages = doc.doc.bufferedPageRange();
    for (let p = 0; p < pages.count; p++) {
        doc.doc.switchToPage(pages.start + p);
        doc.text(`Popis članova prema čl. 12. Zakona o udrugama  ·  ispisano ${hrDate(i.printedOn)}`, LEFT, 289, { size: 7, width: 120, color: '#555555' });
    }
    doc.pageNumbers((page, total) => `Stranica ${String(page)} od ${String(total)}`);
    return doc.end();
}

/** The Excel file: the same header lines, then the table (every cell a text: an OIB keeps its leading zero). */
export async function registerXlsx(i: RegisterInput): Promise<Buffer> {
    const text = (v: string, bold = false): Record<string, unknown> => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });
    const data = [
        [text(i.club.LegalName, true)],
        [text(`OIB: ${i.club.Oib}`), text(clubAddress(i.club))],
        [text(REGISTER_TITLE, true), text(registerSubtitle(i))],
        [],
        REGISTER_HEADERS.map((h) => text(h, true)),
        ...i.rows.map((r, idx) => registerCells(r, idx + 1).map((c, k) => (k === 0 ? { value: Number(c), type: Number } : text(c)))),
    ];
    return writeXlsxFile(data as never, {
        sheet: 'Popis članova',
        columns: [8, 32, 16, 16, 18, 20, 24].map((width) => ({ width })),
        stickyRowsCount: 5,
    } as never).toBuffer();
}

/** Content-Disposition for a file name with Croatian letters (an ASCII fallback + RFC 5987). */
export function attachmentHeader(fileName: string): string {
    const ascii = fileName.replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
    return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
