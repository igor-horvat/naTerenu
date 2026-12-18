import { MailLang, mailChrome } from './mailChrome';

/**
 * The e-mail verification mail (sign-up, and "send it again"). The link opens
 * naTerenuWeb's /verifyemail/<uuid> (fixLinks.verifyEMailLink): the account is active once it
 * is opened. In the account's language (mailChrome.ts).
 */
export function giveMeMailTemplateVerifyMail(link: string, lang: MailLang): string {
    const t = {
        hr: {
            hello: 'Dobro došli u Na Terenu!',
            body: 'Potvrdite ovu e-mail adresu da biste dovršili otvaranje računa.',
            button: 'POTVRDI E-MAIL',
            fallback: 'Ako gumb ne radi, otvorite ovu poveznicu u pregledniku:',
            footer: 'Ako niste otvorili račun, slobodno zanemarite ovu poruku.',
        },
        en: {
            hello: 'Welcome to Na Terenu!',
            body: 'Confirm this e-mail address to finish setting up your account.',
            button: 'CONFIRM E-MAIL',
            fallback: 'If the button does not work, open this link in your browser:',
            footer: 'If you did not create an account, you can simply ignore this message.',
        },
    }[lang];
    return mailChrome(lang, [
        { p: t.body },
        { button: { href: link, label: t.button } },
        { p: t.fallback },
        { code: link },
    ], t.footer, t.hello);
}
