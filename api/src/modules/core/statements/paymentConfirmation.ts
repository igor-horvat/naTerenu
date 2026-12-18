import { cellText } from '../../../common/database/resultSets';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { dayText, periodWords } from '../slips/slipPdf';
import { centsText } from '../slips/slipRules';

/**
 * THE CONFIRMATION OF A CASH PAYMENT (potvrda o uplati; PLAN §4.5 step 5; task 14): one A4 page drawn from ClubPaymentGet /
 * MemberPaymentGet, never stored -- the club (legal name, address, OIB), "POTVRDA O UPLATI br. <No>/<Year>", the day, who
 * paid, for which member, the amount, what it paid (the charges) and what is left as the member's credit, who received
 * the cash. It says it is NOT AN INVOICE (v1 issues none: PLAN §4.0) and carries "NACRT" until the club's accountant has
 * confirmed its form (PLAN §10 step 4: "the confirmation for a cash fee"). An undone payment prints STORNIRANO. Croatian by
 * default (the club's paper); English when asked (`Lang=en`), for a parent who reads English.
 */

export type ConfirmationLang = 'hr' | 'en';
type Row = Record<string, unknown>;

const WORDS: Record<ConfirmationLang, Record<string, string>> = {
    hr: {
        title: 'POTVRDA O UPLATI', no: 'br.', day: 'Datum uplate', payer: 'Uplatitelj', member: 'Za člana', memberNo: 'članski broj', method: 'Način plaćanja',
        cash: 'gotovina', bank: 'uplata na račun', amount: 'Iznos', paid: 'Uplata je raspoređena na', opening: 'Početno stanje (dug iz ranijeg razdoblja)',
        credit: 'Preplata: ostaje članu i podmiruje iduće zaduženje', received: 'Primio/la', signature: 'Potpis', oib: 'OIB',
        notInvoice: 'Ova potvrda nije račun.', draft: 'NACRT', draftLine: 'Oblik potvrde potvrđuje knjigovođa kluba.',
        undone: 'STORNIRANO', made: 'Izrađeno u aplikaciji Na Terenu {{day}}', none: 'nije raspoređena (preplata)',
    },
    en: {
        title: 'CONFIRMATION OF PAYMENT', no: 'no.', day: 'Paid on', payer: 'Paid by', member: 'For member', memberNo: 'member number', method: 'Paid in',
        cash: 'cash', bank: 'bank transfer', amount: 'Amount', paid: 'The payment covers', opening: 'Opening balance (owed from an earlier period)',
        credit: 'Overpayment: stays with the member and pays the next charge', received: 'Received by', signature: 'Signature', oib: 'OIB',
        notInvoice: 'This confirmation is not an invoice.', draft: 'DRAFT', draftLine: 'The form of this confirmation is to be confirmed by the club\'s accountant.',
        undone: 'CANCELLED', made: 'Made in Na Terenu on {{day}}.', none: 'not put on a charge (overpayment)',
    },
};

/** "1/2026" -- the confirmation's number as it is printed and searched. */
export const confirmationNumber = (p: Row): string =>
    (p['ConfirmationNo'] ? `${cellText(p['ConfirmationNo'])}/${cellText(p['ConfirmationYear'])}` : '');

/** "Potvrda-o-uplati-1-2026.pdf" */
export const confirmationFileName = (p: Row): string =>
    pdfFileName(`Potvrda-o-uplati-${confirmationNumber(p).replace('/', '-') || cellText(p['PaymentID'])}`);

