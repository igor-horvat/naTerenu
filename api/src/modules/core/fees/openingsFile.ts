import writeXlsxFile from 'write-excel-file/node';

import { safeCell } from '../members/memberRules';

/**
 * THE OPENING BALANCES' TEMPLATE (PLAN §4.3 step 5; task 12): the club's current members by number, with an empty
 * amount to fill in -- above zero = the member owes, below zero = the club owes the member (a credit), empty = nothing.
 * Every cell through safeCell (PLAN §5.12): the names came from somebody's file once.
 */
export const OPENINGS_TEMPLATE_NAME = 'Početna stanja članova.xlsx';

const text = (v: string, bold = false): Record<string, unknown> => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });

export async function openingsTemplateXlsx(members: ReadonlyArray<{ MemberNo: number; Name: string; Surname: string }>): Promise<Buffer> {
    const sheet = [
        [text('Članski broj', true), text('Ime i prezime', true), text('Iznos (EUR)', true)],
        ...members.map((m) => [{ value: m.MemberNo, type: Number }, text(`${m.Name} ${m.Surname}`.trim()), text('')]),
    ];
    const hints = [
        [text('Stupac', true), text('Što upisati', true)],
        [text('Članski broj'), text('Broj člana u klubu. Po njemu se redak povezuje s članom; ne mijenjajte ga.')],
        [text('Ime i prezime'), text('Samo za čitanje: aplikacija ga ne uvozi.')],
        [text('Iznos (EUR)'), text('Koliko član duguje klubu na dan početnog stanja, npr. 35,00. Ako klub duguje članu (pretplata), upišite iznos s minusom, npr. -15,00. Prazno ili 0 = bez početnog stanja.')],
        [text(''), text('')],
        [text('Napomena'), text('Svaki član može imati jedno početno stanje. Uvoz ništa ne šalje roditeljima.')],
    ];
    return writeXlsxFile([
        { data: sheet, sheet: 'Početna stanja', columns: [{ width: 14 }, { width: 34 }, { width: 16 }], stickyRowsCount: 1 },
        { data: hints, sheet: 'Upute', columns: [{ width: 18 }, { width: 110 }] },
    ] as never).toBuffer();
}
