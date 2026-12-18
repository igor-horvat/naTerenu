import QRCode from 'qrcode';

import { PdfService } from '../../../common/pdf/pdf.service';
import { formatClaimCode } from './claimRules';
import { hrDate } from './memberRules';

/**
 * THE PRINTABLE LETTER WITH THE CLAIM CODE (PLAN §1.5, §3.2 step 2; task 10): one A4 page per member, in a batch --
 * the club, who it is for, the personal code and its QR (<app>/p/<code>), and the three steps. Drawn when asked for and
 * NEVER STORED: the PDF is the only place a code is readable (the database keeps its keyed hash).
 * Croatian: a letter a Croatian club hands to its members' parents. pdfkit + Noto Sans (common/pdf); the QR is drawn
 * as filled squares from the `qrcode` package's matrix (no image, crisp at any size).
 */
export interface LetterClub { ShortName: string; LegalName: string; Address: string; PostalCode: string; City: string }
export interface LetterMember { Name: string; Surname: string; MemberNo: number; Groups: string; ContactName: string; ExpiresAt: string | null; Code: string }

export const LETTER_TITLE = 'Povezivanje s članom u aplikaciji Na Terenu';
export const letterFileBase = (shortName: string, day: string): string => `Pisma s kodom ${shortName} ${day}`;

/** The QR's dark modules, row by row (error correction M). */
export function qrMatrix(text: string): { size: number; dark: (row: number, col: number) => boolean } {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const { size, data } = qr.modules;
    return { size, dark: (r, c) => data[r * size + c] === 1 };
}

/** What a letter says, as text (the spec reads it; the PDF draws exactly this). */
export function letterLines(club: LetterClub, m: LetterMember, link: string): { intro: string; steps: string[]; note: string } {
    return {
        intro: `${club.ShortName} koristi aplikaciju Na Terenu za raspored, obavijesti i članarine. Ovim se kodom povezujete s članom `
            + `${m.Name} ${m.Surname}`.trim() + ': kao roditelj ili skrbnik djeteta, ili kao sam član ako ste punoljetni.',
        steps: [
            'Skenirajte QR kod kamerom mobitela ili u preglednik upišite poveznicu iz okvira.',
            'Prijavite se ili izradite račun (jedan račun vrijedi za sve klubove i svu djecu).',
            'Provjerite ime i datum rođenja člana pa potvrdite.',
        ],
        note: `Kod je osoban i vrijedi jednom${m.ExpiresAt ? `, najkasnije do ${hrDate(m.ExpiresAt).replace(/\.$/, '')}` : ''}. Ne dijelite ga. Ako ga izgubite, tajnik kluba izdat će novi. `
            + `Poveznica: ${link}`,
    };
}

export async function lettersPdf(pdf: PdfService, club: LetterClub, members: LetterMember[], claimLink: string, printedOn: string): Promise<Buffer> {
    const doc = pdf.create({ title: `${LETTER_TITLE} - ${club.ShortName}`, subject: LETTER_TITLE });
    const L = 25;
    const W = 160;
    for (const m of members) {
        const code = formatClaimCode(m.Code);
        const link = `${claimLink}${code}`;
        const t = letterLines(club, m, link);
        doc.page();
        doc.text(club.LegalName || club.ShortName, L, 22, { size: 12, bold: true, width: W });
        const addr = [club.Address, [club.PostalCode, club.City].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        if (addr) doc.text(addr, L, 28.5, { size: 9, width: W, color: '#444444' });
        doc.text(hrDate(printedOn), L, 28.5, { size: 9, width: W, align: 'right', color: '#444444' });
        doc.line(L, 35, L + W, 35, { width: 0.4, color: '#888888' });

        let y = 48;
        if (m.ContactName) { doc.text(m.ContactName, L, y, { size: 11, width: W }); y += 6; }
        doc.text(`Član: ${`${m.Name} ${m.Surname}`.trim()}  (članski broj ${String(m.MemberNo)}${m.Groups ? `, ${m.Groups}` : ''})`, L, y, { size: 11, bold: true, width: W });
        y += 14;
        doc.text(LETTER_TITLE, L, y, { size: 14, bold: true, width: W });
        y += 10;
        y += doc.text(t.intro, L, y, { size: 10.5, width: W, lineGap: 1.5 }) + 6;

        // The code, large, and its QR beside it.
        const boxY = y;
        doc.rect(L, boxY, W, 58, { stroke: '#888888', width: 0.4 });
        doc.text('Vaš kod za povezivanje', L + 8, boxY + 9, { size: 10, width: 90, color: '#444444' });
        doc.text(code, L + 8, boxY + 17, { size: 26, bold: true, width: 95 });
        doc.text(link, L + 8, boxY + 36, { size: 8.5, width: 95, color: '#444444' });
        const qr = qrMatrix(link);
        const side = 44;
        const mod = side / (qr.size + 8);                     // a quiet zone of 4 modules each side
        const qx = L + W - side - 7 + 4 * mod;
        const qy = boxY + 7 + 4 * mod;
        doc.doc.save();
        for (let r = 0; r < qr.size; r++) {
            let c = 0;
            while (c < qr.size) {
                if (!qr.dark(r, c)) { c++; continue; }
                let n = 1;
                while (c + n < qr.size && qr.dark(r, c + n)) n++;
                doc.doc.rect(((qx + c * mod) * 72) / 25.4, ((qy + r * mod) * 72) / 25.4, (n * mod * 72) / 25.4, (mod * 72) / 25.4);
                c += n;
            }
        }
        doc.doc.fill('#000000');
        doc.doc.restore();
        y = boxY + 58 + 10;

        t.steps.forEach((s, i) => { y += doc.text(`${String(i + 1)}.  ${s}`, L, y, { size: 10.5, width: W, lineGap: 1.5 }) + 3; });
        y += 5;
        doc.text(t.note, L, y, { size: 9, width: W, color: '#444444', lineGap: 1.2 });
        doc.text('Na Terenu', L, 280, { size: 8, width: W, align: 'center', color: '#777777' });
    }
    return doc.end();
}
