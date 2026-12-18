import { cellText } from '../../../common/database/resultSets';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { dayText } from '../slips/slipPdf';
import { centsText } from '../slips/slipRules';
import { cashDocLabel } from './treasuryRules';

/**
 * THE CASH DOCUMENT OF AN ENTRY (blagajnička uplatnica / isplatnica; PLAN §4.14 step 4; task 22): one A4 page drawn from
 * ClubTreasuryEntryGet, never stored -- the club's header (name, address, OIB), "UPLATNICA br. U-3/2026" or "ISPLATNICA br.
 * I-1/2026", the day, who paid in / who was paid, what for (the description and the type), the bill's number, the member, the
 * amount; a transfer says which account the cash went to / came from; a storno says which document it cancels, and a
 * storno'd document says by which. Two signature lines (the treasurer; who paid in / received). It carries "NACRT" until the
 * club's accountant has confirmed the form (PLAN §10 step 4: "uplatnica and isplatnica numbering"). Croatian (the club's
 * paper); English when asked.
 */
export type CashDocLang = 'hr' | 'en';
type Row = Record<string, unknown>;

const WORDS: Record<CashDocLang, Record<string, string>> = {
    hr: {
        uplatnica: 'BLAGAJNIČKA UPLATNICA', isplatnica: 'BLAGAJNIČKA ISPLATNICA', no: 'br.', day: 'Datum', payerIn: 'Uplatitelj', payerOut: 'Primatelj',
        purpose: 'Svrha', type: 'Vrsta', doc: 'Broj računa', member: 'Član', memberNo: 'članski broj', amount: 'Iznos', oib: 'OIB',
        deposit: 'Polog gotovine na račun', withdrawal: 'Podizanje gotovine s računa', account: 'račun', transfer: 'Prijenos (nije primitak ni izdatak)',
        cashier: 'Blagajnik', paidIn: 'Uplatio/la', received: 'Primio/la', storno: 'STORNO', stornoOf: 'Stornira dokument', stornoBy: 'STORNIRANO dokumentom',
        reason: 'Razlog', draft: 'NACRT', draftLine: 'Oblik i numeraciju blagajničkih dokumenata potvrđuje knjigovođa kluba.',
        made: 'Izrađeno u aplikaciji Na Terenu {{day}}', fee: 'Uplata članarine', by: 'Unio/la',
    },
    en: {
        uplatnica: 'CASH RECEIPT VOUCHER', isplatnica: 'CASH PAYMENT VOUCHER', no: 'no.', day: 'Date', payerIn: 'Paid in by', payerOut: 'Paid to',
        purpose: 'Purpose', type: 'Type', doc: 'Bill number', member: 'Member', memberNo: 'member number', amount: 'Amount', oib: 'OIB',
        deposit: 'Cash deposited to the account', withdrawal: 'Cash withdrawn from the account', account: 'account', transfer: 'Transfer (neither a receipt nor an expenditure)',
        cashier: 'Treasurer', paidIn: 'Paid in by', received: 'Received by', storno: 'REVERSAL', stornoOf: 'Reverses document', stornoBy: 'REVERSED by document',
        reason: 'Reason', draft: 'DRAFT', draftLine: 'The form and numbering of cash documents are to be confirmed by the club\'s accountant.',
        made: 'Made in Na Terenu on {{day}}.', fee: 'Fee payment', by: 'Entered by',
    },
};

/** "Uplatnica-U-3-2026.pdf" */
export const cashDocFileName = (e: Row): string => {
    const label = cashDocLabel(e['CashDocKind'], e['CashDocNo'], e['CashDocYear']);
    return pdfFileName(`${cellText(e['CashDocKind']) === 'uplatnica' ? 'Uplatnica' : 'Isplatnica'}-${label.replace('/', '-') || cellText(e['EntryID'])}`);
};

