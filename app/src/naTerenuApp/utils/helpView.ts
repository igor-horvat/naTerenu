/**
 * Pomoć for one hand (task 64; docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", §7.1 found 5 and 6, Appendix A.34 items
 * 314–316), worked out here so screens/HelpScreen only draws it:
 *   * THE SEARCH as before (the title, the summary, every step and tip; without accents, every word), a 50 pt field with a 44 pt ✕
 *     (38.8 and 36.8 pt), "{{n}} od {{total}}" / "Ništa ne odgovara upitu „…”.";
 *   * the groups' articles as ROWS: the title, the summary as the second line, "Pročitano" in words (it was a lone ✓ with its word
 *     for VoiceOver only), "Počnite na: Izbornik" under them (a 10 pt chip);
 *   * an article: the summary, its steps as numbered text (12 pt badges), Dobro je znati, **Pogledajte i** as rows (42.8 pt),
 *     **Je li ovo pomoglo?** with **Ne · Da** as Choice buttons (40.8 pt), asked once per article as before, then the thanks or the
 *     sorry with **Pišite nam o ovom članku** a row (a mail with the article and the build filled in, as before);
 *   * the index's lead and "Ovi članci dio su aplikacije, pa rade i bez mreže." in Što je ovo?.
 * Nothing calls the API: the articles are bundled (assets/helpContent.ts, the `help` texts), so Pomoć works offline; the read marks
 * and the answers stay this phone's (stores/useHelpStore). Tested in utils/__tests__/helpView.test.ts.
 */
import type { HelpArticle, HelpArticleID } from '../assets/helpContent';

/** i18next's `t` for the `help` texts, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

/** Where a "No, this was not helpful" lands: the address the legal pages give (as before). */
export const SUPPORT_EMAIL = 'info@naterenu.app';

/** Lower case, accents gone (a typed "c" finds "č"), as before. */
export const normaliseHelp = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * The articles the search finds: every typed word somewhere in the article's words (`textOf`: its title, summary, steps and tips),
 * in the index's order; null while nothing is typed (not searching).
 */
export function helpMatches(query: string, articles: readonly HelpArticle[], textOf: (a: HelpArticle) => string): HelpArticle[] | null {
    const q = normaliseHelp(query.trim());
    if (!q) return null;
    const words = q.split(/\s+/);
    return articles.filter((a) => {
        const hay = normaliseHelp(textOf(a));
        return words.every((w) => hay.includes(w));
    });
}

/** The search's line: "2 od 4", or the sentence when nothing matches; none while not searching. */
export const helpSearchLine = (matches: readonly HelpArticle[] | null, total: number, query: string, t: Tr): string | null =>
    (matches === null ? null : matches.length === 0 ? t('help:searchNoResults', { q: query.trim() }) : t('help:searchCount', { n: matches.length, total }));

/** An article's row: its title, its summary, "Pročitano" in words when opened, and where it starts ("Počnite na: Izbornik"). */
export interface HelpRowView { title: string; line: string; value: string | null; from: string; said: string }
export function helpRow(a: HelpArticle, read: boolean, t: Tr): HelpRowView {
    const title = t(`help:articles.${a.id}.title`);
    const line = t(`help:articles.${a.id}.summary`);
    const value = read ? t('help:readMark') : null;
    const from = `${t('help:startAt')}: ${t(`help:from.${a.from}`)}`;
    return { title, line, value, from, said: [title, line, from, value].filter(Boolean).join(', ') };
}

/** The steps as numbered text ("1. …"), in their order. */
export const stepLines = (steps: readonly string[]): string[] => steps.map((s, i) => `${String(i + 1)}. ${s}`);

/** Pogledajte i: the articles it names that exist (written by hand, so one may be gone), in their order. */
export const seeAlsoOf = (a: HelpArticle, find: (id: HelpArticleID) => HelpArticle | undefined): HelpArticle[] =>
    (a.seeAlso ?? []).map(find).filter((x): x is HelpArticle => !!x);

/** Je li ovo pomoglo?: asked until answered (once per article), then the thanks, or the sorry with the mail row. */
export type FeedbackState = 'ask' | 'thanks' | 'sorry';
export const feedbackState = (answer: boolean | undefined): FeedbackState => (answer === undefined ? 'ask' : answer ? 'thanks' : 'sorry');

/** The mail "Pišite nam o ovom članku" opens: the article and the build filled in (there is no endpoint for ratings). */
export const feedbackMailUrl = (title: string, id: HelpArticleID, version: string, t: Tr): string =>
    `mailto:${SUPPORT_EMAIL}`
    + `?subject=${encodeURIComponent(t('help:feedbackEmailSubject', { title }))}`
    + `&body=${encodeURIComponent(t('help:feedbackEmailBody', { title, id, version: version || '?' }))}`;

/** Što je ovo? on Pomoć: the index's lead and its offline note. */
export const HELP_WHAT_IS: readonly string[] = ['help:indexLead', 'help:offlineNote'];
