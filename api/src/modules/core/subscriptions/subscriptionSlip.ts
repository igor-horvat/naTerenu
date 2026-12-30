import { cellText } from '../../../common/database/resultSets';
import { type PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { pdf417SvgPath } from '../../../common/pdf/pdf417';
import { isValidHrIban } from '../../../common/validation/iban';
import { mod11ini } from '../fees/feeReference';
import { drawHub3Order, slipBarcode } from '../slips/slipPdf';
import { SLIP_MODEL, centsText, ibanGroups, slipCopyValues, type SlipRow } from '../slips/slipRules';
import { dayWords } from './subscriptionRules';

type Row = Record<string, unknown>;

/**
 * THE SLIP FOR THE CLUB'S SUBSCRIPTION (task 84; PLAN §4.29): HUB-3 to OUR account (AppConfig subscription_iban, _holder, _address), drawn when
 * asked for in the klub console, never stored and never in the phone app. IT IS A SLIP, NOT AN INVOICE (the invoice is made in another
 * program). No account set = no slip.
 *   reference    HR01 <ClubID>-<YYMM of the first unpaid period><K>: our bank statement says which club and from when
 *   description  "Na Terenu 1.9.2027-30.9.2027"
 */
export function subscriptionReference(clubID: number, periodFrom: string): string {
    const month = `${periodFrom.slice(2, 4)}${periodFrom.slice(5, 7)}`;
    return `${String(clubID)}-${month}${String(mod11ini(`${String(clubID)}${month}`))}`;
}
const shortDay = (day: string): string => { const [y, m, d] = day.split('-').map(Number); return `${String(d)}.${String(m)}.${String(y)}`; };

/** The slip as the HUB-3 code reads it (slips/slipRules.ts SlipRow), or null: no account, or nothing to pay. */
export function subscriptionSlipRow(s: Row | null): SlipRow | null {
    if (!s) return null;
    const iban = cellText(s['Iban']).replace(/\s/g, '');
    const cents = Number(s['AmountCents'] ?? 0);
    const from = cellText(s['PeriodFrom']); const until = cellText(s['PeriodUntil']);
    if (!isValidHrIban(iban) || !(cents > 0) || !from || !until) return null;
    const address = cellText(s['HolderAddress']);
    const comma = address.indexOf(',');
    return {
        OpenCents: cents, AmountCents: cents, Model: SLIP_MODEL, Reference: subscriptionReference(Number(s['ClubID'] ?? 0), from), Iban: iban,
        PayerName: cellText(s['LegalName']), PayerStreet: cellText(s['Address']), PayerCity: `${cellText(s['PostalCode'])} ${cellText(s['City'])}`.trim(),
        RecipientName: cellText(s['Holder']) || 'Na Terenu',
        RecipientStreet: (comma < 0 ? address : address.slice(0, comma)).trim(), RecipientCity: comma < 0 ? '' : address.slice(comma + 1).trim(),
        Description: `Na Terenu ${shortDay(from)}-${shortDay(until)}`,
    };
}

/** As the console shows it: the values to copy and the barcode as one SVG path (slips/slipViews.ts' shape). */
export function subscriptionSlipView(s: Row | null): Row | null {
    const row = subscriptionSlipRow(s);
    if (!s || !row) return null;
    const { matrix } = slipBarcode(row);
    return {
        PeriodFrom: cellText(s['PeriodFrom']), PeriodUntil: cellText(s['PeriodUntil']), Periods: Number(s['Periods'] ?? 1), AmountCents: Number(row['OpenCents']),
        copy: slipCopyValues(row),
        barcode: { Path: pdf417SvgPath(matrix), Cols: matrix.cols, Rows: matrix.rows, RowModules: 3, Quiet: 2 },
    };
}

const WORDS = {
    hr: {
        title: 'UPLATNICA ZA NA TERENU', period: 'Razdoblje', amount: 'Iznos', how: 'Kako platiti',
        howText: 'Otvorite aplikaciju svoje banke i skenirajte barkod na uplatnici ispod, ili prepišite podatke s nje. Uplatu upisujemo kad je vidimo na svojem računu, pa je tada vidite i u konzoli kluba.',
        not: 'Ovo je uplatnica, ne račun. Račun dobivate posebno.', issued: 'Izrađeno u konzoli kluba',
    },
    en: {
        title: 'SLIP FOR NA TERENU', period: 'Period', amount: 'Amount', how: 'How to pay',
        howText: 'Open your bank\'s app and scan the barcode on the slip below, or copy its details. We record the payment when we see it on our account, and then you see it in the club\'s console too.',
        not: 'This is a payment slip, not an invoice. You get the invoice separately.', issued: 'Made in the club\'s console',
    },
} as const;

/** An A4 page: a few lines and the HUB-3A order in its bottom 99 mm; null when there is no slip. */
export async function renderSubscriptionSlipPdf(pdfs: PdfService, s: Row | null, lang: 'hr' | 'en', issuedOn: string): Promise<Buffer | null> {
    const row = subscriptionSlipRow(s);
    if (!s || !row) return null;
    const w = WORDS[lang];
    const grey = '#555555';
    const c = slipCopyValues(row);
    const pdf = pdfs.create({ title: `${w.title}: ${cellText(s['LegalName'])}`, subject: 'HUB-3A', author: 'Na Terenu' });
    pdf.page();
    pdf.text(cellText(s['LegalName']), 15, 14, { size: 14, bold: true, width: 115 });
    pdf.text(w.title, 120, 15, { size: 9, bold: true, width: 75, align: 'right' });
    pdf.line(15, 28, 195, 28, { width: 0.6 });
    pdf.text(w.period, 15, 32, { size: 7.5, color: grey });
    pdf.text(`${dayWords(s['PeriodFrom'], lang)} – ${dayWords(s['PeriodUntil'], lang)}`, 15, 36, { size: 12, bold: true, width: 110 });
    pdf.text(w.amount, 130, 32, { size: 7.5, color: grey, width: 65, align: 'right' });
    pdf.text(`${centsText(Number(row['OpenCents']), lang)} €`, 120, 36, { size: 18, bold: true, width: 75, align: 'right' });
    let y = 56;
    pdf.text(w.how, 15, y, { size: 10, bold: true });
    y += 5.5;
    y += pdf.text(w.howText, 15, y, { size: 9, width: 180, color: '#333333' }) + 4;
    y += pdf.text(w.not, 15, y, { size: 9, bold: true, width: 180 }) + 6;
    pdf.text(`IBAN: ${ibanGroups(c.Iban)}    Model i poziv na broj: ${c.ModelReference}`, 15, y, { size: 8.5, width: 180 });
    pdf.text(`Opis plaćanja: ${c.Description}`, 15, y + 5, { size: 8.5, width: 180 });
    pdf.text(`${w.issued} ${dayWords(issuedOn, lang)}`, 15, 186, { size: 7, color: grey, width: 180 });
    drawHub3Order(pdf, row);
    return pdf.end();
}
export const subscriptionSlipFileName = (s: Row | null): string => pdfFileName(`Uplatnica Na Terenu ${cellText(s?.['PeriodFrom']).slice(0, 7)}`);
