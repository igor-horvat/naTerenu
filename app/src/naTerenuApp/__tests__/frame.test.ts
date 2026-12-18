/**
 * Task 47 (docs/LAYOUT-ONE-HAND.md §1, §2 "The frame", §7.1 found 5 and 6; ~/_mycode/_docs/ONE-HAND-DESIGN.md R4, R10; weAndMe's
 * task 52 `__tests__/frame.test.ts`): the frame every page is drawn in, read from its sources (they load React Native, so they
 * cannot run under Node).
 * - F1: the headers, the tab bar, the update-ready bar, the club bar and the get-the-app bar take their
 *   heights from hooks/useSizes.ts (`useSizes()`, and `useHeaderSizes()` for the headers' narrow-phone rule) and have no literal
 *   height under 44 pt but a drawing (the ‹, the +, the app's icon).
 * - F2: at Manja, Srednja and Veća, and at 320, 375 and 393 pt, every target of the frame is 44 pt or more and 10 pt from the
 *   next, and no text of it goes under 11 pt (the titles, the tab labels and a word on the right shrink, to 11 at the least);
 *   the tab bar's labels are one line, its glyphs do not grow with the phone's text size.
 * - F3: the frame's words read at 4.5 : 1 in light and dark: the tab bar's labels on the white, the "Klub" and the red bar,
 *   OFFLINE, the headers' glyphs, the update-ready bar, the club bar, the get-the-app bar.
 * - F4: what each part is now: the tab root's title a heading on the left, no pill; the 🔔's count in words; the tab bar's
 *   bottom padding the inset; the club bar a target only with several clubs; the testIDs.
 * - ListRow, task 47's row for the screens not rebuilt yet, went with its last two (Obavijesti and Profil, task 64): no file
 *   imports it and its folder is gone (F1 checks that, where it held its heights). HelpLink, task 47's "Kako: …" row, went with
 *   its last page (Postavke, task 65: its two links are in Što je ovo?, components/WhatIsRow), the same way.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { palettes, type AppColors } from '../stylesheets/shared';
import {
    FONT_SCALES, FONTS, GAP, headerSizesAt, MIN_TARGET, MIN_TEXT, SIZE_STEPS, sizesAt, TAB_BAR_PADDING,
} from '../stylesheets/sizes';

const root = join(__dirname, '..');
/** The code without its comments: a comment may name a size. */
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** A number exported from a source (`export const TAB_FONT_CAP = 1.2;`). */
const constant = (rel: string, name: string): number => {
    const m = code(rel).match(new RegExp(`export const ${name} = ([\\d.]+);`));
    assert.ok(m, `${rel}: ${name}`);
    return Number(m[1]);
};
const locale = (l: string, set: 'app' | 'help'): Record<string, unknown> =>
    JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', set, `${l}.json`), 'utf8'));
const lookup = (tree: Record<string, unknown>, key: string): unknown =>
    key.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), tree);

