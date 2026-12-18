/**
 * THE IMPORT'S FIELDS AND THE GUESS OF WHICH COLUMN IS WHICH (PLAN §4.1 step 3; task 09; iZgrada's importColumns as
 * the model). A club's list is an Excel somebody has kept for years, so the headers differ: the guess reads the usual
 * Croatian ones and their variants, every guess can be changed, and the mapping the secretary confirms is remembered
 * PER CLUB (ImportMappings) under the normalised header, so the next file of the same shape maps itself.
 * The console labels the fields (i18n `srv:import.field.<Field>`).
 */

export const IMPORT_FIELDS = [
    'MemberNo', 'Name', 'Surname', 'FullName', 'SurnameName', 'Oib', 'BirthDate', 'Sex', 'Address', 'PostalCode', 'City',
    'JoinedDate', 'Category', 'Group', 'ContactName', 'ContactEmail', 'ContactPhone', 'Contact2Name', 'Contact2Email', 'Contact2Phone', 'Note',
] as const;
export type ImportField = typeof IMPORT_FIELDS[number];

export const isImportField = (v: unknown): v is ImportField =>
    typeof v === 'string' && (IMPORT_FIELDS as readonly string[]).includes(v);

/** Lower case, no accents (č -> c, đ -> d), only letters / digits, single spaces. */
export function normHeader(raw: unknown): string {
    return (typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : '')
        .toLowerCase()
        .replace(/đ/g, 'd')
        .normalize('NFD').replace(/\p{M}+/gu, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ');
}

/**
 * Headers as people write them, normalised (normHeader). A header that equals an entry is that field; otherwise the
 * LONGEST entry the header starts with wins ("e mail oca privatni" is the second parent's e-mail, not the first's).
 * "rodjenja" is "rođenja" typed without the letter. "R. br." (a row number) is NOT a member number: nothing guesses it.
 */
const SYNONYMS: Array<[ImportField, string[]]> = [
    ['MemberNo', ['clanski broj', 'broj clana', 'br clana', 'clanski br', 'broj clanske iskaznice', 'broj iskaznice', 'clanska iskaznica',
        'evidencijski broj', 'maticni broj clana', 'member no', 'member number']],
    ['SurnameName', ['prezime i ime', 'prezime ime', 'prezime i ime clana', 'prezime i ime igraca', 'prezime i ime djeteta']],
    ['FullName', ['ime i prezime', 'ime prezime', 'ime i prezime clana', 'ime i prezime igraca', 'ime i prezime djeteta', 'clan', 'igrac',
        'igracica', 'dijete', 'polaznik', 'sportas', 'naziv', 'full name']],
    ['Surname', ['prezime', 'prezime clana', 'prezime djeteta', 'prezime igraca', 'surname', 'last name']],
    ['Name', ['ime', 'ime clana', 'ime djeteta', 'ime igraca', 'name', 'first name']],
    ['Oib', ['oib', 'oib clana', 'oib djeteta', 'oib igraca', 'osobni identifikacijski broj']],
    ['BirthDate', ['datum rodenja', 'datum rodjenja', 'datum rod', 'dat rodenja', 'dat rodjenja', 'dat rod', 'rodendan', 'roden', 'rodena',
        'rodenje', 'rodenja', 'godiste', 'godina rodenja', 'date of birth', 'birth date', 'dob']],
    ['Sex', ['spol', 'm z', 'sex', 'gender']],
    ['Address', ['adresa', 'adresa stanovanja', 'ulica i broj', 'ulica i kucni broj', 'ulica', 'prebivaliste', 'adresa prebivalista', 'address']],
    ['PostalCode', ['postanski broj', 'pbr', 'post broj', 'broj poste', 'postanski br', 'zip']],
    ['City', ['mjesto', 'grad', 'mjesto stanovanja', 'naselje', 'posta', 'mjesto prebivalista', 'city']],
    ['JoinedDate', ['datum uclanjenja', 'datum upisa', 'datum pristupanja', 'datum pristupa', 'datum ulaska', 'uclanjen', 'uclanjenje', 'upisan',
        'clan od', 'pristupio', 'u klubu od', 'joined']],
    ['Category', ['kategorija', 'kategorija clanstva', 'kategorija clana', 'vrsta clanstva', 'vrsta clana', 'clanstvo', 'category']],
    ['Group', ['grupa', 'selekcija', 'grupa selekcija', 'ekipa', 'momcad', 'uzrast', 'uzrasna kategorija', 'dobna skupina', 'dobna kategorija',
        'skupina', 'sekcija', 'tim', 'group', 'team']],
    ['Contact2Name', ['otac', 'ime oca', 'tata', 'ime i prezime oca', 'roditelj 2', 'ime roditelja 2', 'drugi roditelj', 'ime drugog roditelja']],
    ['Contact2Email', ['e mail oca', 'email oca', 'mail oca', 'e mail roditelja 2', 'email roditelja 2', 'e mail 2', 'email 2', 'mail 2',
        'e mail drugog roditelja']],
    ['Contact2Phone', ['telefon oca', 'mobitel oca', 'tel oca', 'mob oca', 'broj oca', 'telefon 2', 'mobitel 2', 'tel 2', 'mob 2', 'telefon roditelja 2',
        'mobitel roditelja 2', 'telefon drugog roditelja']],
    ['ContactName', ['ime roditelja', 'roditelj', 'ime i prezime roditelja', 'roditelj skrbnik', 'roditelj ili skrbnik', 'skrbnik', 'ime skrbnika',
        'kontakt osoba', 'majka', 'ime majke', 'mama', 'ime i prezime majke', 'roditelj 1', 'ime roditelja 1', 'roditelji']],
    ['ContactEmail', ['e mail roditelja', 'email roditelja', 'mail roditelja', 'e mail', 'email', 'mail', 'e posta', 'adresa e poste', 'e mail adresa',
        'email adresa', 'e mail majke', 'email majke', 'mail majke', 'e mail roditelja 1', 'kontakt e mail', 'kontakt email', 'e mail skrbnika']],
    ['ContactPhone', ['telefon', 'mobitel', 'tel', 'mob', 'gsm', 'broj telefona', 'broj mobitela', 'telefon roditelja', 'mobitel roditelja',
        'tel roditelja', 'mob roditelja', 'kontakt telefon', 'kontakt', 'kontakt broj', 'telefon majke', 'mobitel majke', 'tel majke', 'mob majke',
        'broj majke', 'telefon roditelja 1', 'phone']],
    ['Note', ['napomena', 'napomene', 'biljeska', 'biljeske', 'opaska', 'komentar', 'note', 'notes']],
];

/** The field a header most likely is, or null. */
export function guessField(header: unknown): ImportField | null {
    const h = normHeader(header);
    if (!h) return null;
    for (const [field, words] of SYNONYMS) if (words.includes(h)) return field;
    let best: ImportField | null = null;
    let len = 0;
    for (const [field, words] of SYNONYMS) {
        for (const w of words) if (h.startsWith(`${w} `) && w.length > len) { best = field; len = w.length; }
    }
    return best;
}

/**
 * A field per column: the remembered mapping first (by normalised header), then the guess. A field is given to one
 * column only (the first that claims it); a remembered '' means "not imported".
 */
export function guessMapping(headers: readonly unknown[], remembered: Record<string, unknown> | null): Array<ImportField | null> {
    const used = new Set<ImportField>();
    return headers.map((h) => {
        const key = normHeader(h);
        const saved = remembered && key && Object.prototype.hasOwnProperty.call(remembered, key) ? remembered[key] : undefined;
        let field: ImportField | null = saved === undefined ? guessField(h) : (isImportField(saved) ? saved : null);
        if (field && used.has(field)) field = null;
        if (field) used.add(field);
        return field;
    });
}

/** What to remember: {normalised header: field or ''}, for every column with a header. */
export function mappingToRemember(headers: readonly unknown[], mapping: ReadonlyArray<ImportField | null>): Record<string, string> {
    const out: Record<string, string> = {};
    headers.forEach((h, i) => {
        const key = normHeader(h);
        if (key && key.length <= 80) out[key] = mapping[i] ?? '';
    });
    return out;
}

/**
 * Is the mapping usable: one entry per column, no field twice, and a name -- "Ime" or one of the merged columns (never
 * both kinds). Returns the reason key, or null.
 */
export function mappingProblem(columns: number, mapping: ReadonlyArray<ImportField | null>): 'length' | 'twice' | 'noName' | 'twoNames' | null {
    if (mapping.length !== columns) return 'length';
    const used = mapping.filter((f): f is ImportField => f !== null);
    if (new Set(used).size !== used.length) return 'twice';
    const merged = used.includes('FullName') || used.includes('SurnameName');
    const split = used.includes('Name') || used.includes('Surname');
    if (merged && (split || (used.includes('FullName') && used.includes('SurnameName')))) return 'twoNames';
    if (!merged && !used.includes('Name')) return 'noName';
    return null;
}

/** Who a contact column is about, read from its header: "ime majke", "mob. oca", "skrbnik"; null = it does not say. */
export function contactRelationOf(header: unknown): 'mother' | 'father' | 'legal_guardian' | 'grandmother' | 'grandfather' | null {
    const words = normHeader(header).split(' ');
    const has = (...list: string[]): boolean => words.some((w) => list.includes(w));
    if (has('majka', 'majke', 'mama', 'mame', 'majcin')) return 'mother';
    if (has('otac', 'oca', 'tata', 'tate', 'ocev')) return 'father';
    if (has('skrbnik', 'skrbnika', 'skrbnica', 'skrbnice')) return 'legal_guardian';
    if (has('baka', 'bake')) return 'grandmother';
    if (has('djed', 'djeda')) return 'grandfather';
    return null;
}

/** The template's columns (Predložak-uvoza-članova.xlsx), each guessed back to its field. */
export const TEMPLATE_COLUMNS: Array<{ field: ImportField; header: string; width: number; hint: string; example: string }> = [
    { field: 'MemberNo', header: 'Članski broj', width: 12, example: '', hint: 'Broj člana koji klub već vodi. Prazno: aplikacija dodjeljuje sljedeći slobodni broj.' },
    { field: 'Name', header: 'Ime', width: 16, example: 'Luka', hint: 'Obavezno. Može i jedan stupac "Ime i prezime" umjesto dva.' },
    { field: 'Surname', header: 'Prezime', width: 18, example: 'Primjerić', hint: 'Prezime člana.' },
    { field: 'Oib', header: 'OIB', width: 14, example: '', hint: '11 znamenki. Smije ostati prazno; provjerava se kontrolna znamenka.' },
    { field: 'BirthDate', header: 'Datum rođenja', width: 14, example: '1.3.2015.', hint: 'Npr. 1.3.2015. ili 01.03.2015.' },
    { field: 'Sex', header: 'Spol', width: 8, example: 'M', hint: 'M ili Ž.' },
    { field: 'Address', header: 'Adresa', width: 26, example: 'Primjerna ulica 5', hint: 'Ulica i kućni broj.' },
    { field: 'PostalCode', header: 'Poštanski broj', width: 12, example: '10000', hint: 'Pet znamenki.' },
    { field: 'City', header: 'Mjesto', width: 16, example: 'Zagreb', hint: 'Mjesto stanovanja.' },
    { field: 'JoinedDate', header: 'Datum učlanjenja', width: 14, example: '1.9.2023.', hint: 'Dan pristupanja klubu.' },
    { field: 'Category', header: 'Kategorija članstva', width: 16, example: 'redovni', hint: 'redovni, podupirući, počasni ili član tijela. Prazno = redovni.' },
    { field: 'Group', header: 'Grupa', width: 14, example: '', hint: 'Naziv grupe (selekcije) tekuće sezone, točno kako je upisan u aplikaciji. Više grupa odvojite zarezom.' },
    { field: 'ContactName', header: 'Ime roditelja', width: 22, example: 'Ana Primjerić', hint: 'Roditelj ili skrbnik (za punoljetnog člana može ostati prazno).' },
    { field: 'ContactEmail', header: 'E-mail roditelja', width: 26, example: 'ana.primjeric@example.com', hint: 'Na ovu adresu kasnije ide pozivnica. Uvoz ne šalje ništa.' },
    { field: 'ContactPhone', header: 'Telefon', width: 16, example: '091 234 5678', hint: 'Broj mobitela roditelja (ili člana, ako je punoljetan).' },
    { field: 'Note', header: 'Napomena', width: 30, example: '', hint: 'Bilješka kluba o članu.' },
];