export async function renderCashDocumentPdf(pdfs: PdfService, d: { entry: Row; club: Row | null; pair: Row[] }, lang: CashDocLang, today: string): Promise<Buffer> {
    const w = WORDS[lang];
    const e = d.entry;
    const club = d.club ?? {};
    const kind = cellText(e['CashDocKind']) === 'uplatnica' ? 'uplatnica' : 'isplatnica';
    const label = cashDocLabel(e['CashDocKind'], e['CashDocNo'], e['CashDocYear']);
    const amount = Number(e['AmountCents'] ?? 0);
    const isStorno = Number(e['StornoOfEntryID'] ?? 0) > 0;
    const stornoBy = d.pair.find((p) => cellText(p['Role']) === 'storno');
    const original = d.pair.find((p) => cellText(p['Role']) === 'original');
    const pdf = pdfs.create({ title: `${w[kind]} ${label}`, subject: w[kind] });
    pdf.page();
    const grey = '#555555';

    pdf.text(w.draft, 15, 120, { size: 70, bold: true, color: '#F1F1F1', width: 180, align: 'center' });
    pdf.text(cellText(club['LegalName']) || cellText(club['ShortName']), 15, 15, { size: 13, bold: true, width: 110 });
    const address = [cellText(club['Address']), [cellText(club['PostalCode']), cellText(club['City'])].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const h = pdf.text([address, club['Oib'] ? `${w.oib} ${cellText(club['Oib'])}` : ''].filter(Boolean).join(' · '), 15, 22, { size: 9, color: grey, width: 110 });
    pdf.text(isStorno ? `${w.storno}: ${w[kind]}` : w[kind], 115, 15, { size: 11.5, bold: true, width: 80, align: 'right' });
    pdf.text(`${w.no} ${label}`, 115, 22, { size: 12, bold: true, width: 80, align: 'right' });
    let y = Math.max(32, 22 + h + 4);
    pdf.line(15, y, 195, y, { width: 0.6 });
    y += 6;

    const row = (labelText: string, value: string, bold = false) => {
        if (!value) return;
        pdf.text(labelText, 15, y, { size: 9, color: grey, width: 45 });
        const t = pdf.text(value, 62, y, { size: 10.5, bold, width: 133 });
        y += Math.max(6.5, t + 2);
    };
    row(w.day, dayText(e['EntryDate'], lang));
    const transfer = cellText(e['Kind']) === 'transfer';
    if (transfer) {
        const bank = cellText(e['AccountKind']) === 'bank' ? e : { AccountIban: e['ToAccountIban'], AccountBank: e['ToAccountBank'] };
        const acc = [cellText(bank['AccountBank']), cellText(bank['AccountIban'])].filter(Boolean).join(' ');
        row(w.purpose, `${kind === 'isplatnica' ? w.deposit : w.withdrawal}${acc ? ` (${w.account} ${acc})` : ''}`, true);
        row(w.type, w.transfer);
    } else {
        row(kind === 'uplatnica' ? w.payerIn : w.payerOut, cellText(e['PartnerName']));
        row(w.purpose, cellText(e['Description']) || (cellText(e['Source']) === 'payment' ? w.fee : ''), true);
        row(w.type, cellText(lang === 'en' ? e['TypeNameEn'] : e['TypeNameHr']) || cellText(e['Type']));
        row(w.doc, cellText(e['DocumentNo']));
        if (e['MemberID']) row(w.member, `${cellText(e['MemberName'])}${e['MemberNo'] ? ` (${w.memberNo} ${cellText(e['MemberNo'])})` : ''}`);
    }
    if (isStorno && original) {
        row(w.stornoOf, `${cashDocLabel(original['CashDocKind'], original['CashDocNo'], original['CashDocYear'])} · ${dayText(original['EntryDate'], lang)}`, true);
        row(w.reason, cellText(original['StornoReason']));
    }
    y += 2;
    pdf.text(w.amount, 15, y + 2, { size: 9, color: grey, width: 45 });
    pdf.text(`${amount < 0 ? '-' : ''}${centsText(Math.abs(amount), lang)} €`, 62, y, { size: 20, bold: true, width: 133 });
    y += 16;
    pdf.line(15, y, 195, y, { width: 0.3, color: '#999999' });
    y += 14;

    pdf.text(w.cashier, 15, y, { size: 9, color: grey, width: 60 });
    pdf.text(cellText(e['CreatedByName']), 15, y + 4.5, { size: 10.5, width: 80 });
    pdf.line(15, y + 16, 90, y + 16, { width: 0.4 });
    pdf.text(kind === 'uplatnica' ? w.paidIn : w.received, 120, y, { size: 9, color: grey, width: 75 });
    pdf.line(120, y + 16, 195, y + 16, { width: 0.4 });
    y += 26;
    pdf.text(`${w.draft}: ${w.draftLine}`, 15, y, { size: 8, color: '#B91C1C', width: 180 });

    if (stornoBy) {
        pdf.rect(15, 250, 180, 20, { stroke: '#B91C1C', fill: '#FEF2F2', width: 0.6 });
        pdf.text(`${w.stornoBy} ${cashDocLabel(stornoBy['CashDocKind'], stornoBy['CashDocNo'], stornoBy['CashDocYear'])} · ${dayText(stornoBy['EntryDate'], lang)}`,
            15, 254, { size: 13, bold: true, color: '#B91C1C', width: 180, align: 'center' });
        if (cellText(e['StornoReason'])) pdf.text(`${w.reason}: ${cellText(e['StornoReason'])}`, 20, 262, { size: 8.5, color: '#B91C1C', width: 170, align: 'center' });
    }
    pdf.text(w.made.replace('{{day}}', dayText(today, lang)), 15, 282, { size: 7, color: grey, width: 180 });
    return pdf.end();
}