/** WCAG's contrast ratio, for `#rgb` / `#rrggbb` (as utils/__tests__/tone.test.ts). */
function luminance(hex: string): number {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
};
/** A colour with black laid over it at `alpha` (the open place on a coloured bar: `rgba(0,0,0,0.22)`). */
const darker = (hex: string, alpha: number) => `#${[0, 2, 4]
    .map((i) => Math.round(parseInt(hex.replace('#', '').padEnd(6, '0').slice(i, i + 2), 16) * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;

const FRAME = ['AppHeaderNav', 'ScreenHeader', 'AppFooterNav', 'UpdateReadyBar', 'KlubBar', 'GetAppBar'];
/** Each part's files (a folder of index.tsx and maybe styles.ts). */
const filesOf = (c: string) => ['index.tsx', 'styles.ts'].map((f) => `components/${c}/${f}`).filter((f) => {
    try { readFileSync(join(root, f)); return true; } catch { return false; }
});
const STEPS = SIZE_STEPS.map((s) => FONT_SCALES[s]);
/** How the library's scaleFonts scales a sheet's size (stylesheets/__tests__/sizes.test.ts checks it against its source). */
const sheet = (size: number, factor: number) => Math.round(size * factor * 2) / 2;

describe('F1: the frame\'s heights come from hooks/useSizes.ts (task 47)', () => {
    it('the headers take theirs from useHeaderSizes(); the rest from useSizes()', () => {
        for (const c of ['AppHeaderNav', 'ScreenHeader']) {
            const src = code(`components/${c}/index.tsx`);
            assert.match(src, /^import \{ useHeaderSizes \} from '\.\.\/\.\.\/hooks\/useSizes';$/m, c);
            assert.match(src, /const header = useHeaderSizes\(\);/, c);
            assert.match(src, /minHeight: header\.bar/, `${c}: the bar`);
        }
        assert.match(code('components/AppHeaderNav/index.tsx'), /size=\{header\.round\}/);
        const sh = code('components/ScreenHeader/index.tsx');
        assert.match(sh, /const d = header\.round;/);
        assert.match(sh, /const pillSize = \{ minHeight: d, borderRadius: d \/ 2 \};/);
        // Back is a pill as high as the round buttons; a glyph a RoundButton (task 66: + , Save and a word went, nothing drew them).
        assert.equal((sh.match(/pillSize\]/g) ?? []).length + (sh.match(/pillSize, /g) ?? []).length, 1, 'Back');
        assert.match(sh, /size=\{d\}/, 'a glyph');
        for (const c of ['AppFooterNav', 'UpdateReadyBar', 'KlubBar', 'GetAppBar']) {
            const src = code(`components/${c}/index.tsx`);
            assert.match(src, /^import \{ useSizes \} from '\.\.\/\.\.\/hooks\/useSizes';$/m, c);
            assert.match(src, /const sizes = useSizes\(\);/, c);
        }
        assert.match(code('components/AppFooterNav/index.tsx'), /\{ height: sizes\.heights\.tabItem \}/);
        const bar = code('components/UpdateReadyBar/index.tsx');
        assert.match(bar, /const target = \{ minHeight: sizes\.heights\.roundButton, borderRadius: sizes\.heights\.roundButton \/ 2 \};/);
        assert.equal((bar.match(/, target,/g) ?? []).length, 2, 'Kasnije and Ponovno pokreni');
        assert.match(bar, /minHeight: Math\.max\(MIN_BAR, sizes\.heights\.bottomButton\)/);
        assert.equal(constant('components/UpdateReadyBar/styles.ts', 'MIN_BAR'), 50);
        assert.equal((code('components/KlubBar/index.tsx').match(/\{ minHeight: sizes\.heights\.row \}/g) ?? []).length, 2, 'one club and several');
        assert.match(code('components/GetAppBar/index.tsx'), /\{ minHeight: sizes\.heights\.roundButton, borderRadius: sizes\.heights\.roundButton \/ 2 \}/);
    });

    it('ListRow went with its last screens (task 64), HelpLink with its last page (task 65): no folder, and no file names them', () => {
        assert.equal(existsSync(join(root, 'components', 'ListRow')), false);
        assert.equal(existsSync(join(root, 'components', 'HelpLink')), false);
        const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((n) => {
            const rel = `${dir}/${n}`;
            if (['node_modules', 'ios', 'android', 'dist', 'dist-update', '__tests__'].includes(n)) return [];
            return statSync(join(root, rel)).isDirectory() ? walk(rel) : /\.tsx?$/.test(n) ? [rel] : [];
        });
        for (const f of [...walk('screens'), ...walk('components'), ...walk('utils'), 'App.tsx']) {
            assert.doesNotMatch(code(f), /components\/ListRow|\bListRow\b|\bListCell\b|\bListIconButton\b|\bLIST_COL\b/, f);
            assert.doesNotMatch(code(f), /components\/HelpLink|<HelpLink\b/, f);
        }
    });

    it('no literal height under 44 pt in their code or their sheets, but a drawing', () => {
        const DRAWN: Record<string, string[]> = { ScreenHeader: ['chevron'], GetAppBar: ['icon'] };
        for (const c of FRAME) {
            for (const f of filesOf(c)) {
                const src = code(f);
                for (const m of src.matchAll(/(?<![A-Za-z])(height|minHeight|maxHeight): *(\d+(?:\.\d+)?)/g)) {
                    const value = Number(m[2]);
                    if (value >= MIN_TARGET) continue;
                    const style = src.slice(0, m.index).match(/(\w+): \{[^{}]*$/)?.[1] ?? '?';
                    assert.ok((DRAWN[c] ?? []).includes(style), `${f}: ${style} ${m[1]}: ${value}`);
                }
            }
        }
        // The heights they had: the 38 pt buttons, a 42 pt + and Save, ScreenHeader's BAR_HEIGHT 52, the header's minHeight 44,
        // the get-the-app bar's 24 pt ✕ (ListRow's minHeight 44 and its 36 pt icon button: the component went in task 64).
        assert.doesNotMatch(code('components/ScreenHeader/styles.ts'), /BAR_HEIGHT|minHeight|width: 38|height: 42/);
        assert.doesNotMatch(code('components/GetAppBar/index.tsx'), /width: 24, height: 24/);
    });
});

describe('F2: 44 pt targets 10 pt apart, no text under 11 pt, at every step (task 47)', () => {
    it('every header button is 44 pt or more at every step and width, and the bar holds it with its padding', () => {
        for (const f of STEPS) for (const w of [320, 375, 393]) {
            const h = headerSizesAt(f, w);
            assert.ok(h.round >= MIN_TARGET, `${f} ${w}`);
            assert.ok(h.bar >= h.round + 2 * 5, `${f} ${w}`);
        }
        // 52 at Veća on 375 pt and wider; 44 on a narrower phone, so a title keeps its room.
        assert.equal(headerSizesAt(FONT_SCALES[2], 393).round, 52);
        assert.equal(headerSizesAt(FONT_SCALES[2], 320).round, 44);
        assert.equal(headerSizesAt(FONT_SCALES[0], 393).round, 44);
    });

    it('the rest of the frame\'s targets: 44 pt or more at every step', () => {
        for (const f of STEPS) {
            const s = sizesAt(f);
            for (const k of ['roundButton', 'row', 'tabItem', 'bottomButton'] as const) assert.ok(s.heights[k] >= MIN_TARGET, `${k} at ${f}`);
        }
        // A Row and the club bar: 49 · 56 · 66; the tab places 46 · 52 · 61.
        assert.deepEqual(STEPS.map((f) => sizesAt(f).heights.row), [49, 56, 66]);
        assert.deepEqual(STEPS.map((f) => sizesAt(f).heights.tabItem), [46, 52, 61]);
    });

    it('10 pt apart at every step: the headers\' buttons, the ready bar\'s two (ListRow\'s cards went with it, task 64)', () => {
        assert.equal(GAP, 10);
        assert.match(code('components/AppHeaderNav/styles.ts'), /export const BUTTON_GAP = GAP;/);
        assert.match(code('components/ScreenHeader/styles.ts'), /export const GROUP_GAP = GAP;/);
        assert.match(code('components/UpdateReadyBar/index.tsx'), /const gap = Math\.max\(GAP, sizes\.gap\);/);
        for (const f of STEPS) assert.ok(Math.max(GAP, sizesAt(f).gap) >= 10);
    });

    it('a shrinking word never goes under 11 pt: the tab root\'s title and ScreenHeader\'s title (its words went in task 66)', () => {
        const tab = code('components/AppHeaderNav/styles.ts');
        assert.match(tab, /title: \{\s+flex: 1,\s+minWidth: 0,\s+fontSize: 20,/);
        const tabMin = constant('components/AppHeaderNav/styles.ts', 'TITLE_MIN_SCALE');
        for (const f of STEPS) assert.ok(sheet(20, f) * tabMin >= MIN_TEXT, `tab title at ${f}`);
        assert.equal(constant('components/AppHeaderNav/styles.ts', 'HEADER_FONT_CAP'), 1.3);
        const sh = code('components/ScreenHeader/index.tsx');
        assert.match(code('components/ScreenHeader/styles.ts'), /title: \{ color: c\.headerText, fontSize: 17, fontWeight: '700' \}/);
        assert.match(sh, /minimumFontScale=\{0\.8\}\s+maxFontSizeMultiplier=\{MAX_FONT_SCALE\}/);
        for (const f of STEPS) assert.ok(sheet(17, f) * 0.8 >= MIN_TEXT, `title at ${f}`);
        // Task 66: the right-hand word pill (and with it WORD_MIN_SCALE) went: nothing drew one after tasks 48–65 moved them.
        assert.doesNotMatch(code('components/ScreenHeader/styles.ts'), /wordText|wordPill|WORD_MIN_SCALE|plusBar|saveText/);
        assert.doesNotMatch(sh, /kind: '(add|save|settings|text)'/);
    });

    it('the frame\'s fixed texts are 11 pt or more at Manja (the badge 12.5, the bars\' 13–16)', () => {
        const sizesIn = (rel: string) => [...code(rel).matchAll(/fontSize: (\d+(?:\.\d+)?)\b/g)].map((m) => Number(m[1]));
        for (const c of FRAME) for (const f of filesOf(c)) {
            for (const size of sizesIn(f)) assert.ok(sheet(size, FONT_SCALES[0]) >= MIN_TEXT, `${f}: ${size} pt is ${sheet(size, FONT_SCALES[0])} at Manja`);
        }
        assert.match(code('components/RoundButton/styles.ts'), /badgeText: \{ color: c\.onPrimary, fontSize: 12\.5,/);
        assert.equal(sheet(12.5, FONT_SCALES[0]), 11);
        // The blocks' sizes the frame uses (FONTS.body, .second): 14 and 13 at Manja.
        assert.ok(sheet(FONTS.second, FONT_SCALES[0]) >= MIN_TEXT);
    });

    it('the tab bar: 52 pt places, 24 pt glyphs, 12 pt labels, never under 11, one line, ×1.2 at most', () => {
        const at = (f: number) => sizesAt(f);
        assert.equal(at(1).heights.tabItem, 52);
        assert.equal(at(1).fonts.tabLabel, 12);
        assert.equal(FONTS.tabIcon, 24);
        for (const f of STEPS) assert.ok(at(f).fonts.tabLabel >= MIN_TEXT);
        const footer = code('components/AppFooterNav/index.tsx');
        assert.match(footer, /const labelFont = \{ fontSize: sizes\.fonts\.tabLabel, lineHeight: Math\.round\(sizes\.fonts\.tabLabel \* 1\.25\) \};/);
        assert.match(footer, /const labelMinScale = Math\.min\(1, MIN_TEXT \/ sizes\.fonts\.tabLabel\);/);
        const from = footer.indexOf('numberOfLines={1}\n                                    adjustsFontSizeToFit');
        const labelTag = footer.slice(from, footer.indexOf('{label}', from));
        assert.ok(from > 0 && labelTag.length > 0, 'the label');
        for (const p of [/adjustsFontSizeToFit/, /minimumFontScale=\{labelMinScale\}/, /maxFontSizeMultiplier=\{TAB_FONT_CAP\}/, /\blabelFont,/]) {
            assert.match(labelTag, p);
        }
        assert.doesNotMatch(footer, /numberOfLines=\{2\}/, 'never two lines');
        assert.doesNotMatch(code('components/AppFooterNav/styles.ts'), /fontSize: (?!FONTS\.tabIcon)/, 'the labels\' size is not the sheet\'s');
        assert.match(footer, /style=\{\[styles\.tabIcon[^\]]*\]\}\s+maxFontSizeMultiplier=\{1\}/, 'the glyphs do not grow with the phone\'s text');
        const cap = constant('components/AppFooterNav/styles.ts', 'TAB_FONT_CAP');
        assert.equal(cap, 1.2);
        const iconLine = Number(code('components/AppFooterNav/styles.ts').match(/tabIcon: \{\s+fontSize: FONTS\.tabIcon,\s+lineHeight: (\d+),/)?.[1]);
        assert.ok(iconLine > 0);
        for (const f of STEPS) {
            const s = at(f);
            const used = sheet(iconLine, f) + Math.round(s.fonts.tabLabel * 1.25) * cap;
            assert.ok(used <= s.heights.tabItem, `${f}: ${used} in ${s.heights.tabItem}`);
        }
        // A place sized by its label (weAndMe's), never under a 44 pt target.
        assert.match(code('components/AppFooterNav/styles.ts'), /tab: \{\s+flexGrow: 1,\s+flexShrink: 1,\s+flexBasis: 'auto',\s+minWidth: MIN_TARGET,/);
        assert.equal(TAB_BAR_PADDING, 5);
        assert.match(footer, /paddingTop: TAB_BAR_PADDING/);
    });
});

describe('F3: the frame\'s words read at 4.5 : 1 (task 47, R10)', () => {
    const MODES = ['light', 'dark'] as const;
    const pairs: [string, keyof AppColors, keyof AppColors][] = [
        ['a label on the tab bar', 'headerTextMuted', 'headerBackground'],
        ['the open place\'s label', 'headerText', 'headerActive'],
        ['a header button\'s glyph, a pill\'s words', 'headerText', 'headerSurface'],
        ['a label and OFFLINE on the red bar', 'onPrimary', 'dangerFill'],
        ['a label on "Klub" mode\'s bar; + and Save; Ponovno pokreni; Preuzmi', 'onPrimary', 'primary'],
        ['the update-ready line', 'textBody', 'primarySurface'],
        ['Kasnije; the club bar\'s roles', 'textSecondary', 'primarySurface'],
        ['the club bar\'s club', 'textHeading', 'primarySurface'],
        ['the get-the-app bar\'s title', 'textHeading', 'surface'],
        ['the get-the-app bar\'s line, a row\'s second line', 'textSecondary', 'surface'],
    ];

    it('each pair, light and dark', () => {
        for (const mode of MODES) for (const [what, text, on] of pairs) {
            const r = contrast(palettes[mode][text], palettes[mode][on]);
            assert.ok(r >= 4.5, `${mode} ${what}: ${text} on ${on} ${r.toFixed(2)}`);
        }
    });

    it('the open place on a coloured bar (a darker shade of it) and the club bar\'s Promijeni (the blue words)', () => {
        for (const mode of MODES) {
            const p = palettes[mode];
            for (const fill of [p.primary, p.dangerFill]) assert.ok(contrast(p.onPrimary, darker(fill, 0.22)) >= 4.5, `${mode} ${fill}`);
            const link = mode === 'light' ? p.primary : p.primaryBright;
            assert.ok(contrast(link, p.primarySurface) >= 4.5, `${mode} Promijeni`);
        }
        assert.match(code('components/AppFooterNav/styles.ts'), /activeTabOnStatus: \{\s+backgroundColor: 'rgba\(0,0,0,0\.22\)',/);
        assert.match(code('components/KlubBar/index.tsx'), /change: \{ fontSize: FONTS\.second, fontWeight: '700', color: linkColor\(c, mode\) \}/);
    });

    it('the sheets draw those words in those colours; no faint white and no watermark', () => {
        const footer = code('components/AppFooterNav/styles.ts');
        assert.match(footer, /tabLabel: \{\s+color: c\.headerTextMuted,/);
        assert.match(footer, /activeTabLabel: \{\s+color: c\.headerText,/);
        assert.match(footer, /barKlub: \{\s+backgroundColor: c\.primary,/);
        assert.match(footer, /barOffline: \{\s+backgroundColor: c\.dangerFill,/);
        assert.match(footer, /onStatus: \{\s+color: c\.onPrimary,/);
        assert.match(footer, /offlineWord: \{\s+color: c\.onPrimary,/);
        assert.doesNotMatch(footer, /rgba\(255, ?255, ?255|position: 'absolute'/, 'the 0.85 white labels and the 0.22 watermark went');
        const index = code('components/AppFooterNav/index.tsx');
        assert.match(index, /const onStatus = isOffline \|\| isKlub;/);
        assert.match(index, /onStatus && styles\.onStatus,/);
        assert.match(index, /isOffline \? styles\.barOffline : isKlub \? styles\.barKlub : null,/);
        assert.match(index, /<Text style=\{\[styles\.offlineWord, labelFont\]\}/);
        assert.match(index, /\{t\('app:nav\.offlineBanner'\)\}/);
        const bar = code('components/UpdateReadyBar/styles.ts');
        assert.match(bar, /text: \{[^}]*color: c\.textBody \}/);
        assert.match(bar, /laterText: \{[^}]*color: c\.textSecondary \}/);
        assert.match(bar, /restart: \{[^}]*backgroundColor: c\.primary \}/);
        assert.match(bar, /restartText: \{[^}]*color: c\.onPrimary \}/);
        // The light grey labels' value (task 47, as weAndMe's task 52): stylesheets/__tests__/shared.test.ts' CHANGED has it.
        assert.equal(palettes.light.headerTextMuted, '#646b7a');
    });
});

describe('F4: what each part of the frame is now (task 47)', () => {
    it('a tab root\'s header: the title a heading on the left, the round buttons on the right, no pill, no default set', () => {
        const header = code('components/AppHeaderNav/index.tsx');
        assert.match(header, /interface AppHeaderNavProps \{\s+title: string;\s+actions: HeaderNavAction\[\];\s+onActionPress: \(key: string\) => void;\s+\}/);
        assert.doesNotMatch(header, /screenTitle|globalActions|activeActionKey|showLabel|mode\?:/);
        // The title first (the left), then the buttons.
        assert.ok(header.indexOf('accessibilityRole="header"') < header.indexOf('<RoundButton'));
        // Every caller passes its title; nobody passes the old pill.
        for (const s of ['HomeScreen', 'ScheduleScreen', 'MessagesScreen', 'YouScreen', 'KlubTodayScreen', 'GroupsTabScreen']) {
            const src = code(`screens/${s}/index.tsx`);
            assert.match(src, /<AppHeaderNav\s+title=\{/, s);
            assert.doesNotMatch(src, /screenTitle|showLabel|mode="custom"/, s);
        }
        assert.match(code('screens/HomeScreen/index.tsx'), /title=\{t\('home\.headerTitle'\)\}/);
    });

    it('the 🔔\'s unread count: the badge, and its words for VoiceOver in HR and EN ("Obavijesti, nepročitano: 3")', () => {
        const header = code('components/AppHeaderNav/index.tsx');
        assert.match(header, /badgeLabel=\{unread > 0 \? t\('home\.headerAlertsUnread', \{ n: /);
        const hr = lookup(locale('HR', 'app'), 'home.headerAlertsUnread');
        const en = lookup(locale('EN', 'app'), 'home.headerAlertsUnread');
        // One form for every count (no plural suffixes, app/CLAUDE.md "i18n").
        assert.equal(hr, 'nepročitano: {{n}}');
        assert.equal(en, '{{n}} unread');
        // RoundButton says the label and the badge's words as one: "Obavijesti, nepročitano: 3".
        assert.match(code('components/RoundButton/index.tsx'), /const said = \[label, count \? badgeLabel : null, dot \? dotLabel : null\]\.filter\(Boolean\)\.join\(', '\);/);
    });

    it('Izbornik\'s title and the help\'s "Počinje na:" say the tabs\' words', () => {
        for (const [l, menu, home] of [['HR', 'Izbornik', 'Početna'], ['EN', 'Menu', 'Home']] as const) {
            assert.equal(lookup(locale(l, 'app'), 'menu.title'), menu);
            assert.equal(lookup(locale(l, 'app'), 'nav.tabMenu'), menu);
            assert.equal(lookup(locale(l, 'help'), 'from.menu'), menu);
            assert.equal(lookup(locale(l, 'help'), 'from.home'), home);
            assert.equal(lookup(locale(l, 'app'), 'nav.offlineBanner'), 'OFFLINE');
        }
    });

    it('the tab bar\'s bottom padding is the home indicator\'s inset (it was × 1.5), at least its own padding', () => {
        const footer = code('components/AppFooterNav/index.tsx');
        assert.match(footer, /const bottomPadding = Math\.max\(insets\.bottom, TAB_BAR_PADDING\);/);
        assert.doesNotMatch(footer, /insets\.bottom \* 1\.5/);
    });

    it('the club bar: one target with several clubs ("Promijeni ›" → Moji klubovi), text and no target with one', () => {
        const bar = code('components/KlubBar/index.tsx');
        assert.match(bar, /if \(!several \|\| !onOpenClubs\) \{\s+return \(\s+<View style=\{\[styles\.bar, \{ minHeight: sizes\.heights\.row \}\]\} testID="klub-bar">/);
        assert.equal((bar.match(/<Pressable\b/g) ?? []).length, 1);
        assert.match(bar, /onPress=\{onOpenClubs\}\s+accessibilityRole="button"/);
        assert.match(bar, /\{t\('klub\.change'\)\} ›/);
        assert.match(bar, /name: \{ fontSize: FONTS\.body,/);
        assert.match(bar, /roles: \{ fontSize: FONTS\.second,/);
    });

    it('the three pages that had a HelpLink end in Što je ovo? (tasks 59, 65): its "Kako: …" row opens the same article', () => {
        assert.match(code('screens/ChildrenScreen/index.tsx'), /<WhatIsRow\b/);
        const settings = code('screens/SettingsScreen/index.tsx');
        assert.match(settings, /<WhatIsRow name="settings\.title" texts=\{\[\]\} article=\{SETTINGS_WHAT_IS_ARTICLE\}/);
        assert.match(settings, /<WhatIsRow name="settings\.deleteAccount" texts=\{DELETE_WHAT_IS\} article="deleteAccount"/);
        for (const l of ['HR', 'EN']) {
            for (const a of ['children', 'offline', 'deleteAccount']) {
                const s = lookup(locale(l, 'help'), `articles.${a}.summary`);
                assert.ok(typeof s === 'string' && s.trim() !== '', `${l} ${a}`);
            }
        }
    });

    it('the get-the-app bar: ✕ a 44 pt RoundButton ("Sakrij na jedan dan"), Preuzmi a 44 pt link, both with testIDs', () => {
        const bar = code('components/GetAppBar/index.tsx');
        assert.match(bar, /<RoundButton label=\{t\('getApp\.barClose'\)\} glyph="✕" onPress=\{close\} testID="get-app-hide" \/>/);
        assert.match(bar, /accessibilityRole="link"\s+testID="get-app-download"/);
        assert.match(bar, /testID="get-app-bar"/);
        // ✕ comes first: api/bin/e2eTask06.sh presses the bar's first [role=button].
        assert.ok(bar.indexOf('get-app-hide') < bar.indexOf('get-app-download'));
    });
});
