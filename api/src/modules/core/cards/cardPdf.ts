import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { qrMatrix } from '../members/claimLetters';
import { printedName } from './cardRules';

/**
 * THE PRINTED MEMBERSHIP CARD (PLAN §4.23 step 3; task 78): a card the size of a bank card (ID-1, 85.6 x 54 mm) at the top of
 * an A4 page, with a dashed line to cut along, and what it is for under it. Drawn when asked for and NEVER STORED.
 *
 * WHAT THE CARD SAYS (and nothing more): the club, "Članska iskaznica", the holder as "Luka H." (the first name and the
 * surname's first letter), the groups, the season, "Iskaznica 2" (which print it is: a reprint cancels the one before), and the
 * QR code -- NT1P.<Ref>.<MAC>, letters only: a stranger's camera opens nothing and learns nothing about the child. No member
 * number, no date of birth, no OIB, no address, no phone.
 */
export interface CardPrint { Ref: string; Code: string; PrintNo: number; IssuedAt: string }
export interface CardHolder { Name: string; Surname: string; Groups: string; Season: string }
export interface CardClub { ShortName: string; Name: string }
export type CardLang = 'hr' | 'en';

export const CARD_W = 85.6;
export const CARD_H = 54;

const WORDS = {
    hr: {
        title: 'Članska iskaznica', season: 'Sezona', no: 'Iskaznica', subject: 'Članska iskaznica za tisak',
        how: [
            'Izrežite iskaznicu po isprekidanoj crti (veličine je bankovne kartice) i po želji je plastificirajte.',
            'Na treningu je trener skenira u aplikaciji Na Terenu i dolazak se sam upiše.',
            'Kod na iskaznici ne otkriva ništa o djetetu: nije poveznica i nema u sebi ni ime, ni OIB, ni datum rođenja.',
            'Ako se iskaznica izgubi, roditelj ili uprava kluba poništava je u aplikaciji (Moje › Članska iskaznica) i tiska novu: stara tada prestaje vrijediti.',
        ],
    },
    en: {
        title: 'Membership card', season: 'Season', no: 'Card', subject: 'Membership card to print',
        how: [
            'Cut the card out along the dashed line (it is the size of a bank card) and laminate it if you like.',
            'At training the coach scans it in the Na Terenu app and the attendance is recorded.',
            'The code on the card tells nothing about the child: it is not a link and holds no name, no OIB and no date of birth.',
            'If the card is lost, a parent or the club\'s board cancels it in the app (Mine › Membership card) and prints a new one: the old one stops working.',
        ],
    },
} as const;

/** What the card and the page say, as text (the spec reads it; the PDF draws exactly this). */
export function cardLines(club: CardClub, m: CardHolder, card: CardPrint, lang: CardLang): { club: string; title: string; name: string;
    groups: string; season: string; no: string; how: readonly string[] } {
    const w = WORDS[lang];
    return {
        club: club.ShortName || club.Name, title: w.title, name: printedName(m.Name, m.Surname), groups: m.Groups,
        season: m.Season ? `${w.season} ${m.Season}` : '', no: `${w.no} ${String(card.PrintNo)}`, how: w.how,
    };
}

export const cardFileName = (m: CardHolder, card: CardPrint, lang: CardLang): string =>
    pdfFileName(`${lang === 'en' ? 'Membership card' : 'Clanska iskaznica'} ${printedName(m.Name, m.Surname)} ${String(card.PrintNo)}`);

export async function renderCardPdf(pdfs: PdfService, club: CardClub, m: CardHolder, card: CardPrint, lang: CardLang): Promise<Buffer> {
    const t = cardLines(club, m, card, lang);
    const doc = pdfs.create({ title: `${t.title} - ${t.club}`, subject: WORDS[lang].subject });
    doc.page();
    const x = (210 - CARD_W) / 2;
    const y = 20;
    // the cut line, then the card's own thin border inside it
    const cut = { width: 0.3, color: '#888888', dash: 1 };
    doc.line(x - 1, y - 1, x + CARD_W + 1, y - 1, cut).line(x - 1, y + CARD_H + 1, x + CARD_W + 1, y + CARD_H + 1, cut);
    doc.line(x - 1, y - 1, x - 1, y + CARD_H + 1, cut).line(x + CARD_W + 1, y - 1, x + CARD_W + 1, y + CARD_H + 1, cut);
    doc.rect(x, y, CARD_W, CARD_H, { stroke: '#1f4e8c', width: 0.6 });
    doc.rect(x, y, CARD_W, 9, { fill: '#1f4e8c' });
    doc.text(t.club, x + 4, y + 2.4, { size: 10, bold: true, width: CARD_W - 8, color: '#ffffff', ellipsis: true });

    const left = x + 4;
    const textW = CARD_W - 8 - 34;
    doc.text(t.title.toLocaleUpperCase(lang === 'en' ? 'en' : 'hr'), left, y + 12.5, { size: 7, bold: true, width: textW, color: '#555555' });
    doc.text(t.name, left, y + 17.5, { size: 15, bold: true, width: textW, ellipsis: true });
    let ty = y + 27;
    if (t.groups) ty += doc.text(t.groups, left, ty, { size: 8.5, width: textW, height: 8, color: '#222222' }) + 1;
    if (t.season) doc.text(t.season, left, Math.max(ty, y + 36), { size: 8.5, width: textW, color: '#222222' });
    doc.text(t.no, left, y + CARD_H - 7, { size: 7.5, width: textW, color: '#555555' });
    doc.text('Na Terenu', left, y + CARD_H - 7, { size: 7.5, width: CARD_W - 8, align: 'right', color: '#555555' });

    // the QR: 32 mm with its quiet zone, on the right
    const qr = qrMatrix(card.Code);
    const side = 32;
    const mod = side / (qr.size + 8);
    const qx = x + CARD_W - side - 2 + 4 * mod;
    const qy = y + 10.5 + 4 * mod;
    const k = 72 / 25.4;
    doc.doc.save();
    for (let r = 0; r < qr.size; r++) {
        let c = 0;
        while (c < qr.size) {
            if (!qr.dark(r, c)) { c++; continue; }
            let n = 1;
            while (c + n < qr.size && qr.dark(r, c + n)) n++;
            doc.doc.rect((qx + c * mod) * k, (qy + r * mod) * k, n * mod * k, mod * k);
            c += n;
        }
    }
    doc.doc.fill('#000000');
    doc.doc.restore();

    let hy = y + CARD_H + 14;
    for (const line of t.how) hy += doc.text(line, 25, hy, { size: 10, width: 160, lineGap: 1.5 }) + 3;
    doc.text('Na Terenu', 25, 280, { size: 8, width: 160, align: 'center', color: '#777777' });
    return doc.end();
}
