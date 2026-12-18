import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import i18next from 'i18next';

import EN from '../../../assets/i18n/app/EN.json';
import HR from '../../../assets/i18n/app/HR.json';
import HELP_EN from '../../../assets/i18n/help/EN.json';
import HELP_HR from '../../../assets/i18n/help/HR.json';
import { findHelpArticle } from '../../assets/helpContent';
import {
    WHAT_IS_NAMES, whatIsArticleTitle, whatIsLine, whatIsName, whatIsParagraphs, whatIsParams, whatIsRowView, whatIsTexts, type WhatIsText,
} from '../whatIsView';

// As the app's i18n (i18n/i18n.ts): the default namespace `app`, `help` by name; no escaping, v4 JSON; no fallback, so a
// missing key shows.
const i18n = i18next.createInstance();
void i18n.init({
    resources: { en: { app: EN, help: HELP_EN }, hr: { app: HR, help: HELP_HR } },
    ns: ['app', 'help'], defaultNS: 'app',
    lng: 'en', fallbackLng: false, interpolation: { escapeValue: false }, compatibilityJSON: 'v4', initAsync: false,
});
const tOf = (lang: 'en' | 'hr') => {
    const t = i18n.getFixedT(lang);
    return (key: string, vars?: Record<string, unknown>) => String(t(key, vars));
};
const tEn = tOf('en');
const tHr = tOf('hr');
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('Što je ovo? (utils/whatIsView.ts, task 46 = weAndMe\'s 51, R7)', () => {
    it('takes a page\'s texts in the order they stood, each once; the same key with other numbers is another text', () => {
        const list = whatIsTexts([
            'settings.offlineHint',
            { key: 'whatIs.andMore', vars: { n: 6 } },
            'settings.offlineHint',
            null, false, undefined, '', { key: '  ' },
            { key: 'whatIs.andMore', vars: { n: 6 } },
            { key: 'whatIs.andMore', vars: { n: 10 } },
        ]);
        assert.deepEqual(list, [
            { key: 'settings.offlineHint' },
            { key: 'whatIs.andMore', vars: { n: 6 } },
            { key: 'whatIs.andMore', vars: { n: 10 } },
        ]);
        // The order of the variables does not make it another text.
        assert.equal(whatIsTexts([{ key: 'k', vars: { a: 1, b: 2 } }, { key: 'k', vars: { b: 2, a: 1 } }]).length, 1);
        assert.deepEqual(whatIsTexts([]), []);
    });

    it('its params are small and JSON (the stack\'s layers are keyed by them); nothing to explain, no row', () => {
        const p = whatIsParams('settings.sectionDisplay', ['settings.offlineHint', { key: 'whatIs.andMore', vars: { n: 6, bad: Number.NaN } }], 'offline');
        assert.ok(p);
        assert.deepEqual(JSON.parse(JSON.stringify(p)), p, 'what JSON keeps');
        assert.deepEqual(p.texts[1], { key: 'whatIs.andMore', vars: { n: 6 } }, 'NaN is not kept');
        assert.deepEqual(p.name, { key: 'settings.sectionDisplay' });
        assert.equal(p.article, 'offline');
        assert.ok(JSON.stringify(p).length < 200, JSON.stringify(p));
        assert.equal(whatIsParams('settings.title', []), null);
        assert.equal(whatIsParams('settings.title', [null, '']), null);
        assert.deepEqual(whatIsParams('settings.title', [], 'children'), { name: { key: 'settings.title' }, texts: [], article: 'children' });
        assert.deepEqual(whatIsParams('settings.title', [], ['children', 'klubMode', 'children']), {
            name: { key: 'settings.title' }, texts: [], article: 'children', also: ['klubMode'],
        });
        assert.ok(!('article' in whatIsParams('settings.title', ['settings.offlineHint'])!));
    });

    it('the page: each text in words, a paragraph each, in its order, with its numbers, under the page\'s name', () => {
        const texts: WhatIsText[] = [{ key: 'settings.offlineHint' }, { key: 'whatIs.andMore', vars: { n: 6 } }];
        assert.deepEqual(whatIsParagraphs(tEn, texts), [EN.settings.offlineHint, '6 more']);
        assert.deepEqual(whatIsParagraphs(tHr, texts), [HR.settings.offlineHint, 'još 6']);
        // A key with no text is never shown as a key, and the same words are not said twice.
        assert.deepEqual(whatIsParagraphs(tEn, [{ key: 'no.such.key' }, { key: 'settings.offlineHint' }, { key: 'settings.offlineHint', vars: { x: 1 } }]), [EN.settings.offlineHint]);
        assert.equal(whatIsName(tEn, { key: 'settings.sectionDisplay' }), 'Display');
        assert.equal(whatIsName(tHr, { key: 'settings.sectionDisplay' }), 'Prikaz');
    });

    it('the row\'s second line names what they explain, the rest counted, in English and Croatian', () => {
        const named = (...topics: string[]): WhatIsText[] => topics.map((topic, i) => ({ key: `k${i}`, topic }));
        assert.equal(whatIsLine(tEn, named('settings.theme')), 'Theme');
        assert.equal(whatIsLine(tEn, named('settings.theme', 'settings.appLanguage', 'settings.textSize')), 'Theme · App language · Size');
        assert.equal(whatIsLine(tHr, named('settings.theme', 'settings.appLanguage', 'settings.textSize', 'settings.sectionDisplay', 'settings.account')),
            `Tema · ${HR.settings.appLanguage} · Veličina · još 2`);
        assert.equal(whatIsLine(tEn, named('settings.theme', 'settings.theme')), 'Theme');
        assert.equal(whatIsLine(tEn, [{ key: 'settings.offlineHint' }]), null);
        assert.equal(WHAT_IS_NAMES, 3);
    });

    it('§2: with no text and one article the row opens the article itself; else the page', () => {
        const one = whatIsParams('settings.title', [], 'offline')!;
        assert.deepEqual(whatIsRowView(tHr, one), {
            line: `Kako: ${HELP_HR.articles.offline.title}`, target: { kind: 'article', article: 'offline' },
        });
        assert.equal(whatIsArticleTitle(tEn, 'offline'), `How to: ${HELP_EN.articles.offline.title}`);
        const two = whatIsParams('settings.title', [], ['offline', 'deleteAccount'])!;
        assert.deepEqual(whatIsRowView(tEn, two).target, { kind: 'page', params: two });
        const texts = whatIsParams('settings.title', [{ key: 'settings.offlineHint', topic: 'settings.offlineSection' }], 'offline')!;
        assert.deepEqual(whatIsRowView(tEn, texts), { line: EN.settings.offlineSection, target: { kind: 'page', params: texts } });
        // Every article a row can name exists, with its title in both languages.
        for (const id of ['children', 'klubMode', 'offline', 'deleteAccount'] as const) {
            assert.ok(findHelpArticle(id), id);
            assert.ok(HELP_HR.articles[id].title && HELP_EN.articles[id].title, id);
        }
    });

    it('its words in HR and EN, the count with no plural forms', () => {
        for (const [lang, file] of Object.entries({ EN, HR })) {
            const w = (file as unknown as { whatIs: Record<string, string> }).whatIs;
            assert.deepEqual(Object.keys(w).sort(), ['andMore', 'done', 'title'], lang);
            assert.match(w.andMore, /\{\{n\}\}/, `${lang} whatIs.andMore`);
        }
        assert.equal(EN.whatIs.title, 'What is this?');
        assert.equal(HR.whatIs.title, 'Što je ovo?');
        assert.deepEqual([HR.blocks.more, HR.blocks.on, HR.blocks.off, HR.blocks.next, HR.common.cancel, HR.common.save],
            ['Više', 'Uključeno', 'Isključeno', 'Dalje', 'Odustani', 'Spremi']);
        assert.deepEqual([EN.blocks.more, EN.blocks.on, EN.blocks.off, EN.blocks.next, EN.common.cancel, EN.common.save],
            ['More', 'On', 'Off', 'Next', 'Cancel', 'Save']);
    });

    it('the page is a pushed screen, public; the row and the article row go through AppContent, never the store', () => {
        const app = code('App.tsx');
        assert.match(app, /onOpenWhatIs: \(params: WhatIsParams\) => pushScreen\(\{ screen: 'whatIs', \.\.\.params \}\),/);
        assert.match(app, /case 'whatIs':\s+return <WhatIsScreen name=\{s\.name\} texts=\{s\.texts\} article=\{s\.article\} also=\{s\.also\} onClose=\{popScreen\} onOpenHelp=\{onOpenHelp\} \/>;/);
        const row = code('components/WhatIsRow/index.tsx');
        assert.match(row, /const params = whatIsParams\(name, texts, article\);/);
        assert.match(row, /view\.target\.kind === 'article' \? onOpenHelp\(view\.target\.article\) : onOpenWhatIs\(view\.target\.params\)/);
        const screen = code('screens/WhatIsScreen/index.tsx');
        assert.match(screen, /whatIsParagraphs\(t, texts\)/);
        assert.match(screen, /onPress=\{\(\) => onOpenHelp\(id\)\}/);
        const store = code('stores/useAppNavigationStore.ts');
        assert.match(store, /\| \{ screen: 'whatIs' \} & WhatIsParams/);
        assert.match(store, /const PUBLIC_SCREENS: ReadonlySet<NavScreen\['screen'\]> = new Set\(\['signup', 'whatIs'\]\);/);
        // Another page's texts are another entry: pushScreen drops only an identical push.
        assert.match(store, /const sameScreen = \(a: NavScreen, b: NavScreen\): boolean => JSON\.stringify\(a\) === JSON\.stringify\(b\);/);
        // No web address of its own: it keeps the page's (§7.3).
        assert.doesNotMatch(code('navigation/webRoutes.ts'), /'whatIs'|'size'/);
    });
});
