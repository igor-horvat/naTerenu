import { randomUUID } from 'crypto';

import { cellText } from '../../../common/database/resultSets';
import { hrDate, safeCell } from '../members/memberRules';
import { csvCell, eurText, zipSafe } from '../treasury/treasuryRules';
import { type ExportColumn, type ExportPart } from './clubExportParts';

/**
 * DATA RIGHTS AND THE CLUB'S EXIT -- the pure pieces (task 26; PLAN §3.1 "When a club leaves", §5.1, §5.8), jest-tested
 * (clubExit.spec.ts): how a club's export writes its values, what the ZIP and its files are called, what PROCITAJ-ME.txt says, and
 * what OUR ADMIN'S SUPPORT VIEW may never carry.
 *
 *   CSV    for Croatian Excel, as the treasury's export (treasuryRules.csvCell): ';', UTF-8 WITH a BOM, CRLF, a formula-looking cell
 *          written as text (PLAN §5.12); amounts "1234,56", days "15.11.2026.", instants "15.11.2026. 14:05" in Zagreb's time, "da" / "ne".
 *   Excel  the same values; amounts and counts as numbers.
 *   ZIP    one per export: podaci-csv/, podaci-excel/, pdf/, datoteke/ (the stored files), PROCITAJ-ME.txt.
 */
type Row = Record<string, unknown>;

/** How long a ready export is kept (ClubExportDone's ExpiresAt; ClubExportSweep deletes the file, the row stays). A COPY, not the data. */
export const EXPORT_KEEP_DAYS = 7;

/** The minute job that builds the exports (common/jobs). */
export const CLUB_EXPORTS_JOB = 'club-exports';

/** club-exports/<ClubID>/<uuid>.zip -- the prefix is in SWEPT_PREFIXES and the key in S3ReferencedKeysGet. */
export const exportKey = (clubID: number): string => `club-exports/${String(clubID)}/${randomUUID()}.zip`;

/** Croatian letters folded, anything else but letters, digits and dashes dropped: an old unzip shows UTF-8 names garbled. */
export function asciiName(s: string, n = 40): string {
    const map: Record<string, string> = { č: 'c', ć: 'c', đ: 'd', š: 's', ž: 'z', Č: 'C', Ć: 'C', Đ: 'D', Š: 'S', Ž: 'Z' };
    return s.replace(/[čćđšžČĆĐŠŽ]/g, (c) => map[c] ?? c).normalize('NFKD').replace(/[^\x20-\x7e]/g, '')
        .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, n) || 'klub';
}

/** "Izvoz-NK-Primjer-2026-11-13.zip" ("Zatvaranje-..." for the closing export). */
export const exportFileName = (shortName: string, day: string, kind: string): string =>
    `${kind === 'closing' ? 'Zatvaranje' : 'Izvoz'}-${asciiName(shortName)}-${day}.zip`;

