import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';

/**
 * A QUEUED REMINDER BY MAIL (the queue's 'email' channel; task 16: an RSVP reminder to an adult without the app -- PLAN
 * §4.7 "push; e-mail if no app"): the reminder's own sentence (its writer made it, in the receiver's language) and the
 * button to where it is answered. No token in it.
 */
export function giveMeMailTemplateReminder(m: { message: string; link: string; button: string; footer: string; greeting: string }, lang: MailLang): string {
    return mailChrome(lang, [
        { p: `<span class="textBold">${safe(m.message.replace(/[\r\n]+/g, ' ').trim())}</span>` },
        { button: { href: m.link, label: safe(m.button) } },
    ], m.footer, m.greeting);
}
