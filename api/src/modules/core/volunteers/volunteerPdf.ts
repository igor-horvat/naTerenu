import { cellText } from '../../../common/database/resultSets';
import { PdfDoc, PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { dayText } from '../slips/slipPdf';
import { type ContractReason, hoursText, parseReasons } from './volunteerRules';

type Row = Record<string, unknown>;

/**
 * THE VOLUNTEERS' TWO PAPERS (task 83; PLAN §4.28 steps 5 and 8), drawn when asked for, never stored, always in Croatian (they are the
 * club's papers under Croatian law), marked NACRT until the lawyer has read the wording (docs/PLAN.md §9 question 35):
 *   - THE CONTRACT TO SIGN (ugovor o volontiranju): the parts Zakon o volonterstvu čl. 27(1) lists -- the parties with their residence /
 *     seat, the place and the time, the activities, the rights and duties, the volunteer's safety, how the rights are secured, how it ends
 *     --; for work with children the volunteer's statement of čl. 27(2) and, long-term, the consent to the club asking for the posebno
 *     uvjerenje (čl. 27(3)); for a minor the legal representative's written consent (čl. 12(1)). Why it must be written: čl. 26(3).
 *     The signed scan is kept with the sign-up (ClubVolunteerContractSave).
 *   - THE CONFIRMATION (potvrda o volontiranju, čl. 34(1)-(2)): the volunteer and the club, the period, the hours, the actions with what was
 *     done, the training, the signature of the person authorised to represent the club -- the snapshot ClubVolunteerConfirmationIssue took.
 */
const REASON_HR: Record<ContractReason, string> = {
    long: 'dugotrajno volontiranje (najmanje dva puta mjesečno kroz tri mjeseca bez prekida, čl. 3. st. 2.)',
    children: 'volontiranje s djecom (čl. 26. st. 3.)',
    abroad: 'volontiranje u inozemstvu u organizaciji kluba (čl. 26. st. 3.)',
    risk: 'volonterske aktivnosti s povećanim rizikom za volontera (čl. 26. st. 3.)',
    foreign: 'volonter je strani državljanin (čl. 26. st. 3.)',
    asked: 'volonter je zatražio pisani ugovor (čl. 26. st. 3.)',
};

const REGION_HR: Record<string, string> = { eu: 'EU', europe: 'Europa izvan EU', africa: 'Afrika', asia: 'Azija', other: 'ostale regije' };

class Flow {
    y = 18;
    constructor(private readonly pdf: PdfDoc, private readonly x = 18, private readonly width = 174) { }
    room(h: number): void { if (this.y + h > 275) { this.pdf.page(); this.y = 18; } }
    title(s: string): void { this.room(12); this.y += this.pdf.text(s, this.x, this.y, { size: 14, bold: true, width: this.width, align: 'center' }) + 3; }
    head(s: string): void { this.room(10); this.y += 2; this.y += this.pdf.text(s, this.x, this.y, { size: 10, bold: true, width: this.width }) + 1.5; }
    para(s: string, size = 9): void {
        const h = this.pdf.textHeight(s, this.width, { size });
        this.room(h + 2);
        this.y += this.pdf.text(s, this.x, this.y, { size, width: this.width }) + 1.8;
    }
    small(s: string): void { this.para(s, 7.5); }
    signatures(labels: string[]): void {
        this.room(30);
        this.y += 10;
        const w = (this.width - (labels.length - 1) * 8) / labels.length;
        labels.forEach((l, i) => {
            const x = this.x + i * (w + 8);
            this.pdf.line(x, this.y + 10, x + w, this.y + 10, { width: 0.5 });
            this.pdf.text(l, x, this.y + 11.5, { size: 7.5, width: w });
        });
        this.y += 24;
    }
}

const draft = (pdf: PdfDoc): void => {
    pdf.text('NACRT · tekst ugovora čeka pregled pravnika', 18, 8, { size: 7, color: '#a00000' });
};

const timeOf = (s: unknown): string => cellText(s).slice(0, 5);
const addressOf = (r: Row): string => [cellText(r['Address']), [cellText(r['PostalCode']), cellText(r['City'])].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/** The contract's file name: Ugovor-o-volontiranju-<Surname>-<action>.pdf */
export const contractFileName = (volunteer: Row, action: Row): string =>
    pdfFileName(`Ugovor-o-volontiranju-${cellText(volunteer['Surname']) || cellText(volunteer['Name'])}-${cellText(action['Title']).slice(0, 40)}`);

/** The contract's paragraphs (the spec reads them; the PDF draws exactly these). */
export function contractSections(i: { club: Row; volunteer: Row; action: Row; signup: Row }): { head: string; paras: string[] }[] {
    const { club, volunteer, action, signup } = i;
    const reasons = parseReasons(signup['Reasons']);
    const minor = Number(volunteer['Minor']) === 1;
    const kids = Number(action['WithChildren']) === 1;
    const long = Number(action['LongTerm']) === 1;
    const abroad = Number(action['Abroad']) === 1;
    const from = dayText(cellText(action['StartsOn'])); const to = dayText(cellText(action['EndsOn']));
    const times = timeOf(action['StartTime']) && timeOf(action['EndTime']) ? `, u pravilu od ${timeOf(action['StartTime'])} do ${timeOf(action['EndTime'])} sati` : '';
    const vAddr = addressOf(volunteer);
    const out: { head: string; paras: string[] }[] = [
        {
            head: 'Ugovorne strane',
            paras: [
                `Organizator volontiranja: ${cellText(club['LegalName']) || cellText(club['ShortName'])}, ${addressOf(club) || '________________'}, OIB ${cellText(club['Oib']) || '________'}, koje zastupa ${cellText(club['PresidentName']) || '________________'} (u daljnjem tekstu: klub).`,
                `Volonter: ${cellText(volunteer['Name'])} ${cellText(volunteer['Surname'])}, rođen/a ${dayText(cellText(volunteer['BirthDate'])) || '__________'}, prebivalište ili boravište: ${vAddr || '_________________________________'}${Number(volunteer['ForeignCitizen']) === 1 ? ', strani državljanin' : ''}.`,
                ...(minor ? ['Volonter je maloljetan: ugovor sklapa uz prethodnu pisanu suglasnost zakonskog zastupnika (Zakon o volonterstvu, čl. 12. st. 1.; za dijete mlađe od 15 godina čl. 13.), danu na kraju ovog ugovora.'] : []),
            ],
        },
        {
            head: '1. Volonterske aktivnosti',
            paras: [
                `Akcija: ${cellText(action['Title'])}.`,
                ...(cellText(action['What']) ? [`Opis: ${cellText(action['What'])}`] : []),
                ...(cellText(action['Expected']) ? [`Što se od volontera očekuje: ${cellText(action['Expected'])}`] : []),
                ...(Number(action['Educational']) === 1 ? [`Odgoj za volontiranje (čl. 13.): ${cellText(action['EduBasis'])}`] : []),
            ],
        },
        {
            head: '2. Mjesto i vrijeme volontiranja',
            paras: [
                `Mjesto: ${cellText(action['Place']) || '________________'}${abroad ? ` (inozemstvo: ${REGION_HR[cellText(action['AbroadRegion'])] ?? 'inozemstvo'})` : ''}.`,
                `Vrijeme: od ${from} do ${to}${times}. ${long ? 'Volontiranje je dugotrajno.' : 'Volontiranje je kratkotrajno.'} Tjedno najviše 38 sati kad volontiranje traje dulje od tri mjeseca (čl. 11. st. 2.).`,
                ...(cellText(action['LeaderName']) ? [`Voditelj akcije (koordinator): ${cellText(action['LeaderName'])}.`] : []),
            ],
        },
        {
            head: '3. Prava i obveze',
            paras: [
                'Volonter volontira bez naknade ili druge imovinske koristi (čl. 3. st. 1.). Klub volonteru nadoknađuje troškove nastale volontiranjem prema računima ili drugim ispravama (prijevoz, smještaj, prehrana, edukacija; čl. 15. st. 2.): to nije naknada za rad.',
                'Volonter ima pravo na upoznavanje s aktivnostima, pravo na edukaciju potrebnu za aktivnosti, pravo na sigurne uvjete, pravo na potvrdu o volontiranju i na prestanak volontiranja. Volonter aktivnosti obavlja savjesno, slijedi upute voditelja akcije i čuva povjerljive podatke za koje sazna, osobito o djeci.',
                'Klub volontera upoznaje s aktivnostima i uvjetima, osigurava sigurne uvjete i potrebnu edukaciju, vodi evidenciju sati koje volonter potvrđuje i na zahtjev izdaje potvrdu o volontiranju (čl. 34.).',
            ],
        },
        {
            head: '4. Zaštita i sigurnost volontera',
            paras: [
                `Klub volontera prije početka upoznaje s mogućim rizicima i mjerama zaštite te osigurava zaštitnu opremu kad je potrebna.${Number(action['HigherRisk']) === 1 ? ' Aktivnosti nose povećani rizik za volontera: maloljetnik u njima ne sudjeluje (čl. 12.).' : ''}${minor ? ' Maloljetniku se daju samo aktivnosti primjerene dobi koje ne ugrožavaju zdravlje, razvoj ni školovanje.' : ''}`,
                ...(minor && abroad ? ['Maloljetnik u inozemstvu volontira samo uz pratnju odrasle osobe iz kluba (čl. 12. st. 5.).'] : []),
            ],
        },
        {
            head: '5. Način osiguranja prava',
            paras: [
                'Osiguranje volontera od posljedica nesretnog slučaja i bolesti: [ugovoreno / nije ugovoreno -- upisati]. Prigovore volonter upućuje predsjedniku ili tajniku kluba; sporove strane rješavaju sporazumno, a ne uspiju li, nadležni sud.',
            ],
        },
        {
            head: '6. Prestanak ugovora',
            paras: [
                `Ugovor prestaje istekom vremena volontiranja (${to}), sporazumom strana ili otkazom bilo koje strane u svako doba, uz obavijest drugoj strani.${minor ? ' Maloljetni volonter može prestati volontirati u svakom trenutku, uz znanje zakonskog zastupnika (čl. 12. st. 7.).' : ''}`,
            ],
        },
    ];
    if (kids) {
        out.push({
            head: '7. Volontiranje s djecom (čl. 10. i 27.)',
            paras: [
                'Izjava volontera: izjavljujem da nisam pravomoćno osuđen/a niti se protiv mene vodi kazneni postupak za kaznena djela iz članka 10. Zakona o volonterstvu.',
                long
                    ? 'Volonter je suglasan da klub za njega pribavi posebno uvjerenje o nekažnjavanju (čl. 27. st. 3.). Dok uvjerenje nije pribavljeno, volonter ne radi s djecom bez stalnog nadzora (čl. 10. st. 6.).'
                    : 'Kratkotrajno volontiranje s djecom: volonter je pod stalnim nadzorom i nema samostalan kontakt s djecom (čl. 10. st. 5.). Klub prije prihvata vodi posebno uvjerenje volontera (PLAN §4.13).',
            ],
        });
    }
    out.push({ head: 'Zašto se ugovor sklapa u pisanom obliku', paras: reasons.length ? reasons.map((r) => `· ${REASON_HR[r]}`) : ['· na zahtjev strana (čl. 26.)'] });
    return out;
}

export async function renderContractPdf(pdfs: PdfService, i: { club: Row; volunteer: Row; action: Row; signup: Row; today: string }): Promise<Buffer> {
    const pdf = pdfs.create({ title: `Ugovor o volontiranju · ${cellText(i.volunteer['Name'])} ${cellText(i.volunteer['Surname'])}`, subject: 'Ugovor o volontiranju' });
    pdf.page();
    draft(pdf);
    const f = new Flow(pdf);
    f.title('UGOVOR O VOLONTIRANJU');
    f.small('Sklopljen prema Zakonu o volonterstvu (NN 58/07, 22/13, 84/21). Prije potpisa pročitajte cijeli tekst; nejasno upišite ili precrtajte rukom.');
    for (const s of contractSections(i)) {
        f.head(s.head);
        for (const p of s.paras) f.para(p);
    }
    f.para(`U ${cellText(i.club['City']) || '________'}, dana ________________ (pripremljeno ${dayText(i.today)}).`);
    f.signatures([`Za klub: ${cellText(i.club['PresidentName']) || 'osoba ovlaštena za zastupanje'}`, `Volonter: ${cellText(i.volunteer['Name'])} ${cellText(i.volunteer['Surname'])}`]);
    if (Number(i.volunteer['Minor']) === 1) {
        f.head('Suglasnost zakonskog zastupnika (čl. 12. st. 1., čl. 13. st. 2.)');
        f.para(`Kao roditelj ili skrbnik dajem pisanu suglasnost da ${cellText(i.volunteer['Name'])} ${cellText(i.volunteer['Surname'])} sklopi ovaj ugovor i volontira pod navedenim uvjetima.`);
        f.signatures(['Ime i prezime zakonskog zastupnika', 'Potpis i datum']);
    }
    f.small('Potpisani primjerak klub skenira i čuva uz prijavu volontera (Na Terenu › Volonteri). Svaka strana zadržava po jedan primjerak.');
    pdf.pageNumbers((p, n) => `Stranica ${String(p)} od ${String(n)}`);
    return pdf.end();
}

/** The confirmation's file name: Potvrda-o-volontiranju-<Surname>-<issued>.pdf */
export const confirmationFileName = (volunteer: Row, conf: Row): string =>
    pdfFileName(`Potvrda-o-volontiranju-${cellText(volunteer['Surname']) || cellText(volunteer['Name'])}-${cellText(conf['IssuedOn'])}`);

/** The confirmation's lines (the spec reads them; the PDF draws exactly these). */
export function confirmationLines(i: { club: Row; volunteer: Row; confirmation: Row }): string[] {
    const { club, volunteer, confirmation: c } = i;
    const period = cellText(c['FromDay']) ? `od ${dayText(cellText(c['FromDay']))} do ${dayText(cellText(c['ToDay']))}` : `do ${dayText(cellText(c['IssuedOn']))}`;
    return [
        `${cellText(club['LegalName']) || cellText(club['ShortName'])}, ${addressOf(club)}, OIB ${cellText(club['Oib'])}, kao organizator volontiranja potvrđuje da je`,
        `${cellText(volunteer['Name'])} ${cellText(volunteer['Surname'])}${cellText(volunteer['BirthDate']) ? `, rođen/a ${dayText(cellText(volunteer['BirthDate']))}` : ''},`,
        `volontirao/la u klubu u razdoblju ${period}, ukupno ${hoursText(Number(c['Minutes'] ?? 0))} potvrđenih sati volontiranja.`,
    ];
}

export async function renderConfirmationPdf(pdfs: PdfService, i: { club: Row; volunteer: Row; confirmation: Row }): Promise<Buffer> {
    const c = i.confirmation;
    const pdf = pdfs.create({ title: `Potvrda o volontiranju · ${cellText(i.volunteer['Name'])} ${cellText(i.volunteer['Surname'])}`, subject: 'Potvrda o volontiranju' });
    pdf.page();
    const f = new Flow(pdf);
    f.small(`${cellText(i.club['LegalName']) || cellText(i.club['ShortName'])} · ${addressOf(i.club)} · OIB ${cellText(i.club['Oib'])}`);
    f.title('POTVRDA O VOLONTIRANJU');
    f.small('prema članku 34. Zakona o volonterstvu (NN 58/07, 22/13, 84/21)');
    for (const l of confirmationLines(i)) f.para(l, 10);
    f.head('Volonterske aktivnosti');
    for (const line of cellText(c['Actions']).split('\n').filter(Boolean)) f.para(`· ${line}`);
    f.head('Edukacija');
    f.para(cellText(c['Training']) || 'Nije provedena posebna edukacija.');
    f.para(`Broj potvrde: ${String(Number(c['ConfirmationID'] ?? 0))}. Izdano ${dayText(cellText(c['IssuedOn']))}.`);
    f.signatures([`Za organizatora volontiranja: ${cellText(c['SignerName']) || 'osoba ovlaštena za zastupanje'}${cellText(c['SignerRole']) === 'president' ? ', predsjednik/ca' : ''}`, 'M. P.']);
    f.small('Potvrda se izdaje na zahtjev volontera; u elektroničkom obliku ima istu valjanost kao u pisanom (čl. 34. st. 3.).');
    pdf.pageNumbers((p, n) => `Stranica ${String(p)} od ${String(n)}`);
    return pdf.end();
}
