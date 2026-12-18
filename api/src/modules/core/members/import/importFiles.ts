import writeXlsxFile from 'write-excel-file/node';

import { safeCell } from '../memberRules';
import { type RefusedRow } from './importCheck';
import { TEMPLATE_COLUMNS } from './importColumns';

/**
 * THE FILES THE IMPORT HANDS OUT (task 09): the template (headers the import guesses, one example row, a sheet of
 * hints) and a batch's refused rows (the file's own cells with the reason beside them). Excel through write-excel-file,
 * as the members list. EVERY CELL goes through safeCell (PLAN §5.12): a cell that starts with = + - or @ came from
 * somebody's file and would run as a formula when the secretary opens ours.
 */

const text = (v: string, bold = false): Record<string, unknown> => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });

export const TEMPLATE_FILE_NAME = 'Predložak uvoza članova.xlsx';

export async function importTemplateXlsx(): Promise<Buffer> {
    const sheet = [
        TEMPLATE_COLUMNS.map((c) => text(c.header, true)),
        TEMPLATE_COLUMNS.map((c) => text(c.example)),
    ];
    const hints = [
        [text('Stupac', true), text('Što upisati', true)],
        ...TEMPLATE_COLUMNS.map((c) => [text(c.header), text(c.hint)]),
        [text(''), text('')],
        [text('Napomena'), text('Jedan redak = jedan član. Obavezno je samo ime; sve ostalo smije ostati prazno i može se dopuniti kasnije. '
            + 'Primjer u listu "Članovi" zamijenite svojim podacima. Uvoz ništa ne šalje roditeljima.')],
        [text(''), text('Stupce smijete preimenovati, izbrisati ili im promijeniti redoslijed: prije uvoza birate što je koji stupac, i taj se izbor pamti.')],
    ];
    return writeXlsxFile([
        { data: sheet, sheet: 'Članovi', columns: TEMPLATE_COLUMNS.map((c) => ({ width: c.width })), stickyRowsCount: 1 },
        { data: hints, sheet: 'Upute', columns: [{ width: 22 }, { width: 110 }] },
    ] as never).toBuffer();
}

/** Why a row was refused or what was left out of it, in Croatian (the file is the club's paper, like the members list). */
const REASON_HR: Record<string, string> = {
    noName: 'nema imena',
    nameTooLong: 'ime ili prezime je predugo (najviše 50 znakova)',
    oibBad: 'OIB nije ispravan (kontrolna znamenka)',
    birthBad: 'datum rođenja nije moguć',
    birthFuture: 'datum rođenja je u budućnosti',
    joinedBad: 'datum učlanjenja nije moguć',
    joinedFuture: 'datum učlanjenja je u budućnosti',
    joinedBeforeBirth: 'datum učlanjenja je prije datuma rođenja',
    groupMissing: 'grupa ne postoji u tekućoj sezoni',
    memberNoTaken: 'članski broj već ima drugi član',
    memberNoTwice: 'isti članski broj je već u datoteci',
    memberLeft: 'član je u klubu upisan kao bivši: prvo ga vratite u klub',
    ambiguous: 'više članova ima to ime: nije jasno koji je to (dopunite OIB ili datum rođenja)',
    duplicateRow: 'ista osoba je već u retku',
    birthYearOnly: 'upisana je samo godina rođenja: datum nije uvezen',
    joinedYearOnly: 'upisana je samo godina učlanjenja: datum nije uvezen',
    sexUnknown: 'spol nije prepoznat i nije uvezen',
    categoryUnknown: 'kategorija članstva nije prepoznata i nije uvezena',
    memberNoBad: 'članski broj nije broj: dodijeljen je sljedeći slobodni',
    emailBad: 'e-mail nije ispravan i nije uvezen',
    phoneBad: 'telefon nije ispravan i nije uvezen',
    truncated: 'tekst je predug i skraćen je',
    contactsFull: 'član već ima šest kontakata: novi nije dodan',
};
export const reasonText = (key: string): string => {
    const [k, arg] = key.split(':');
    return `${REASON_HR[k] ?? k}${arg ? ` ${arg}` : ''}`;
};
const STATE_HR: Record<RefusedRow['s'], string> = { wrong: 'Odbijeno', duplicate: 'Preskočeno (duplikat)', warning: 'Uvezeno uz upozorenje' };

/**
 * A batch's refused rows as Excel: "Redak" (the row in the uploaded file), "Ishod", "Razlog", then the file's own
 * columns as they were. Rows that went in with a warning are listed too, so nothing the import left out is silent.
 */
export async function refusedXlsx(headers: readonly string[], rows: readonly (readonly string[])[], refused: readonly RefusedRow[]): Promise<Buffer> {
    const data = [
        [text('Redak', true), text('Ishod', true), text('Razlog', true), ...headers.map((h) => text(h, true))],
        ...refused.map((x) => [
            { value: x.r, type: Number }, text(STATE_HR[x.s] ?? x.s), text(x.e.map(reasonText).join('; ')),
            ...headers.map((_, i) => text(rows[x.r - 2]?.[i] ?? '')),
        ]),
    ];
    return writeXlsxFile(data as never, {
        sheet: 'Odbijeni retci',
        columns: [{ width: 8 }, { width: 22 }, { width: 50 }, ...headers.map(() => ({ width: 18 }))],
        stickyRowsCount: 1,
    } as never).toBuffer();
}
