import writeXlsxFile from 'write-excel-file/node';

import { hrDate, safeCell } from '../members/memberRules';
import { debtorsCells } from './dunningRules';

/**
 * THE DEBTORS AS AN EXCEL FILE (PLAN §4.6 step 4; task 15): the treasurer's and the president's list -- who owes what,
 * since when, the last reminder -- drawn when asked for and never stored. Croatian (a file the club keeps). The pause's
 * REASON is not in it. Every text cell goes through safeCell (PLAN §5.12: a cell that starts with = + - @ is text);
 * the member number, the days and the count are numbers, the amounts numbers in euro.
 */
export interface DebtorsExportInput { clubName: string; groupName: string; printedOn: string; rows: Record<string, unknown>[] }

export const debtorsFileBase = (shortName: string, groupName: string, day: string): string =>
    `Duznici ${shortName}${groupName ? ` ${groupName}` : ''} ${day}`;

const NUMBER_COLS = new Set([0, 6, 10]);
const EURO_COLS = new Set([3, 4]);

export async function debtorsXlsx(i: DebtorsExportInput): Promise<Buffer> {
    const text = (v: string, bold = false): Record<string, unknown> => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });
    const cells = debtorsCells(i.rows);
    const data = [
        [text(`${i.clubName}: dužnici${i.groupName ? ` (${i.groupName})` : ''}`, true)],
        [text(`Stanje na dan ${hrDate(i.printedOn)} Dužnik = član s dospjelim, a neplaćenim zaduženjem.`)],
        [],
        cells.header.map((h) => text(h, true)),
        ...cells.rows.map((r, n) => r.map((c, k) => {
            if (NUMBER_COLS.has(k) && /^\d+$/.test(c)) return { value: Number(c), type: Number };
            if (EURO_COLS.has(k)) return { value: Number(i.rows[n][k === 3 ? 'BalanceCents' : 'OverdueCents'] ?? 0) / 100, type: Number, format: '#,##0.00' };
            return { value: c, type: String };
        })),
    ];
    return writeXlsxFile(data as never, {
        sheet: 'Dužnici',
        columns: [8, 28, 20, 12, 12, 13, 7, 11, 15, 22, 11, 13, 12].map((width) => ({ width })),
        stickyRowsCount: 4,
    } as never).toBuffer();
}
