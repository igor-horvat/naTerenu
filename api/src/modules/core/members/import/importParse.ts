import { readSheet } from 'read-excel-file/node';

/**
 * THE UPLOADED MEMBERS FILE INTO A TABLE OF STRINGS (PLAN §4.1 step 3, §5.12; task 09; iZgrada's buildings/import as
 * the model): .xlsx through read-excel-file (MIT; the first sheet), .csv by hand -- the separator guessed (; , or tab),
 * quotes as RFC 4180, UTF-8 (with or without a BOM) or, when the bytes are not UTF-8, Windows-1250 (what Croatian
 * Excel saves as "CSV"). Parsed in memory with limits, never executed or rendered. The first non-empty row is the
 * header row. A date cell comes out as 'd.m.yyyy.', a number as its digits (an Excel serial date stays a number: the
 * date reader knows it).
 */

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_COLUMNS = 60;

export interface ParsedTable {
    format: 'xlsx' | 'csv';
    encoding: 'utf-8' | 'windows-1250' | '';
    headers: string[];
    rows: string[][];
}

/** Why a file could not be read: the API's error code. */
export class ImportFileError extends Error {
    constructor(public readonly code: string) { super(code); }
}

const isZip = (b: Buffer): boolean => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const isOle = (b: Buffer): boolean => b.length > 8 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** A cell as text: a day as 31.12.2026., a number as its digits (decimal comma), yes / no. */
export function cellToText(v: unknown): string {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) {
        if (Number.isNaN(v.getTime())) return '';
        return `${pad2(v.getUTCDate())}.${pad2(v.getUTCMonth() + 1)}.${String(v.getUTCFullYear())}.`;
    }
    if (typeof v === 'number') {
        if (!Number.isFinite(v)) return '';
        // An OIB or a phone typed into a number cell: every digit, never 1.2e10.
        const s = Number.isInteger(v) ? v.toFixed(0) : String(Math.round(v * 1e6) / 1e6);
        return s.replace('.', ',');
    }
    if (typeof v === 'boolean') return v ? 'da' : 'ne';
    return (typeof v === 'string' ? v : '').replace(/\u00a0/g, ' ').replace(/[\r\n\t]+/g, ' ').trim();
}

/** Drop empty rows, take the first as the header, square the table to the header's width. */
export function toTable(format: 'xlsx' | 'csv', raw: unknown[][], encoding: ParsedTable['encoding'] = ''): ParsedTable {
    const rows = raw
        .map((r) => (Array.isArray(r) ? r.slice(0, MAX_IMPORT_COLUMNS).map(cellToText) : []))
        .filter((r) => r.some((c) => c !== ''));
    if (rows.length < 2) throw new ImportFileError('117522');
    const head = rows[0];
    let width = head.length;
    for (const r of rows) width = Math.max(width, r.length);
    // Trailing empty header cells are not columns (unless data sits under them).
    while (width > 0 && (head[width - 1] ?? '') === '' && rows.every((r) => (r[width - 1] ?? '') === '')) width--;
    const square = (r: string[]): string[] => Array.from({ length: width }, (_, i) => r[i] ?? '');
    const data = rows.slice(1).map(square);
    if (data.length > MAX_IMPORT_ROWS) throw new ImportFileError('117523');
    return { format, encoding, headers: square(head).map((h, i) => h || `Stupac ${String(i + 1)}`), rows: data };
}

/** Text of a CSV: UTF-8 when the bytes are valid UTF-8 (a BOM dropped), else Windows-1250. */
export function decodeCsv(buf: Buffer): { text: string; encoding: 'utf-8' | 'windows-1250' } {
    let b = buf;
    if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) b = b.subarray(3);
    try {
        return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), encoding: 'utf-8' };
    } catch {
        return { text: new TextDecoder('windows-1250').decode(b), encoding: 'windows-1250' };
    }
}

/** The separator of the first line (outside quotes): the most frequent of ; , and tab. */
export function guessDelimiter(text: string): string {
    const counts: Record<string, number> = { ';': 0, ',': 0, '\t': 0 };
    let quoted = false;
    for (const ch of text) {
        if (ch === '"') quoted = !quoted;
        else if (!quoted && (ch === '\n' || ch === '\r')) break;
        else if (!quoted && ch in counts) counts[ch]++;
    }
    const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return n > 0 ? best : ';';
}

/** RFC 4180: quoted fields may hold the separator, line breaks and "" for a quote. */
export function parseCsv(text: string, delimiter = guessDelimiter(text)): string[][] {
    const out: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"') {
                if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
            } else field += ch;
            continue;
        }
        if (ch === '"' && field === '') quoted = true;
        else if (ch === delimiter) { row.push(field); field = ''; }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            row.push(field); out.push(row); row = []; field = '';
            if (out.length > MAX_IMPORT_ROWS + 200) throw new ImportFileError('117523');
        } else field += ch;
    }
    if (field !== '' || row.length > 0) { row.push(field); out.push(row); }
    return out;
}

/** The file into a table, by its bytes (not its name): .xlsx, an old .xls (refused) or CSV text. */
export async function parseImportFile(buf: Buffer): Promise<ParsedTable> {
    if (!buf || buf.length === 0) throw new ImportFileError('117522');
    if (buf.length > MAX_IMPORT_BYTES) throw new ImportFileError('42088');
    if (isOle(buf)) throw new ImportFileError('117524');
    if (isZip(buf)) {
        let data: unknown[][];
        try {
            data = await readSheet(buf);
        } catch {
            throw new ImportFileError('117521');
        }
        return toTable('xlsx', data);
    }
    const { text, encoding } = decodeCsv(buf);
    // Binary that is neither: NUL bytes do not occur in a text file.
    if (text.includes('\u0000')) throw new ImportFileError('117521');
    return toTable('csv', parseCsv(text), encoding);
}
