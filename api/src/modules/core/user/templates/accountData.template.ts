import { MailLang, mailChrome, safe } from './mailChrome';

/**
 * The three mails of the account-data flow (busLine's set): a deletion request
 * received, the account deleted, a data export attached. In the account's language
 * (mailChrome.ts). What they promise must match what AdminUserErase and
 * UserDataExportGet really do -- change them together.
 */

/**
 * The receipt for POST /user/deletion-request. It is what starts the 30 days in
 * the person's own records, so it says the date and how to take it back.
 */
export function giveMeMailTemplateDeletionRequestReceived(dueDate: string, lang: MailLang): string {
    const due = '<span class="textBold">' + safe(dueDate) + '</span>';
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: 'We have received your request to delete your Na Terenu account.' },
            { p: `We will delete the account and the data that is only yours by ${due}.` },
            { p: 'Changed your mind? Open the app, go to Settings &rsaquo; Account &rsaquo; Delete account and withdraw the request. '
                + 'You stay signed in until the account is deleted.' },
            { p: 'Want a copy of your data first? Settings &rsaquo; Privacy &rsaquo; Your data &rsaquo; E-mail me my data.' },
        ], 'If you did not ask for this, sign in and withdraw the request, then change your password.');
    }
    return mailChrome(lang, [
        { p: 'Primili smo vaš zahtjev za brisanje računa u aplikaciji Na Terenu.' },
        { p: `Račun i podatke koji su samo vaši obrisat ćemo najkasnije ${due}.` },
        { p: 'Predomislili ste se? U aplikaciji otvorite Postavke &rsaquo; Račun &rsaquo; Obriši račun i povucite zahtjev. '
            + 'Ostajete prijavljeni dok se račun ne obriše.' },
        { p: 'Želite prvo kopiju svojih podataka? Postavke &rsaquo; Privatnost &rsaquo; Vaši podaci &rsaquo; Pošalji mi podatke e-mailom.' },
    ], 'Ako niste vi poslali ovaj zahtjev, prijavite se, povucite ga i promijenite lozinku.');
}

/**
 * The last mail this address receives: sent AFTER the erase committed, to the
 * address captured before it.
 */
export function giveMeMailTemplateDeletionCompleted(lang: MailLang): string {
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: 'Your Na Terenu account has been deleted, as you asked.' },
            { p: 'Your profile, devices, sign-ins, settings, alerts, your roles in clubs and your links to children are gone. A club\'s own records stay with the club, without your account. '
                + 'A record that a deletion was requested and carried out is kept, without anything that identifies you.' },
        ], 'You will not receive any more messages from Na Terenu at this address.');
    }
    return mailChrome(lang, [
        { p: 'Vaš račun u aplikaciji Na Terenu je obrisan, kako ste tražili.' },
        { p: 'Obrisani su vaš profil, uređaji, prijave, postavke, obavijesti, vaše uloge u klubovima i veze s djecom. Evidencije kluba ostaju klubu, bez vašeg računa. '
            + 'Čuvamo samo zapis da je brisanje zatraženo i provedeno, bez ičega po čemu bi vas se moglo prepoznati.' },
    ], 'Na ovu adresu više nećete primati poruke aplikacije Na Terenu.');
}

/** The mail that carries the data export as an attachment. */
export function giveMeMailTemplateDataExportReady(fileName: string, lang: MailLang): string {
    const file = '<span class="textBold">' + safe(fileName) + '</span>';
    if (lang === 'en') {
        return mailChrome(lang, [
            { p: 'Here is a copy of everything Na Terenu holds about your account, as you asked.' },
            { p: `It is attached as ${file}: a JSON file you can open with any text editor, or import into another program. `
                + 'The note at the top of the file says what is in it and what is left out, and why.' },
            { p: 'Keep it somewhere safe: it contains your personal data.' },
        ], 'If you did not ask for this copy, change your password: somebody may be signed in to your account.');
    }
    return mailChrome(lang, [
        { p: 'Evo kopije svega što Na Terenu čuva o vašem računu, kako ste tražili.' },
        { p: `U privitku je ${file}: JSON datoteka koju možete otvoriti bilo kojim uređivačem teksta ili uvesti u drugi program. `
            + 'Napomena na vrhu datoteke kaže što je u njoj, što nije i zašto.' },
        { p: 'Čuvajte je na sigurnom: sadrži vaše osobne podatke.' },
    ], 'Ako niste tražili ovu kopiju, promijenite lozinku: netko je možda prijavljen na vaš račun.');
}
