import writeXlsxFile from 'write-excel-file/node';

import { cellText } from '../../../common/database/resultSets';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { safeCell } from '../members/memberRules';
import { dayText } from '../slips/slipPdf';
import {
    BODY_WORDS, type DecisionBody, type DecisionVisibility, VISIBILITY_WORDS, replacedText, replacesText,
} from './decisionRules';
import { POLL_NOTICE, optionPercent } from './pollRules';

/**
 * THE FILES OF GLAS KLUBA (task 24), drawn when asked for and never stored:
 *   * THE REGISTER OF DECISIONS (knjiga odluka; PLAN §4.15 step 4, an (Uprava) feature) as a PDF -- landscape A4: the club's header,
 *     the year (or every year), a row per decision in the register's order (number, date, body, session, title, what it replaces /
 *     what replaced it, the advising poll, who sees it, attachments), then THE TEXT of each decision under its number -- and as
 *     Excel (one row per decision, the text in a column). Croatian (the club's book); English when asked.
 *   * A POLL'S RESULTS as Excel: the question, THE ADVISORY NOTICE, the audience, the state, each option's count and percent,
 *     "answered n of m"; for a NAMED poll a second sheet with who chose what (names only). An anonymous poll has no such sheet:
 *     the database holds no link to give.
 * Every text cell goes through safeCell (PLAN §5.12: = + - @ at the start).
 */
type Row = Record<string, unknown>;
export type GlasLang = 'hr' | 'en';

const W: Record<GlasLang, Record<string, string>> = {
    hr: {
        title: 'KNJIGA ODLUKA', titleYear: 'KNJIGA ODLUKA ZA {{y}}. GODINU', all: 'sve godine', no: 'Broj', day: 'Datum', body: 'Tijelo',
        session: 'Sjednica', titleCol: 'Naslov', note: 'Napomena', vis: 'Vidi', files: 'Prilozi', text: 'Tekst', texts: 'TEKSTOVI ODLUKA',
        poll: 'savjetodavna anketa', oib: 'OIB', none: 'U knjizi nema odluka.', page: 'Stranica {{p}} od {{n}}',
        made: 'Izrađeno u aplikaciji Na Terenu {{d}}. Odluke se upisuju redom i ne mijenjaju se: ispravak ili stavljanje izvan snage nova je odluka.',
        enteredBy: 'Upisao/la', enteredAt: 'Upisano',
    },
    en: {
        title: 'REGISTER OF DECISIONS', titleYear: 'REGISTER OF DECISIONS FOR {{y}}', all: 'all years', no: 'No.', day: 'Date', body: 'Body',
        session: 'Session', titleCol: 'Title', note: 'Note', vis: 'Seen by', files: 'Files', text: 'Text', texts: 'TEXTS OF THE DECISIONS',
        poll: 'advisory poll', oib: 'OIB', none: 'The register has no decisions.', page: 'Page {{p}} of {{n}}',
        made: 'Made in Na Terenu on {{d}}. Decisions are entered in order and never changed: a correction or a repeal is a new decision.',
        enteredBy: 'Entered by', enteredAt: 'Entered',
    },
};
const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k] ?? ''));

/** The note of a row: what it replaces, what replaced it, the poll that advised it. */
export const decisionNote = (d: Row, lang: GlasLang): string => [
    replacesText(cellText(d['ReplaceKind']), cellText(d['ReplacesLabel']), lang),
    replacedText(cellText(d['ReplacedByKind']), cellText(d['ReplacedByLabel']), lang).toUpperCase(),
    cellText(d['PollQuestion']) ? `${W[lang].poll}: ${cellText(d['PollQuestion'])}` : '',
].filter(Boolean).join(' · ');

/** "Knjiga-odluka-NK-Primjer-2026.pdf" */
export const registerFileBase = (shortName: string, year: number, lang: GlasLang): string =>
    `${lang === 'en' ? 'Register of decisions' : 'Knjiga odluka'} ${shortName} ${year > 0 ? String(year) : lang === 'en' ? 'all' : 'sve'}`;

