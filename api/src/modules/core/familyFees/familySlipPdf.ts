import { cellText } from '../../../common/database/resultSets';
import { type PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { hub3FieldValues } from '../slips/hub3';
import { type SlipLang, dayText, drawHub3Order, periodWords } from '../slips/slipPdf';
import { SLIP_PURPOSE_CODE, centsText, ibanGroups, memberShort, slipHub3Fields } from '../slips/slipRules';

/**
 * A FAMILY SLIP AS A PDF PAGE (task 77; PLAN §4.22 step 1): above the cut line, in the payer's language, the club, the
 * charges it pays (each child, what for, its own reference, what is open) and the total; below it task 13's HUB-3A order with
 * the barcode -- ONE amount, ONE reference (HR01 0-<YYYYMM>-<No><K>), the description "Članarine 01/2027 Luka H., Ana H.".
 * `row` is familySlipRow()'s, `charges` FamilySlipSets' charges.
 */
const WORDS: Record<SlipLang, Record<string, string>> = {
    hr: {
        slip: 'ZAJEDNIČKA UPLATNICA', toPay: 'Za platiti', charges: 'Što ova uplatnica plaća', child: 'Član', what: 'Za', ref: 'Poziv na broj',
        amount: 'Iznos', total: 'Ukupno',
        how: 'Kako platiti',
        howText: 'Jednom uplatom plaćate sve što je gore navedeno. Skenirajte barkod ispod u aplikaciji svoje banke ili platite uplatnicom; '
            + 'poziv na broj upišite točno kako piše. Svako zaduženje ima i svoj poziv na broj: ako jedno platite zasebno, ova uplatnica '
            + 'više ne vrijedi i u aplikaciji se izrađuje nova.',
        issued: 'Izrađeno u aplikaciji Na Terenu {{day}} za {{club}}. Iznosi su stanje na taj dan.',
    },
    en: {
        slip: 'FAMILY PAYMENT SLIP', toPay: 'To pay', charges: 'What this slip pays', child: 'Member', what: 'For', ref: 'Reference',
        amount: 'Amount', total: 'Total',
        how: 'How to pay',
        howText: 'One payment pays everything listed above. Scan the barcode below in your bank\'s app or pay with the slip; type the '
            + 'reference exactly as written. Each charge also has its own reference: if you pay one separately, this slip no longer holds '
            + 'and the app makes a new one.',
        issued: 'Made in Na Terenu on {{day}} for {{club}}. The amounts are the balance on that day.',
    },
};

export async function renderFamilySlipPdf(pdfs: PdfService, row: Record<string, unknown>, charges: ReadonlyArray<Record<string, unknown>>,
    lang: SlipLang, issuedOn: string): Promise<Buffer> {
    const w = WORDS[lang];
    const pdf = pdfs.create({ title: w.slip, subject: lang === 'hr' ? 'HUB-3A uplatnica' : 'HUB-3A payment slip' });
    pdf.page();
    const grey = '#555555';
    const f = hub3FieldValues(slipHub3Fields(row));
    const total = Number(row['OpenCents'] ?? 0);
    const club = cellText(row['ClubName']) || f[6];
    pdf.text(club, 15, 14, { size: 15, bold: true, width: 120 });
    pdf.text(w.slip, 110, 15, { size: 9, bold: true, width: 85, align: 'right' });
    pdf.text([f[6], [cellText(row['RecipientStreet']), cellText(row['RecipientCity'])].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
        15, 22, { size: 9, color: grey, width: 120 });
    pdf.line(15, 28, 195, 28, { width: 0.6 });
    pdf.text(w.toPay, 130, 32, { size: 7.5, color: grey, width: 65, align: 'right' });
    pdf.text(`${centsText(total, lang)} €`, 120, 36, { size: 18, bold: true, width: 75, align: 'right' });

    let y = 50;
    pdf.text(w.charges, 15, y, { size: 7.5, bold: true, color: grey });
    y += 4.5;
    pdf.line(15, y, 195, y, { width: 0.3, color: '#999999' });
    y += 2;
    // at most what fits above the cut line (the slip holds up to 30; a long one lists the first and says how many more)
    const shown = charges.slice(0, 12);
    for (const c of shown) {
        const what = cellText(c['Kind']) === 'opening' ? (lang === 'hr' ? 'Početno stanje' : 'Opening balance') : `${cellText(c['PlanName'])} · ${periodWords(cellText(c['Period']), lang)}`;
        pdf.text(memberShort(c['Name'], c['Surname']), 15, y, { size: 9, width: 30 });
        pdf.text(what, 46, y, { size: 9, width: 82 });
        pdf.text(cellText(c['Reference']), 130, y, { size: 8, width: 38, color: grey });
        pdf.text(centsText(Number(c['SlipCents'] ?? c['OpenCents'] ?? 0), lang), 168, y, { size: 9, width: 27, align: 'right' });
        y += 5;
    }
    if (charges.length > shown.length) {
        pdf.text(lang === 'hr' ? `… i još ${String(charges.length - shown.length)}` : `… and ${String(charges.length - shown.length)} more`, 46, y, { size: 9, color: grey });
        y += 5;
    }
    pdf.line(15, y, 195, y, { width: 0.3, color: '#999999' });
    y += 2;
    pdf.text(w.total, 15, y, { size: 10, bold: true });
    pdf.text(centsText(total, lang), 150, y, { size: 10, bold: true, width: 45, align: 'right' });
    y += 9;
    pdf.text(w.how, 15, y, { size: 8.5, bold: true });
    const h = pdf.text(w.howText, 15, y + 4.5, { size: 8.5, width: 180, color: '#333333' });
    y += 4.5 + h + 4;
    pdf.text(`IBAN: ${ibanGroups(f[9])}    Model i poziv na broj: ${f[10]} ${f[11]}    Šifra namjene: ${SLIP_PURPOSE_CODE}`, 15, y, { size: 8.5, width: 180 });
    pdf.text(`Opis plaćanja: ${f[13]}`, 15, y + 5, { size: 8.5, width: 180 });
    pdf.text(w.issued.replace('{{day}}', dayText(issuedOn, lang)).replace('{{club}}', club), 15, 186, { size: 7, color: grey, width: 180 });
    drawHub3Order(pdf, row);
    return pdf.end();
}

/** "Zajednicka-uplatnica-10003-12-2026.pdf" (no names in a file name that travels). */
export const familySlipFileName = (row: Record<string, unknown>): string =>
    pdfFileName(`Zajednicka-uplatnica-${cellText(row['No'])}-${cellText(row['Period']).slice(4, 6)}-${cellText(row['Period']).slice(0, 4)}`);
