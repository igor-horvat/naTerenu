import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';
import { backgroundDigestText, hrDay } from '../backgroundRules';

/**
 * The mails of the daily step `background` (PLAN §4.13 step 5, §4.12 step 2; task 21), Croatian or English (mailChrome.ts):
 *   to the PRESIDENT the weekly counts of the criminal-record checks (missing, run out, due again, requested, open steps) and
 *   a reminder of a ban's dated step; to the SECRETARY the weekly count of the coach register's warnings. COUNTS ONLY: never
 *   a name, a kind of ban or a check's date -- a mail can be read on a lock screen. The link opens Uprava in the console.
 */
export interface BackgroundMailInput {
    kind: 'digest' | 'step_before' | 'step_due' | 'coaches';
    clubName: string;
    missing: number;
    expired: number;
    due: number;
    pending: number;
    steps: number;
    warnings: number;
    /** 'YYYY-MM-DD': a step's day */
    forDate: string;
    link: string;
}

const enDay = (day: string): string => {
    const d = new Date(`${day}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

export function giveMeMailTemplateBackground(b: BackgroundMailInput, lang: MailLang): string {
    const hr = lang === 'hr';
    let line: string;
    if (b.kind === 'digest') {
        line = backgroundDigestText({ clubName: b.clubName, missing: b.missing, expired: b.expired, due: b.due, pending: b.pending, steps: b.steps }, lang) ?? '';
    } else if (b.kind === 'coaches') {
        line = hr ? `Registar trenera – ${b.clubName}: upozorenja ${String(b.warnings)}.` : `Coach register – ${b.clubName}: ${String(b.warnings)} warning(s).`;
    } else {
        line = hr ? `Posebna uvjerenja – ${b.clubName}: rok za korak ${b.kind === 'step_before' ? 'je' : 'je bio'} ${hrDay(b.forDate)}`
            : `Criminal-record certificates – ${b.clubName}: a step is due ${b.kind === 'step_before' ? 'on' : 'since'} ${enDay(b.forDate)}.`;
    }
    const what = b.kind === 'coaches'
        ? (hr ? 'Popis trenera, njihove razine, licence i upozorenja po grupama su u konzoli, u Upravi › Treneri. Upozorenja ništa ne priječe.'
            : 'The coaches, their levels, licences and the warnings per group are in the console, Uprava › Coaches. The warnings block nothing.')
        : (hr ? 'Tko treba posebno uvjerenje, do kada vrijedi i otvoreni koraci su u konzoli, u Upravi › Posebna uvjerenja (vidi ih samo predsjednik).'
            : 'Who needs a certificate, until when it is valid, and the open steps are in the console, Uprava › Criminal-record certificates (seen by the president only).');
    return mailChrome(lang, [
        { p: safe(line) },
        { p: what },
        { button: { href: b.link, label: hr ? 'Otvorite konzolu' : 'Open the console' } },
    ], hr ? 'Ovo je automatski podsjetnik; u poruci nema imena ni podataka o uvjerenjima.' : 'This is an automatic reminder; it carries no names and no certificate data.');
}
