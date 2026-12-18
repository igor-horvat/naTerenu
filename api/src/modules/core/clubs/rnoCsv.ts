import { isValidOib } from '../../../common/validation/oib';
import { foldText } from './onboardingRules';

/**
 * THE RNO REGISTER'S PUBLIC CSV, parsed (PLAN §3.1 step 1, §5.3; RESEARCH §4.2: banovac.mfin.hr/rnoprt).
 *
 * BUILT ON A SAMPLE (api/docs/samples/rno-sample.csv): the real file is outside step 6, so the parser is tolerant instead
 * of exact -- the separator is found (; , or tab), the text is UTF-8 or Windows-1250, a BOM is dropped, quotes are
 * honoured, and the columns are found BY THEIR HEADERS (Croatian letters folded, spaces and dots ignored), in any
 * order. Only the OIB and the name are required. When the real file's headers differ, add them to HEADERS.
 *
 * A row is refused (counted, never stored) when its OIB is not 11 digits with a valid check digit, when it has no
 * name, or when its OIB was already seen in the file.
 */
export interface RnoRow { o: string; r: string; n: string; a: string; p: string; c: string; f: string }
export interface RnoParsed {
    rows: RnoRow[];
    /** Rows refused, by reason. */
    bad: { oib: number; name: number; duplicate: number };
    separator: string;
    encoding: 'utf-8' | 'windows-1250';
    /** Which of our fields the file's header gave. */
    columns: string[];
}

/** Our field -> the header names it may have (folded). */
const HEADERS: Record<keyof RnoRow, string[]> = {
    o: ['oib'],
    r: ['rnobroj', 'rno', 'brojrno', 'brojuregistru', 'registarskibroj', 'rnobr', 'brojrnoa'],
    n: ['naziv', 'nazivorganizacije', 'nazivneprofitneorganizacije', 'ime', 'punnaziv'],
    a: ['adresa', 'ulicaibroj', 'ulicaikucnibroj', 'ulica', 'adresasjedista'],
    p: ['postanskibroj', 'pbr', 'postbroj', 'brojposte'],
    c: ['mjesto', 'grad', 'naselje', 'sjediste', 'posta', 'mjestosjedista'],
    f: ['pravnioblik', 'oblik', 'pravnoustrojbenioblik', 'ustrojbenioblik', 'vrsta'],
};

export class RnoCsvError extends Error { }

/** UTF-8 unless that decoding breaks (a Windows-1250 file from Excel), then Windows-1250. */
export function decodeCsv(buffer: Buffer): { text: string; encoding: 'utf-8' | 'windows-1250' } {
    let text = new TextDecoder('utf-8').decode(buffer);
    let encoding: 'utf-8' | 'windows-1250' = 'utf-8';
    if (text.includes('\uFFFD')) {
        text = new TextDecoder('windows-1250').decode(buffer);
        encoding = 'windows-1250';
    }
    return { text: text.replace(/^\uFEFF/, ''), encoding };
}

/** One CSV text into records (RFC 4180 quotes; \n, \r\n or \r). */
export function splitCsv(text: string, separator: string): string[][] {
    const out: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"') {
                if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
            } else cell += ch;
        } else if (ch === '"' && cell === '') {
            quoted = true;
        } else if (ch === separator) {
            row.push(cell); cell = '';
        } else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            row.push(cell); cell = '';
            if (row.some((c) => c.trim() !== '')) out.push(row);
            row = [];
        } else cell += ch;
    }
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) out.push(row);
    return out;
}

const clean = (s: string | undefined, max: number): string => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function parseRnoCsv(buffer: Buffer): RnoParsed {
    const { text, encoding } = decodeCsv(buffer);
    const firstLine = text.split(/\r?\n|\r/, 1)[0] ?? '';
    const separator = [';', '\t', ','].map((s) => ({ s, n: firstLine.split(s).length })).sort((a, b) => b.n - a.n)[0].s;
    const records = splitCsv(text, separator);
    if (records.length < 2) throw new RnoCsvError('no rows');
    const header = records[0].map(foldText);
    const at = {} as Record<keyof RnoRow, number>;
    for (const field of Object.keys(HEADERS) as Array<keyof RnoRow>) at[field] = header.findIndex((h) => HEADERS[field].includes(h));
    if (at.o < 0 || at.n < 0) throw new RnoCsvError('no OIB or name column');
    const seen = new Set<string>();
    const rows: RnoRow[] = [];
    const bad = { oib: 0, name: 0, duplicate: 0 };
    for (const rec of records.slice(1)) {
        // An OIB that lost its leading zeros in a spreadsheet gets them back.
        const digits = clean(rec[at.o], 20).replace(/\D/g, '');
        const oib = digits.length > 0 && digits.length < 11 ? digits.padStart(11, '0') : digits;
        if (!isValidOib(oib)) { bad.oib++; continue; }
        const name = clean(rec[at.n], 200);
        if (name === '') { bad.name++; continue; }
        if (seen.has(oib)) { bad.duplicate++; continue; }
        seen.add(oib);
        rows.push({
            o: oib, n: name,
            r: at.r < 0 ? '' : clean(rec[at.r], 20), a: at.a < 0 ? '' : clean(rec[at.a], 200),
            p: at.p < 0 ? '' : clean(rec[at.p], 10), c: at.c < 0 ? '' : clean(rec[at.c], 80), f: at.f < 0 ? '' : clean(rec[at.f], 60),
        });
    }
    return { rows, bad, separator, encoding, columns: (Object.keys(at) as Array<keyof RnoRow>).filter((k) => at[k] >= 0) };
}
