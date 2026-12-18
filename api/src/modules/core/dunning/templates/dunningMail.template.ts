import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';

/**
 * THE REMINDER MAIL (podsjetnik / opomena; PLAN §4.6 steps 1 and 5; task 15): one mail for one payer and one member
 * on one day, IN THE PAYER'S LANGUAGE -- the step's text (the club's own, or our template, dunningRules.ts), the open
 * charges it is about (what, how much is open now, the due day), what is attached (the HUB-3A slips of the open
 * charges and, for an opomena, the member card -- one PDF) and where the same is in the app. Sent only by the worker
 * (DunningMessageWorker), only for an ACTIVE club, only to MemberPayersFill's payers: never a child, never a chat.
 * The mail carries no link with a token: the slips are attached.
 */
export interface DunningMailItem {
    /** "Trenarina U11 · studeni 2026." / "Početno stanje" */
    what: string;
    /** "35,00 €" (open now) */
    amount: string;
    /** "15. 11. 2026." */
    due: string;
}

export interface DunningMailInput {
    clubName: string;
    /** "Luka H." */
    member: string;
    /** The step's text, filled in (plain text: escaped here). */
    text: string;
    /** warning | monthly: an "opomena". */
    firm: boolean;
    items: DunningMailItem[];
    /** What the PDF carries: slips, the card (both may be false: no attachment). */
    slips: boolean;
    card: boolean;
}

const one = (s: string): string => s.replace(/[\r\n]+/g, ' ').trim();
const bold = (s: string): string => `<span class="textBold">${safe(one(s))}</span>`;

export function giveMeMailTemplateDunning(m: DunningMailInput, lang: MailLang): string {
    const blocks: Parameters<typeof mailChrome>[1] = [];
    blocks.push({ p: safe(one(m.text)) });
    for (const it of m.items) {
        blocks.push({ p: lang === 'hr'
            ? `${safe(one(it.what))} — ${bold(it.amount)}${it.due ? `, dospijeće ${safe(it.due)}` : ''}`
            : `${safe(one(it.what))} — ${bold(it.amount)}${it.due ? `, due ${safe(it.due)}` : ''}` });
    }
    if (m.slips || m.card) {
        const what = lang === 'hr'
            ? [m.slips ? (m.items.length > 1 ? 'uplatnice' : 'uplatnica') : '', m.card ? 'kartica člana' : ''].filter(Boolean).join(' i ')
            : [m.slips ? (m.items.length > 1 ? 'the payment slips' : 'the payment slip') : '', m.card ? 'the member card' : ''].filter(Boolean).join(' and ');
        blocks.push({ p: lang === 'hr'
            ? `U privitku (PDF): ${safe(what)}. Platite skeniranjem barkoda u aplikaciji svoje banke ili upišite IBAN, model i poziv na broj točno kako pišu.`
            : `Attached (PDF): ${safe(what)}. Pay by scanning the barcode in your bank's app, or type the IBAN, the model and the reference exactly as written.` });
    }
    blocks.push({ p: lang === 'hr'
        ? '<span class="color_gray">Isto je u aplikaciji Na Terenu: Izbornik › Članarine.</span>'
        : '<span class="color_gray">The same is in the Na Terenu app: Menu › Fees.</span>' });
    return mailChrome(lang, blocks,
        lang === 'hr'
            ? `Ovu poruku dobivate jer ste u klubu ${one(m.clubName)} platitelj članarine za ovog člana. Na Terenu ne prima vaš novac: prima ga klub.`
            : `You get this mail because you pay this member's fees at ${one(m.clubName)}. Na Terenu never receives your money: the club does.`,
        lang === 'hr' ? (m.firm ? 'Opomena' : 'Podsjetnik') : (m.firm ? 'Overdue notice' : 'Reminder'));
}
