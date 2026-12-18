import writeXlsxFile from 'write-excel-file/node';

import { hrDate, safeCell } from './memberRules';
import { OverviewRow, PURPOSE_HR, STATE_HR } from './signupRules';

/**
 * THE BOARD'S CONSENTS OVERVIEW AS AN EXCEL FILE (task 11): one row per current member, one column per purpose with
 * "da" / "ne" / empty and the date it was signed, and how many are missing. Drawn when asked for and never stored.
 * Croatian whatever the reader's language (a file the club keeps). Every text cell goes through safeCell (PLAN §5.12).
 */
export interface ConsentsExportInput { clubName: string; groupName: string; printedOn: string; purposes: string[]; rows: OverviewRow[]; draft: boolean }

export const consentsFileBase = (shortName: string, groupName: string, day: string): string =>
    `Privole ${shortName}${groupName ? ` ${groupName}` : ''} ${day}`;

const dayOfCell = (v: unknown): string => {
    if (typeof v === 'string') return hrDate(v.slice(0, 10));
    if (v instanceof Date && !Number.isNaN(v.getTime())) return hrDate(`${String(v.getFullYear())}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`);
    return '';
};

/** The header row and the rows, as texts (the spec reads these). */
export function consentsCells(i: ConsentsExportInput): { header: string[]; rows: string[][] } {
    const header = ['Čl. br.', 'Prezime i ime', 'Datum rođenja', 'Grupe', 'Može potpisati', ...i.purposes.flatMap((p) => [PURPOSE_HR[p] ?? p, 'Datum']), 'Nedostaje'];
    const rows = i.rows.map((r) => [
        String(r.MemberNo), `${r.Surname} ${r.Name}`.trim(), dayOfCell(r.BirthDate), r.Groups, Number(r.CanSign) === 1 ? 'da' : 'ne',
        ...i.purposes.flatMap((p) => {
            const s = r.States.find((x) => x.Purpose === p);
            return [s ? `${STATE_HR[s.State]}${s.Outdated === 1 ? ' (stari tekst)' : ''}` : '', s && s.State !== 'none' ? dayOfCell(s.SignedAt) : ''];
        }),
        String(r.Missing),
    ]);
    return { header, rows };
}

export async function consentsXlsx(i: ConsentsExportInput): Promise<Buffer> {
    const text = (v: string, bold = false): Record<string, unknown> => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });
    const cells = consentsCells(i);
    const data = [
        [text(`${i.clubName}: privole članova${i.groupName ? ` (${i.groupName})` : ''}`, true)],
        [text(`Stanje na dan ${hrDate(i.printedOn)}. Za svaku svrhu vrijedi zadnji zapis; prazno = nitko još nije odgovorio.${i.draft ? ' Tekstovi privola su nacrt.' : ''}`)],
        [],
        cells.header.map((h) => text(h, true)),
        ...cells.rows.map((r) => r.map((c, k) => (k === 0 || k === r.length - 1 ? { value: Number(c), type: Number } : text(c)))),
    ];
    return writeXlsxFile(data as never, {
        sheet: 'Privole',
        columns: [8, 30, 14, 20, 14, ...i.purposes.flatMap(() => [22, 12]), 11].map((width) => ({ width })),
        stickyRowsCount: 4,
    } as never).toBuffer();
}
