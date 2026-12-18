import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';

/**
 * THE CONFIRMATION OF A CASH PAYMENT, BY MAIL (task 14; PLAN §4.5 step 5: "a confirmation of payment (potvrda o uplati,
 * PDF) mailed to the payer"): to each of the member's payers with an address (MemberPayersFill: the member of full age,
 * the named payer, else every guardian; never a minor's own address), in the payer's language, the PDF attached. Only
 * for a club that may send to parents (ClubSendCheck 'parents': nothing in setup).
 */
export interface PaymentMailInput {
    clubName: string;
    /** "Luka H." */
    member: string;
    /** "35,00 €" */
    amount: string;
    /** "12. 11. 2026." */
    day: string;
    /** "1/2026" */
    number: string;
    /** "Blaženka Blagajnić" */
    takenBy: string;
}

const one = (s: string): string => s.replace(/[\r\n]+/g, ' ').trim();
const bold = (s: string): string => `<span class="textBold">${safe(one(s))}</span>`;

export const paymentMailSubject = (m: PaymentMailInput, lang: MailLang): string =>
    `${lang === 'hr' ? 'Potvrda o uplati' : 'Confirmation of payment'} ${one(m.number)}: ${one(m.clubName).slice(0, 60)} · ${one(m.member).slice(0, 40)}`;

export function giveMeMailTemplatePayment(m: PaymentMailInput, lang: MailLang): string {
    if (lang === 'en') {
        return mailChrome('en', [
            { p: `${bold(m.clubName)} confirms a cash payment for ${bold(m.member)}: ${bold(m.amount)} on ${safe(one(m.day))}, received by ${safe(one(m.takenBy))}.` },
            { p: `The confirmation no. ${safe(one(m.number))} is attached as a PDF. The member's fees in the Na Terenu app (Menu › Fees) already show the payment.` },
            { p: '<span class="color_gray">The confirmation is not an invoice.</span>' },
        ], 'You get this mail because you are the one who pays this member\'s fees at the club. Na Terenu never receives your money: the club does.',
        'Confirmation of payment');
    }
    return mailChrome('hr', [
        { p: `Klub ${bold(m.clubName)} potvrđuje uplatu u gotovini za člana ${bold(m.member)}: ${bold(m.amount)}, ${safe(one(m.day))}, primio/la ${safe(one(m.takenBy))}.` },
        { p: `Potvrda br. ${safe(one(m.number))} je u privitku (PDF). Uplata je već vidljiva u aplikaciji Na Terenu: Izbornik › Članarine.` },
        { p: '<span class="color_gray">Potvrda o uplati nije račun.</span>' },
    ], 'Ovu poruku dobivate jer ste u klubu platitelj članarine za ovog člana. Na Terenu ne prima vaš novac: prima ga klub.',
    'Potvrda o uplati');
}
