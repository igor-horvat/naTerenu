import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { HELP_ARTICLES, findHelpArticle, type HelpArticle } from '../../assets/helpContent';
import {
    HELP_WHAT_IS, SUPPORT_EMAIL, feedbackMailUrl, feedbackState, helpMatches, helpRow, helpSearchLine, normaliseHelp, seeAlsoOf, stepLines,
} from '../helpView';

/**
 * Task 64 (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", §7.1 found 5, 6, Appendix A.34 items 314–316): Pomoć as
 * utils/helpView.ts works it out, held against THE OLD SCREEN (screens/HelpScreen before task 64, its search copied below): the
 * same articles found for the same words in both languages, "Pročitano" in words, the search's line, the numbered steps, the
 * question asked once per article and the mail as before; and the sources: the 50 pt search with a 44 pt ✕, rows, Ne · Da as
 * Choice buttons, the testIDs, the lead and the offline note in Što je ovo?.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'help', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^help:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);
const textOf = (set: Record<string, unknown>) => (a: HelpArticle): string => {
    const arr = (k: string) => { const v = lookup(set, `articles.${a.id}.${k}`); return Array.isArray(v) ? v as string[] : []; };
    return [lookup(set, `articles.${a.id}.title`), lookup(set, `articles.${a.id}.summary`), ...arr('steps'), ...arr('tips')].join(' ');
};

/** The old screen's search, word for word. */
function oldMatches(query: string, hay: (a: HelpArticle) => string): HelpArticle[] | null {
    const normalise = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const q = normalise(query.trim());
    if (!q) return null;
    const words = q.split(/\s+/);
    return HELP_ARTICLES.filter((a) => {
        const h = normalise(hay(a));
        return words.every((w) => h.includes(w));
    });
}

describe('Pomoć: the search and the rows (A 314–315)', () => {
    it('the same articles for the same words as the old search, in HR and EN (every word of every article, and some that find none)', () => {
        for (const set of [HR, EN]) {
            const hay = textOf(set);
            const words = new Set<string>(['', '  ', 'c', 'č', 'ČLAN', 'xyz', 'dijete racun', 'Postavke  Obriši', 'offline', 'mreže']);
            for (const a of HELP_ARTICLES) for (const w of hay(a).split(/\s+/).slice(0, 40)) words.add(w);
            for (const q of words) assert.deepEqual(helpMatches(q, HELP_ARTICLES, hay)?.map((a) => a.id) ?? null, oldMatches(q, hay)?.map((a) => a.id) ?? null, q);
        }
        assert.equal(normaliseHelp('Čađa ŽIVOT'), 'cađa zivot', 'đ has no accent to drop (as before)');
    });

    it('the search\'s line: "2 od 4", the sentence when nothing matches, none while not searching', () => {
        assert.equal(helpSearchLine(null, 4, '', tr), null);
        assert.equal(helpSearchLine([HELP_ARTICLES[0], HELP_ARTICLES[1]], 4, 'x', tr), '2 od 4');
        assert.equal(helpSearchLine([], 4, '  pas ', tr), 'Ništa ne odgovara upitu „pas”.');
    });

    it('FIXED: an article\'s row says "Pročitano" in words (a lone ✓), with its summary and where it starts', () => {
        const a = HELP_ARTICLES[0];
        const unread = helpRow(a, false, tr);
        assert.equal(unread.value, null);
        assert.equal(unread.from, 'Počnite na: Izbornik');
        assert.equal(unread.title, HR.articles[a.id].title);
        assert.equal(unread.line, HR.articles[a.id].summary);
        assert.equal(helpRow(a, true, tr).value, 'Pročitano');
        assert.match(helpRow(a, true, tr).said, /Pročitano$/);
    });
});

