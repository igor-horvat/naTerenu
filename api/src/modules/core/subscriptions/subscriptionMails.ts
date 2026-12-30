import { centsText } from '../slips/slipRules';
import { type MailLang, MAIL_SUBJECTS, mailChrome, safe } from '../user/templates/mailChrome';
import { dayWords } from './subscriptionRules';

/**
 * THE MAILS ABOUT THE CLUB'S SUBSCRIPTION (task 84; PLAN §4.29), to THE PRESIDENT AND THE TREASURER alone: one before the last covered day, one
 * after it, and the notice at least 30 days before the free beta ends. Each says what goes on working: nothing is deleted, everything can
 * be seen and exported.
 */
export interface SubscriptionMail {
    clubName: string;
    kind: 'before' | 'after';
    /** what covers the last day: the free days or a payment */
    covered: 'free' | 'paid';
    /** false = on the free plan with no add-on: nothing to pay */
    due: boolean;
    until: string;
    openUntil: string;
    period: 'month' | 'year';
    nextFrom: string;
    nextUntil: string;
    cents: number;
    link: string;
}
const oneLine = (s: string): string => s.replace(/[\r\n]+/g, ' ').slice(0, 150);
export const subscriptionSubject = (lang: MailLang, clubName: string): string => oneLine(`${MAIL_SUBJECTS['subscription'][lang]} ${clubName}`);
export const planNoticeSubject = (lang: MailLang, clubName: string): string => oneLine(`${MAIL_SUBJECTS['planNotice'][lang]} ${clubName}`);

const CORE = {
    hr: 'Članovi, članarine, raspored, prisutnost, poruke i obavijesti rade kao i do sada.',
    en: 'Members, fees, the calendar, attendance, chat and announcements go on working as before.',
};

export function giveMeMailTemplateSubscription(m: SubscriptionMail, lang: MailLang): string {
    const hr = lang === 'hr';
    const club = `<b>${safe(m.clubName)}</b>`;
    const until = dayWords(m.until, lang);
    const before = m.kind === 'before';
    const what = m.covered === 'free'
        ? (hr ? `Besplatno razdoblje za ${club} ${before ? 'traje' : 'trajalo je'} do ${until}` : `The free time for ${club} ${before ? 'lasts' : 'lasted'} until ${until}.`)
        : (hr ? `Na Terenu za ${club} ${before ? 'plaćen je' : 'bio je plaćen'} do ${until}` : `Na Terenu for ${club} ${before ? 'is' : 'was'} paid until ${until}.`);
    const amount = `${centsText(m.cents, lang)} €`;
    const next = !m.due
        ? (hr ? `Nakon toga ostaje besplatni dio. ${CORE.hr} Uprava i Tereni tada su samo za čitanje: sve se vidi i može izvesti, a novo se ne upisuje. Ako ih želite zadržati, odgovorite na ovu poruku.`
            : `After that the free part stays. ${CORE.en} Uprava and Tereni are then read-only: everything can be seen and exported, nothing new is entered. If you want to keep them, reply to this message.`)
        : (hr ? `${m.period === 'year' ? 'Iduća godina' : 'Idući mjesec'} (${dayWords(m.nextFrom, lang)} – ${dayWords(m.nextUntil, lang)}) iznosi ${amount}. Podaci za uplatu su u konzoli kluba, a račun dobivate posebno.`
            : `The next ${m.period} (${dayWords(m.nextFrom, lang)} – ${dayWords(m.nextUntil, lang)}) is ${amount}. The payment details are in the club's console, and you get the invoice separately.`);
    const calm = m.due
        ? (hr ? `Ako je uplata već na putu, ne trebate ništa. Bez uplate sve radi do ${dayWords(m.openUntil, lang)} Nakon toga su Uprava i Tereni samo za čitanje dok uplata ne stigne. ${CORE.hr} Ništa se ne briše.`
            : `If the payment is on its way, you need not do anything. Without it everything works until ${dayWords(m.openUntil, lang)}. After that Uprava and Tereni are read-only until the payment comes. ${CORE.en} Nothing is deleted.`)
        : (hr ? 'Ništa se ne briše.' : 'Nothing is deleted.');
    return mailChrome(lang, [{ p: what }, { p: next }, { p: calm }, { button: { href: m.link, label: hr ? 'Otvorite konzolu' : 'Open the console' } }],
        hr ? 'Ovu poruku dobivaju samo predsjednik i blagajnik kluba.' : 'Only the club\'s president and treasurer get this message.');
}

export interface PlanNoticeMail { clubName: string; fromDay: string; losesUprava: boolean; losesCourts: boolean; link: string }

/** From `fromDay` what is outside the club's plan is read-only: what that is, what stays, what to do. */
export function giveMeMailTemplatePlanNotice(m: PlanNoticeMail, lang: MailLang): string {
    const hr = lang === 'hr';
    const club = `<b>${safe(m.clubName)}</b>`;
    const parts = [
        ...(m.losesUprava ? [hr ? 'Uprava (blagajna i knjige, liječničke svjedodžbe, treneri, posebna uvjerenja, odluke, glasanja, volonteri)'
            : 'Uprava (the treasury and the books, medical certificates, coaches, criminal-record certificates, decisions, votes, volunteers)'] : []),
        ...(m.losesCourts ? [hr ? 'Tereni (rezervacije, cijene termina, individualni treninzi, ljestvica, turniri)' : 'Tereni (bookings, court prices, private lessons, the ladder, tournaments)'] : []),
    ].join(hr ? ' i ' : ' and ');
    const day = dayWords(m.fromDay, lang);
    return mailChrome(lang, [
        { p: hr ? `Od ${day} za ${club} samo za čitanje bit će: ${parts}.` : `From ${day} this will be read-only for ${club}: ${parts}.` },
        { p: hr ? 'Sve što ste upisali i dalje se vidi i može izvesti, a novo se ne upisuje. Ništa se ne briše.' : 'Everything you entered can still be seen and exported, nothing new is entered. Nothing is deleted.' },
        { p: `${CORE[lang]} ${hr ? 'Popis članova uvijek možete izvesti.' : 'The members list can always be exported.'}` },
        { p: hr ? 'Ako te cjeline želite zadržati, odgovorite na ovu poruku.' : 'If you want to keep them, reply to this message.' },
        { button: { href: m.link, label: hr ? 'Otvorite konzolu' : 'Open the console' } },
    ], hr ? 'Ovu poruku dobivaju samo predsjednik i blagajnik kluba.' : 'Only the club\'s president and treasurer get this message.');
}
