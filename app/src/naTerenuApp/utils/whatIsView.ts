/**
 * What is this? (task 46 = weAndMe's task 51, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md R7,
 * docs/LAYOUT-ONE-HAND.md §2 "What is this?" and §7.3): the last row of a page (components/WhatIsRow) holds the lead texts,
 * hints and footnotes that page had, and opens them on a page of their own (screens/WhatIsScreen), in words, a paragraph
 * each, under the page's name, then a **Kako: <article>** row for each help article the page linked to (its `HelpLink`s).
 * The page steps (tasks 48–65) move each page's texts there.
 *
 * Na Terenu has no ⓘ and no formulas (checked 2026-11-29): its explanations are lead texts, hints and footnotes, each an i18n
 * key, some with variables, and three `HelpLink`s to four help articles (assets/helpContent.ts). So an explanation here is
 * its key and its variables (`WhatIsText`), small and JSON-safe: they travel in the page's `NavScreen` entry (`{ screen:
 * 'whatIs', … }`), and the stack's layers are keyed by its JSON (utils/navLayers.ts). No callback travels: the page opens the
 * article through AppContent's `onOpenHelp`. There is no "How it is calculated".
 *
 * Na Terenu's rule (§2, iZgrada's task 72 the same): **with no text and one article the row opens the article itself**
 * (`whatIsRowView`): the page would hold nothing else. A page with two or more HelpLinks ends in a row each: the first is
 * `article`, the rest `also`.
 *
 * Pure: the list, the row's line and target and the page's paragraphs, tested in utils/__tests__/whatIsView.test.ts.
 */
import type { HelpArticleID } from '../assets/helpContent';

/** i18next's `t`, as far as this file uses it. */
type T = (key: string, vars?: Record<string, unknown>) => string;

/** A text's variables: plain words and numbers only, so the entry stays JSON (no Date, no object). */
export type WhatIsVars = Readonly<Record<string, string | number>>;

/** One explanation: a text's i18n key and its variables, and the short name of what it explains. */
export interface WhatIsText {
    key: string;
    vars?: WhatIsVars;
    /** The i18n key of a word or two naming what it explains ("settings.theme"), for the row's second line. */
    topic?: string;
}

/** What the page opens with: the name of the page it explains, its explanations in their order, its help article(s). */
export interface WhatIsParams {
    /** The page's name, its i18n key (and variables): "Postavke", "Moja djeca". */
    name: WhatIsText;
    texts: WhatIsText[];
    /** The page's (first) HelpLink, now a row: Kako: <its title>. */
    article?: HelpArticleID;
    /** The page's other HelpLinks, each a row after the first; only when there are more than one. */
    also?: HelpArticleID[];
}

/** A page's HelpLink, or its HelpLinks in the order they stood. */
export type WhatIsArticles = HelpArticleID | readonly HelpArticleID[] | null | undefined;

/** A text's identity: its key and its variables (the same key with other numbers is another paragraph). */
const idOf = (x: WhatIsText) => JSON.stringify([x.key, x.vars ? Object.entries(x.vars).sort(([a], [b]) => a.localeCompare(b)) : []]);

/** Only what JSON keeps: a string or a finite number, nothing else (an undefined or NaN variable is dropped). */
const plainVars = (vars: WhatIsVars | undefined): WhatIsVars | undefined => {
    if (!vars) return undefined;
    const kept = Object.entries(vars).filter(([, v]) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)));
    return kept.length ? Object.fromEntries(kept) : undefined;
};

/** A page's texts in the order they stood on it, each once; one without a key is no text. */
export function whatIsTexts(list: readonly (WhatIsText | string | null | undefined | false)[]): WhatIsText[] {
    const seen = new Set<string>();
    const out: WhatIsText[] = [];
    for (const item of list) {
        if (!item) continue;
        const raw = typeof item === 'string' ? { key: item } : item;
        if (!raw.key || !raw.key.trim()) continue;
        const vars = plainVars(raw.vars);
        const text: WhatIsText = { key: raw.key, ...(vars ? { vars } : {}), ...(raw.topic ? { topic: raw.topic } : {}) };
        const id = idOf(text);
        if (seen.has(id)) continue;
        seen.add(id);
        out.push(text);
    }
    return out;
}

