import { createHash } from 'crypto';
import { readSheet } from 'read-excel-file/node';

import { cellToText, decodeCsv, parseCsv } from '../members/import/importParse';
import {
    MAX_STATEMENT_BYTES, MAX_STATEMENT_LINES, type ParsedStatement, type RawLine, StatementFileError, clean, fold, looksLikeIban, normalizeIban,
    parseCents, parseDay,
} from './statementRules';

/**
 * A BANK'S CSV (OR EXCEL) EXPORT AS A STATEMENT (PLAN §4.5 step 1: "CSV (columns mapped once per bank, remembered)"; task
 * 14). Every bank names its columns differently and some put the account and the period above the header, so:
 *   1. the rows are read in memory (the members import's CSV reader: ; , or tab, UTF-8 or Windows-1250; .xlsx's first
 *      sheet), at most 5 MB and 5000 lines;
 *   2. THE HEADER ROW is the first of the first 30 whose cells name a day and an amount (guessColumns);
 *   3. THE MAPPING (CsvColumns: field -> column) is the one remembered for this header (CsvMappings, by headerKey), else
 *      the treasurer confirms the guess once and it is remembered;
 *   4. each row below is a line: the day, the amount (one signed column, or a credit and a debit column), the other
 *      party, the model and reference, the description, the bank's reference; a row with neither a day nor an amount (a
 *      "Ukupno" line, a blank) is passed over; a row with one of them but not the other refuses the file (117649, with the
 *      row's number), so nothing is half-imported.
 * An IBAN written above the header must be the account picked (the controller checks). A CSV carries no balances: the
 * balance check of such a statement says "no balances in the file".
 */

export const CSV_FIELDS = ['date', 'valueDate', 'amount', 'credit', 'debit', 'partyName', 'partyIban', 'model', 'reference', 'description', 'bankRef',
    'currency'] as const;
export type CsvField = (typeof CSV_FIELDS)[number];
export type CsvColumns = Partial<Record<CsvField, number>>;
export const isCsvField = (f: unknown): f is CsvField => typeof f === 'string' && (CSV_FIELDS as readonly string[]).includes(f);

/** Folded header words per field: a whole match first, then the longest known beginning. A new bank's header is one word here. */
export const CSV_SYNONYMS: Record<CsvField, string[]> = {
    date: ['datum', 'datum knjizenja', 'datum izvrsenja', 'datum transakcije', 'datum prometa', 'knjizeno', 'booking date', 'date', 'transaction date'],
    valueDate: ['datum valute', 'value date', 'valuta datum'],
    amount: ['iznos', 'iznos eur', 'iznos u eur', 'amount', 'promet', 'iznos transakcije'],
    credit: ['uplata', 'uplate', 'priljev', 'potrazuje', 'potrazna strana', 'u korist', 'credit', 'iznos uplate', 'odobrenje', 'prihod'],
    debit: ['isplata', 'isplate', 'odljev', 'duguje', 'dugovna strana', 'na teret', 'debit', 'iznos isplate', 'terecenje', 'rashod'],
    partyName: ['platitelj', 'naziv platitelja', 'ime platitelja', 'platitelj primatelj', 'primatelj platitelj', 'nalogodavac', 'partner', 'naziv',
        'counterparty', 'payer', 'payer name', 'ime i prezime'],
    partyIban: ['iban platitelja', 'racun platitelja', 'iban', 'racun', 'broj racuna', 'counterparty iban', 'counterparty account', 'payer iban',
        'iban platitelja primatelja'],
    model: ['model', 'model odobrenja', 'model primatelja'],
    reference: ['poziv na broj', 'poziv na broj odobrenja', 'poziv na broj primatelja', 'pnb', 'pnb odobrenja', 'referenca', 'reference',
        'model i poziv na broj', 'creditor reference'],
    description: ['opis', 'opis placanja', 'opis transakcije', 'svrha', 'svrha placanja', 'namjena', 'description', 'details', 'opis i svrha'],
    bankRef: ['referenca banke', 'broj transakcije', 'id transakcije', 'transaction id', 'referenca transakcije', 'oznaka transakcije', 'broj naloga'],
    currency: ['valuta', 'currency', 'oznaka valute'],
};

