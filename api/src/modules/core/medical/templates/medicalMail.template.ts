import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';
import { hrDay } from '../medicalRules';

/**
 * The medical mails of the daily step `medical` (PLAN §4.11 step 5; task 20), Croatian or English (mailChrome.ts):
 *   the REMINDER to a member's adults -- 30 and 7 days before the day a certificate is needed, and on that day -- with
 *   the link to the member's page in the app (where a guardian may enter the exam's date); and the weekly DIGEST to the
 *   secretary and each coach: counts only, never a name. A warning only: nothing is blocked. Dates only: no word about
 *   anybody's health.
 */
export interface MedicalReminderMailInput {
    clubName: string;
    memberName: string;
    /** 'YYYY-MM-DD': "fit until", or for a new member the day the first certificate is needed. */
    forDate: string;
    /** 1 = no certificate yet (a new member's grace month). */
    missing: boolean;
    kind: 'd30' | 'd7' | 'd0';
    link: string;
}

export interface MedicalDigestMailInput {
    clubName: string;
    asCoach: boolean;
    expiring: number;
    expired: number;
    missing: number;
    unconfirmed: number;
    link: string;
}

const bold = (s: string): string => '<span class="textBold">' + safe(s) + '</span>';
const enDay = (day: string): string => {
    const d = new Date(`${day}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

export function giveMeMailTemplateMedicalReminder(b: MedicalReminderMailInput, lang: MailLang): string {
    if (lang === 'en') {
        const when = enDay(b.forDate);
        return mailChrome(lang, [
            { p: b.missing
                ? `${bold(b.memberName)} needs a medical certificate for training at ${safe(b.clubName)} by ${bold(when)}${b.kind === 'd0' ? ': that is today.' : '.'}`
                : `${bold(b.memberName)}'s medical certificate for training at ${safe(b.clubName)} is valid until ${bold(when)}${b.kind === 'd0' ? ': it runs out now.' : '.'}` },
            { p: 'The exam is done by a specialist in occupational and sports medicine; for a minor a parent signs the consent form. When you have the certificate, you can enter the exam\'s date in the app (the club then confirms it from the paper), or hand it to the club\'s secretary.' },
            { button: { href: b.link, label: 'Open in the app' } },
        ], 'This is an automatic reminder from the club; you do not need to answer it. Na Terenu keeps only the dates, never a diagnosis.');
    }
    const when = hrDay(b.forDate);
    return mailChrome(lang, [
        { p: b.missing
            ? `${bold(b.memberName)} treba liječničku svjedodžbu za treninge u klubu ${safe(b.clubName)} do ${bold(when)}${b.kind === 'd0' ? ' Rok je danas.' : ''}`
            : `Liječnička svjedodžba za ${bold(b.memberName)} (${safe(b.clubName)}) vrijedi do ${bold(when)}${b.kind === 'd0' ? ' Vrijeme je za novi pregled.' : ''}` },
        { p: 'Pregled obavlja specijalist medicine rada i sporta; za maloljetnika roditelj potpisuje privolu. Kad dobijete svjedodžbu, datum pregleda možete upisati u aplikaciji (klub ga zatim potvrdi s papira) ili je predajte tajniku kluba.' },
        { button: { href: b.link, label: 'Otvorite u aplikaciji' } },
    ], 'Ovo je automatski podsjetnik kluba; na njega ne trebate odgovarati. Na Terenu čuva samo datume, nikad dijagnozu.');
}

export function giveMeMailTemplateMedicalDigest(b: MedicalDigestMailInput, lang: MailLang): string {
    const hr = lang === 'hr';
    const line = (n: number, hrText: string, enText: string): string | null => (n > 0 ? `${hr ? hrText : enText}: ${bold(String(n))}` : null);
    const lines = [
        line(b.expiring, 'uskoro istječe (30 dana)', 'running out (30 days)'),
        line(b.expired, 'istekla', 'expired'),
        line(b.missing, 'nema je', 'missing'),
        line(b.unconfirmed, 'unio roditelj, čeka potvrdu', 'entered by a parent, to confirm'),
    ].filter((l): l is string => l !== null);
    const html = `<ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul>`;
    if (!hr) {
        return mailChrome(lang, [
            { p: `Medical certificates at ${safe(b.clubName)}${b.asCoach ? ', in your groups' : ''}, this week:` },
            { html },
            { button: { href: b.link, label: 'See the list' } },
        ], 'The weekly digest of Na Terenu. Who is on the list is in the app; this mail names nobody.');
    }
    return mailChrome(lang, [
        { p: `Liječničke svjedodžbe u klubu ${safe(b.clubName)}${b.asCoach ? ', u vašim grupama' : ''}, ovaj tjedan:` },
        { html },
        { button: { href: b.link, label: 'Pogledajte popis' } },
    ], 'Tjedni pregled aplikacije Na Terenu. Tko je na popisu vidi se u aplikaciji; ova poruka nikoga ne imenuje.');
}