const zagrebClock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** An instant (a DATETIME of the server, or a Date) -> "15.11.2026. 14:05" in Zagreb's time; '' for nothing. */
export function hrDateTime(v: unknown): string {
    if (v === null || v === undefined || v === '') return '';
    const d = v instanceof Date ? v : new Date(cellText(v).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return '';
    const p = Object.fromEntries(zagrebClock.formatToParts(d).map((x) => [x.type, x.value]));
    return `${p['day']}.${p['month']}.${p['year']}. ${p['hour']}:${p['minute']}`;
}

/** A calendar day ('YYYY-MM-DD', or a Date of mysql2) -> "15.11.2026."; '' for nothing. */
export function hrDay(v: unknown): string {
    if (v instanceof Date && !Number.isNaN(v.getTime())) {
        return hrDate(`${String(v.getFullYear())}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`);
    }
    return hrDate(cellText(v));
}

/** One value as the CSV writes it, by its column. */
export function csvValue(col: ExportColumn, v: unknown): string {
    if (v === null || v === undefined) return '';
    if (col.words) {
        const k = cellText(v);
        return k === '' ? '' : (col.words[k] ?? k);
    }
    switch (col.type ?? 'text') {
        case 'int': { const n = Number(v); return v === '' || !Number.isFinite(n) ? '' : String(Math.trunc(n)); }
        case 'money': { const n = Number(v); return v === '' || !Number.isFinite(n) ? '' : eurText(n); }
        case 'date': return hrDay(v);
        case 'datetime': return hrDateTime(v);
        case 'bool': return Number(v) === 1 || v === true ? 'da' : 'ne';
        default: return v instanceof Date ? hrDateTime(v) : cellText(v);
    }
}

/** One part as a CSV file: a BOM, the header row, a row per record; ';' and CRLF; every text cell escaped. */
export function partCsv(part: ExportPart, rows: readonly Row[]): Buffer {
    const lines = [part.columns.map((c) => csvCell(c.header)).join(';')];
    for (const r of rows) lines.push(part.columns.map((c) => csvCell(csvValue(c, r[c.key]))).join(';'));
    return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

/** One part as a sheet of the workbook (write-excel-file's { data, sheet, columns }). */
export function partSheet(part: ExportPart, rows: readonly Row[]): { data: unknown[][]; sheet: string; columns: { width: number }[]; stickyRowsCount: number } {
    const head = part.columns.map((c) => ({ value: c.header, type: String, fontWeight: 'bold' }));
    const cell = (c: ExportColumn, v: unknown): unknown => {
        if (v === null || v === undefined || v === '') return null;
        if (!c.words && (c.type === 'money' || c.type === 'int')) {
            const n = Number(v);
            if (!Number.isFinite(n)) return null;
            return c.type === 'money' ? { value: n / 100, type: Number, format: '#,##0.00' } : { value: Math.trunc(n), type: Number };
        }
        return { value: safeCell(csvValue(c, v)), type: String };
    };
    const width = (c: ExportColumn): number => c.width ?? (c.type === 'datetime' ? 17 : c.type === 'date' ? 12 : c.type === 'money' ? 12 : 14);
    return {
        data: [head, ...rows.map((r) => part.columns.map((c) => cell(c, r[c.key])))],
        sheet: part.sheet.slice(0, 31).replace(/[[\]:*?/\\]/g, ' '),
        columns: part.columns.map((c) => ({ width: width(c) })),
        stickyRowsCount: 1,
    };
}

/** A stored file's path in the ZIP: datoteke/odluke/<label>_<name>, unique (a second file of the same name gets _2). */
export function filePaths(files: readonly Row[]): string[] {
    const seen = new Set<string>();
    return files.map((f) => {
        const kind = cellText(f['Kind']);
        // task 82: a session's signed proxies and its signed minutes go under sjednice/
        // task 83: a volunteer's signed contract under volonteri/
        const folder = kind === 'decision' ? 'odluke' : kind === 'announcement' ? 'obavijesti' : kind === 'session' ? 'sjednice' : kind === 'volunteer' ? 'volonteri' : 'ostalo';
        const base = `datoteke/${folder}/${zipSafe(`${cellText(f['Label'])}_${cellText(f['FileName'])}`, 90)}`;
        let p = base; let n = 2;
        while (seen.has(p)) {
            const dot = base.lastIndexOf('.');
            p = dot > base.lastIndexOf('/') ? `${base.slice(0, dot)}_${String(n)}${base.slice(dot)}` : `${base}_${String(n)}`;
            n += 1;
        }
        seen.add(p);
        return p;
    });
}

export interface ReadmeInput {
    club: Row; kind: string; requestedBy: string; madeAt: Date; withSensitive: boolean; keepDays: number;
    parts: { part: ExportPart; rows: number }[]; pdfs: string[]; files: number; missing: string[]; notes: string[];
}

/** PROCITAJ-ME.txt: what the ZIP is, who asked, what is in it and what is NOT (Croatian: the club's own file). */
export function readmeText(i: ReadmeInput): Buffer {
    const club = [cellText(i.club['LegalName']) || cellText(i.club['ShortName']), i.club['Oib'] ? `OIB ${cellText(i.club['Oib'])}` : ''].filter(Boolean).join(', ');
    const lines = [
        i.kind === 'closing' ? 'IZVOZ PODATAKA KLUBA ZA ZATVARANJE' : 'IZVOZ PODATAKA KLUBA',
        '',
        `Klub: ${club}`,
        `Izradio: Na Terenu, ${hrDateTime(i.madeAt)} (na zahtjev: ${i.requestedBy || 'predsjednik kluba'})`,
        `Preuzimanje: ${String(i.keepDays)} dana od izrade, u konzoli (Postavke kluba > Izvoz); zatim se ova kopija briše. Podaci kluba u aplikaciji se ne brišu.`,
        '',
        'SADRŽAJ',
        '  podaci-csv/      svaki dio kao CSV (UTF-8, odvojeno točka-zarezom, za hrvatski Excel)',
        '  podaci-excel/    isti podaci u jednoj Excel datoteci, jedan list po dijelu',
        '  popis-clanova/   popis članova (Zakon o udrugama čl. 12) na današnji dan, s bivšim članovima: PDF i Excel',
        '  blagajna/        unosi blagajne za knjigovođu po godini (CSV i Excel) i njihovi prilozi',
        '  knjige/          knjiga blagajne i knjiga primitaka i izdataka po godini (jednostavno knjigovodstvo): PDF i Excel',
        '  odluke/          knjiga odluka: PDF i Excel',
        '  datoteke/        prilozi odluka i obavijesti',
        '',
        'DIJELOVI (redaka)',
        ...i.parts.map((p) => `  ${p.part.file.padEnd(26)} ${String(p.rows).padStart(6)}   ${p.part.title}`),
        '',
        `Izrađeni dokumenti (PDF i Excel): ${i.pdfs.length ? i.pdfs.join(', ') : 'nema'}`,
        `Priloženih datoteka: ${String(i.files)}`,
        '',
        'ŠTO NIJE U IZVOZU',
        '  - tekstovi poruka iz Svlačionice (razgovori su osobni podaci sudionika; PLAN §3.1, §4.9)',
        i.withSensitive
            ? '  - (zdravstveni podaci i podaci iz kaznene evidencije JESU u izvozu: zatražio ih je predsjednik; uvid je zabilježen u evidenciji uvida)'
            : '  - zdravstveni podaci (liječničke svjedodžbe) i podaci iz kaznene evidencije: samo na izričit zahtjev predsjednika',
        '  - lozinke, poveznice za prijavu i tokeni; tko je od članova što odabrao u anketi',
        ...i.notes.map((n) => `  - ${n}`),
    ];
    if (i.missing.length) lines.push('', 'DATOTEKE KOJE NISU PRONAĐENE U SPREMIŠTU', ...i.missing.map((m) => `  ${m}`));
    return Buffer.from(`${lines.join('\r\n')}\r\n`, 'utf8');
}

// ---- our admin's support view (PLAN §2.1: "never sees health or criminal-record data, chat texts or OIBs") ------------------------

/**
 * A key the support view's JSON may NEVER carry (the proc does not select them; this is the test's net and the controller's last
 * check): a person's OIB or its ciphertext / hash, a chat text, health and criminal-record fields, a person's contact.
 * The club's own OIB is public register data and travels as `ClubOib`.
 */
export const SUPPORT_HIDDEN_KEY = /^(Oib|OibEnc|OibHash|PartnerOib\w*|Body|BodyEnc|NoteEnc|HandledNoteEnc|ExamDate|FitUntil|IntervalMonths|GuardianConsent|ConsentOn|RequestedOn|IssuedOn|Clear|NextCheckOn|ConvictionOn|RemovedOn|PersonName|Email|Phone|Address|PostalCode|ContactEmail|ContactPhone|Iban|PartyIban|PartyName|PayerName)$/;

/** Every offending key, and every value that looks like a person's OIB (11 digits) or our ciphertext ('v1:...'), with its path. */
export function supportHiddenFields(sets: Record<string, unknown>): string[] {
    const out: string[] = [];
    const walk = (v: unknown, path: string, key: string): void => {
        if (Array.isArray(v)) { v.forEach((x, k) => walk(x, `${path}[${String(k)}]`, key)); return; }
        if (v && typeof v === 'object' && !(v instanceof Date)) {
            for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
                if (SUPPORT_HIDDEN_KEY.test(k)) out.push(`${path}.${k}`);
                walk(x, `${path}.${k}`, k);
            }
            return;
        }
        if (typeof v === 'string' && key !== 'ClubOib' && (/(^|\D)\d{11}(\D|$)/.test(v) || /^v\d+:[A-Za-z0-9+/=]{16,}$/.test(v))) out.push(`${path} = ${v.slice(0, 20)}`);
    };
    walk(sets, '$', '');
    return out;
}
