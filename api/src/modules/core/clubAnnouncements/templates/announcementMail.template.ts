import { MailLang, mailChrome, safe } from '../../user/templates/mailChrome';
import { viaOf } from '../announcementRules';

/**
 * A CLUB'S ANNOUNCEMENT BY MAIL (PLAN §4.10 step 2; task 19): one mail per recipient with an address who has not switched the
 * club's announcements' mail off -- AN IMPORTANT ONE ALWAYS -- in the receiver's language: the title, the whole text, who
 * signed it, the attachments' names (the files themselves are in the app: no attachment goes by mail) and the link to it in
 * the app's web build. Why they get it ("as a parent of Luka H.", "the club has you as a contact of …") and how to switch it
 * off. NEVER anyone else's name or contact: the receiver's own children only.
 */
export interface AnnouncementMailInput {
    clubName: string;
    title: string;
    body: string;
    important: boolean;
    authorName: string;
    authorRole: string;
    corrected: boolean;
    fileNames: string[];
    /** The account's or the contact's own reach: their kinds and the members through whom it reached them. */
    kinds: string[];
    via: unknown;
    hasAccount: boolean;
    link: string;
}

const one = (s: string): string => String(s ?? '').replace(/[\r\n]+/g, ' ').trim();
const ROLE: Record<string, Record<MailLang, string>> = {
    president: { hr: 'predsjednik kluba', en: 'the club\'s president' },
    secretary: { hr: 'tajnik kluba', en: 'the club\'s secretary' },
    coach: { hr: 'trener', en: 'coach' },
    team_manager: { hr: 'voditelj ekipe', en: 'team manager' },
};
/** "Luka H." -- a child's first name and initial, as every other mail names a member. */
const short = (name: string): string => {
    const parts = one(name).split(' ').filter(Boolean);
    if (parts.length < 2) return parts[0] ?? '';
    return `${parts.slice(0, -1).join(' ')} ${parts[parts.length - 1].charAt(0)}.`;
};

export const announcementMailSubject = (m: Pick<AnnouncementMailInput, 'clubName' | 'title' | 'important' | 'corrected'>, lang: MailLang): string => {
    const mark = m.important ? (lang === 'hr' ? 'VAŽNO: ' : 'IMPORTANT: ') : '';
    return `${one(m.clubName)}: ${mark}${one(m.title)}`.slice(0, 150);
};

/** Why this address gets it -- the receiver's OWN standing, never another person. */
export const whyText = (m: Pick<AnnouncementMailInput, 'kinds' | 'via' | 'clubName' | 'hasAccount'>, lang: MailLang): string => {
    const club = one(m.clubName);
    const kids = [...new Set(viaOf(m.via).filter((v) => v.Relation !== 'self').map((v) => short(v.Name)))].slice(0, 5);
    const k = new Set(m.kinds);
    if (k.has('contact')) {
        return lang === 'hr'
            ? `Ovu obavijest dobivate jer vas klub ${club} vodi kao kontakt${kids.length ? ` člana ${kids.join(', ')}` : ''}. S korisničkim računom u aplikaciji Na Terenu obavijesti stižu i na mobitel.`
            : `You get this announcement because ${club} has you as a contact${kids.length ? ` of ${kids.join(', ')}` : ''}. With an account in the Na Terenu app announcements reach your phone too.`;
    }
    const parts: string[] = [];
    if (k.has('parent') || k.has('helper')) parts.push(lang === 'hr' ? `roditelj ili pratnja (${kids.join(', ')})` : `a parent or helper (${kids.join(', ')})`);
    if (k.has('player')) parts.push(lang === 'hr' ? 'član' : 'a member');
    if (k.has('coach')) parts.push(lang === 'hr' ? 'trener' : 'a coach');
    if (k.has('board')) parts.push(lang === 'hr' ? 'član uprave' : 'on the board');
    return lang === 'hr'
        ? `Ovu obavijest dobivate jer ste u klubu ${club} ${parts.join(', ') || 'u publici obavijesti'}. E-poštu za obavijesti kluba možete isključiti u aplikaciji: Izbornik → Postavke → Obavijesti klubova (važne obavijesti stižu uvijek).`
        : `You get this announcement because at ${club} you are ${parts.join(', ') || 'in its audience'}. You can switch the club's announcement mails off in the app: Menu → Settings → Club announcements (important ones always arrive).`;
};

export function giveMeMailTemplateAnnouncement(m: AnnouncementMailInput, lang: MailLang): string {
    const blocks: Parameters<typeof mailChrome>[1] = [];
    if (m.important) blocks.push({ p: `<span class="textBold color_brand">${lang === 'hr' ? 'Važna obavijest' : 'Important announcement'}</span>` });
    const fixed = m.corrected ? ` <span class="color_gray">(${lang === 'hr' ? 'ispravljeno' : 'corrected'})</span>` : '';
    blocks.push({ p: `<span class="textBold">${safe(one(m.title))}</span>${fixed}` });
    // the text as written: escaped, its line breaks kept
    blocks.push({ p: safe(String(m.body ?? '')).replace(/\r?\n/g, '<br>') });
    const role = ROLE[m.authorRole]?.[lang] ?? '';
    blocks.push({ p: `<span class="color_gray">${safe(one(m.authorName))}${role ? `, ${safe(role)}` : ''} · ${safe(one(m.clubName))}</span>` });
    if (m.fileNames.length > 0) {
        blocks.push({
            p: `${lang === 'hr' ? 'Privitci (otvorite ih u aplikaciji)' : 'Attachments (open them in the app)'}:<br>${m.fileNames.map((n) => `• ${safe(one(n))}`).join('<br>')}`,
        });
    }
    if (m.hasAccount) blocks.push({ button: { href: m.link, label: lang === 'hr' ? 'Otvorite obavijest' : 'Open the announcement' } });
    return mailChrome(lang, blocks, safe(whyText(m, lang)), lang === 'hr' ? `Obavijest kluba ${safe(one(m.clubName))}` : `An announcement from ${safe(one(m.clubName))}`);
}
