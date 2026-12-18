import { type BookDefinition, LAW_HEADER } from './bookDefinition';

/**
 * KNJIGA PRIMITAKA I IZDATAKA (the book of receipts and expenditures; PLAN §4.14 step 6; task 23) -- THE ONE PLACE ITS COLUMNS ARE
 * SAID.
 *
 * The law (Pravilnik o neprofitnom računovodstvu i računskom planu, NN 1/15 … 134/22, čl. 54. st. 2.): "Knjiga primitaka i izdataka
 * sadrži najmanje sljedeće podatke o svim gotovinskim i negotovinskim primicima i izdacima" (obračunska plaćanja included):
 * 1. redni broj, 2. datum /razdoblje primitka/izdatka, 3. broj i naziv knjigovodstvene isprave na temelju koje se unosi podatak,
 * 4. opis poslovne promjene, 5. iznos primitka, 6. iznos izdatka. St. 6.: the header (naziv, adresa, OIB, RNO broj, šifra
 * djelatnosti). Čl. 56.: the cash basis (načelo blagajne: a receipt when the money comes, an expenditure when it goes). Čl. 57.:
 * the result is the surplus or deficit of receipts (višak / manjak primitaka).
 *
 * OUR GUESS UNTIL THE ACCOUNTANT ANSWERS (docs/ACCOUNTANT-questions.md, questions 4-7): the law's six columns, plus the TYPE of each
 * row (vrsta primitka / izdatka: the task's "by type"; the annual report G-PR-IZ-NPF needs the sums by type) and whether it was cash
 * or bank (the law: "gotovinskim i negotovinskim"); under the totals, A RECAPITULATION BY TYPE (cash, bank, total). TRANSFERS
 * BETWEEN THE CASH BOX AND THE BANK ARE NOT IN THIS BOOK (neither a receipt nor an expenditure; one line under the totals says how
 * many and how much). An outgoing bank line not yet typed is in it -- the money left -- marked "bez vrste" (the checks list it).
 *
 * Change the columns here, raise `version`, and our admin confirms the new version (Sustav → Knjige) once the accountant has.
 */
export const KNJIGA_PRIMITAKA_I_IZDATAKA: BookDefinition = {
    id: 'receipts',
    fileHr: 'Knjiga-primitaka-i-izdataka',
    fileEn: 'Receipts-and-expenditures',
    titleHr: 'KNJIGA PRIMITAKA I IZDATAKA',
    titleEn: 'BOOK OF RECEIPTS AND EXPENDITURES',
    version: 'nacrt-2026-11-13',
    basisHr: 'Pravilnik o neprofitnom računovodstvu i računskom planu (NN 1/15, 25/17, 96/18, 103/18, 134/22), čl. 54. st. 2. i 6., čl. 56. i 57.; ZFPRNO čl. 13.',
    basisEn: 'Rulebook on non-profit accounting and the chart of accounts (NN 1/15 … 134/22), Art. 54(2) and (6), Art. 56 and 57; ZFPRNO Art. 13.',
    header: [...LAW_HEADER, { field: 'period', hr: 'Razdoblje', en: 'Period', law: 'čl. 54. st. 7.' }],
    columns: [
        { field: 'no', hr: 'Rbr.', en: 'No.', pdfMm: 12, xlsx: 6, align: 'right', law: 'čl. 54. st. 2. t. 1.' },
        { field: 'date', hr: 'Datum', en: 'Date', pdfMm: 20, xlsx: 11, law: 'čl. 54. st. 2. t. 2.' },
        { field: 'document', hr: 'Isprava (naziv i broj)', en: 'Document (name and number)', pdfMm: 36, xlsx: 24, law: 'čl. 54. st. 2. t. 3.' },
        { field: 'description', hr: 'Opis poslovne promjene', en: 'Description', pdfMm: 87, xlsx: 50, law: 'čl. 54. st. 2. t. 4.' },
        { field: 'type', hr: 'Vrsta primitka / izdatka', en: 'Type', pdfMm: 36, xlsx: 24, law: '' },
        { field: 'means', hr: 'Plaćanje', en: 'Paid', pdfMm: 16, xlsx: 10, law: '' },
        { field: 'in', hr: 'Primitak (EUR)', en: 'Receipt (EUR)', pdfMm: 30, xlsx: 14, align: 'right', carry: 'sum', law: 'čl. 54. st. 2. t. 5.' },
        { field: 'out', hr: 'Izdatak (EUR)', en: 'Expenditure (EUR)', pdfMm: 30, xlsx: 14, align: 'right', carry: 'sum', law: 'čl. 54. st. 2. t. 6.' },
    ],
    notesHr: [
        'Primici i izdaci evidentiraju se po novčanom načelu (načelo blagajne): kad novac stigne ili ode, gotovinom i preko računa.',
        'Prijenosi između blagajne i žiro-računa (polog, podizanje) nisu ni primici ni izdaci i nisu u ovoj knjizi.',
        'Storno je isti unos s negativnim iznosom u istom stupcu; oba retka ostaju.',
    ],
    notesEn: [
        'Receipts and expenditures are recorded on the cash basis: when the money arrives or leaves, in cash and through the bank.',
        'Transfers between the cash box and the bank account (deposits, withdrawals) are neither receipts nor expenditures and are not in this book.',
        'A reversal (storno) is the same entry with a negative amount in the same column; both rows stay.',
    ],
};
