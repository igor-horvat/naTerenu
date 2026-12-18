import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';

/**
 * The sign-up mails (PLAN §3.3 step 4; task 11): what the sender of a sign-up request gets when the club approves it,
 * refuses it, or asks a question back. Croatian or English (mailChrome.ts). Sent only for an ACTIVE club (an approval
 * is refused otherwise; a form is not public in setup), and only to the account that sent the request.
 */
export interface SignupMailInput {
    clubName: string;
    /** Whom the request is about, as the sender typed it. */
    memberName: string;
    /** approved: the group. */
    groupName: string;
    /** refused: the reason; question: the question. */
    text: string;
    /** <app>/klubovi: where the request and its status are. */
    appLink: string;
}

const bold = (s: string): string => '<span class="textBold">' + safe(s) + '</span>';

export function giveMeMailTemplateSignupDecided(kind: 'approved' | 'refused' | 'question', b: SignupMailInput, lang: MailLang): string {
    if (lang === 'en') {
        const blocks = kind === 'approved' ? [
            { p: `The club ${bold(b.clubName)} approved the sign-up of ${bold(b.memberName)}${b.groupName ? `, into the group ${bold(b.groupName)}` : ''}.` },
            { p: 'The membership is in your account: the schedule, the announcements, the fees and the consents. You can change or withdraw each consent at any time under Menu › Consents.' },
            { button: { href: b.appLink, label: 'Open Na Terenu' } },
        ] : kind === 'refused' ? [
            { p: `The club ${bold(b.clubName)} did not approve the sign-up of ${bold(b.memberName)}.` },
            { p: `The club's reason: ${safe(b.text)}` },
            { p: 'For anything else, contact the club directly.' },
        ] : [
            { p: `The club ${bold(b.clubName)} has a question about the sign-up of ${bold(b.memberName)}:` },
            { p: safe(b.text) },
            { p: 'Answer in the app, under Menu › My clubs › My sign-up requests. The request waits for your answer.' },
            { button: { href: b.appLink, label: 'Answer' } },
        ];
        return mailChrome(lang, blocks, 'You get this mail because you sent a sign-up request through the club\'s form.');
    }
    const blocks = kind === 'approved' ? [
        { p: `Klub ${bold(b.clubName)} odobrio je upis: ${bold(b.memberName)}${b.groupName ? `, u grupu ${bold(b.groupName)}` : ''}.` },
        { p: 'Članstvo je u vašem računu: raspored, obavijesti, članarine i privole. Svaku privolu možete u bilo kojem trenutku promijeniti ili povući u Izbornik › Privole.' },
        { button: { href: b.appLink, label: 'Otvori Na Terenu' } },
    ] : kind === 'refused' ? [
        { p: `Klub ${bold(b.clubName)} nije odobrio upis: ${bold(b.memberName)}.` },
        { p: `Obrazloženje kluba: ${safe(b.text)}` },
        { p: 'Za sve ostalo obratite se izravno klubu.' },
    ] : [
        { p: `Klub ${bold(b.clubName)} ima pitanje u vezi s upisom: ${bold(b.memberName)}.` },
        { p: safe(b.text) },
        { p: 'Odgovorite u aplikaciji: Izbornik › Moji klubovi › Moji zahtjevi za upis. Zahtjev čeka vaš odgovor.' },
        { button: { href: b.appLink, label: 'Odgovori' } },
    ];
    return mailChrome(lang, blocks, 'Ovu poruku dobivate jer ste poslali zahtjev za upis putem obrasca kluba.');
}
