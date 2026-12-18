import { type BookLang } from './definitions';

/**
 * The words the books print around their columns (task 23): the carry lines, the totals, the result, the recapitulation, the
 * signatures, the draft line. The COLUMNS' headings and the header's labels are the definitions' (definitions/); these are the
 * same for both books and both files (booksPdf.ts, booksXlsx.ts). Croatian is the club's book; English when asked.
 */
export const BOOK_WORDS: Record<BookLang, Record<string, string>> = {
    hr: {
        period: 'Razdoblje', printed: 'ispisano', page: 'Stranica {{p}} od {{t}}', carryIn: 'Početno stanje blagajne (donos iz prethodnog razdoblja)',
        donos: 'Donos s prethodne stranice', prijenos: 'Prijenos na sljedeću stranicu', total: 'Ukupno u razdoblju', closing: 'Završno stanje blagajne',
        surplus: 'Višak primitaka', deficit: 'Manjak primitaka', transfers: 'Prijenosi između blagajne i žiro-računa u razdoblju nisu u ovoj knjizi: {{n}}, ukupno {{amount}} EUR.',
        recap: 'Rekapitulacija po vrstama', inH: 'Primici', outH: 'Izdaci', typeCol: 'Vrsta', cashCol: 'Gotovina (EUR)', bankCol: 'Banka (EUR)', totalCol: 'Ukupno (EUR)',
        sumIn: 'Ukupno primici', sumOut: 'Ukupno izdaci', none: 'U razdoblju nema unosa.', made: 'Na Terenu', compiled: 'Sastavio/la (blagajnik)',
        responsible: 'Odgovorna osoba (zastupnik kluba)', opening: '{{amount}} EUR na dan {{day}}', noOpening: 'nije upisano (Blagajna › Računi)',
        draft: 'NACRT', draftLine: 'NACRT: stupce i zaglavlje ove knjige potvrđuje knjigovođa kluba (Pravilnik o neprofitnom računovodstvu, čl. 54.). Do potvrde knjiga nije konačna.',
        rows: 'Redni brojevi {{a}}–{{b}} knjige za {{year}}. godinu.', missing: '— (upišite u Postavkama kluba)', basis: 'Osnova',
    },
    en: {
        period: 'Period', printed: 'printed', page: 'Page {{p}} of {{t}}', carryIn: 'Cash box balance carried in',
        donos: 'Brought forward', prijenos: 'Carried forward', total: 'Total for the period', closing: 'Cash box closing balance',
        surplus: 'Surplus of receipts', deficit: 'Deficit of receipts', transfers: 'Transfers between the cash box and the bank account in the period are not in this book: {{n}}, {{amount}} EUR in all.',
        recap: 'Recapitulation by type', inH: 'Receipts', outH: 'Expenditures', typeCol: 'Type', cashCol: 'Cash (EUR)', bankCol: 'Bank (EUR)', totalCol: 'Total (EUR)',
        sumIn: 'Total receipts', sumOut: 'Total expenditures', none: 'No entries in the period.', made: 'Na Terenu', compiled: 'Compiled by (treasurer)',
        responsible: 'Responsible person (the club\'s representative)', opening: '{{amount}} EUR on {{day}}', noOpening: 'not set (Blagajna › Računi)',
        draft: 'DRAFT', draftLine: 'DRAFT: the columns and header of this book are to be confirmed by the club\'s accountant (Rulebook on non-profit accounting, Art. 54). Not final until then.',
        rows: 'Row numbers {{a}}–{{b}} of the book for {{year}}.', missing: '— (set it in Postavke kluba)', basis: 'Basis',
    },
};

/** '{{n}} rows' with { n: 3 } -> '3 rows' */
export const fill = (t: string, v: Record<string, string | number>): string => t.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k] ?? ''));