/** A header cell as the guess reads it. */
export const foldHeader = (h: string): string => fold(h);

/** The field a header names, or null. */
export function guessField(header: string): CsvField | null {
    const h = foldHeader(header);
    if (!h) return null;
    for (const f of CSV_FIELDS) if (CSV_SYNONYMS[f].includes(h)) return f;
    let best: CsvField | null = null;
    let bestLen = 0;
    for (const f of CSV_FIELDS) {
        for (const s of CSV_SYNONYMS[f]) {
            if (s.length > bestLen && (h.startsWith(`${s} `) || h === s)) { best = f; bestLen = s.length; }
        }
    }
    return best;
}

/** The guessed mapping of a header row: each field once (the first column that names it). */
export function guessColumns(headers: readonly string[]): CsvColumns {
    const cols: CsvColumns = {};
    headers.forEach((h, i) => {
        const f = guessField(h);
        if (f && cols[f] === undefined) cols[f] = i;
    });
    // a "Valuta" column holding days is the value date, not the currency (some exports)
    return cols;
}

/** What a mapping lacks to be read: a day and an amount (one signed column, or a credit and / or a debit column). */
export function mappingProblem(cols: CsvColumns, width: number): 'noDate' | 'noAmount' | 'badColumn' | '' {
    for (const f of CSV_FIELDS) {
        const c = cols[f];
        if (c !== undefined && (!Number.isInteger(c) || c < 0 || c >= width)) return 'badColumn';
    }
    if (cols.date === undefined) return 'noDate';
    if (cols.amount === undefined && cols.credit === undefined && cols.debit === undefined) return 'noAmount';
    return '';
}

/** The header row's identity: the same bank's next file has the same one (CsvMappings.HeaderKey). */
export const headerKey = (headers: readonly string[]): string =>
    createHash('sha256').update(headers.map(foldHeader).join('|'), 'utf8').digest('hex');

export interface CsvTable {
    kind: 'csv' | 'xlsx';
    rows: string[][];
    /** the header's row (0-based), -1 when none was recognised */
    headerRow: number;
    headers: string[];
    /** an IBAN written above the header ('' = none) */
    preambleIban: string;
}

const isZip = (b: Buffer): boolean => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const isOle = (b: Buffer): boolean => b.length > 8 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;

/**
 * The separator of a statement CSV: the one of ; , and tab that most of the first 40 lines have (outside quotes) -- not
 * the first line's, as the members import does: a bank often puts a title line with commas and no separator above.
 * A tie goes to ; (Croatian Excel), then tab, then a comma.
 */
export function statementDelimiter(text: string): string {
    const lines = text.split(/\r\n|\n|\r/).filter((l) => l.trim() !== '').slice(0, 40);
    let best = ';';
    let bestScore = -1;
    for (const d of [';', '\t', ',']) {
        let score = 0;
        for (const line of lines) {
            let quoted = false;
            let n = 0;
            for (const ch of line) {
                if (ch === '"') quoted = !quoted;
                else if (!quoted && ch === d) n++;
            }
            if (n > 0) score++;
        }
        if (score > bestScore) { best = d; bestScore = score; }
    }
    return best;
}

/** The header row: the first of the first 30 rows whose cells name a day and an amount. */
export function findHeaderRow(rows: readonly string[][]): number {
    for (let r = 0; r < Math.min(rows.length, 30); r++) {
        if (mappingProblem(guessColumns(rows[r]), rows[r].length) === '') return r;
    }
    return -1;
}

