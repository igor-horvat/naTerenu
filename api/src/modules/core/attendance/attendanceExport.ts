import writeXlsxFile from 'write-excel-file/node';

import { hrDate, safeCell } from '../members/memberRules';
import { type AttendanceStatus, cellLetter, countRows } from './attendanceRules';

/**
 * ONE GROUP'S ATTENDANCE FOR A PERIOD AS AN EXCEL FILE (PLAN §4.8 step 4: "Excel export per group and period", the players
 * by the dates; task 17) -- drawn from ClubAttendanceExport when asked for and never stored. Croatian (a file the club
 * keeps, e.g. for a grant). The rows are the group's players (then the guests who came), the columns the group's sheets
 * in date order, a cell per mark (P prisutan, K kasni, I ispričan, O odsutan, G gost iz druge grupe; empty = not on that
 * sheet), then the player's sums and THE PERCENT (attendanceRules.ts countRows: the same as every screen). Under them the
 * coaches present per session with their sessions and hours. Every text cell goes through safeCell (PLAN §5.12).
 */
export interface AttendanceExportInput {
    clubName: string;
    groupName: string;
    from: string;
    to: string;
    sheets: Record<string, unknown>[];
    players: Record<string, unknown>[];
    cells: Record<string, unknown>[];
    coaches: Record<string, unknown>[];
}

const KIND_HR: Record<string, string> = { training: 'Trening', match: 'Utakmica', tournament: 'Turnir', camp: 'Kamp', meeting: 'Sastanak', other: 'Događaj' };

export const attendanceFileBase = (shortName: string, groupName: string, from: string, to: string): string =>
    `Evidencija dolazaka ${shortName} ${groupName} ${from} ${to}`;

const dayOf = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 10) : v instanceof Date ? v.toISOString().slice(0, 10) : '');
const sheetKey = (eventID: unknown, day: unknown): string => `${String(eventID)}|${dayOf(day)}`;

/** The grid as rows of plain values (the spec reads it without a file). */
export function attendanceGrid(i: AttendanceExportInput): { header: string[]; rows: Array<Array<string | number | null>>; coachRows: Array<Array<string | number | null>> } {
    const cols = i.sheets.map((s) => ({ key: sheetKey(s['EventID'], s['OccurDate']), label: `${hrDate(dayOf(s['Day'])).slice(0, 6)} ${KIND_HR[String(s['Kind'])] ?? ''}`.trim() }));
    const byMember = new Map<string, Map<string, { Status: AttendanceStatus; Guest: number }>>();
    for (const c of i.cells) {
        const m = String(c['MemberID']);
        if (!byMember.has(m)) byMember.set(m, new Map());
        byMember.get(m)?.set(sheetKey(c['EventID'], c['OccurDate']), { Status: String(c['Status']) as AttendanceStatus, Guest: Number(c['Guest'] ?? 0) });
    }
    const header = ['Br.', 'Prezime', 'Ime', ...cols.map((c) => c.label), 'P', 'K', 'I', 'O', 'G', '%'];
    const rows = i.players.map((p) => {
        const marks = byMember.get(String(p['MemberID'])) ?? new Map();
        const k = countRows([...marks.values()]);
        return [
            Number(p['MemberNo'] ?? 0) || null, String(p['Surname'] ?? ''), String(p['Name'] ?? ''),
            ...cols.map((c) => { const x = marks.get(c.key); return x ? cellLetter(x.Status, x.Guest) : ''; }),
            k.Present, k.Late, k.Excused, k.Absent, k.Guest, k.Percent,
        ];
    });
    const coachNames = [...new Set(i.coaches.map((c) => String(c['CoachName'] ?? '')))].sort((a, b) => a.localeCompare(b, 'hr'));
    const coachRows = coachNames.map((name) => {
        const mine = i.coaches.filter((c) => String(c['CoachName'] ?? '') === name);
        const present = new Set(mine.filter((c) => c['Status'] === 'present').map((c) => sheetKey(c['EventID'], c['OccurDate'])));
        const minutes = mine.filter((c) => c['Status'] === 'present').reduce((n, c) => n + Number(c['Minutes'] ?? 0), 0);
        return [null, name, 'trener', ...cols.map((c) => (present.has(c.key) ? 'P' : '')), present.size, null, null, null, null, Math.round(minutes / 6) / 10];
    });
    return { header, rows, coachRows };
}

export async function attendanceXlsx(i: AttendanceExportInput): Promise<Buffer> {
    const text = (v: string, bold = false): Record<string, unknown> => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });
    const cell = (v: string | number | null): Record<string, unknown> | null =>
        (v === null || v === '' ? null : typeof v === 'number' ? { value: v, type: Number } : { value: safeCell(v), type: String, align: 'center' });
    const g = attendanceGrid(i);
    const data = [
        [text(`${i.clubName}: evidencija dolazaka, ${i.groupName}`, true)],
        [text(`Razdoblje ${hrDate(i.from)} – ${hrDate(i.to)} P = prisutan, K = kasni, I = ispričan, O = odsutan, G = gost iz druge grupe. Postotak = (P + K) / (P + K + O); ispričani se ne broje.`)],
        [],
        g.header.map((h) => text(h, true)),
        ...g.rows.map((r) => r.map((v, k) => (k === 1 || k === 2 ? text(String(v ?? '')) : cell(v)))),
        ...(g.coachRows.length ? [[], [text('Treneri prisutni (termini, sati u zadnjem stupcu)', true)], ...g.coachRows.map((r) => r.map((v, k) => (k === 1 || k === 2 ? text(String(v ?? '')) : cell(v))))] : []),
    ];
    return writeXlsxFile(data as never, {
        sheet: 'Evidencija',
        columns: [6, 18, 14, ...i.sheets.map(() => 10), 5, 5, 5, 5, 5, 6].map((width) => ({ width })),
        stickyRowsCount: 4,
        stickyColumnsCount: 3,
    } as never).toBuffer();
}
