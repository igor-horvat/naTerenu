import { cellText } from '../../../common/database/resultSets';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { TableRow, groupLetter, roundNameHr, roundsOf } from './tournamentRules';

/**
 * THE NOTICE BOARD'S PDFs (PLAN §4.21 step 6; task 74), in Croatian whatever the reader's language (they hang in the clubhouse):
 *   THE DRAW of one event -- the groups with their tables and matches, then the knockout ROUND BY ROUND as a list (not a wide bracket:
 *     it prints on A4 and reads the same as the app's list), each match with its court and time or its result;
 *   THE ORDER OF PLAY of a tournament -- a page per day, the courts one under another, each match's time ("ne prije" when it follows the
 *     court's earlier one), the event, the round and the two sides.
 * Names only (the players, the pairs): what any member of the club sees in the app. Never on the site.
 */
type Row = Record<string, unknown>;

const DAYS_HR = ['nedjelja', 'ponedjeljak', 'utorak', 'srijeda', 'četvrtak', 'petak', 'subota'];
const FORMAT_HR: Record<string, string> = { knockout: 'eliminacija', roundrobin: 'svatko sa svakim', groups_knockout: 'skupine pa eliminacija' };

/** 'YYYY-MM-DD' -> "subota, 26. 12. 2026." */
export function dayLabelHr(day: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
    if (!m) return day;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return `${DAYS_HR[d.getUTCDay()]}, ${String(Number(m[3]))}. ${String(Number(m[2]))}. ${m[1]}.`;
}

const shortDay = (day: string): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
    return m ? `${String(Number(m[3]))}. ${String(Number(m[2]))}.` : day;
};

/** A side of a match as printed: the name with its seed, the group's place ("A1") while not known, "slobodan prolaz" for a bye. */
export function sideText(m: Row, side: 1 | 2): string {
    const name = cellText(m[`Name${String(side)}`]);
    const seed = Number(m[`Seed${String(side)}`] ?? 0);
    const label = cellText(m[`Label${String(side)}`]);
    if (name) return seed > 0 ? `${name} (${String(seed)})` : name;
    if (cellText(m['Status']) === 'bye') return 'slobodan prolaz';
    return label ? `${label} (čeka)` : '(čeka)';
}

/** A match's line: the result when played, else its court and time. */
export function matchLine(m: Row): string {
    const a = sideText(m, 1);
    const b = sideText(m, 2);
    const status = cellText(m['Status']);
    if (status === 'bye') return `${cellText(m['Name1']) || cellText(m['Name2'])}: slobodan prolaz`;
    const score = cellText(m['ScoreText']);
    if (status === 'played' && score) return `${a} – ${b}   ${score}`;
    const when = cellText(m['StartLocal']);
    const court = cellText(m['Court']);
    const at = when ? `${shortDay(when)} ${Number(m['NotBefore'] ?? 0) ? 'ne prije ' : ''}${when.slice(11, 16)}${court ? `, ${court}` : ''}` : '';
    const pending = score && cellText(m['ResultStatus']) !== 'confirmed' ? `   ${score} (čeka potvrdu)` : '';
    return `${a} – ${b}${at ? `   ${at}` : ''}${pending}`;
}

interface DrawPdfInput {
    clubName: string; event: Row; matches: Row[]; tables: { GroupNo: number; rows: (TableRow & { Name: string })[] }[]; draw: Row | null;
}

/** THE DRAW of one event. */
export async function renderDrawPdf(pdfs: PdfService, i: DrawPdfInput): Promise<Buffer> {
    const ev = i.event;
    const title = `${cellText(ev['TournamentName'])} · ${cellText(ev['Name'])}`;
    const pdf = pdfs.create({ title: `Ždrijeb: ${title}`, subject: i.clubName });
    const x0 = 15;
    const width = 180;
    let y = 0;
    const head = (): void => {
        pdf.page();
        pdf.text(i.clubName, x0, 12, { size: 9, color: '#555555', width });
        pdf.text(`Ždrijeb: ${title}`, x0, 17, { size: 14, bold: true, width });
        const made = i.draw ? `Ždrijeb ${String(Number(i.draw['Version'] ?? 1))}. · ${cellText(i.draw['MadeAt'])}` : 'Ždrijeb još nije napravljen.';
        pdf.text(`${cellText(ev['StartDate'])} – ${cellText(ev['EndDate'])} · ${FORMAT_HR[cellText(ev['Format'])] ?? ''} · ${made}`, x0, 25, { size: 8.5, color: '#555555', width });
        y = 33;
    };
    const room = (h: number): void => { if (y + h > 280) head(); };
    const heading = (s: string): void => { room(14); y += 2; pdf.text(s, x0, y, { size: 11, bold: true, width }); y += 7; };
    const line = (s: string, opts: { bold?: boolean } = {}): void => {
        const h = pdf.textHeight(s, width - 6, { size: 9.5, bold: opts.bold }) + 1.5;
        room(h);
        pdf.text(s, x0 + 4, y, { size: 9.5, bold: opts.bold, width: width - 6 });
        y += h;
    };
    head();
    if (i.matches.length === 0) line('Ždrijeb još nije napravljen.');
    // the groups: the table, then the matches by round
    for (const t of i.tables) {
        heading(`Skupina ${groupLetter(t.GroupNo)}`);
        room(7 + t.rows.length * 5.5);
        const cols = [{ h: '', w: 8 }, { h: 'Igrač / par', w: 92 }, { h: 'Odigrano', w: 18 }, { h: 'Pobjede', w: 18 }, { h: 'Setovi', w: 20 }, { h: 'Gemovi', w: 20 }];
        let x = x0 + 4;
        pdf.rect(x0 + 2, y - 1, width - 2, 6, { fill: '#EEF2F7' });
        for (const c of cols) { pdf.text(c.h, x, y, { size: 8, bold: true, width: c.w - 1 }); x += c.w; }
        y += 6;
        for (const r of t.rows) {
            const cells = [`${String(r.place)}.`, r.Name, String(r.played), String(r.wins), `${String(r.setsWon)}:${String(r.setsLost)}`, `${String(r.gamesWon)}:${String(r.gamesLost)}`];
            x = x0 + 4;
            cells.forEach((c, k) => { pdf.text(c, x, y, { size: 9, width: cols[k].w - 1, ellipsis: true }); x += cols[k].w; });
            y += 5.5;
        }
        y += 2;
        const gm = i.matches.filter((m) => cellText(m['Stage']) === 'group' && Number(m['GroupNo']) === t.GroupNo);
        let round = 0;
        for (const m of gm) {
            if (Number(m['Round']) !== round) { round = Number(m['Round']); line(`${String(round)}. kolo`, { bold: true }); }
            line(matchLine(m));
        }
    }
    // the knockout, round by round
    const ko = i.matches.filter((m) => cellText(m['Stage']) === 'knockout');
    if (ko.length > 0) {
        const rounds = roundsOf(Number(i.draw?.['Size'] ?? 0) || ko.filter((m) => Number(m['Round']) === 1).length * 2);
        if (i.tables.length > 0) heading('Završnica');
        let round = 0;
        for (const m of ko) {
            if (Number(m['Round']) !== round) { round = Number(m['Round']); heading(roundNameHr(round, rounds)); }
            line(matchLine(m));
        }
    }
    const winner = cellText(ev['WinnerName']);
    if (winner) { heading('Pobjednik'); line(winner, { bold: true }); }
    pdf.pageNumbers((p, n) => `${title} · stranica ${String(p)} od ${String(n)}`);
    return pdf.end();
}

