/**
 * What every Na Terenu mail shares: the language choice, the brand, the layout and the
 * sign-off.
 *
 * LANGUAGE (PLAN §5.1): mails go out in Croatian and English only. The account's LangID
 * decides (`mailLangOf`): 5 = Croatian; any other = English. Every template takes a `MailLang` and every subject
 * is in `MAIL_SUBJECTS`.
 *
 * BRAND: one, Na Terenu. Its colours live here and nowhere else (placeholders until the
 * logo exists).
 */
export type MailLang = 'hr' | 'en';
export type MailBrand = 'naterenu';

/** Users.LangID → mail language. 5 = Croatian; English for every other language. */
export const mailLangOf = (langID: unknown): MailLang => (langID === undefined || langID === null || Number(langID) === 5 ? 'hr' : 'en');

export const MAIL_SUBJECTS: Record<string, Record<MailLang, string>> = {
    verify:           { hr: 'Potvrdite e-mail za Na Terenu',         en: 'Confirm your Na Terenu e-mail' },
    passwordReset:    { hr: 'Nova lozinka za Na Terenu',             en: 'Reset your Na Terenu password' },
    dataExport:       { hr: 'Kopija vaših podataka iz aplikacije Na Terenu',     en: 'A copy of your Na Terenu data' },
    deletionReceived: { hr: 'Zahtjev za brisanje računa u aplikaciji Na Terenu', en: 'Your request to delete your Na Terenu account' },
    deletionDone:     { hr: 'Vaš račun u aplikaciji Na Terenu je obrisan',      en: 'Your Na Terenu account has been deleted' },
    clubRoleAdded:    { hr: 'Dobili ste ulogu u klubu',                en: 'You have a role in the club' },
    clubRoleInvite:   { hr: 'Pozivnica u klub',                        en: 'An invitation to the club' },
    clubRequestApproved: { hr: 'Zahtjev je odobren:',                  en: 'Your request is approved:' },
    clubRequestRefused:  { hr: 'Zahtjev nije odobren:',                en: 'Your request was not approved:' },
    memberInvite:     { hr: 'Povežite se s članom kluba',                en: 'Connect with a member of the club' },
    signupApproved:   { hr: 'Upis je odobren:',                           en: 'The sign-up is approved:' },
    signupRefused:    { hr: 'Upis nije odobren:',                         en: 'The sign-up was not approved:' },
    signupQuestion:   { hr: 'Pitanje u vezi s upisom:',                   en: 'A question about the sign-up:' },
    guardianAge18:    { hr: 'Za 30 dana prestaje pristup roditelja: član postaje punoljetan', en: 'In 30 days the parents\' access ends: the member comes of age' },
    guardianInvite:   { hr: 'Pozivnica: povežite se s djetetom u aplikaciji Na Terenu', en: 'An invitation: connect with a child on Na Terenu' },
    ownAccountInvite: { hr: 'Pozivnica: vaš vlastiti račun u aplikaciji Na Terenu',     en: 'An invitation: your own Na Terenu account' },
    medicalReminder:  { hr: 'Liječnička svjedodžba:',                    en: 'Medical certificate:' },
    medicalDigest:    { hr: 'Liječničke svjedodžbe ovaj tjedan:',        en: 'Medical certificates this week:' },
    backgroundReminder: { hr: 'Posebna uvjerenja:',                      en: 'Criminal-record certificates:' },
    subscription:     { hr: 'Na Terenu za klub:',                        en: 'Na Terenu for the club:' },
    planNotice:       { hr: 'Promjena od koje je dio konzole samo za čitanje:', en: 'A change: part of the console becomes read-only:' },
    coachWarnings:    { hr: 'Registar trenera:',                         en: 'Coach register:' },
};

export const safe = (value: string): string =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const BRANDS: Record<MailBrand, { mark: string; name: string; dark: string; light: string; tagline: Record<MailLang, string> }> = {
    naterenu: {
        mark: 'NT', name: 'Na Terenu', dark: '#14532D', light: '#15803D',
        tagline: { hr: 'klub na jednom mjestu.', en: 'your club in one place.' },
    },
};

const COMMON: Record<MailLang, { hello: string; automatic: string }> = {
    hr: { hello: 'Pozdrav!', automatic: 'Ovu poruku automatski je poslala aplikacija' },
    en: { hello: 'Hello!', automatic: 'This is an automatically generated message from' },
};