export async function renderConfirmationPdf(pdfs: PdfService, d: { payment: Row; member: Row | null; club: Row | null; allocations: Row[] },
    lang: ConfirmationLang, today: string): Promise<Buffer> {
    const w = WORDS[lang];
    const p = d.payment;
    const club = d.club ?? {};
    const member = d.member ?? {};
    const pdf = pdfs.create({ title: `${w.title} ${confirmationNumber(p)}`, subject: w.title });
    pdf.page();
    const grey = '#555555';
    const undone = cellText(p['Status']) === 'undone';

    pdf.text(w.draft, 15, 120, { size: 70, bold: true, color: '#F1F1F1', width: 180, align: 'center' });
    pdf.text(cellText(club['LegalName']) || cellText(club['ShortName']), 15, 15, { size: 13, bold: true, width: 115 });
    const address = [cellText(club['Address']), [cellText(club['PostalCode']), cellText(club['City'])].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const h = pdf.text([address, club['Oib'] ? `${w.oib} ${cellText(club['Oib'])}` : ''].filter(Boolean).join(' · '), 15, 22, { size: 9, color: grey, width: 115 });
    pdf.text(w.title, 120, 15, { size: 12, bold: true, width: 75, align: 'right' });
    pdf.text(`${w.no} ${confirmationNumber(p)}`, 120, 22, { size: 11, width: 75, align: 'right' });
    let y = Math.max(32, 22 + h + 4);
    pdf.line(15, y, 195, y, { width: 0.6 });
    y += 6;

    const row = (label: string, value: string, bold = false) => {
        pdf.text(label, 15, y, { size: 9, color: grey, width: 45 });
        const t = pdf.text(value, 62, y, { size: 10.5, bold, width: 133 });
        y += Math.max(6.5, t + 2);
    };
    row(w.day, dayText(p['PaidOn'], lang));
    if (cellText(p['PayerName'])) row(w.payer, cellText(p['PayerName']));
    const memberName = [cellText(member['Name']), cellText(member['Surname'])].filter(Boolean).join(' ');
    row(w.member, `${memberName}${member['MemberNo'] ? ` (${w.memberNo} ${cellText(member['MemberNo'])})` : ''}`, true);
    row(w.method, cellText(p['Method']) === 'cash' ? w.cash : w.bank);
    y += 2;
    pdf.text(w.amount, 15, y + 2, { size: 9, color: grey, width: 45 });
    pdf.text(`${centsText(Number(p['AmountCents'] ?? 0), lang)} €`, 62, y, { size: 20, bold: true, width: 133 });
    y += 14;

    pdf.text(w.paid, 15, y, { size: 8, bold: true, color: grey });
    y += 4.5;
    pdf.line(15, y, 195, y, { width: 0.3, color: '#999999' });
    y += 2.5;
    const active = d.allocations.filter((a) => cellText(a['Status']) === (undone ? 'undone' : 'active'));
    let allocated = 0;
    for (const a of active) {
        const what = cellText(a['Kind']) === 'opening' ? w.opening : `${cellText(a['PlanName'])} · ${periodWords(cellText(a['Period']), lang)}`;
        const ref = a['Reference'] ? `  (${cellText(a['Model'])} ${cellText(a['Reference'])})` : '';
        const t = pdf.text(`${what}${ref}`, 15, y, { size: 9.5, width: 140 });
        pdf.text(centsText(Number(a['AmountCents'] ?? 0), lang), 155, y, { size: 9.5, width: 40, align: 'right' });
        allocated += Number(a['AmountCents'] ?? 0);
        y += Math.max(6, t + 1.5);
    }
    const rest = Number(p['AmountCents'] ?? 0) - allocated;
    if (active.length === 0 || rest > 0) {
        const t = pdf.text(active.length === 0 ? w.none : w.credit, 15, y, { size: 9.5, width: 140, color: grey });
        pdf.text(centsText(rest, lang), 155, y, { size: 9.5, width: 40, align: 'right', color: grey });
        y += Math.max(6, t + 1.5);
    }
    pdf.line(15, y, 195, y, { width: 0.3, color: '#999999' });
    y += 14;

    pdf.text(w.received, 15, y, { size: 9, color: grey, width: 60 });
    pdf.text(cellText(p['TakenByName']), 15, y + 4.5, { size: 10.5, width: 80 });
    pdf.line(120, y + 10, 195, y + 10, { width: 0.4 });
    pdf.text(w.signature, 120, y + 11, { size: 8, color: grey, width: 75, align: 'center' });
    y += 24;

    pdf.text(w.notInvoice, 15, y, { size: 9, bold: true, width: 180 });
    pdf.text(`${w.draft}: ${w.draftLine}`, 15, y + 5, { size: 8, color: '#B91C1C', width: 180 });
    if (undone) {
        pdf.rect(15, 255, 180, 16, { stroke: '#B91C1C', fill: '#FEF2F2', width: 0.6 });
        pdf.text(`${w.undone} ${dayText(p['UndoneAt'], lang)}`, 15, 259, { size: 16, bold: true, color: '#B91C1C', width: 180, align: 'center' });
    }
    pdf.text(w.made.replace('{{day}}', dayText(today, lang)), 15, 282, { size: 7, color: grey, width: 180 });
    return pdf.end();
}
