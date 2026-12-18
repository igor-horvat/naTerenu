import { cellText } from '../../../common/database/resultSets';
import { PdfDoc, PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { dayText, drawSlipPage, periodWords } from '../slips/slipPdf';
import { centsText, memberShort, type SlipRow } from '../slips/slipRules';

/**
 * THE REMINDER'S ATTACHMENT (task 15; PLAN §4.6 step 1: "with the slip", "with the slip and the member card"): one PDF,
 * drawn when the mail goes and never stored --
 *   - THE SLIPS of the message's charges that are still open (task 13's page: the letter in the payer's language, the
 *     HUB-3A order with the PDF417 barcode for what is open NOW);
 *   - for an opomena, THE MEMBER CARD: every line of the member's card (the view MemberLedger, as the treasurer and
 *     the payer see it in the app) with the running balance, what is owed and what of it is overdue.
 */

type Row = Record<string, unknown>;
export interface DunningCard { member: Row; state: Row; ledger: Row[] }

const WORDS = {
    hr: {
        card: 'KARTICA ČLANA', member: 'Član', memberNo: 'članski broj', day: 'Datum', what: 'Opis', debit: 'Zaduženje', credit: 'Uplata',
        balance: 'Saldo', owes: 'Ukupno duguje', overdue: 'Od toga dospjelo', opening: 'Početno stanje', openingCredit: 'Početno stanje (preplata)',
        payment: 'Uplata', bank: 'na račun', cash: 'gotovina', cancelled: 'stornirano', writtenOff: 'otpisano', undone: 'poništeno',
        made: 'Stanje na dan {{day}}, izrađeno u aplikaciji Na Terenu za {{club}}.', due: 'dospijeće',
    },
    en: {
        card: 'MEMBER CARD', member: 'Member', memberNo: 'member number', day: 'Date', what: 'Description', debit: 'Charged', credit: 'Paid',
        balance: 'Balance', owes: 'Owed in total', overdue: 'Of that overdue', opening: 'Opening balance', openingCredit: 'Opening balance (credit)',
        payment: 'Payment', bank: 'bank transfer', cash: 'cash', cancelled: 'cancelled', writtenOff: 'written off', undone: 'undone',
        made: 'The balance on {{day}}, made in Na Terenu for {{club}}.', due: 'due',
    },
} as const;
type Lang = keyof typeof WORDS;

/** One card line's description. */
export function cardLineText(l: Row, lang: Lang): string {
    const w = WORDS[lang];
    const kind = cellText(l['EntryKind']);
    const status = cellText(l['Status']);
    let what: string;
    if (kind === 'payment') what = `${w.payment} (${cellText(l['PlanName']) === 'cash' ? w.cash : w.bank})`;
    else if (kind === 'opening') what = w.opening;
    else if (kind === 'opening_credit') what = w.openingCredit;
    else what = `${cellText(l['PlanName'])} · ${periodWords(cellText(l['Period']), lang)}`;
    const mark = status === 'cancelled' ? w.cancelled : status === 'written_off' ? w.writtenOff : status === 'undone' ? w.undone : '';
    return mark ? `${what} (${mark})` : what;
}

/** The member card as one (or more) A4 pages of `pdf`. */
export function drawCardPages(pdf: PdfDoc, card: DunningCard, lang: Lang, day: string): void {
    const w = WORDS[lang];
    const grey = '#555555';
    const m = card.member;
    const club = cellText(m['LegalName']) || cellText(m['ClubName']);
    const head = (): number => {
        pdf.page();
        pdf.text(club, 15, 14, { size: 13, bold: true, width: 120 });
        pdf.text(w.card, 120, 15, { size: 9, bold: true, width: 75, align: 'right' });
        pdf.line(15, 22, 195, 22, { width: 0.6 });
        pdf.text(w.member, 15, 26, { size: 7.5, color: grey });
        const name = [cellText(m['Name']), cellText(m['Surname'])].filter(Boolean).join(' ');
        pdf.text(`${name}${m['MemberNo'] ? `  (${w.memberNo} ${cellText(m['MemberNo'])})` : ''}`, 15, 30, { size: 11, bold: true, width: 180 });
        let y = 40;
        pdf.text(w.day, 15, y, { size: 7.5, bold: true, color: grey, width: 22 });
        pdf.text(w.what, 38, y, { size: 7.5, bold: true, color: grey, width: 92 });
        pdf.text(w.debit, 130, y, { size: 7.5, bold: true, color: grey, width: 20, align: 'right' });
        pdf.text(w.credit, 152, y, { size: 7.5, bold: true, color: grey, width: 20, align: 'right' });
        pdf.text(w.balance, 174, y, { size: 7.5, bold: true, color: grey, width: 21, align: 'right' });
        y += 4;
        pdf.line(15, y, 195, y, { width: 0.3, color: '#999999' });
        return y + 2;
    };
    let y = head();
    for (const l of card.ledger) {
        if (y > 270) y = head();
        const debit = Number(l['DebitCents'] ?? 0);
        const credit = Number(l['CreditCents'] ?? 0);
        const bal = Number(l['BalanceCents'] ?? 0);
        const due = cellText(l['DueDate']) ? ` · ${w.due} ${dayText(l['DueDate'], lang)}` : '';
        pdf.text(dayText(l['EntryDate'], lang), 15, y, { size: 8.5, width: 22 });
        const h = pdf.text(`${cardLineText(l, lang)}${cellText(l['EntryKind']) === 'payment' ? '' : due}`, 38, y, { size: 8.5, width: 90 });
        pdf.text(debit ? centsText(debit, lang) : '', 130, y, { size: 8.5, width: 20, align: 'right' });
        pdf.text(credit ? centsText(credit, lang) : '', 152, y, { size: 8.5, width: 20, align: 'right' });
        pdf.text(`${bal < 0 ? '−' : ''}${centsText(Math.abs(bal), lang)}`, 174, y, { size: 8.5, width: 21, align: 'right' });
        y += Math.max(5, h + 1.5);
    }
    if (y > 260) y = head();
    pdf.line(15, y, 195, y, { width: 0.3, color: '#999999' });
    y += 3;
    const owes = Number(card.state['BalanceCents'] ?? 0);
    const overdue = Number(card.state['OverdueCents'] ?? 0);
    pdf.text(w.owes, 15, y, { size: 10, bold: true });
    pdf.text(`${owes < 0 ? '−' : ''}${centsText(Math.abs(owes), lang)} €`, 150, y, { size: 10, bold: true, width: 45, align: 'right' });
    y += 6;
    pdf.text(w.overdue, 15, y, { size: 9, color: grey });
    pdf.text(`${centsText(Math.max(0, overdue), lang)} €`, 150, y, { size: 9, width: 45, align: 'right', color: grey });
    pdf.text(w.made.replace('{{day}}', dayText(day, lang)).replace('{{club}}', club), 15, 284, { size: 7, color: grey, width: 180 });
}

/** The slips (open ones only) and, when asked, the card -> one PDF. */
export async function renderDunningPdf(pdfs: PdfService, d: { slips: SlipRow[]; card: DunningCard | null }, lang: Lang, day: string, title: string): Promise<Buffer> {
    const pdf = pdfs.create({ title, subject: lang === 'hr' ? 'Podsjetnik: uplatnice i kartica člana' : 'Reminder: payment slips and member card' });
    for (const row of d.slips) drawSlipPage(pdf, row, lang, day);
    if (d.card) drawCardPages(pdf, d.card, lang, day);
    return pdf.end();
}

/** "Podsjetnik-Luka-H-2026-11-20.pdf" / "Opomena-…" (no full surname in a file name that travels). */
export const dunningFileName = (firm: boolean, lang: Lang, name: unknown, surname: unknown, day: string): string =>
    pdfFileName(`${lang === 'hr' ? (firm ? 'Opomena' : 'Podsjetnik') : (firm ? 'Overdue-notice' : 'Reminder')}-${memberShort(name, surname).replace(/\./g, '')}-${day}`);