/** One block of the body: a paragraph (already escaped HTML), a button, a code box, or a whole fragment (escaped HTML). */
export type MailBlock =
    | { p: string }
    | { button: { href: string; label: string } }
    | { code: string }
    | { html: string };

/**
 * The whole mail. `blocks` and `footer` are HTML the caller escaped (use `safe` for
 * anything that came from outside); the chrome escapes nothing of its own.
 */
export function mailChrome(lang: MailLang, blocks: MailBlock[], footer: string, greeting?: string, brand: MailBrand = 'naterenu'): string {
    const c = COMMON[lang];
    const b0 = BRANDS[brand];
    const GREEN = b0.light;
    const RED = b0.dark;
    const name = b0.name;
    let out = '';
    out += `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${name}</title><style>@charset "utf-8";`;
    out += '* { box-sizing: border-box; padding: 0; margin: 0; }';
    out += `.color_default { color: #222222; } .color_gray { color: #666666; } .color_brand { color: ${GREEN}; }`;
    out += 'body { margin: 0 auto; } html { position: relative; min-height: 100%; }';
    out += '.divider { height: 20px; border-bottom: 1px solid rgba(0, 0, 0, 0.2); }';
    out += '.mainText { font-family: Arial, sans-serif; font-size: 16px; font-weight: 400; line-height: 22px; }';
    out += '.smallText { font-family: Arial, sans-serif; font-size: 12px; font-weight: 400; line-height: 18px; }';
    out += '.textBold { font-weight: 600; }';
    out += `.btnConfirm { display: inline-block; font-family: Arial, sans-serif; font-size: 18px; font-weight: 600; padding: 12px 24px; border-radius: 6px; border: 2px solid ${GREEN}; background-color: ${GREEN}; color: #FFFFFF; text-decoration: none; }`;
    out += `.app { font-family: Arial, sans-serif; text-align: center; line-height: 50px; width: 50px; height: 50px; border-radius: 10px; background: ${RED}; color: #FFFFFF; font-size: 26px; font-weight: 600; }`;
    out += `.appText { font-family: Arial, sans-serif; color: ${GREEN}; font-size: 37px; padding: 2px 0 0 0; font-weight: 600; }`;
    out += '.codeBox { font-family: monospace; font-size: 14px; color: #222222; background: #f4f4f4; border: 1px solid #dddddd; border-radius: 6px; padding: 12px 16px; word-break: break-all; }';
    out += '</style></head><body>';
    out += '<table width="700" border="0" cellspacing="0" cellpadding="0" style="margin:0 auto"><tbody><tr><td><div style="height:40px"></div>';
    out += '<table width="700" border="0" cellpadding="0" cellspacing="0"><tbody><tr>';
    out += `<td width="50" height="50" align="center" valign="middle" class="app">${b0.mark}</td>`;
    out += '<td width="10" height="50">&nbsp;</td>';
    out += `<td width="640" height="50" align="left" valign="middle" class="appText">${b0.name}</td>`;
    out += '</tr></tbody></table><div class="divider"></div><div style="height:30px"></div>';
    out += `<p class="mainText color_default">${greeting ?? c.hello}</p>`;
    for (const b of blocks) {
        if ('p' in b) {
            out += `<div style="height:15px"></div><p class="mainText color_default">${b.p}</p>`;
        } else if ('html' in b) {
            out += `<div style="height:15px"></div>${b.html}`;
        } else if ('button' in b) {
            out += `<div style="height:25px"></div><a class="btnConfirm" href="${safe(b.button.href)}">${b.button.label}</a><div style="height:10px"></div>`;
        } else {
            out += `<div style="height:10px"></div><div class="codeBox">${safe(b.code)}</div>`;
        }
    }
    out += `<div style="height:30px"></div><div style="height:20px; width:100px; border-top: 2px solid ${GREEN}"></div>`;
    out += `<p class="smallText color_gray">${c.automatic} ${name}.<br>${footer}</p>`;
    out += '<div style="height:10px"></div>';
    out += `<p class="smallText color_gray"><span class="textBold color_brand">${name}</span>: ${b0.tagline[lang]}<br>`;
    out += '<span class="textBold">Staronaut</span></p>';
    out += '</td></tr></tbody></table></body></html>';
    return out;
}
