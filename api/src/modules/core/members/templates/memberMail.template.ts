import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';

/**
 * The claim mails (PLAN §3.2 step 1; task 10): the club's invitation to claim a member record -- to a guardian's
 * address, or to the member's own -- and the notice 30 days before a member turns 18. Croatian or English
 * (mailChrome.ts). The member is named as "Luka H.": a first name and an initial, nothing else about a child.
 */
export interface MemberInviteMailInput {
    clubName: string;
    /** 'Luka H.' */
    memberName: string;
    /** The contact's name as the club has it ('' = none). */
    name: string;
    /** 1 = the address is the member's own (an adult member; a child's own account from 16). */
    self: boolean;
    /** That address has a (verified) account: it also got an alert in the app. */
    hasAccount: boolean;
}

const bold = (s: string): string => '<span class="textBold">' + safe(s) + '</span>';

export function giveMeMailTemplateMemberInvite(b: MemberInviteMailInput, link: string, days: number, lang: MailLang): string {
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: b.self
                ? `The club ${bold(b.clubName)} uses the Na Terenu app and has tied you to its member record ${bold(b.memberName)}.`
                : `The club ${bold(b.clubName)} uses the Na Terenu app and has tied you to its member ${bold(b.memberName)}.` },
            { p: b.self
                ? 'Confirm that this is you, and the schedule, the announcements and your fees are in your account.'
                : 'Confirm that you are the child\'s mother, father or legal guardian, and the schedule, the announcements, the fees and the consents for the child are in your account.' },
            { button: { href: link, label: 'Open the invitation' } },
            { p: 'If the button does not work, copy this link into your browser:' },
            { code: link },
            { p: b.hasAccount
                ? `You already have a Na Terenu account under this address: sign in and confirm (the app also shows the invitation). The link works for ${String(days)} days.`
                : `The link works for ${String(days)} days. You set a password, and that is your account for every club and every child.` },
        ], 'If you do not know this club or this member, ignore this mail: nothing happens without you.');
    }
    return mailChrome(lang, [
        { p: b.self
            ? `Klub ${bold(b.clubName)} koristi aplikaciju Na Terenu i povezao vas je sa svojim članskim kartonom ${bold(b.memberName)}.`
            : `Klub ${bold(b.clubName)} koristi aplikaciju Na Terenu i povezao vas je s članom ${bold(b.memberName)}.` },
        { p: b.self
            ? 'Potvrdite da ste to vi i raspored, obavijesti i članarine bit će u vašem računu.'
            : 'Potvrdite da ste djetetu mama, tata ili skrbnik i raspored, obavijesti, članarine i privole za dijete bit će u vašem računu.' },
        { button: { href: link, label: 'Otvori pozivnicu' } },
        { p: 'Ako gumb ne radi, kopirajte ovu poveznicu u preglednik:' },
        { code: link },
        { p: b.hasAccount
            ? `S ovom adresom već imate račun u aplikaciji Na Terenu: prijavite se i potvrdite (pozivnicu vidite i u aplikaciji). Poveznica vrijedi ${String(days)} dana.`
            : `Poveznica vrijedi ${String(days)} dana. Postavite lozinku i to je vaš račun za sve klubove i svu djecu.` },
    ], 'Ako ne poznajete ovaj klub ili ovog člana, zanemarite ovu poruku: bez vas se ništa ne događa.',
    b.name ? `Poštovani/a ${safe(b.name)},` : undefined);
}

/** 30 days before a member turns 18 (PLAN §3.2 step 5, §9 question 10): to each adult tied to them, and to the member. */
export function giveMeMailTemplateAge18Notice(b: { name: string; onDate: string; self: boolean }, lang: MailLang): string {
    if (lang === 'en') {
        return mailChrome(lang, b.self ? [
            { p: `On ${safe(b.onDate)} you come of age. From that day your parents and the other adults tied to you in Na Terenu no longer see your schedule, fees and consents.` },
            { p: 'If you want them to keep their access, open the app: Menu > My clubs > your membership > "My parents keep their access after I turn 18".' },
        ] : [
            { p: `On ${safe(b.onDate)} ${bold(b.name)} comes of age. From that day your access to their schedule, fees and consents in Na Terenu ends, unless ${safe(b.name)} keeps you on.` },
            { p: 'A member of full age decides that themself, from their own account. If they have none yet, you can invite them to one in "Moja djeca" (from the age of 16).' },
        ], 'This is an automatic notice; you do not need to answer it.');
    }
    return mailChrome(lang, b.self ? [
        { p: `Dana ${safe(b.onDate)} postajete punoljetni. Od tog dana vaši roditelji i druge odrasle osobe povezane s vama u aplikaciji Na Terenu više ne vide vaš raspored, članarine i privole.` },
        { p: 'Ako želite da im pristup ostane, otvorite aplikaciju: Izbornik > Moji klubovi > vaše članstvo > "Roditelji zadržavaju pristup i nakon moje 18. godine".' },
    ] : [
        { p: `Dana ${safe(b.onDate)} ${bold(b.name)} postaje punoljetan/na. Od tog dana prestaje vaš pristup rasporedu, članarinama i privolama u aplikaciji Na Terenu, osim ako vas ${safe(b.name)} zadrži.` },
        { p: 'O tome punoljetni član odlučuje sam, iz svog računa. Ako ga još nema, možete ga pozvati u "Moja djeca" (od navršenih 16 godina).' },
    ], 'Ovo je automatska obavijest; na nju ne trebate odgovarati.');
}
