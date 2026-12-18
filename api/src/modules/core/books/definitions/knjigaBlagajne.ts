import { type BookDefinition, LAW_HEADER } from './bookDefinition';

/**
 * KNJIGA BLAGAJNE (the cash book; PLAN §4.14 step 6; task 23) -- THE ONE PLACE ITS COLUMNS ARE SAID.
 *
 * The law (Pravilnik o neprofitnom računovodstvu i računskom planu, NN 1/15 … 134/22, čl. 54. st. 1.): "U knjigu blagajne unose
 * se kronološkim redom podaci o gotovinskim uplatama i isplatama. Knjiga blagajne sadrži najmanje sljedeće podatke: 1. redni broj,
 * 2. datum, 3. broj i oznaku knjigovodstvene isprave, 4. opis poslovne promjene, 5. iznos gotovinske novčane transakcije."
 * St. 6.: the header -- naziv, adresa, OIB, RNO broj i šifra djelatnosti. St. 7.: closed at the end of the business year.
 *
 * OUR GUESS UNTIL THE ACCOUNTANT ANSWERS (docs/ACCOUNTANT-questions.md, questions 1-3): the law's single amount (t. 5) split into
 * UPLATA and ISPLATA, plus the running SALDO (the task: "in, out and the running balance") and the TYPE (our addition, so the
 * accountant sees what each movement was). Deposits to and withdrawals from the bank ARE in this book (they move cash: an
 * isplatnica / uplatnica each) -- the receipts book leaves them out. A storno is printed with a minus in its own column.
 *
 * Change the columns here, raise `version`, and our admin confirms the new version (Sustav → Knjige) once the accountant has.
 */
export const KNJIGA_BLAGAJNE: BookDefinition = {
    id: 'cash',
    fileHr: 'Knjiga-blagajne',
    fileEn: 'Cash-book',
    titleHr: 'KNJIGA BLAGAJNE',
    titleEn: 'CASH BOOK',
    version: 'nacrt-2026-11-13',
    basisHr: 'Pravilnik o neprofitnom računovodstvu i računskom planu (NN 1/15, 25/17, 96/18, 103/18, 134/22), čl. 54. st. 1. i 6.; ZFPRNO čl. 13. i 16.',
    basisEn: 'Rulebook on non-profit accounting and the chart of accounts (NN 1/15 … 134/22), Art. 54(1) and (6); ZFPRNO Art. 13 and 16.',
    header: [...LAW_HEADER, { field: 'account', hr: 'Početno stanje blagajne', en: 'Cash box opening balance', law: '' }, { field: 'period', hr: 'Razdoblje', en: 'Period', law: 'čl. 54. st. 7.' }],
    columns: [
        { field: 'no', hr: 'Rbr.', en: 'No.', pdfMm: 12, xlsx: 6, align: 'right', law: 'čl. 54. st. 1. t. 1.' },
        { field: 'date', hr: 'Datum', en: 'Date', pdfMm: 20, xlsx: 11, law: 'čl. 54. st. 1. t. 2.' },
        { field: 'docNumber', hr: 'Isprava (uplatnica / isplatnica)', en: 'Document (receipt / payment voucher)', pdfMm: 24, xlsx: 14, law: 'čl. 54. st. 1. t. 3.' },
        { field: 'description', hr: 'Opis poslovne promjene', en: 'Description', pdfMm: 101, xlsx: 54, law: 'čl. 54. st. 1. t. 4.' },
        { field: 'type', hr: 'Vrsta', en: 'Type', pdfMm: 38, xlsx: 24, law: '' },
        { field: 'in', hr: 'Uplata (EUR)', en: 'In (EUR)', pdfMm: 24, xlsx: 13, align: 'right', carry: 'sum', law: 'čl. 54. st. 1. t. 5.' },
        { field: 'out', hr: 'Isplata (EUR)', en: 'Out (EUR)', pdfMm: 24, xlsx: 13, align: 'right', carry: 'sum', law: 'čl. 54. st. 1. t. 5.' },
        { field: 'balance', hr: 'Saldo (EUR)', en: 'Balance (EUR)', pdfMm: 24, xlsx: 13, align: 'right', carry: 'last', law: '' },
    ],
    notesHr: [
        'Uplatnice (U-) i isplatnice (I-) numerirane su po godini bez praznina. Polog gotovine na žiro-račun i podizanje s njega su u ovoj knjizi (mijenjaju stanje blagajne), ali nisu primici ni izdaci.',
        'Storno je isti unos s negativnim iznosom u istom stupcu i navodi ispravu koju stornira; oba retka ostaju.',
    ],
    notesEn: [
        'Receipt (U-) and payment (I-) vouchers are numbered per year with no gaps. Cash deposited to or withdrawn from the bank is in this book (it moves the cash box) but is neither a receipt nor an expenditure.',
        'A reversal (storno) is the same entry with a negative amount in the same column and names the document it reverses; both rows stay.',
    ],
};
