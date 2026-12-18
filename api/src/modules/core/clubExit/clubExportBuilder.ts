import { HttpException, Logger } from '@nestjs/common';
import { Readable } from 'stream';
import writeXlsxFile from 'write-excel-file/node';
import { ZipFile } from 'yazl';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { PdfService } from '../../../common/pdf/pdf.service';
import { S3Service } from '../../../common/s3/s3.service';
import { buildBooks } from '../books/booksModel';
import { renderBookPdf } from '../books/booksPdf';
import { renderBookXlsx } from '../books/booksXlsx';
import { BOOKS } from '../books/definitions';
import { renderRegisterPdf, renderRegisterXlsx } from '../glas/glasExport';
import { type RegisterRow, registerPdf, registerXlsx } from '../members/membersRegister';
import { dayOf, memberOibScope } from '../members/memberRules';
import { attachmentPaths, treasuryCsv, treasuryXlsx } from '../treasury/treasuryExport';
import { treasuryOibScope } from '../treasury/treasuryRules';
import { ClubExitService } from './clubExit.service';
import { EXPORT_KEEP_DAYS, asciiName, exportFileName, exportKey, filePaths, partCsv, partSheet, readmeText } from './clubExitRules';
import { EXPORT_PARTS, type ExportPart, XLSX_NAME, partCsvName } from './clubExportParts';


export interface ExportJob {
    ExportID: number; ClubID: number; Kind: string; WithSensitive: number; RequestedByUserID: number | null; RequestedByName: string; ShortName: string;
}

export interface BuiltExport {
    key: string; fileName: string; size: number;
    contents: { parts: Record<string, number>; pdfs: string[]; files: number; missing: number; treasuryYears: number[]; bookYears: number[]; withSensitive: boolean };
}

/** An HttpException's code (a proc's refusal), else the export's generic failure. */
export const exportErrorCode = (err: unknown): number => {
    const n = Number(err instanceof HttpException ? err.message : NaN);
    return Number.isInteger(n) && n > 0 ? n : 118007;
};

/** The refusals a part may meet that leave it out of the ZIP with a note (the plan gate, double-entry books), not the whole export. */
const SKIPPABLE = new Set([117401, 117951, 117952, 117978, 117002]);

/**
 * ONE CLUB'S EXPORT (task 26; PLAN §3.1 "the club gets a full export ... in one ZIP"), made by ClubExportWorker in the background:
 * ClubExportData's sets as CSV + one workbook (clubExportParts.ts), and AS THE REQUESTER through the modules' own procs: the statutory
 * members list (PDF + Excel), the treasury per year (the accountant's CSV + Excel with the attachments), the two books per year (a
 * single-entry club; "Nacrt" while the accountant's confirmation is missing), the register of decisions (PDF + Excel); the decisions'
 * and announcements' stored files; PROCITAJ-ME.txt last (it knows what was missing). OIBs are opened here with the club's key, for the
 * president (the members list is the club's statutory record with them). NEVER A CHAT TEXT. Held in memory (a club's records are
 * small) and stored privately under club-exports/<ClubID>/.
 */
