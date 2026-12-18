import { PassThrough, Readable } from 'stream';
import writeXlsxFile from 'write-excel-file/node';
import { ZipFile } from 'yazl';

import { cellText } from '../../../common/database/resultSets';
import { hrDate, safeCell } from '../members/memberRules';
import { EXPORT_COLUMNS, KIND_WORDS_HR, SOURCE_WORDS_HR, STATUS_WORDS_HR, cashDocLabel, csvCell, eurText, zipSafe } from './treasuryRules';

/**
 * FOR THE ACCOUNTANT (PLAN §4.14 step 7, §5.9, §5.12; task 22): every entry of a period as CSV (`;`, UTF-8 with a BOM, the
 * Croatian decimal comma) and as Excel, and a ZIP with both, the attachments under prilozi/ and a short PROCITAJ-ME.txt. Drawn
 * when asked, never stored. Croatian (a file the club keeps). Every text cell is escaped (a cell that starts with = + - @ is
 * text); the amounts are numbers. The partner's OIB is in it (opened by the controller): the accountant needs it for the bills.
 */
type Row = Record<string, unknown>;
export interface ExportInput {
    club: Row; accounts: Row[]; entries: Row[]; files: Row[]; from: string; to: string; printedOn: string;
    /** EntryID -> the attachments' paths inside the ZIP ('' outside a ZIP). */
    paths?: Map<number, string[]>;
}

/** "Blagajna NK Primjer 2026-10-01 2026-10-31" */
export const exportFileBase = (shortName: string, from: string, to: string): string => `Blagajna ${shortName} ${from} ${to}`;

/** "Blagajna" | "HR29 2360 … (Zagrebačka banka)" */
export function accountName(accounts: Row[], id: unknown): string {
    const a = accounts.find((x) => Number(x['AccountID']) === Number(id ?? 0));
    if (!a) return '';
    if (cellText(a['Kind']) === 'cash') return 'Blagajna';
    return [cellText(a['Iban']), a['BankName'] ? `(${cellText(a['BankName'])})` : ''].filter(Boolean).join(' ');
}

/** One entry as the export's cells (text), in EXPORT_COLUMNS' order. */
export function exportCells(e: Row, accounts: Row[], paths?: Map<number, string[]>): string[] {
    const cents = Number(e['AmountCents'] ?? 0);
    const kind = cellText(e['Kind']);
    return [
        hrDate(cellText(e['EntryDate'])),
        accountName(accounts, e['AccountID']),
        kind === 'transfer' ? accountName(accounts, e['ToAccountID']) : '',
        KIND_WORDS_HR[kind] ?? kind,
        cellText(e['TypeNameHr']) || cellText(e['Type']),
        eurText(cents),
        kind === 'in' ? eurText(cents) : '',
        kind === 'out' ? eurText(cents) : '',
        cellText(e['Description']),
        cellText(e['PartnerName']),
        cellText(e['PartnerOib']),
        cellText(e['DocumentNo']),
        cashDocLabel(e['CashDocKind'], e['CashDocNo'], e['CashDocYear']),
        cellText(e['MemberNo']),
        cellText(e['MemberName']),
        SOURCE_WORDS_HR[cellText(e['Source'])] ?? cellText(e['Source']),
        STATUS_WORDS_HR[cellText(e['Status'])] ?? cellText(e['Status']),
        e['StornoOfEntryID'] ? String(e['StornoOfEntryID']) : '',
        e['StornoByEntryID'] ? String(e['StornoByEntryID']) : '',
        cellText(e['StornoReason']),
        cellText(e['BankRef']),
        (paths?.get(Number(e['EntryID'])) ?? []).join(', '),
        cellText(e['CreatedByName']),
        cellText(e['CreatedAt']),
        String(e['EntryID'] ?? ''),
    ];
}

export function treasuryCsv(i: ExportInput): Buffer {
    const lines = [EXPORT_COLUMNS.join(';'), ...i.entries.map((e) => exportCells(e, i.accounts, i.paths).map(csvCell).join(';'))];
    return Buffer.from(`﻿${lines.join('\r\n')}\r\n`, 'utf8');
}

const AMOUNT_COLS = new Set([5, 6, 7]);
const NUMBER_COLS = new Set([13, 17, 18, 24]);

export async function treasuryXlsx(i: ExportInput): Promise<Buffer> {
    const text = (v: string, bold = false): Record<string, unknown> => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });
    const clubLine = [cellText(i.club['LegalName']) || cellText(i.club['ShortName']), i.club['Oib'] ? `OIB ${cellText(i.club['Oib'])}` : '',
        i.club['RnoNumber'] ? `RNO ${cellText(i.club['RnoNumber'])}` : ''].filter(Boolean).join(' · ');
    const data = [
        [text(`${clubLine}: unosi blagajne`, true)],
        [text(`Razdoblje ${hrDate(i.from)} – ${hrDate(i.to)}. Ispisano ${hrDate(i.printedOn)}. Prijenosi između blagajne i računa nisu ni primici ni izdaci; storno je isti unos s negativnim iznosom.`)],
        [],
        EXPORT_COLUMNS.map((h) => text(h, true)),
        ...i.entries.map((e) => exportCells(e, i.accounts, i.paths).map((c, k) => {
            if (AMOUNT_COLS.has(k)) return c === '' ? null : { value: Number(c.replace(',', '.')), type: Number, format: '#,##0.00' };
            if (NUMBER_COLS.has(k) && /^\d+$/.test(c)) return { value: Number(c), type: Number };
            return { value: safeCell(c), type: String };
        })),
    ];
    return writeXlsxFile(data as never, {
        sheet: 'Blagajna',
        columns: [11, 26, 26, 10, 20, 12, 12, 12, 36, 26, 13, 16, 12, 9, 22, 14, 14, 9, 9, 24, 18, 30, 18, 16, 8].map((width) => ({ width })),
        stickyRowsCount: 4,
    } as never).toBuffer();
}

