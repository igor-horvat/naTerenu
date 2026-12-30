import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';
import { roleLabel } from '../clubRules';

/**
 * The club mails (PLAN §3.1 steps 3, 5, 6): somebody got a club role at once (a verified account with that e-mail
 * existed), or was invited (no account yet: the link sets a password, and the role is already waiting). Croatian or
 * English (mailChrome.ts).
 */
export interface ClubMailInput {
    clubName: string;
    role: string;
    /** The groups a coach's or a team manager's role covers ('' for the board). */
    groupNames: string;
    inviterName: string;
}

const what = (b: ClubMailInput, lang: MailLang): string =>
    safe(roleLabel(b.role, lang)) + (b.groupNames ? ` (${safe(b.groupNames)})` : '');
const club = (b: ClubMailInput): string => '<span class="textBold">' + safe(b.clubName) + '</span>';

/** "Dobili ste ulogu u klubu ...": an existing account got the role at once. Nothing to accept. */
export function giveMeMailTemplateClubRoleAdded(b: ClubMailInput, lang: MailLang): string {
    const who = b.inviterName ? safe(b.inviterName) : '';
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: `${who ? who + ' has given you' : 'You have been given'} a role in the club ${club(b)}: ${what(b, lang)}.` },
            { p: 'Open the Na Terenu app and switch to "Klub" in the menu: the club is already there. There is nothing to accept.' },
        ], 'If you do not know this club, write to us.');
    }
    return mailChrome(lang, [
        { p: `Dobili ste ulogu u klubu ${club(b)}: ${what(b, lang)}.${who ? ` Dodao/la vas je: ${who}.` : ''}` },
        { p: 'Otvorite aplikaciju Na Terenu i u izborniku uključite način "Klub": klub je već tamo. Ne trebate ništa prihvaćati.' },
    ], 'Ako ne poznajete ovaj klub, javite nam se.');
}

/** An invitation to a club role: <web>/invite/<token>, 14 days. */
export function giveMeMailTemplateClubRoleInvite(b: ClubMailInput, link: string, days: number, lang: MailLang): string {
    const who = b.inviterName ? safe(b.inviterName) : '';
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: `${who ? who + ' invites you' : 'You are invited'} to the club ${club(b)} on Na Terenu, as ${what(b, lang)}.` },
            { p: 'Open the link, set your password, and the club is in your account:' },
            { button: { href: link, label: 'Accept the invitation' } },
            { p: 'If the button does not work, copy this link into your browser:' },
            { code: link },
            { p: `The link works for ${String(days)} days. If you already have a Na Terenu account under this address, just sign in: the role is added when the address is confirmed.` },
        ], 'If you did not expect this invitation, ignore this mail: nothing happens without you.');
    }
    return mailChrome(lang, [
        { p: `${who ? who + ' vas poziva' : 'Pozvani ste'} u klub ${club(b)} u aplikaciji Na Terenu, kao ${what(b, lang)}.` },
        { p: 'Otvorite poveznicu, postavite lozinku i klub je u vašem računu:' },
        { button: { href: link, label: 'Prihvati pozivnicu' } },
        { p: 'Ako gumb ne radi, kopirajte ovu poveznicu u preglednik:' },
        { code: link },
        { p: `Poveznica vrijedi ${String(days)} dana. Ako već imate račun u aplikaciji Na Terenu s ovom adresom, samo se prijavite: uloga se dodaje kad je adresa potvrđena.` },
    ], 'Ako niste očekivali ovu pozivnicu, zanemarite ovu poruku: bez vas se ništa ne događa.');
}

/** The club request was approved (PLAN §3.1 step 3): the club is in setup and the asker has their role. */
export function giveMeMailTemplateClubRequestApproved(b: { clubName: string; role: string; klubUrl: string }, lang: MailLang): string {
    const name = '<span class="textBold">' + safe(b.clubName) + '</span>';
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: `Your request for the club ${name} is approved. You are in as ${safe(roleLabel(b.role, lang))}.` },
            { p: 'The club is now in setup: it works fully for the board, and nothing is sent to parents until the club goes active. The console shows the steps that are left (club data, the board, the safeguarding contact).' },
            { button: { href: b.klubUrl, label: 'Open the console' } },
        ], 'If you did not ask for this, write to us.');
    }
    return mailChrome(lang, [
        { p: `Vaš zahtjev za klub ${name} je odobren. Vaša uloga: ${safe(roleLabel(b.role, lang))}.` },
        { p: 'Klub je sada u pripremi: upravi radi sve, a roditeljima se ništa ne šalje dok klub ne postane aktivan. U konzoli su koraci koji su još ostali (podaci kluba, uprava, osoba za zaštitu djece).' },
        { button: { href: b.klubUrl, label: 'Otvori konzolu' } },
    ], 'Ako ovo niste tražili, javite nam se.');
}

/** The club request was refused, with our admin's reason. */
export function giveMeMailTemplateClubRequestRefused(b: { clubName: string; reason: string }, lang: MailLang): string {
    const name = '<span class="textBold">' + safe(b.clubName) + '</span>';
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: `Your request for the club ${name} was not approved.` },
            { p: `The reason: ${safe(b.reason)}` },
            { p: 'You can send a new request from the app when that is sorted out.' },
        ], 'If you have a question, write to us.');
    }
    return mailChrome(lang, [
        { p: `Vaš zahtjev za klub ${name} nije odobren.` },
        { p: `Razlog: ${safe(b.reason)}` },
        { p: 'Kad to riješite, iz aplikacije možete poslati novi zahtjev.' },
    ], 'Ako imate pitanje, javite nam se.');
}
