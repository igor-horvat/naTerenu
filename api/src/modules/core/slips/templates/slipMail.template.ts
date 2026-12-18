import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';

/**
 * THE SLIP MAIL (task 13; PLAN §4.4 step 4): "each guardian with an e-mail gets one mail per child with the PDF attached
 * and the link /u/<token>". One mail for one payer and one member, with every slip of that issue: what each is for, the
 * amount and the due day, and its own link (the slip by link, no account needed). The PDF (one page per slip) is the
 * attachment. In the payer's language. Sent only by the worker, only for an ACTIVE club (ClubSendCheck), never to a
 * child's own address (MemberPayersFill). The link's token is stripped from the mail log (mailLog.ts, MailLogAdd).
 *
 * DIFFERENT FROM iZGRADA ON PURPOSE: iZgrada mails no PDF and no amount (a personal debt behind a code). The plan here
 * says attach (PLAN §4.4 step 4): a parent who only reads mail pays from the attachment, as from a paper slip.
 */
export interface SlipMailItem {
    /** "Trenarina U11 · studeni 2026." / "Početno stanje" */
    what: string;
    /** "36,00 €" */
    amount: string;
    /** "15. 11. 2026." or '' */
    due: string;
    /** <web>/u/<token> */
    link: string;
}

export interface SlipMailInput {
    clubName: string;
    /** "Luka H." */
    member: string;
    items: SlipMailItem[];
}

const one = (s: string): string => s.replace(/[\r\n]+/g, ' ').trim();
const bold = (s: string): string => `<span class="textBold">${safe(one(s))}</span>`;

export const slipMailSubject = (m: SlipMailInput, period: string, lang: MailLang): string =>
    `${lang === 'hr' ? 'Uplatnica' : 'Payment slip'}: ${one(m.clubName).slice(0, 60)} · ${one(m.member).slice(0, 40)}${period ? ` · ${period}` : ''}`;

export function giveMeMailTemplateSlip(m: SlipMailInput, lang: MailLang): string {
    const many = m.items.length > 1;
    const blocks: Parameters<typeof mailChrome>[1] = [];
    if (lang === 'en') {
        blocks.push({ p: `${bold(m.clubName)} sends you ${many ? 'payment slips' : 'a payment slip'} for ${bold(m.member)}:` });
        for (const it of m.items) {
            blocks.push({ p: `${safe(one(it.what))} — ${bold(it.amount)}${it.due ? `, due by ${safe(it.due)}` : ''}` });
            blocks.push({ button: { href: it.link, label: many ? `Open the slip: ${one(it.what)}` : 'Open the slip' } });
            blocks.push({ p: `<span class="color_gray">Or open: ${safe(it.link)}</span>` });
        }
        blocks.push({ p: `The slip${many ? 's are' : ' is'} attached as a PDF. Pay by scanning the barcode in your bank's app, or type the IBAN, the model and the reference exactly as written. The money goes straight to the club's account.` });
        blocks.push({ p: '<span class="color_gray">The same slip is in the Na Terenu app: Menu › Fees.</span>' });
        return mailChrome('en', blocks,
            'You get this mail because you are the one who pays this member\'s fees at the club. Na Terenu never receives your money: the club does.',
            'Payment slip');
    }
    blocks.push({ p: `Klub ${bold(m.clubName)} šalje vam ${many ? 'uplatnice' : 'uplatnicu'} za člana ${bold(m.member)}:` });
    for (const it of m.items) {
        blocks.push({ p: `${safe(one(it.what))} — ${bold(it.amount)}${it.due ? `, rok plaćanja ${safe(it.due)}` : ''}` });
        blocks.push({ button: { href: it.link, label: many ? `Otvorite uplatnicu: ${one(it.what)}` : 'Otvorite uplatnicu' } });
        blocks.push({ p: `<span class="color_gray">Ili otvorite: ${safe(it.link)}</span>` });
    }
    blocks.push({ p: `${many ? 'Uplatnice su' : 'Uplatnica je'} u privitku (PDF). Platite skeniranjem barkoda u aplikaciji svoje banke ili upišite IBAN, model i poziv na broj točno kako pišu. Novac ide izravno na račun kluba.` });
    blocks.push({ p: '<span class="color_gray">Ista uplatnica je i u aplikaciji Na Terenu: Izbornik › Članarine.</span>' });
    return mailChrome('hr', blocks,
        'Ovu poruku dobivate jer ste u klubu platitelj članarine za ovog člana. Na Terenu ne prima vaš novac: prima ga klub.',
        'Uplatnica');
}
