/**
 * WHAT A BOOK'S DEFINITION SAYS (task 23; PLAN §4.14 step 6, §10 step 4). The two books of a single-entry club -- knjiga blagajne
 * and knjiga primitaka i izdataka -- are each ONE FILE in this folder: its title, its header (the club's data the law asks), its
 * COLUMNS in order and its notes. The model (booksRules.ts) computes every value a row may print (`BookField`); the PDF
 * (booksPdf.ts) and the Excel (booksXlsx.ts) print exactly the columns the definition lists, with its headings and widths.
 *
 * THE ACCOUNTANT'S ANSWER (docs/ACCOUNTANT-questions.md) IS A SMALL CHANGE HERE: rename, reorder, drop or add a column (a new
 * value = one more `BookField` in booksRules.ts), change a heading or a note -- and RAISE `version`. "NACRT" stays on every page
 * until our admin records, in the console (Sustav → Knjige), that the accountant confirmed THIS version: AppConfig
 * `books_confirmed_<id>` holds the confirmed version, so a later change of the columns is a draft again by itself.
 */
export type BookId = 'cash' | 'receipts';
export const BOOK_IDS: readonly BookId[] = ['cash', 'receipts'] as const;
export type BookLang = 'hr' | 'en';

/**
 * The values a row of a book can print (booksRules.ts `BookRow`):
 *   no          redni broj: the row's place in the YEAR'S book (a period's print shows the same numbers as the year's)
 *   date        the day of the movement (dd.mm.gggg.)
 *   document    the document's name and number: "Uplatnica U-3/2026", "Izvod br. 45" (+ the bill's number on a second line)
 *   docNumber   the number only: "U-3/2026" | "I-1/2026" (the cash book's own document column)
 *   description what happened: the entry's description, the partner, "STORNO …", a transfer's account
 *   type        the type's name (vrsta primitka / izdatka); a transfer: "prijenos"
 *   means       Gotovina | Banka (the receipts book: cash or not)
 *   account     the account's name (Blagajna | the IBAN)
 *   in / out    the amount in the receipt (uplata, primitak) / expenditure (isplata, izdatak) column; a storno is NEGATIVE
 *   amount      the amount with its sign as the cash box moves (+ in, - out): the law's single "iznos" column
 *   balance     the cash box's balance after the row (saldo)
 */
export type BookField = 'no' | 'date' | 'document' | 'docNumber' | 'description' | 'type' | 'means' | 'account' | 'in' | 'out' | 'amount' | 'balance';

export interface BookColumn {
    field: BookField;
    hr: string;
    en: string;
    /** width on the PDF's landscape A4 page, mm (a book's columns add up to 267: the page less two 15 mm margins) */
    pdfMm: number;
    /** width in the Excel sheet, characters */
    xlsx: number;
    align?: 'left' | 'right' | 'center';
    /**
     * What the page's last line ("Prijenos") and the next page's first ("Donos") carry in this column: `sum` = the column's sum
     * so far in the period (an amount), `last` = the value after the last row (the balance). None for a text column.
     */
    carry?: 'sum' | 'last';
    /** Which minimum item of Pravilnik čl. 54 the column is ('čl. 54. st. 1. t. 2'), or '' when it is ours (an addition). */
    law: string;
}

/** The club's data the header prints (PNR čl. 54 st. 6: naziv, adresa, OIB, RNO broj, šifra djelatnosti) and the period. */
export type BookHeaderField = 'name' | 'address' | 'oib' | 'rno' | 'activity' | 'period' | 'account';
export interface BookHeaderLine { field: BookHeaderField; hr: string; en: string; law: string }

export interface BookDefinition {
    id: BookId;
    /** the file name's base: "Knjiga-blagajne-NK-Primjer-2026.pdf" */
    fileHr: string;
    fileEn: string;
    titleHr: string;
    titleEn: string;
    /** THE VERSION OF THESE COLUMNS: what the accountant confirms (AppConfig books_confirmed_<id>). Raise it on any change. */
    version: string;
    /** the legal basis printed under the header */
    basisHr: string;
    basisEn: string;
    header: BookHeaderLine[];
    columns: BookColumn[];
    /** lines printed under the totals (Croatian / English) */
    notesHr: string[];
    notesEn: string[];
}

/** The AppConfig row that holds the confirmed version of a book's columns ('' or missing = "Nacrt"). */
export const confirmKeyOf = (id: BookId): string => `books_confirmed_${id}`;

/** The book's columns are confirmed when the stored version is THIS definition's version. */
export const isConfirmed = (def: BookDefinition, stored: string | null | undefined): boolean => Boolean(stored) && stored === def.version;

/** The header lines the law asks of every book (PNR čl. 54 st. 6). */
export const LAW_HEADER: BookHeaderLine[] = [
    { field: 'name', hr: 'Naziv', en: 'Name', law: 'čl. 54. st. 6.' },
    { field: 'address', hr: 'Adresa', en: 'Address', law: 'čl. 54. st. 6.' },
    { field: 'oib', hr: 'OIB', en: 'OIB', law: 'čl. 54. st. 6.' },
    { field: 'rno', hr: 'RNO broj', en: 'RNO number', law: 'čl. 54. st. 6.' },
    { field: 'activity', hr: 'Šifra djelatnosti', en: 'Activity code', law: 'čl. 54. st. 6.' },
];
