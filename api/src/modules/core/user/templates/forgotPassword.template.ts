import { MailLang, mailChrome } from './mailChrome';

/**
 * The password-reset mail (forgot password, and the console's "send a reset").
 *
 * `link` is fixLinks.newPasswordLink + the token: the button opens the web app's
 * /newpassword/<uuid>, which asks for the new password. The token is shown too, for the
 * phone app, which asks for it. In the account's language (mailChrome.ts). The mail
 * log strips both (common/mails/mailLog.ts, MailLogAdd).
 */
export function giveMeMailTemplateForgotPassword(link: string, lang: MailLang): string {
    const token = link.split('/').pop() ?? link;
    const t = {
        hr: {
            body: 'Netko je zatražio novu lozinku za vaš račun u aplikaciji Na Terenu. Novu lozinku postavite ovdje:',
            button: 'POSTAVI NOVU LOZINKU',
            fallback: 'Ako gumb ne radi, otvorite ovu poveznicu u pregledniku:',
            code: 'Ili u aplikaciji upišite ovaj kod kad ga zatraži:',
            valid: 'Poveznica i kod vrijede 2 sata.',
            footer: 'Ako niste tražili novu lozinku, zanemarite ovu poruku: lozinka se nije promijenila.',
        },
        en: {
            body: 'Somebody asked to reset the password of your Na Terenu account. Set a new one here:',
            button: 'SET A NEW PASSWORD',
            fallback: 'If the button does not work, open this link in your browser:',
            code: 'Or enter this code in the app when it asks for it:',
            valid: 'The link and the code are valid for 2 hours.',
            footer: 'If you did not ask to reset your password, ignore this message: your password has not changed.',
        },
    }[lang];
    return mailChrome(lang, [
        { p: t.body },
        { button: { href: link, label: t.button } },
        { p: t.fallback },
        { code: link },
        { p: t.code },
        { code: token },
        { p: t.valid },
    ], t.footer);
}