describe('Pomoć: an article (A 316)', () => {
    it('the steps as numbered text; Pogledajte i only the articles that exist, in their order', () => {
        assert.deepEqual(stepLines(['Prvo.', 'Drugo.']), ['1. Prvo.', '2. Drugo.']);
        assert.deepEqual(stepLines([]), []);
        const a = findHelpArticle('deleteAccount')!;
        assert.deepEqual(seeAlsoOf(a, findHelpArticle).map((x) => x.id), ['offline']);
        assert.deepEqual(seeAlsoOf({ ...a, seeAlso: ['offline', 'gone' as never, 'children'] }, findHelpArticle).map((x) => x.id), ['offline', 'children']);
    });

    it('Je li ovo pomoglo? asked until answered, then the thanks or the sorry with the mail, as before', () => {
        assert.equal(feedbackState(undefined), 'ask');
        assert.equal(feedbackState(true), 'thanks');
        assert.equal(feedbackState(false), 'sorry');
        const url = feedbackMailUrl('Naslov', 'offline', '0.0.1', tr);
        assert.ok(url.startsWith(`mailto:${SUPPORT_EMAIL}?subject=`));
        assert.equal(SUPPORT_EMAIL, 'info@naterenu.app');
        assert.match(decodeURIComponent(url), /Članak: Naslov \(offline\)\nVerzija aplikacije: 0\.0\.1/);
        assert.match(decodeURIComponent(feedbackMailUrl('N', 'offline', '', tr)), /Verzija aplikacije: \?/);
    });

    it('the lead and the offline note are Što je ovo?; the title is "Pomoć", as its Izbornik row (task 66: the unused headerAction went)', () => {
        assert.deepEqual([...HELP_WHAT_IS], ['help:indexLead', 'help:offlineNote']);
        assert.equal(HR.title, 'Pomoć');
        assert.equal(EN.title, 'Help');
    });
});

describe('Pomoć: the screen\'s source', () => {
    const src = code('screens/HelpScreen/index.tsx');
    const styles = code('screens/HelpScreen/styles.ts');

    it('the blocks only: rows, Choice buttons, a RoundButton ✕; no TouchableOpacity, cards, badges, upper-cased titles or literal sizes', () => {
        for (const gone of ['TouchableOpacity', 'ScrollView', 'toUpperCase', 'stepBadge', 'fromChip', 'feedbackButton', 'hitSlop']) assert.ok(!src.includes(gone), gone);
        assert.doesNotMatch(styles, /height: \d|minHeight: \d|width: \d|fontSize: \d/);
        assert.match(src, /<View style=\{\[styles\.search, \{ minHeight: sizes\.heights\.bottomButton \}\]\}>/);
        assert.match(src, /<RoundButton glyph="✕" label=\{t\('searchClear'\)\} onPress=\{\(\) => setQuery\(''\)\} testID="help-search-clear" \/>/);
        assert.match(src, /<Choice half label=\{t\('feedbackNo'\)\} onPress=\{\(\) => setAnswer\(article\.id, false\)\} testID="help-feedback-no" \/>\s*<Choice half label=\{t\('feedbackYes'\)\}/);
        assert.match(src, /<Row title=\{t\('feedbackEmail'\)\} external onPress=\{emailAboutArticle\} testID="help-feedback-email" \/>/);
    });

    it('the read marks and the answers stay the phone\'s store, marked on opening as before; the testIDs', () => {
        assert.match(src, /if \(article\) markRead\(article\.id\);/);
        for (const id of ['help-screen', 'help-search', 'help-search-line', 'help-what-is', 'help-article-title', 'help-steps', 'help-tips', 'help-feedback-thanks', 'help-feedback-sorry']) {
            assert.ok(src.includes(`"${id}"`), id);
        }
        for (const id of ['help-group-', 'help-article-', 'help-page-', 'help-see-also-']) assert.ok(src.includes(`\`${id}`), id);
        assert.match(code('App.tsx'), /onOpenArticle=\{\(id\) => pushScreen\(\{ screen: 'help', articleId: id \}\)\}\s*onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s*onOpenHelp=\{onOpenHelp\}/);
    });
});
