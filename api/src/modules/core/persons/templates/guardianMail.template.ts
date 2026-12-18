import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';
import { levelLabel, relationLabel } from '../personRules';

/**
 * The guardian invitations' mails (PLAN §3.2 steps 4-5): a guardian invites another adult for one or several children,
 * or a child (16+) to an own account. Croatian or English (mailChrome.ts). The link sets a password; an address that
 * already has an account is told to sign in and confirm in the app. Children by name as the inviter typed them --
 * the mail goes to an address the inviter chose, so nothing else about a child is in it.
 */
export interface GuardianMailInput {
    inviterName: string;
    /** The children's names, ', '-separated. */
    children: string;
    relation: string;
    level: string;
    /** 1 = that address already has a (verified) account: no link is needed, they confirm in the app. */
    hasAccount: boolean;
}

/** "X vas poziva da budete <relation> za <children>": <web>/invite/<token>, 14 days. */
export function giveMeMailTemplateGuardianInvite(b: GuardianMailInput, link: string, days: number, lang: MailLang): string {
    const who = b.inviterName ? safe(b.inviterName) : '';
    const kids = '<span class="textBold">' + safe(b.children) + '</span>';
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: `${who ? who + ' invites you' : 'You are invited'} to connect with ${kids} on Na Terenu, as ${safe(relationLabel(b.relation, lang))} (${safe(levelLabel(b.level, lang))}).` },
            { p: b.level === 'full'
                ? 'As a guardian you see the child\'s schedule, fees, consents and messages from the club, and you can answer for the child.'
                : 'As a helper you see the child\'s schedule and announcements and can say whether the child is coming. Nothing about fees, consents or health.' },
            ...(b.hasAccount
                ? [{ p: 'You already have a Na Terenu account under this address: open the app, the invitation is waiting in your alerts. Or open this link while signed in:' }]
                : [{ p: 'Open the link and set your password:' }]),
            { button: { href: link, label: 'Open the invitation' } },
            { p: 'If the button does not work, copy this link into your browser:' },
            { code: link },
            { p: `The link works for ${String(days)} days. Nothing is connected until you confirm.` },
        ], 'If you do not know this person or this child, ignore this mail: nothing happens without you.');
    }
    return mailChrome(lang, [
        { p: `${who ? who + ' vas poziva' : 'Pozvani ste'} da se u aplikaciji Na Terenu povežete s djetetom: ${kids}, kao ${safe(relationLabel(b.relation, lang))} (${safe(levelLabel(b.level, lang))}).` },
        { p: b.level === 'full'
            ? 'Kao roditelj ili skrbnik vidite raspored, članarine, privole i poruke kluba za dijete te odgovarate u ime djeteta.'
            : 'Kao pratnja vidite raspored i obavijesti za dijete i možete javiti dolazi li dijete. Ne vidite članarine, privole ni zdravstvene podatke.' },
        ...(b.hasAccount
            ? [{ p: 'Već imate račun u aplikaciji Na Terenu s ovom adresom: otvorite aplikaciju, pozivnica vas čeka među obavijestima. Ili otvorite ovu poveznicu dok ste prijavljeni:' }]
            : [{ p: 'Otvorite poveznicu i postavite lozinku:' }]),
        { button: { href: link, label: 'Otvori pozivnicu' } },
        { p: 'Ako gumb ne radi, kopirajte ovu poveznicu u preglednik:' },
        { code: link },
        { p: `Poveznica vrijedi ${String(days)} dana. Ništa se ne povezuje dok vi ne potvrdite.` },
    ], 'Ako ne poznajete ovu osobu ili dijete, zanemarite ovu poruku: bez vas se ništa ne događa.');
}

/** A child's own account, from 16: the account attaches to the person the guardians already keep. */
export function giveMeMailTemplateOwnAccountInvite(b: GuardianMailInput, link: string, days: number, lang: MailLang): string {
    const who = b.inviterName ? safe(b.inviterName) : '';
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: `${who ? who + ' invites you' : 'You are invited'} to your own Na Terenu account. Your schedule, your club's announcements and your attendance will be in it.` },
            { p: 'Your parents or guardians keep seeing the same and keep signing consents and receiving the payment slips until you are 18.' },
            { p: 'Open the link and set your password:' },
            { button: { href: link, label: 'Create my account' } },
            { p: 'If the button does not work, copy this link into your browser:' },
            { code: link },
            { p: `The link works for ${String(days)} days. An own account is possible from the age of 16.` },
        ], 'If you did not expect this invitation, ignore this mail: nothing happens without you.');
    }
    return mailChrome(lang, [
        { p: `${who ? who + ' vas poziva' : 'Pozvani ste'} da otvorite vlastiti račun u aplikaciji Na Terenu. U njemu su vaš raspored, obavijesti kluba i vaši dolasci.` },
        { p: 'Vaši roditelji ili skrbnici i dalje vide isto, potpisuju privole i primaju uplatnice dok ne navršite 18 godina.' },
        { p: 'Otvorite poveznicu i postavite lozinku:' },
        { button: { href: link, label: 'Otvori moj račun' } },
        { p: 'Ako gumb ne radi, kopirajte ovu poveznicu u preglednik:' },
        { code: link },
        { p: `Poveznica vrijedi ${String(days)} dana. Vlastiti račun moguć je od navršenih 16 godina.` },
    ], 'Ako niste očekivali ovu pozivnicu, zanemarite ovu poruku: bez vas se ništa ne događa.');
}