/** The file's rows (CSV text or the first sheet of an .xlsx), squared; the header found. */
export async function readCsvTable(buf: Buffer, headerRowWanted: number | null = null): Promise<CsvTable> {
    if (!buf || buf.length === 0) throw new StatementFileError('117651');
    if (buf.length > MAX_STATEMENT_BYTES) throw new StatementFileError('117645');
    if (isOle(buf)) throw new StatementFileError('117652');
    let raw: unknown[][];
    let kind: CsvTable['kind'] = 'csv';
    if (isZip(buf)) {
        kind = 'xlsx';
        try {
            raw = await readSheet(buf);
        } catch {
            throw new StatementFileError('117652');
        }
    } else {
        const { text } = decodeCsv(buf);
        if (text.includes('\u0000')) throw new StatementFileError('117652');
        raw = parseCsv(text, statementDelimiter(text));
    }
    // Empty rows stay (and are passed over later), so a row's number is the file's: 117649 names the line to look at.
    const rows = raw.map((r) => (Array.isArray(r) ? r.slice(0, 60).map(cellToText) : []));
    while (rows.length > 0 && rows[rows.length - 1].every((c) => c === '')) rows.pop();
    if (rows.length > MAX_STATEMENT_LINES + 40) throw new StatementFileError('117645');
    let width = 0;
    for (const r of rows) width = Math.max(width, r.length);
    const square = rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ''));
    const headerRow = headerRowWanted !== null && headerRowWanted >= 0 && headerRowWanted < square.length ? headerRowWanted : findHeaderRow(square);
    let preambleIban = '';
    for (let r = 0; r < (headerRow < 0 ? Math.min(square.length, 10) : headerRow); r++) {
        for (const c of square[r]) {
            const m = /\b([A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?)\b/.exec(c.toUpperCase());
            if (m && looksLikeIban(m[1])) { preambleIban = normalizeIban(m[1]); break; }
        }
        if (preambleIban) break;
    }
    return { kind, rows: square, headerRow, headers: headerRow >= 0 ? square[headerRow].map((h, i) => h || `Stupac ${String(i + 1)}`) : [], preambleIban };
}

/** The lines of a table under its header, by a mapping. Throws 117649 (with the 1-based row) on a row it cannot read. */
export function csvLines(table: CsvTable, cols: CsvColumns): ParsedStatement {
    if (table.headerRow < 0 || mappingProblem(cols, table.headers.length) !== '') throw new StatementFileError('117648');
    const cell = (r: string[], f: CsvField): string => (cols[f] === undefined ? '' : (r[cols[f]!] ?? '').trim());
    const lines: RawLine[] = [];
    let skipped = 0;
    for (let i = table.headerRow + 1; i < table.rows.length; i++) {
        const r = table.rows[i];
        const day = parseDay(cell(r, 'date'));
        let cents: number | null = null;
        let direction: RawLine['direction'] = 'in';
        if (cols.amount !== undefined) {
            cents = parseCents(cell(r, 'amount'));
            if (cents !== null) { direction = cents < 0 ? 'out' : 'in'; cents = Math.abs(cents); }
        } else {
            const cr = parseCents(cell(r, 'credit'));
            const db = parseCents(cell(r, 'debit'));
            if (cr !== null && cr !== 0) { cents = Math.abs(cr); direction = cr < 0 ? 'out' : 'in'; }
            else if (db !== null && db !== 0) { cents = Math.abs(db); direction = 'out'; }
            else if (cr === 0 || db === 0) cents = 0;
        }
        const anyAmountText = ['amount', 'credit', 'debit'].some((f) => cell(r, f as CsvField) !== '');
        if (!day && !anyAmountText) continue;                        // a blank line, a note
        if (!day && !/\d/.test(cell(r, 'date'))) continue;          // a sum line: "Ukupno", "Promet", or no day at all
        if (!day || cents === null) throw new StatementFileError('117649', i + 1);
        if (cents === 0) continue;
        const ccy = cell(r, 'currency').toUpperCase();
        if (ccy && ccy !== 'EUR' && ccy !== '€' && !parseDay(ccy)) { skipped++; continue; }
        lines.push({
            bankRef: clean(cell(r, 'bankRef'), 200), bookingDate: day, valueDate: parseDay(cell(r, 'valueDate')), direction, amountCents: cents,
            partyName: clean(cell(r, 'partyName'), 140), partyIban: normalizeIban(cell(r, 'partyIban')), model: clean(cell(r, 'model'), 10),
            reference: clean(cell(r, 'reference'), 60), description: clean(cell(r, 'description'), 500),
        });
        if (lines.length > MAX_STATEMENT_LINES) throw new StatementFileError('117645');
    }
    if (lines.length === 0) throw new StatementFileError('117651');
    return { format: 'csv', iban: table.preambleIban, statementNo: '', seqNo: null, fromDate: null, toDate: null, openingCents: null, closingCents: null, lines, skipped };
}
