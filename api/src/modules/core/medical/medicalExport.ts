import writeXlsxFile from 'write-excel-file/node';

import { safeCell } from '../members/memberRules';
import { dayText, hrDay } from './medicalRules';

/**
 * THE MEDICAL CERTIFICATES LIST AS AN EXCEL FILE (PLAN §4.11 step 7: "per group, with export"; task 20) -- drawn from
 * ClubMedicalList with _Export 1 (which LOGS the export as the sensitive-data log's 'export') and never stored. Croatian
 * (a file the club keeps). ONLY DATES AND THE TICK: there is nothing else to export. Every text cell goes through
 * safeCell (PLAN §5.12).
 */
export interface MedicalExportInput {
    clubName: string;
    groupName: string;
    day: string;
    members: Record<string, unknown>[];
}

export const STATUS_HR: Record<string, string> = { valid: 'vrijedi', expiring: 'uskoro istječe', expired: 'istekla', missing: 'nema je' };

export const medicalFileBase = (clubName: string, groupName: string, day: string): string =>
    `Lijecnicke svjedodzbe ${clubName}${groupName ? ` ${groupName}` : ''} ${day}`;

/** The grid as rows of plain values (the spec reads it without a file). */
export function medicalGrid(i: MedicalExportInput): { header: string[]; rows: Array<Array<string | number | null>> } {
    const header = ['Br.', 'Prezime', 'Ime', 'Grupe', 'Status', 'Pregled', 'Vrijedi do', 'Potrebna do', 'Dana', 'Unio roditelj', 'Privola roditelja'];
    const rows = i.members.map((m) => [
        Number(m['MemberNo'] ?? 0) || null, String(m['Surname'] ?? ''), String(m['Name'] ?? ''), String(m['Groups'] ?? ''),
        STATUS_HR[String(m['Status'])] ?? String(m['Status'] ?? ''),
        hrDay(dayText(m['ExamDate'])), hrDay(dayText(m['FitUntil'])), hrDay(dayText(m['DueBy'])),
        m['DaysLeft'] === null || m['DaysLeft'] === undefined ? null : Number(m['DaysLeft']),
        Number(m['Unconfirmed'] ?? 0) === 1 ? 'da' : '',
        Number(m['ConsentMissing'] ?? 0) === 1 ? 'nije predana' : '',
    ]);
    return { header, rows };
}

export async function medicalXlsx(i: MedicalExportInput): Promise<Buffer> {
    const text = (v: string, bold = false): Record<string, unknown> => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });
    const cell = (v: string | number | null): Record<string, unknown> | null =>
        (v === null || v === '' ? null : typeof v === 'number' ? { value: v, type: Number } : { value: safeCell(v), type: String });
    const g = medicalGrid(i);
    const data = [
        [text(`${i.clubName}: liječničke svjedodžbe${i.groupName ? `, ${i.groupName}` : ''}, stanje ${hrDay(i.day)}`, true)],
        [text('Samo datumi: bez dijagnoze, bez ograničenja, bez skenova (Zakon o sportu čl. 15; Pravilnik NN 27/2026). Svako preuzimanje bilježi se u evidenciji uvida.')],
        [],
        g.header.map((h) => text(h, true)),
        ...g.rows.map((r) => r.map((v) => cell(v))),
    ];
    return writeXlsxFile(data as never, {
        sheet: 'Svjedodžbe',
        columns: [6, 18, 14, 16, 14, 12, 12, 12, 7, 12, 16].map((width) => ({ width })),
        stickyRowsCount: 4,
        stickyColumnsCount: 3,
    } as never).toBuffer();
}