/**
 * The page's params, or null when the page has nothing to explain (then it has no row). An article alone is something to
 * explain (whatIsRowView then opens the article itself).
 */
export function whatIsParams(
    name: WhatIsText | string,
    list: readonly (WhatIsText | string | null | undefined | false)[],
    article?: WhatIsArticles,
): WhatIsParams | null {
    const texts = whatIsTexts(list);
    const articles = [...new Set((typeof article === 'string' ? [article] : article ?? []).filter(Boolean))];
    if (!texts.length && !articles.length) return null;
    const n = typeof name === 'string' ? { key: name } : name;
    const vars = plainVars(n.vars);
    const [first, ...also] = articles;
    return { name: { key: n.key, ...(vars ? { vars } : {}) }, texts, ...(first ? { article: first } : {}), ...(also.length ? { also } : {}) };
}

/** The most names the row's second line shows; the rest are counted ("još 2"). */
export const WHAT_IS_NAMES = 3;

/**
 * The row's second line: what it explains, "Tema · Jezik · Veličina · još 2" (`whatIs.andMore`, no plural forms: the number
 * is always 1 or more and stands alone); null when none is named.
 */
export function whatIsLine(t: T, texts: readonly WhatIsText[]): string | null {
    const topics = [...new Set(texts.map((x) => x.topic).filter((x): x is string => !!x))];
    if (!topics.length) return null;
    const names = topics.slice(0, WHAT_IS_NAMES).map((k) => t(k));
    const rest = topics.length - WHAT_IS_NAMES;
    return rest > 0 ? [...names, t('whatIs.andMore', { n: rest })].join(' · ') : names.join(' · ');
}

/** The page's paragraphs: each explanation in words, in its order; one whose words are empty or missing is left out. */
export function whatIsParagraphs(t: T, texts: readonly WhatIsText[]): string[] {
    const out: string[] = [];
    for (const x of whatIsTexts(texts)) {
        const words = t(x.key, x.vars ? { ...x.vars } : undefined).trim();
        if (words && words !== x.key && !out.includes(words)) out.push(words);
    }
    return out;
}

/** The page's name in words. */
export const whatIsName = (t: T, name: WhatIsText): string => t(name.key, name.vars ? { ...name.vars } : undefined);

/** A help article's row: "Kako: <its title>" (help's `linkTo`, as HelpLink writes it). */
export const whatIsArticleTitle = (t: T, article: HelpArticleID): string =>
    t('linkTo', { ns: 'help', title: t(`articles.${article}.title`, { ns: 'help' }) });

/** What the row opens: its page, or (no text and one article: §2) the article itself. */
export type WhatIsTarget = { kind: 'page'; params: WhatIsParams } | { kind: 'article'; article: HelpArticleID };

/** The row's second line and what a tap opens. */
export interface WhatIsRowView {
    line: string | null;
    target: WhatIsTarget;
}

/**
 * The row as components/WhatIsRow draws it: with texts, its line names what they explain and it opens the page; with no
 * text and exactly one article, the line is that article's "Kako: <naslov>" and it opens the article (the page would hold
 * nothing else); with no text and two or more articles, the page (a row each).
 */
export function whatIsRowView(t: T, params: WhatIsParams): WhatIsRowView {
    if (!params.texts.length && params.article && !params.also?.length) {
        return { line: whatIsArticleTitle(t, params.article), target: { kind: 'article', article: params.article } };
    }
    return { line: whatIsLine(t, params.texts), target: { kind: 'page', params } };
}