/** The attachments' paths inside the ZIP: prilozi/<date>_<entry>_<n>_<file name>, unique. */
export function attachmentPaths(entries: Row[], files: Row[]): { byEntry: Map<number, string[]>; byFile: Map<number, string> } {
    const day = new Map(entries.map((e) => [Number(e['EntryID']), cellText(e['EntryDate'])]));
    const byEntry = new Map<number, string[]>(); const byFile = new Map<number, string>();
    const seen = new Set<string>();
    for (const f of files) {
        const entry = Number(f['EntryID']);
        const n = (byEntry.get(entry)?.length ?? 0) + 1;
        let path = `prilozi/${day.get(entry) ?? ''}_${String(entry)}_${String(n)}_${zipSafe(cellText(f['FileName']) || 'prilog', 70)}`;
        while (seen.has(path)) path = path.replace(/(\.[^.]+)?$/, (m) => `_${m}`);
        seen.add(path);
        byFile.set(Number(f['FileID']), path);
        byEntry.set(entry, [...(byEntry.get(entry) ?? []), path]);
    }
    return { byEntry, byFile };
}

const README = (i: ExportInput, missing: number): string => [
    `Na Terenu · Blagajna · ${cellText(i.club['LegalName']) || cellText(i.club['ShortName'])}`,
    `Razdoblje: ${hrDate(i.from)} – ${hrDate(i.to)} (ispisano ${hrDate(i.printedOn)})`,
    '',
    'unosi.csv   svi unosi razdoblja (odvojeno točkom-zarezom, UTF-8, decimalni zarez)',
    'unosi.xlsx  isti unosi u Excelu',
    'prilozi/    računi i dokumenti uz unose (stupac "Prilozi" navodi koji pripada kojem unosu)',
    '',
    'Primitak = prihod kluba, izdatak = rashod; prijenos između blagajne i bankovnog računa nije ni jedno ni drugo.',
    'Storno je isti unos s negativnim iznosom i navodi unos koji stornira; oba ostaju.',
    'Uplatnice (U-) i isplatnice (I-) blagajne numerirane su po godini bez praznina.',
    'Vrste izdataka su nacrt popisa koji potvrđuje knjigovođa kluba.',
    missing > 0 ? `\nNAPOMENA: ${String(missing)} prilog(a) nije bilo moguće pročitati iz pohrane.` : '',
].join('\r\n');

/**
 * The ZIP, streamed: the CSV and the Excel (built first), then each attachment read from the private store when its turn
 * comes, one at a time. `open(key)` returns the file's stream (null = missing: a note in its place and in the readme, never a broken ZIP).
 */
export async function treasuryZip(i: ExportInput, open: (key: string) => Promise<Readable | null>): Promise<Readable> {
    const { byEntry, byFile } = attachmentPaths(i.entries, i.files);
    const input = { ...i, paths: byEntry };
    const csv = treasuryCsv(input);
    const xlsx = await treasuryXlsx(input);
    const zip = new ZipFile();
    const madeAt = new Date();
    zip.addBuffer(csv, 'unosi.csv', { mtime: madeAt, compress: true });
    zip.addBuffer(xlsx, 'unosi.xlsx', { mtime: madeAt, compress: false });
    const missing: string[] = [];
    for (const f of i.files) {
        const path = byFile.get(Number(f['FileID']));
        if (!path) continue;
        const mime = cellText(f['MimeType']);
        const key = cellText(f['S3Key']);
        // one attachment open at a time: read from the store when its turn in the ZIP comes
        zip.addReadStreamLazy(path, { mtime: madeAt, compress: !(mime.startsWith('image/') || mime === 'application/pdf') }, (cb) => {
            open(key).then((stream) => {
                if (stream) { cb(null, stream); return; }
                missing.push(path);
                cb(null, Readable.from([Buffer.from(`Ova datoteka nije pronađena u pohrani kad je izvoz izrađen (${cellText(f['FileName'])}).\r\n`, 'utf8')]));
            }).catch((err: unknown) => cb(err, Readable.from([])));
        });
    }
    // the readme last: by its turn every attachment before it has been read, so it knows what was missing
    zip.addReadStreamLazy('PROCITAJ-ME.txt', { mtime: madeAt, compress: true }, (cb) => {
        cb(null, Readable.from([Buffer.from(README(input, missing.length), 'utf8')]));
    });
    zip.end();
    const out = new PassThrough();
    (zip.outputStream as Readable).pipe(out);
    return out;
}
