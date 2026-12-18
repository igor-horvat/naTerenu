import { cellText } from '../../../common/database/resultSets';
import { pdf417Matrix, type Pdf417Matrix } from '../../../common/pdf/pdf417';
import { PdfDoc, PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { hub3Bytes, hub3FieldValues, hub3Payload } from './hub3';
import { SLIP_PURPOSE_CODE, centsText, ibanGroups, memberShort, slipHub3Fields, type SlipRow } from './slipRules';

/**
 * A HUB-3A SLIP AS A PDF PAGE (task 13; PLAN §4.4 step 3; iZgrada's slips/slipPdf.ts, read only, adapted): drawn from a
 * slip row (the view SlipCharges' printed columns and the payer), never stored. One A4 page per slip:
 *   - above the cut line, IN THE RECEIVER'S LANGUAGE (PLAN §5.1 "slips in the receiver's language"): the club, the
 *     member, the amount and the due day, what it is for, how to pay;
 *   - below it (the bottom 99 mm): THE HUB-3A PAYMENT ORDER -- payer, recipient, currency and amount, the recipient's
 *     IBAN, model and reference, purpose code, description -- IN CROATIAN (it is the Croatian banks' form), with the
 *     PDF417 barcode IN THE BOTTOM-LEFT FIELD, 1 mm from the field's left and top edge (HUB3: "Barkod se nalazi u donjem
 *     lijevom polju"), and the payer's receipt on the right.
 * Noto Sans is embedded (č ć đ š ž print). The batch PDF for printing is the same pages in one file.
 */

export type SlipLang = 'hr' | 'en';

const MONTHS: Record<SlipLang, string[]> = {
    hr: ['siječanj', 'veljača', 'ožujak', 'travanj', 'svibanj', 'lipanj', 'srpanj', 'kolovoz', 'rujan', 'listopad', 'studeni', 'prosinac'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

/** '202611' -> "studeni 2026." / "November 2026" */
export const periodWords = (period: string, lang: SlipLang): string => {
    if (!/^\d{6}$/.test(period)) return period;
    const m = Number(period.slice(4, 6));
    return lang === 'hr' ? `${MONTHS.hr[m - 1]} ${period.slice(0, 4)}.` : `${MONTHS.en[m - 1]} ${period.slice(0, 4)}`;
};

/** A day ('YYYY-MM-DD' or a Date) -> "15. 11. 2026." / "15 Nov 2026" */
export function dayText(v: unknown, lang: SlipLang = 'hr'): string {
    const s = v instanceof Date ? v.toISOString().slice(0, 10) : cellText(v);
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (!m) return '';
    return lang === 'hr' ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}.` : `${Number(m[3])} ${MONTHS.en[Number(m[2]) - 1].slice(0, 3)} ${m[1]}`;
}

const WORDS: Record<SlipLang, Record<string, string>> = {
    hr: {
        slip: 'UPLATNICA', member: 'Član', memberNo: 'članski broj', toPay: 'Za platiti', due: 'Rok plaćanja', what: 'Za',
        opening: 'Početno stanje (dug iz ranijeg razdoblja)', paidSoFar: 'Već plaćeno', rest: 'ostatak',
        how: 'Kako platiti',
        howText: 'Platite skeniranjem barkoda na uplatnici ispod u aplikaciji svoje banke (mobilno ili internetsko bankarstvo) ili '
            + 'uplatnicom u banci ili pošti. Poziv na broj povezuje uplatu s ovom članarinom: upišite ga točno kako piše. '
            + 'Novac ide izravno na račun kluba.',
        issued: 'Izrađeno u aplikaciji Na Terenu {{day}} za {{club}}. Iznos je stanje na taj dan.',
        sample: 'PRIMJER', sampleLine: 'Ovo je primjer uplatnice koju će roditelji dobiti. Ne plaćajte je.',
    },
    en: {
        slip: 'PAYMENT SLIP', member: 'Member', memberNo: 'member number', toPay: 'To pay', due: 'Due by', what: 'For',
        opening: 'Opening balance (owed from an earlier period)', paidSoFar: 'Paid so far', rest: 'the rest',
        how: 'How to pay',
        howText: 'Pay by scanning the barcode on the slip below in your bank\'s app (mobile or internet banking), or with the slip at '
            + 'a bank or a post office. The reference ("poziv na broj") links the payment to this fee: type it exactly as written. '
            + 'The money goes straight to the club\'s account.',
        issued: 'Made in Na Terenu on {{day}} for {{club}}. The amount is the balance on that day.',
        sample: 'SAMPLE', sampleLine: 'This is a sample of the slip parents will get. Do not pay it.',
    },
};

/** The slip's payload and its symbol. */
export function slipBarcode(row: SlipRow): { payload: string; matrix: Pdf417Matrix } {
    const payload = hub3Payload(slipHub3Fields(row));
    return { payload, matrix: pdf417Matrix(hub3Bytes(payload)) };
}

/** One slip on a new page of `pdf`. */
export function drawSlipPage(pdf: PdfDoc, row: SlipRow, lang: SlipLang, issuedOn: string): void {
    const w = WORDS[lang];
    pdf.page();
    const grey = '#555555';
    const f = hub3FieldValues(slipHub3Fields(row));
    const open = Number(row['OpenCents'] ?? 0);
    const paid = Number(row['PaidCents'] ?? 0);
    const period = cellText(row['Period']);
    const due = dayText(row['DueDate'], lang);
    const isOpening = cellText(row['Kind']) === 'opening';
    const sample = Number(row['Sample'] ?? 0) === 1;
    const memberFull = [cellText(row['MemberName']), cellText(row['MemberSurname'])].filter(Boolean).join(' ');
    const memberNo = Number(row['MemberNo'] ?? 0);

    // ---- the letter (the receiver's language) -----------------------------------------------------------------------
    // A sample (the board's "what parents will get"): a big light word behind the letter, and a red line under it.
    if (sample) pdf.text(w.sample, 15, 60, { size: 80, bold: true, color: '#EEEEEE', width: 180, align: 'center' });
    pdf.text(cellText(row['ClubName']) || f[6], 15, 14, { size: 15, bold: true, width: 120 });
    pdf.text(w.slip, 120, 15, { size: 9, bold: true, width: 75, align: 'right' });
    pdf.text([f[6], [cellText(row['RecipientStreet']), cellText(row['RecipientCity'])].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
        15, 22, { size: 9, color: grey, width: 120 });
    pdf.text(periodWords(period, lang), 120, 20.5, { size: 9, width: 75, align: 'right' });
    pdf.line(15, 28, 195, 28, { width: 0.6 });

    pdf.text(w.member, 15, 32, { size: 7.5, color: grey });
    pdf.text(memberFull || memberShort(row['MemberName'], row['MemberSurname']), 15, 36, { size: 11, bold: true, width: 100 });
    if (memberNo > 0) pdf.text(`${w.memberNo} ${String(memberNo)}`, 15, 42, { size: 9, width: 100, color: grey });
    pdf.text(w.toPay, 130, 32, { size: 7.5, color: grey, width: 65, align: 'right' });
    pdf.text(`${centsText(open, lang)} €`, 120, 36, { size: 18, bold: true, width: 75, align: 'right' });
    if (due) pdf.text(`${w.due}: ${due}`, 120, 45, { size: 9, width: 75, align: 'right' });

    let y = 56;
    pdf.text(w.what, 15, y, { size: 7.5, bold: true, color: grey });
    y += 4.5;
    pdf.line(15, y, 195, y, { width: 0.3, color: '#999999' });
    y += 2;
    pdf.text(isOpening ? w.opening : `${cellText(row['PlanName'])} · ${periodWords(period, lang)}`, 15, y, { size: 10, width: 130 });
    pdf.text(centsText(Number(row['AmountCents'] ?? open), lang), 150, y, { size: 10, width: 45, align: 'right' });
    y += 6;
    if (paid > 0) {
        pdf.text(w.paidSoFar, 15, y, { size: 9, color: grey });
        pdf.text(`− ${centsText(paid, lang)}`, 150, y, { size: 9, width: 45, align: 'right', color: grey });
        y += 5;
    }
    pdf.line(15, y, 195, y, { width: 0.3, color: '#999999' });
    y += 2;
    pdf.text(w.toPay, 15, y, { size: 10, bold: true });
    pdf.text(centsText(open, lang), 150, y, { size: 10, bold: true, width: 45, align: 'right' });
    y += 12;

    pdf.text(w.how, 15, y, { size: 8.5, bold: true });
    const h = pdf.text(w.howText, 15, y + 4.5, { size: 8.5, width: 180, color: '#333333' });
    y += 4.5 + h + 5;
    pdf.text(`IBAN: ${ibanGroups(f[9])}    Model i poziv na broj: ${f[10]} ${f[11]}    Šifra namjene: ${SLIP_PURPOSE_CODE}`,
        15, y, { size: 8.5, width: 180 });
    pdf.text(`Opis plaćanja: ${f[13]}`, 15, y + 5, { size: 8.5, width: 180 });
    pdf.text(w.issued.replace('{{day}}', dayText(issuedOn, lang)).replace('{{club}}', cellText(row['ClubName']) || f[6]), 15, 186,
        { size: 7, color: grey, width: 180 });

    if (sample) {
        pdf.rect(15, 120, 180, 9, { stroke: '#B91C1C', fill: '#FEF2F2', width: 0.4 });
        pdf.text(w.sampleLine, 18, 122.2, { size: 9, bold: true, color: '#B91C1C', width: 174 });
    }

    drawHub3Order(pdf, row);
}

/**
 * The cut line and THE HUB-3A PAYMENT ORDER in the page's bottom 99 mm, with the PDF417 barcode -- every printed value is
 * the barcode's own (hub3FieldValues: cut and cleaned exactly as the symbol carries it).
 */
export function drawHub3Order(pdf: PdfDoc, row: SlipRow): void {
    const f = hub3FieldValues(slipHub3Fields(row));
    const amount = centsText(Number(row['OpenCents'] ?? 0), 'hr');
    const grey = '#555555';

    pdf.line(5, 197, 205, 197, { width: 0.4, dash: 1.2, color: '#777777' });
    pdf.text('odrežite ovdje', 5, 193.6, { size: 6, color: '#777777', width: 200, align: 'center' });

    const y0 = 198;
    const label = (t: string, x: number, yy: number, wd: number) => pdf.text(t, x, yy, { size: 5.5, color: grey, width: wd });
    const box = (x: number, yy: number, wd: number, ht: number) => pdf.rect(x, yy, wd, ht, { stroke: '#333333', width: 0.35 });

    pdf.text('NALOG ZA PLAĆANJE', 8, y0 + 2.5, { size: 8.5, bold: true });
    pdf.text('Obrazac HUB-3A', 100, y0 + 3, { size: 6.5, color: grey, width: 46, align: 'right' });

    label('PLATITELJ (naziv/ime i adresa)', 8, y0 + 8, 68);
    box(8, y0 + 10.5, 68, 19);
    pdf.text([f[3], f[4], f[5]].join('\n'), 10, y0 + 12, { size: 8.5, width: 64, height: 17 });

    label('PRIMATELJ (naziv/ime i adresa)', 8, y0 + 32, 68);
    box(8, y0 + 34.5, 68, 19);
    pdf.text([f[6], f[7], f[8]].join('\n'), 10, y0 + 36, { size: 8.5, width: 64, height: 17 });

    label('Valuta', 80, y0 + 8, 14); box(80, y0 + 10.5, 14, 7);
    pdf.text('EUR', 80, y0 + 12, { size: 9, bold: true, width: 14, align: 'center' });
    label('Iznos', 96, y0 + 8, 50); box(96, y0 + 10.5, 50, 7);
    pdf.text(`=${amount}`, 96, y0 + 12, { size: 9.5, bold: true, width: 48, align: 'right' });

    label('IBAN ili broj računa platitelja', 80, y0 + 19, 66); box(80, y0 + 21.5, 66, 6);
    label('Model', 80, y0 + 28.5, 12); box(80, y0 + 31, 12, 6);
    label('Poziv na broj platitelja', 94, y0 + 28.5, 52); box(94, y0 + 31, 52, 6);

    label('IBAN ili broj računa primatelja', 80, y0 + 38.5, 66); box(80, y0 + 41, 66, 6);
    pdf.text(ibanGroups(f[9]), 82, y0 + 42.2, { size: 9, bold: true, width: 62 });
    label('Model', 80, y0 + 48, 12); box(80, y0 + 50.5, 12, 6);
    pdf.text(f[10], 80, y0 + 51.7, { size: 9, bold: true, width: 12, align: 'center' });
    label('Poziv na broj primatelja', 94, y0 + 48, 52); box(94, y0 + 50.5, 52, 6);
    pdf.text(f[11], 96, y0 + 51.7, { size: 9, bold: true, width: 48 });

    label('Šifra namjene', 80, y0 + 58, 14); box(80, y0 + 60.5, 14, 6);
    pdf.text(f[12], 80, y0 + 61.7, { size: 9, width: 14, align: 'center' });
    label('Opis plaćanja', 96, y0 + 58, 50); box(96, y0 + 60.5, 50, 12);
    pdf.text(f[13], 98, y0 + 61.7, { size: 8.5, width: 46, height: 10 });

    label('Datum izvršenja', 80, y0 + 74, 30); box(80, y0 + 76.5, 30, 6);

    // The barcode field (bottom left): the symbol 1 mm from its left and top edge.
    const { matrix } = slipBarcode(row);
    const fieldX = 8;
    const fieldY = y0 + 56;
    box(fieldX, fieldY, 60, 28);
    pdf.pdf417(matrix, fieldX + 1, fieldY + 1);
    pdf.text('Skenirajte barkod u aplikaciji svoje banke', fieldX, fieldY + 28.8, { size: 6, color: grey, width: 60 });

    // The payer's receipt.
    pdf.line(149, y0 + 1, 149, y0 + 97, { width: 0.3, dash: 1, color: '#999999' });
    const rx = 152;
    pdf.text('POTVRDA ZA PLATITELJA', rx, y0 + 2.5, { size: 7, bold: true, width: 52 });
    let ry = y0 + 9;
    const receipt = (t: string, v: string, bold = false) => {
        label(t, rx, ry, 52);
        const ht = pdf.text(v, rx, ry + 2.6, { size: 7.5, bold, width: 51 });
        ry += 3.8 + Math.max(ht, 3.2);
    };
    receipt('Platitelj', f[3]);
    receipt('Iznos', `EUR ${amount}`, true);
    receipt('IBAN primatelja', ibanGroups(f[9]));
    receipt('Model i poziv na broj primatelja', `${f[10]} ${f[11]}`);
    receipt('Primatelj', f[6]);
    receipt('Opis plaćanja', f[13]);
}

/** The slips as one PDF (one page each, in the given order) -> bytes. */
export async function renderSlipsPdf(pdfs: PdfService, rows: SlipRow[], title: string, lang: SlipLang, issuedOn: string): Promise<Buffer> {
    const pdf = pdfs.create({ title, subject: lang === 'hr' ? 'HUB-3A uplatnice' : 'HUB-3A payment slips' });
    for (const row of rows) drawSlipPage(pdf, row, lang, issuedOn);
    return pdf.end();
}

/** "Uplatnica-Luka-H-11-2026.pdf" (no full surname in a file name that travels). */
export const slipFileName = (row: SlipRow): string =>
    pdfFileName(`Uplatnica-${memberShort(row['MemberName'], row['MemberSurname']).replace(/\./g, '')}-${cellText(row['Period']).slice(4, 6)}-${cellText(row['Period']).slice(0, 4)}`);
