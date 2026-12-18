import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';
import { whenText } from '../calendarRules';

/**
 * A CHANGED OR CANCELLED EVENT, BY MAIL (PLAN §4.7 step 3: "by e-mail for those without the app"; task 16): one mail per
 * adult without a push token, in their language -- the sentence the alert says (EventNotify made it), then when, where
 * and why, and the app's Raspored. Sent by EventNoticesService right after the change, only when the club may send to
 * parents (EventNotify asked ClubSendCheck). No token in it.
 */
export interface EventNoticeMailInput {
    kind: 'cancelled' | 'changed' | 'restored';
    series: boolean;
    clubName: string;
    title: string;
    /** Zagreb's wall clock 'YYYY-MM-DD HH:MM' of the first occurrence it is about. */
    startLocal: string;
    endLocal: string;
    place: string;
    reason: string;
    /** The alert's sentence, in this language. */
    message: string;
    link: string;
}

const one = (s: string): string => String(s ?? '').replace(/[\r\n]+/g, ' ').trim();

export function giveMeMailTemplateEventNotice(m: EventNoticeMailInput, lang: MailLang): string {
    const blocks: Parameters<typeof mailChrome>[1] = [];
    blocks.push({ p: `<span class="textBold">${safe(one(m.message))}</span>` });
    const when = m.startLocal ? `${whenText(m.startLocal, lang)}${m.endLocal && m.endLocal.slice(0, 10) === m.startLocal.slice(0, 10) ? `–${m.endLocal.slice(11, 16)}` : ''}` : '';
    const lines: string[] = [];
    if (when) lines.push(`${lang === 'hr' ? (m.series ? 'Od' : 'Kada') : (m.series ? 'From' : 'When')}: ${safe(when)}`);
    if (m.place) lines.push(`${lang === 'hr' ? 'Gdje' : 'Where'}: ${safe(one(m.place))}`);
    if (m.kind === 'cancelled' && m.reason) lines.push(`${lang === 'hr' ? 'Razlog' : 'Why'}: ${safe(one(m.reason))}`);
    if (lines.length) blocks.push({ p: lines.join('<br>') });
    blocks.push({ button: { href: m.link, label: lang === 'hr' ? 'Otvorite raspored' : 'Open the schedule' } });
    return mailChrome(lang, blocks,
        lang === 'hr'
            ? `Ovu poruku dobivate jer ste u klubu ${one(m.clubName)} roditelj, pratnja, član ili trener grupe za koju je termin. S aplikacijom Na Terenu ovakve obavijesti stižu odmah na mobitel.`
            : `You get this mail because at ${one(m.clubName)} you are a parent, a helper, a member or a coach of the group this is for. With the Na Terenu app such notices reach your phone at once.`,
        lang === 'hr'
            ? (m.kind === 'cancelled' ? 'Termin je otkazan' : m.kind === 'restored' ? 'Termin se ipak održava' : 'Promjena termina')
            : (m.kind === 'cancelled' ? 'Cancelled' : m.kind === 'restored' ? 'On again' : 'Change of schedule'));
}
