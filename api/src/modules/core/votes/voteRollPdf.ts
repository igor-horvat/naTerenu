import { cellText } from '../../../common/database/resultSets';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { dayText } from '../slips/slipPdf';
import {
    BODY_TEXT, type Body, CATEGORY_TEXT, type Category, type DecisionType, type Lang, MAJORITY_TEXT, type Majority, QUORUM_TEXT, type Quorum,
    REASON_TEXT, type RollReason, TYPE_TEXT, articleText, rollFileBase, voteLabel, voteNotice,
} from './voteRules';

type Row = Record<string, unknown>;

/**
 * THE VOTER ROLL AS A PDF (popis birača; task 80; PLAN §4.25 steps 2 and 5) -- for the board (VoteGet's sets; audited as
 * vote.roll-export). Drawn when asked for, never stored. EVERY PAGE STARTS WITH THE NOTICE: a consultation says it is not a decision of
 * the club. Then the vote, the rules as frozen at the call with their articles, and the roll: number, name, category, the right to
 * vote (Da / Ne) and why not -- never an amount, a contact, an address or an OIB. Corrections show "ispravljeno" with the log's
 * count on the last page.
 */
const W = {
    hr: {
        title: 'POPIS BIRAČA', vote: 'Glasanje', type: 'Vrsta odluke', body: 'Tijelo', majority: 'Većina', quorum: 'Kvorum', secret: 'Tajno glasanje',
        yes: 'Da', no: 'Ne', starts: 'Početak glasanja', frozen: 'Popis zamrznut na dan raspisivanja', statute: 'Statut', proposal: 'prijedlog aplikacije, statut to ne kaže',
        cols: { no: 'Br. čl.', name: 'Član', cat: 'Kategorija', right: 'Pravo glasa', why: 'Razlog' },
        guardian: 'glasa roditelj', added: 'dodan ispravkom', corrected: 'ispravljeno', cancelled: 'OTKAZANO', counts: 'Na popisu {{n}}, s pravom glasa {{e}}.',
        changes: 'Ispravaka popisa: {{c}} (svaki s razlogom u evidenciji).', made: 'Izrađeno {{d}}', page: 'Stranica {{p}} od {{n}}',
    },
    en: {
        title: 'VOTER ROLL', vote: 'Vote', type: 'Kind of decision', body: 'Body', majority: 'Majority', quorum: 'Quorum', secret: 'Secret ballot',
        yes: 'Yes', no: 'No', starts: 'The vote opens', frozen: 'Roll frozen on the day of the call', statute: 'Statute', proposal: 'the app\'s proposal, not in the statute',
        cols: { no: 'No.', name: 'Member', cat: 'Category', right: 'May vote', why: 'Reason' },
        guardian: 'a parent votes', added: 'added by a correction', corrected: 'corrected', cancelled: 'CANCELLED', counts: 'On the roll {{n}}, with the right to vote {{e}}.',
        changes: 'Corrections of the roll: {{c}} (each with its reason in the log).', made: 'Made {{d}}', page: 'Page {{p}} of {{n}}',
    },
} as const;
const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k] ?? ''));

export const rollPdfName = (vote: Row, lang: Lang): string => pdfFileName(rollFileBase(vote['No'], vote['Year'], cellText(vote['ClubName']), lang));

/** The lines above the table (the spec reads them; the PDF draws exactly these). */
export function rollHeadLines(vote: Row, lang: Lang): string[] {
    const w = W[lang];
    const art = (a: unknown): string => articleText(cellText(a), lang);
    const type = cellText(vote['TypeCode']) as DecisionType;
    const typeArt = art(vote['TypeArticle']);
    return [
        `${w.vote} ${voteLabel(vote['No'], vote['Year'])}: ${cellText(vote['Title'])}`,
        `${w.type}: ${TYPE_TEXT[lang][type] ?? type} · ${w.body}: ${BODY_TEXT[lang][cellText(vote['Body']) as Body] ?? cellText(vote['Body'])}`,
        `${w.majority}: ${MAJORITY_TEXT[lang][cellText(vote['Majority']) as Majority] ?? ''} (${typeArt || w.proposal}) · ${w.quorum}: ${QUORUM_TEXT[lang][cellText(vote['Quorum']) as Quorum] ?? ''}${art(vote['QuorumArticle']) ? ` (${art(vote['QuorumArticle'])})` : ''} · ${w.secret}: ${Number(vote['Secret']) === 1 ? w.yes : w.no}`,
        `${w.statute}: ${cellText(vote['StatuteReference']) || '-'}${cellText(vote['AdoptedOn']) ? `, ${dayText(cellText(vote['AdoptedOn']), lang)}` : ''} · ${w.starts}: ${cellText(vote['StartsAt']).slice(0, 16).replace('T', ' ')} UTC`,
        `${w.frozen}: ${dayText(cellText(vote['RollDate']), lang)}`,
    ];
}