export async function buildClubExport(
    deps: { svc: ClubExitService; s3: S3Service; pdfs: PdfService; crypto: FieldCryptoService; logger: Logger }, requestID: string, job: ExportJob,
): Promise<BuiltExport> {
    const { svc, s3, pdfs, crypto, logger } = deps;
    if (!s3.isEnabled()) throw new HttpException('118006', 406);
    const user = Number(job.RequestedByUserID ?? 0);
    if (!user) throw new HttpException('118008', 406);
    const clubID = Number(job.ClubID);
    const today = zagrebToday();
    const notes: string[] = [];

    const d = (await svc.data(requestID, Number(job.ExportID)))['data'];
    const meta = pickRow(d, 'meta') ?? {};
    const withSensitive = Number(meta['WithSensitive'] ?? 0) === 1;
    const club = { LegalName: cellText(meta['LegalName']), ShortName: cellText(meta['ShortName']) || job.ShortName, Oib: cellText(meta['Oib']),
        Address: cellText(meta['Address']), PostalCode: cellText(meta['PostalCode']), City: cellText(meta['City']) };
    const oibScope = memberOibScope(clubID);

    // ---- the parts ------------------------------------------------------------------------------------------------------------
    const parts: ExportPart[] = EXPORT_PARTS.filter((p) => !p.sensitive || withSensitive);
    const rowsOf = parts.map((p) => {
        const rows = pickSet(d, p.set);
        if (p.set !== 'members') return rows;
        // the club's own key opens the OIB: the president's statutory record (an unreadable one stays empty)
        return rows.map(({ OibEnc: enc, ...rest }) => ({ ...rest, Oib: enc ? (crypto.decrypt(oibScope, enc) ?? '') : '' }));
    });
    const out: { path: string; buf: Buffer }[] = [];
    parts.forEach((p, i) => out.push({ path: partCsvName(i, p), buf: partCsv(p, rowsOf[i]) }));
    out.push({ path: XLSX_NAME, buf: await writeXlsxFile(parts.map((p, i) => partSheet(p, rowsOf[i])) as never).toBuffer() });

    // ---- the statutory members list (PDF + Excel), as the president reads it ---------------------------------------------------
    const pdfNames: string[] = [];
    try {
        const r = (await svc.register(requestID, user, clubID, today))['data'];
        const rows: RegisterRow[] = pickSet(r, 'register').map((x) => ({
            Name: cellText(x['Name']), Surname: cellText(x['Surname']), Oib: crypto.decrypt(oibScope, x['OibEnc']) ?? '',
            BirthDate: dayOf(x['BirthDate']), JoinedDate: dayOf(x['JoinedDate']), Category: cellText(x['Category']), LeftDate: dayOf(x['LeftDate']),
        }));
        const input = { club, rows, onDate: today, withFormer: true, printedOn: today };
        out.push({ path: `popis-clanova/Popis-clanova-${today}.pdf`, buf: await registerPdf(pdfs, input) });
        out.push({ path: `popis-clanova/Popis-clanova-${today}.xlsx`, buf: await registerXlsx(input) });
        pdfNames.push('popis članova');
    } catch (err) {
        if (!SKIPPABLE.has(exportErrorCode(err))) throw err;
        notes.push(`popis članova nije izrađen (${String(exportErrorCode(err))})`);
    }

    // ---- the treasury and the books, one calendar year at a time ---------------------------------------------------------------
    const firstYear = Math.max(2000, Number(meta['FirstTreasuryYear'] ?? today.slice(0, 4)) || Number(today.slice(0, 4)));
    const lastYear = Number(today.slice(0, 4));
    const treasuryYears: number[] = []; const bookYears: number[] = [];
    const lazy: { path: string; key: string; label: string; compress: boolean }[] = [];
    for (let y = firstYear; y <= lastYear; y++) {
        const from = `${String(y)}-01-01`; const to = y === lastYear ? today : `${String(y)}-12-31`;
        try {
            const t = (await svc.treasury(requestID, user, clubID, from, to))['data'];
            const entries = pickSet(t, 'entries').map((e) => {
                const { PartnerOibEnc: enc, ...rest } = e;
                return { ...rest, PartnerOib: enc ? (crypto.decrypt(treasuryOibScope(clubID), enc) ?? '') : null };
            });
            if (entries.length > 0) {
                const files = pickSet(t, 'files');
                const { byEntry, byFile } = attachmentPaths(entries, files);
                const input = { club: pickRow(t, 'club') ?? club, accounts: pickSet(t, 'accounts'), entries, files, from, to, printedOn: today, paths: byEntry };
                out.push({ path: `blagajna/${String(y)}/unosi-${String(y)}.csv`, buf: treasuryCsv(input) });
                out.push({ path: `blagajna/${String(y)}/unosi-${String(y)}.xlsx`, buf: await treasuryXlsx(input) });
                for (const f of files) {
                    const p = byFile.get(Number(f['FileID']));
                    const mime = cellText(f['MimeType']);
                    if (p) lazy.push({ path: `blagajna/${String(y)}/${p}`, key: cellText(f['S3Key']), label: cellText(f['FileName']), compress: !(mime.startsWith('image/') || mime === 'application/pdf') });
                }
                treasuryYears.push(y);
            }
        } catch (err) {
            if (!SKIPPABLE.has(exportErrorCode(err))) throw err;
            notes.push(`blagajna ${String(y)}. nije izvezena (${String(exportErrorCode(err))})`);
        }
        if (Number(meta['OffersBooks'] ?? 0) !== 1) continue;
        try {
            const m = buildBooks((await svc.books(requestID, user, clubID, from, to))['data'], from, to, 'hr');
            if (m.cash.rows.length + m.receipts.rows.length === 0) continue;
            for (const id of ['cash', 'receipts'] as const) {
                const def = BOOKS[id];
                const opts = { draft: !m.confirmed[id].confirmed, printedOn: today };
                const base = `knjige/${String(y)}/${asciiName(def.fileHr, 40)}-${String(y)}`;
                out.push({ path: `${base}.pdf`, buf: await renderBookPdf(pdfs, def, m, opts) });
                out.push({ path: `${base}.xlsx`, buf: await renderBookXlsx(def, m, opts) });
            }
            bookYears.push(y);
        } catch (err) {
            if (!SKIPPABLE.has(exportErrorCode(err))) throw err;
            notes.push(`knjige za ${String(y)}. nisu izrađene (${String(exportErrorCode(err))})`);
        }
    }
    if (bookYears.length) pdfNames.push(`knjige ${bookYears.join(', ')}`);
    if (Number(meta['OffersBooks'] ?? 0) !== 1) notes.push('knjige (blagajne, primitaka i izdataka) se ne izrađuju: klub nije u jednostavnom knjigovodstvu');

    // ---- the register of decisions ----------------------------------------------------------------------------------------------
    try {
        const g = (await svc.decisions(requestID, user, clubID))['data'];
        const decisions = pickSet(g, 'decisions');
        if (decisions.length > 0) {
            const input = { club: pickRow(g, 'club') ?? club, decisions, year: 0, lang: 'hr' as const, today };
            out.push({ path: 'odluke/Knjiga-odluka.pdf', buf: await renderRegisterPdf(pdfs, input) });
            out.push({ path: 'odluke/Knjiga-odluka.xlsx', buf: await renderRegisterXlsx(input) });
            pdfNames.push('knjiga odluka');
        }
    } catch (err) {
        if (!SKIPPABLE.has(exportErrorCode(err))) throw err;
        notes.push(`knjiga odluka nije izrađena (${String(exportErrorCode(err))})`);
    }

    // ---- the stored files of decisions and announcements ------------------------------------------------------------------------
    const stored = pickSet(d, 'files');
    filePaths(stored).forEach((p, i) => {
        const name = cellText(stored[i]['FileName']).toLowerCase();
        lazy.push({ path: p, key: cellText(stored[i]['S3Key']), label: cellText(stored[i]['FileName']), compress: !/\.(pdf|jpe?g|png|heic|webp|zip)$/.test(name) });
    });

    // ---- the ZIP, into memory, then into storage ----------------------------------------------------------------------------------
    const zip = new ZipFile();
    const madeAt = new Date();
    for (const o of out) zip.addBuffer(o.buf, o.path, { mtime: madeAt, compress: !/\.(xlsx|pdf)$/.test(o.path) });
    const missing: string[] = [];
    for (const f of lazy) {
        zip.addReadStreamLazy(f.path, { mtime: madeAt, compress: f.compress }, (cb) => {
            s3.getStream(f.key, requestID).then((stream) => {
                if (stream) { cb(null, stream); return; }
                missing.push(f.path);
                logger.warn({ requestID, message: `|club export ${String(job.ExportID)}: a stored file is missing` });
                cb(null, Readable.from([Buffer.from(`Ova datoteka nije pronađena u spremištu kad je izvoz izrađen (${f.label}).\r\n`, 'utf8')]));
            }).catch((err: unknown) => cb(err as Error, Readable.from([])));
        });
    }
    zip.addReadStreamLazy('PROCITAJ-ME.txt', { mtime: madeAt, compress: true }, (cb) => {
        cb(null, Readable.from([readmeText({
            club: meta, kind: job.Kind, requestedBy: cellText(meta['RequestedByName']) || job.RequestedByName, madeAt, withSensitive, keepDays: EXPORT_KEEP_DAYS,
            parts: parts.map((p, i) => ({ part: p, rows: rowsOf[i].length })), pdfs: pdfNames, files: lazy.length, missing, notes,
        })]));
    });
    zip.end();
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
        const s = zip.outputStream as Readable;
        s.on('data', (c: Buffer) => chunks.push(c));
        s.on('end', () => resolve());
        s.on('error', reject);
    });
    const buf = Buffer.concat(chunks);
    const key = exportKey(clubID);
    if (!(await s3.putPrivate(key, buf, 'application/zip', requestID))) throw new HttpException('118006', 406);
    logger.log({ requestID, message: `|club export ${String(job.ExportID)} stored: ${String(buf.length)} bytes, ${String(parts.length)} parts, ${String(lazy.length)} files (${String(missing.length)} missing)` });
    return {
        key, fileName: exportFileName(club.ShortName, today, job.Kind), size: buf.length,
        contents: {
            parts: Object.fromEntries(parts.map((p, i) => [p.file, rowsOf[i].length])), pdfs: pdfNames, files: lazy.length, missing: missing.length,
            treasuryYears, bookYears, withSensitive,
        },
    };
}
