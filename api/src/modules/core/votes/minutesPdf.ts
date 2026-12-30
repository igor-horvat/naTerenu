import { cellText } from '../../../common/database/resultSets';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { dayText } from '../slips/slipPdf';
import { voteLabel } from './voteRules';

type Row = Record<string, unknown>;

/**
 * THE MINUTES AS A PDF (zapisnik; task 82; PLAN §4.27 step 6) -- for the board and the desk (AssemblyGet's sets; audited as
 * session.minutes-export). Drawn when asked for, never stored: the recorder's saved text (or, until it is saved, the app's draft,
 * marked NACRT), then THE LIST OF THOSE PRESENT as its attachment (member number, name, in the room / online / by proxy and whose,
 * on paper), then the lines to sign. It is printed, signed by hand by the chair, the recorder and the verifiers, scanned and kept
 * (POST /sessions/:id/minutes/scan); then locked. Croatian, as the club's records; never a contact, an address or an OIB.
 */
export const minutesPdfName = (s: Row): string =>
    pdfFileName(`zapisnik-${voteLabel(s['No'], s['Year']).replace('/', '-')}-${cellText(s['ClubName']).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'klub'}`);

export interface PresentLine { no: string; name: string; via: string; paper: string }

const VIA: Record<string, string> = { room: 'u dvorani', online: 'na daljinu', proxy: 'po punomoći' };

/** The attachment's lines: everybody present now (no OutAt) and every member represented by an active proxy of a present holder. */
export function presentLines(sets: Record<string, readonly Row[]>): PresentLine[] {
    const roll = new Map((sets['roll'] ?? []).map((r) => [Number(r['MemberID']), r]));
    const nameOf = (id: number): string => { const r = roll.get(id); return r ? `${cellText(r['Surname'])} ${cellText(r['Name'])}`.trim() : `#${id}`; };
    const noOf = (id: number): string => String(Number(roll.get(id)?.['MemberNo'] ?? 0) || '');
    const here = (sets['attendance'] ?? []).filter((a) => !cellText(a['OutAt']) && Number(roll.get(Number(a['MemberID']))?.['Eligible'] ?? 0) === 1);
    const hereIDs = new Set(here.map((a) => Number(a['MemberID'])));
    const out: PresentLine[] = here.map((a) => ({
        no: noOf(Number(a['MemberID'])), name: nameOf(Number(a['MemberID'])), via: VIA[cellText(a['Via'])] ?? cellText(a['Via']),
        paper: Number(a['Paper']) === 1 ? 'na papiru' : '',
    }));
    for (const p of sets['proxies'] ?? []) {
        const principal = Number(p['PrincipalMemberID']);
        const holder = Number(p['HolderMemberID']);
        if (cellText(p['Status']) !== 'active' || hereIDs.has(principal) || !hereIDs.has(holder)) continue;
        out.push({ no: noOf(principal), name: nameOf(principal), via: `${VIA.proxy} (${nameOf(holder)})`, paper: '' });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name, 'hr'));
}

export async function renderMinutesPdf(pdfs: PdfService, i: { session: Row; text: string; draft: boolean; present: PresentLine[]; today: string }): Promise<Buffer> {
    const s = i.session;
    const label = voteLabel(s['No'], s['Year']);
    const pdf = pdfs.create({ title: `Zapisnik ${label} · ${cellText(s['ClubName'])}`, subject: 'Zapisnik' });
    const x0 = 18;
    const width = 174;
    const head = (): number => {
        pdf.page();
        pdf.text(cellText(s['ClubLegalName']) || cellText(s['ClubName']), x0, 12, { size: 10, bold: true, width: 120 });
        pdf.text(`ZAPISNIK ${label}${i.draft ? ' · NACRT' : ''}`, 110, 12, { size: 11, bold: true, width: 82, align: 'right', color: i.draft ? '#B91C1C' : '#1F2937' });
        return 22;
    };
    let y = head();
    for (const para of i.text.split('\n')) {
        const line = para.length ? para : ' ';
        const h = pdf.textHeight(line, width, { size: 10 });
        if (y + h > 280) y = head();
        y += pdf.text(line, x0, y, { size: 10, width, bold: /^(ZAPISNIK|Točka \d+\.|Dnevni red:)/.test(para) }) + 0.8;
    }
    // the attachment: the list of those present
    y = head();
    y += pdf.text(`Prilog: popis prisutnih (${i.present.length})`, x0, y, { size: 11, bold: true, width }) + 3;
    const cols = [{ k: 'no', w: 18, t: 'Br. čl.' }, { k: 'name', w: 70, t: 'Član' }, { k: 'via', w: 62, t: 'Prisutan' }, { k: 'paper', w: 24, t: 'Glasa' }] as const;
    const tableHead = (): void => {
        let x = x0;
        pdf.rect(x0, y - 1.5, width, 7, { fill: '#EEF2F7' });
        for (const c of cols) { pdf.text(c.t, x + 1, y, { size: 8.5, bold: true, width: c.w - 2 }); x += c.w; }
        y += 7;
    };
    tableHead();
    for (const r of i.present) {
        const h = Math.max(6, ...cols.map((c) => pdf.textHeight(r[c.k], c.w - 2, { size: 9 }) + 2.5));
        if (y + h > 270) { y = head(); tableHead(); }
        let x = x0;
        for (const c of cols) { pdf.text(r[c.k], x + 1, y + 1, { size: 9, width: c.w - 2 }); x += c.w; }
        y += h;
        pdf.line(x0, y, x0 + width, y, { width: 0.2, color: '#BBBBBB' });
    }
    pdf.pageNumbers((p, n) => `Izrađeno ${dayText(i.today, 'hr')}   Stranica ${p} od ${n}`, 289);
    return pdf.end();
}