export function rollCells(r: Row, lang: Lang): { no: string; name: string; cat: string; right: string; why: string } {
    const w = W[lang];
    const reason = cellText(r['Reason']) as RollReason;
    const eligible = Number(r['Eligible']) === 1;
    const notes = [
        eligible && cellText(r['Casts']) === 'guardian' ? w.guardian : '',
        Number(r['AddedLater']) === 1 ? w.added : (cellText(r['CorrectedAt']) ? w.corrected : ''),
    ].filter(Boolean).join(', ');
    return {
        no: String(Number(r['MemberNo'] ?? 0) || ''),
        name: `${cellText(r['Surname'])} ${cellText(r['Name'])}`.trim(),
        cat: CATEGORY_TEXT[lang][cellText(r['Category']) as Category] ?? cellText(r['Category']),
        right: eligible ? w.yes : w.no,
        why: [eligible ? '' : (REASON_TEXT[lang][reason] ?? reason), notes].filter(Boolean).join(' · '),
    };
}

export async function renderRollPdf(pdfs: PdfService, i: { vote: Row; roll: Row[]; changes: number; lang: Lang; today: string }): Promise<Buffer> {
    const w = W[i.lang];
    const label = voteLabel(i.vote['No'], i.vote['Year']);
    const pdf = pdfs.create({ title: `${w.title} ${label} · ${cellText(i.vote['ClubName'])}`, subject: w.title });
    const x0 = 15;
    const width = 180;
    const notice = voteNotice({ Binding: i.vote['Binding'], Body: cellText(i.vote['Body']), EVoteArticle: i.vote['EVoteArticle'] }, i.lang);
    const binding = Number(i.vote['Binding']) === 1;
    const cancelled = cellText(i.vote['Status']) === 'cancelled';
    const cols = [{ k: 'no', w: 16 }, { k: 'name', w: 56 }, { k: 'cat', w: 24 }, { k: 'right', w: 20 }, { k: 'why', w: 64 }] as const;
    const header = (first: boolean): number => {
        pdf.page();
        pdf.text(cellText(i.vote['ClubName']), x0, 12, { size: 11, bold: true, width: 120 });
        pdf.text(`${w.title} ${label}${cancelled ? ` · ${w.cancelled}` : ''}`, 110, 12, { size: 12, bold: true, width: 85, align: 'right' });
        let y = 20;
        // the notice, on every page, first
        const nh = pdf.textHeight(notice, width - 4, { size: 9, bold: true });
        pdf.rect(x0, y - 1, width, nh + 3, { fill: binding ? '#EEF2F7' : '#FDECEC' });
        pdf.text(notice, x0 + 2, y, { size: 9, bold: true, width: width - 4, color: binding ? '#1F2937' : '#B91C1C' });
        y += nh + 5;
        if (first) {
            for (const line of rollHeadLines(i.vote, i.lang)) y += pdf.text(line, x0, y, { size: 9, width }) + 1;
            y += 3;
        }
        let x = x0;
        pdf.rect(x0, y - 1.5, width, 7, { fill: '#EEF2F7' });
        for (const c of cols) { pdf.text(w.cols[c.k], x + 1, y, { size: 8, bold: true, width: c.w - 2 }); x += c.w; }
        return y + 7;
    };
    let y = header(true);
    for (const r of i.roll) {
        const cells = rollCells(r, i.lang);
        const h = Math.max(6, ...cols.map((c) => pdf.textHeight(cells[c.k], c.w - 2, { size: 8.5 }) + 2.5));
        if (y + h > 280) y = header(false);
        let x = x0;
        for (const c of cols) { pdf.text(cells[c.k], x + 1, y + 1, { size: 8.5, bold: c.k === 'right', width: c.w - 2 }); x += c.w; }
        y += h;
        pdf.line(x0, y, x0 + width, y, { width: 0.2, color: '#BBBBBB' });
    }
    const eligible = i.roll.filter((r) => Number(r['Eligible']) === 1).length;
    if (y + 14 > 280) y = header(false);
    y += 3;
    y += pdf.text(fill(w.counts, { n: i.roll.length, e: eligible }), x0, y, { size: 9, bold: true, width });
    if (i.changes > 0) pdf.text(fill(w.changes, { c: i.changes }), x0, y + 1, { size: 8.5, color: '#555555', width });
    pdf.pageNumbers((p, n) => `${fill(w.made, { d: dayText(i.today, i.lang) })}   ${fill(w.page, { p, n })}`, 289);
    return pdf.end();
}
