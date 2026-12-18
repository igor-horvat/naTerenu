// The "how do I…" index behind Settings › How to use the app, and the ❓ in the
// Početna and ☰ headers. Ported from weAndMe (busLine's help).
//
// STRUCTURE lives here, COPY lives in src/assets/i18n/help/<LANG>.json -- the
// 'help' i18next namespace, kept out of the main locale files because nothing but
// HelpScreen and HelpLink reads it. bin/CheckI18nKeys.sh --help checks its parity.
// hr and en (PLAN §9 question 23).
//
// >>> PROVISORY (2026-11-11). <<<
// Even provisory, an article is a STATEMENT OF FACT about what the app does: a how-to
// that describes a button that is not there is worse than none. When a flow changes,
// its article changes in the same change. Facts the copy leans on (task 05):
//
//   - "Moja djeca": each adult is tied to each child separately (no family). A guardian
//     (mama, tata, skrbnik) invites another adult by e-mail as a guardian or a helper
//     (pratnja); a helper sees the schedule, attendance and announcements only and cannot
//     invite. A child gets an own account from 16.
//   - "Klub" mode is there only for a club role (president, treasurer, secretary, coach,
//     team manager). "Klub: <club>" switches; the ACTIVE CLUB is kept on the server
//     (UserSettings.ActiveClubID), so another device opens the same one.
//   - Offline mode keeps the session alive but sends nothing else; changes are
//     refused, not queued (useOfflineModeStore).
//   - Deleting the account files a request; nothing is erased at the tap, and it
//     can be withdrawn from the same row (UserDeletionRequestCreate). The club's records
//     stay, without the person.
//
// >>> TRANSLATIONS. <<< Both languages carry the same keys; when the HR string changes,
// EN changes in the same change -- nothing flags a stale one.

/** Article ids. Also the key under `articles` in the help locale files. */
export type HelpArticleID =
    // getting started
    | 'children'
    | 'klubMode'
    // account
    | 'offline'
    | 'deleteAccount';

export type HelpGroup = 'start' | 'account';

export const HELP_GROUPS: HelpGroup[] = ['start', 'account'];

/**
 * Where an article starts. Drawn as a chip on the index so the list doubles as a
 * map of the app. Labels are `help.from.<value>`.
 */
export type HelpEntryPoint = 'home' | 'menu' | 'settings';

export interface HelpArticle {
    id: HelpArticleID;
    /** Index-row glyph. Emoji on purpose — no new assets. */
    icon: string;
    group: HelpGroup;
    from: HelpEntryPoint;
    /** Drawn as "See also" at the foot of the article. */
    seeAlso?: HelpArticleID[];
}

/** Index order: the order someone meets the app in. */
export const HELP_ARTICLES: HelpArticle[] = [
    // ── getting started ──────────────────────────────────────────────────────
    { id: 'children',      group: 'start',   icon: '🧒', from: 'menu',      seeAlso: ['klubMode'] },
    { id: 'klubMode',      group: 'start',   icon: '🏟️', from: 'menu',      seeAlso: ['children'] },

    // ── account ──────────────────────────────────────────────────────────────
    { id: 'offline',       group: 'account', icon: '✈️', from: 'settings' },
    { id: 'deleteAccount', group: 'account', icon: '🗑', from: 'settings',  seeAlso: ['offline'] },
];

export const findHelpArticle = (id: string | undefined | null): HelpArticle | undefined =>
    id ? HELP_ARTICLES.find((a) => a.id === id) : undefined;

export const articlesInGroup = (g: HelpGroup): HelpArticle[] => HELP_ARTICLES.filter((a) => a.group === g);