export async function renderRegisterPdf(pdfs: PdfService, i: { club: Row; decisions: Row[]; year: number; lang: GlasLang; today: string }): Promise<Buffer> {
    const w = W[i.lang];
    const title = i.year > 0 ? fill(w.titleYear, { y: i.year }) : `${w.title} (${w.all})`;
    const pdf = pdfs.create({ title: `${title} · ${cellText(i.club['ShortName'])}`, subject: w.title });
    // the register's order: year, number (the list comes newest first)
    const rows = [...i.decisions].sort((a, b) => Number(a['Year']) - Number(b['Year']) || Number(a['Number']) - Number(b['Number']));
    const cols = [
        { k: 'no', w: 18 }, { k: 'day', w: 22 }, { k: 'body', w: 26 }, { k: 'session', w: 38 }, { k: 'titleCol', w: 70 },
        { k: 'note', w: 70 }, { k: 'vis', w: 20 }, { k: 'files', w: 13 },
    ];
    const x0 = 15;
    const header = (): number => {
        pdf.page({ landscape: true });
        pdf.text(cellText(i.club['LegalName']) || cellText(i.club['ShortName']), x0, 12, { size: 11, bold: true, width: 180 });
        const addr = [cellText(i.club['Address']), [cellText(i.club['PostalCode']), cellText(i.club['City'])].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        pdf.text([addr, i.club['Oib'] ? `${w.oib} ${cellText(i.club['Oib'])}` : ''].filter(Boolean).join(' · '), x0, 18, { size: 8.5, color: '#555555', width: 180 });
        pdf.text(title, 150, 12, { size: 12, bold: true, width: 132, align: 'right' });
        let x = x0;
        const y = 27;
        pdf.rect(x0, y - 1.5, 267, 7, { fill: '#EEF2F7' });
        for (const c of cols) { pdf.text(w[c.k], x + 1, y, { size: 8, bold: true, width: c.w - 2 }); x += c.w; }
        return y + 7;
    };
    let y = header();
    if (rows.length === 0) pdf.text(w.none, x0, y + 2, { size: 10 });
    for (const d of rows) {
        const cells: Record<string, string> = {
            no: cellText(d['Label']), day: dayText(d['SessionDate'], i.lang),
            body: BODY_WORDS[i.lang][cellText(d['Body']) as DecisionBody] ?? cellText(d['Body']), session: cellText(d['Session']),
            titleCol: cellText(d['Title']), note: decisionNote(d, i.lang),
            vis: VISIBILITY_WORDS[i.lang][cellText(d['Visibility']) as DecisionVisibility] ?? '', files: String(Number(d['Files'] ?? 0) || ''),
        };
        const h = Math.max(6, ...cols.map((c) => pdf.textHeight(cells[c.k], c.w - 2, { size: 8.5, bold: c.k === 'no' }) + 2.5));
        if (y + h > 196) y = header();
        let x = x0;
        for (const c of cols) { pdf.text(cells[c.k], x + 1, y + 1, { size: 8.5, bold: c.k === 'no', width: c.w - 2 }); x += c.w; }
        y += h;
        pdf.line(x0, y, x0 + 267, y, { width: 0.2, color: '#BBBBBB' });
    }
    // the texts, in the same order
    if (rows.length > 0) {
        pdf.page({ landscape: true });
        pdf.text(w.texts, x0, 12, { size: 12, bold: true, width: 267 });
        y = 22;
        for (const d of rows) {
            const head = `${cellText(d['Label'])} · ${dayText(d['SessionDate'], i.lang)} · ${cellText(d['Title'])}`;
            const note = decisionNote(d, i.lang);
            const body = cellText(d['Text']);
            const meta = `${w.enteredBy}: ${cellText(d['EnteredByName'])} · ${w.enteredAt} ${dayText(d['EnteredAt'], i.lang)}`;
            const need = pdf.textHeight(head, 267, { size: 10, bold: true }) + (note ? pdf.textHeight(note, 267, { size: 8.5 }) : 0) + 14;
            if (y + need > 196) { pdf.page({ landscape: true }); y = 14; }
            y += pdf.text(head, x0, y, { size: 10, bold: true, width: 267 }) + 1;
            if (note) y += pdf.text(note, x0, y, { size: 8.5, color: '#B91C1C', width: 267 }) + 1;
            // a long text goes on over pages, paragraph by paragraph
            for (const para of body.split(/\n/)) {
                const ph = pdf.textHeight(para || ' ', 267, { size: 9.5 });
                if (y + ph > 196) { pdf.page({ landscape: true }); y = 14; }
                y += pdf.text(para || ' ', x0, y, { size: 9.5, width: 267 });
            }
            y += pdf.text(meta, x0, y + 1, { size: 7.5, color: '#555555', width: 267 }) + 5;
        }
    }
    pdf.pageNumbers((p, n) => `${fill(w.made, { d: dayText(i.today, i.lang) })}   ${fill(w.page, { p, n })}`, 289);
    return pdf.end();
}

export const registerPdfName = (shortName: string, year: number, lang: GlasLang): string => pdfFileName(registerFileBase(shortName, year, lang));

type Cell = Record<string, unknown> | null;
const text = (v: string, bold = false): Cell => ({ value: safeCell(v), type: String, ...(bold ? { fontWeight: 'bold' } : {}) });
const num = (v: number | null, bold = false): Cell => (v === null ? null : { value: v, type: Number, ...(bold ? { fontWeight: 'bold' } : {}) });

export async function renderRegisterXlsx(i: { club: Row; decisions: Row[]; year: number; lang: GlasLang; today: string }): Promise<Buffer> {
    const w = W[i.lang];
    const en = i.lang === 'en';
    const rows = [...i.decisions].sort((a, b) => Number(a['Year']) - Number(b['Year']) || Number(a['Number']) - Number(b['Number']));
    const data: Cell[][] = [
        [text(`${i.year > 0 ? fill(w.titleYear, { y: i.year }) : `${w.title} (${w.all})`} · ${cellText(i.club['LegalName']) || cellText(i.club['ShortName'])}`, true)],
        [text(`${w.oib} ${cellText(i.club['Oib'])} · ${fill(w.made, { d: dayText(i.today, i.lang) })}`)],
        [],
        [text(w.no, true), text(en ? 'Year' : 'Godina', true), text(en ? 'No. in year' : 'Redni broj', true), text(w.day, true), text(w.body, true),
            text(w.session, true), text(w.titleCol, true), text(w.text, true), text(w.note, true), text(w.vis, true), text(w.files, true),
            text(w.enteredBy, true), text(w.enteredAt, true)],
    ];
    for (const d of rows) {
        data.push([
            text(cellText(d['Label'])), num(Number(d['Year'])), num(Number(d['Number'])), text(dayText(d['SessionDate'], i.lang)),
            text(BODY_WORDS[i.lang][cellText(d['Body']) as DecisionBody] ?? cellText(d['Body'])), text(cellText(d['Session'])),
            text(cellText(d['Title'])), text(cellText(d['Text'])), text(decisionNote(d, i.lang)),
            text(VISIBILITY_WORDS[i.lang][cellText(d['Visibility']) as DecisionVisibility] ?? ''), num(Number(d['Files'] ?? 0)),
            text(cellText(d['EnteredByName'])), text(dayText(d['EnteredAt'], i.lang)),
        ]);
    }
    if (rows.length === 0) data.push([text(w.none)]);
    return writeXlsxFile([{
        data, sheet: en ? 'Register' : 'Knjiga odluka', stickyRowsCount: 4,
        columns: [10, 8, 9, 13, 16, 26, 40, 80, 40, 12, 8, 22, 13].map((width) => ({ width })),
    }] as never).toBuffer();
}

// ---------------------------------------------------------------------------------------------------------------------
// A POLL'S RESULTS
// ---------------------------------------------------------------------------------------------------------------------

const PW: Record<GlasLang, Record<string, string>> = {
    hr: {
        results: 'Rezultati ankete', question: 'Pitanje', club: 'Klub', asked: 'Postavio/la', when: 'Postavljeno', closes: 'Zatvaranje',
        state: 'Stanje', open: 'otvorena', closed: 'zatvorena', mode: 'Način', named: 's imenom', anon: 'anonimno (veza osobe i odgovora se ne čuva)',
        multi: 'više odgovora', single: 'jedan odgovor', option: 'Odgovor', votes: 'Glasova', pct: '% odgovorenih', answered: 'Odgovorilo {{a}} od {{n}}',
        people: 'Tko je što odabrao', name: 'Ime i prezime', kinds: 'Kao', via: 'Za dijete', answeredAt: 'Odgovoreno', chose: 'Odabrano', notYet: 'nije odgovorio/la',
        targets: 'Publika',
    },
    en: {
        results: 'Poll results', question: 'Question', club: 'Club', asked: 'Asked by', when: 'Asked', closes: 'Closes',
        state: 'State', open: 'open', closed: 'closed', mode: 'Mode', named: 'named', anon: 'anonymous (no link between a person and an answer is kept)',
        multi: 'several answers', single: 'one answer', option: 'Option', votes: 'Votes', pct: '% of answers', answered: '{{a}} of {{n}} answered',
        people: 'Who chose what', name: 'Name', kinds: 'As', via: 'For child', answeredAt: 'Answered', chose: 'Chose', notYet: 'not answered',
        targets: 'Audience',
    },
};

export const pollFileBase = (pollID: number, lang: GlasLang): string => `${lang === 'en' ? 'Poll results' : 'Rezultati ankete'} ${String(pollID)}`;

const instantText = (iso: unknown, lang: GlasLang): string => {
    const s = cellText(iso);
    if (!s) return '';
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return s;
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'hr-HR', { timeZone: 'Europe/Zagreb', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
};

export async function renderPollXlsx(i: { poll: Row; options: Row[]; counts: Row; people: Row[] | null; targets: Row[]; lang: GlasLang }): Promise<Buffer> {
    const w = PW[i.lang];
    const p = i.poll;
    const answered = Number(i.counts['Answered'] ?? 0);
    const recipients = Number(i.counts['Recipients'] ?? 0);
    const optionName = new Map(i.options.map((o) => [Number(o['OptionID']), cellText(o['Label'])]));
    const data: Cell[][] = [
        [text(`${w.results} · ${cellText(p['ClubName'])}`, true)],
        [text(i.lang === 'en' ? POLL_NOTICE.en : POLL_NOTICE.hr, true)],
        [],
        [text(w.question, true), text(cellText(p['Question']))],
        [text(w.asked, true), text(cellText(p['AuthorName']))],
        [text(w.when, true), text(instantText(p['CreatedAt'], i.lang))],
        [text(w.closes, true), text(instantText(p['ClosedAt'] || p['ClosesAt'], i.lang))],
        [text(w.state, true), text(Number(p['IsClosed'] ?? 0) === 1 ? w.closed : w.open)],
        [text(w.mode, true), text(`${Number(p['Anonymous'] ?? 0) === 1 ? w.anon : w.named}, ${Number(p['Multiple'] ?? 0) === 1 ? w.multi : w.single}`)],
        ...(i.targets.length ? [[text(w.targets, true), text(i.targets.map((t) => cellText(t['Name'])).filter(Boolean).join(', '))]] : []),
        [text(fill(w.answered, { a: answered, n: recipients }), true)],
        [],
        [text(w.option, true), text(w.votes, true), text(w.pct, true)],
        ...i.options.map((o) => {
            const v = o['Votes'] === null || o['Votes'] === undefined ? null : Number(o['Votes']);
            return [text(cellText(o['Label'])), num(v), num(v === null ? null : optionPercent(v, answered))];
        }),
    ];
    const sheets: Array<Record<string, unknown>> = [{ data, sheet: w.results.slice(0, 31), columns: [{ width: 40 }, { width: 12 }, { width: 14 }] }];
    if (i.people && Number(p['Anonymous'] ?? 0) === 0) {
        const ppl: Cell[][] = [
            [text(`${w.people} · ${cellText(p['Question'])}`, true)],
            [text(i.lang === 'en' ? POLL_NOTICE.en : POLL_NOTICE.hr)],
            [],
            [text(w.name, true), text(w.kinds, true), text(w.via, true), text(w.answeredAt, true), text(w.chose, true)],
            ...i.people.map((r) => {
                const via = Array.isArray(r['Via']) ? (r['Via'] as Row[]).filter((v) => cellText(v['Relation']) !== 'self').map((v) => cellText(v['Name'])).join(', ') : '';
                const chose = cellText(r['OptionIDs']).split(',').filter(Boolean).map((id) => optionName.get(Number(id)) ?? '').join(', ');
                return [text(cellText(r['Name'])), text(cellText(r['Kinds'])), text(via), text(instantText(r['AnsweredAt'], i.lang)), text(r['AnsweredAt'] ? chose : w.notYet)];
            }),
        ];
        sheets.push({ data: ppl, sheet: w.people.slice(0, 31), columns: [{ width: 28 }, { width: 14 }, { width: 30 }, { width: 18 }, { width: 40 }] });
    }
    return writeXlsxFile(sheets as never).toBuffer();
}