/** THE ORDER OF PLAY of a tournament: a page per day, the courts one under another. `schedule` is TournamentGet's set. */
export async function renderOrderOfPlayPdf(pdfs: PdfService, i: { tournament: Row; schedule: Row[]; day?: string; rounds: Map<number, number> }): Promise<Buffer> {
    const t = i.tournament;
    const name = cellText(t['Name']);
    const pdf = pdfs.create({ title: `Raspored: ${name}`, subject: cellText(t['ClubName']) });
    const rows = i.schedule.filter((m) => !i.day || cellText(m['Day']) === i.day);
    const days = [...new Set(rows.map((m) => cellText(m['Day'])))].sort();
    const x0 = 15;
    const width = 180;
    let y = 0;
    let dayNow = '';
    const head = (day: string): void => {
        pdf.page();
        pdf.text(cellText(t['ClubName']), x0, 12, { size: 9, color: '#555555', width });
        pdf.text(`Raspored: ${name}`, x0, 17, { size: 14, bold: true, width });
        pdf.text(day ? dayLabelHr(day) : 'Nijedan meč još nije u rasporedu.', x0, 25, { size: 10, width });
        y = 33;
        dayNow = day;
    };
    const room = (h: number): void => { if (y + h > 280) head(dayNow); };
    if (days.length === 0) head('');
    for (const day of days) {
        head(day);
        const ofDay = rows.filter((m) => cellText(m['Day']) === day);
        const courts = [...new Set(ofDay.map((m) => cellText(m['Court'])))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'hr')));
        for (const court of courts) {
            room(14);
            y += 2;
            pdf.rect(x0, y - 1, width, 6.5, { fill: '#EEF2F7' });
            pdf.text(court || 'Bez terena', x0 + 2, y, { size: 10.5, bold: true, width: width - 4 });
            y += 7.5;
            for (const m of ofDay.filter((r) => cellText(r['Court']) === court)) {
                const time = `${Number(m['NotBefore'] ?? 0) ? 'ne prije ' : ''}${cellText(m['StartLocal']).slice(11, 16)}`;
                const stage = cellText(m['Stage']) === 'group'
                    ? `Skupina ${groupLetter(Number(m['GroupNo']))}`
                    : roundNameHr(Number(m['Round']), i.rounds.get(Number(m['TournamentEventID'])) ?? Number(m['Round']));
                const sides = `${sideText(m, 1)} – ${sideText(m, 2)}`;
                const score = cellText(m['ScoreText']);
                const what = `${cellText(m['EventName'])}, ${stage}`;
                const h = Math.max(pdf.textHeight(sides + (score ? `   ${score}` : ''), 110, { size: 9.5 }), pdf.textHeight(what, 46, { size: 8.5 })) + 2;
                room(h);
                pdf.text(time, x0 + 2, y, { size: 9.5, bold: true, width: 20 });
                pdf.text(what, x0 + 23, y, { size: 8.5, color: '#444444', width: 46 });
                pdf.text(sides + (score ? `   ${score}` : ''), x0 + 70, y, { size: 9.5, width: 110 });
                y += h;
                pdf.line(x0, y - 0.8, x0 + width, y - 0.8, { width: 0.2, color: '#CCCCCC' });
            }
        }
    }
    pdf.pageNumbers((p, n) => `Raspored: ${name} · stranica ${String(p)} od ${String(n)}`);
    return pdf.end();
}

export const drawPdfName = (tournament: string, event: string): string => pdfFileName(`Zdrijeb-${tournament}-${event}`);
export const orderOfPlayPdfName = (tournament: string, day?: string): string => pdfFileName(`Raspored-${tournament}${day ? `-${day}` : ''}`);
