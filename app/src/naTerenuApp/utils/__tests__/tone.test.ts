import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { palettes, type AppColors } from '../../stylesheets/shared';
import before from '../../stylesheets/__tests__/palettesBefore.json';
import {
    LINK_TEXT, linkColor, personLabel, SURFACE_TONES, TONE_KINDS, TONE_SURFACE, TONE_TEXT, toneColors, toneOf, WARNING_FILL, warningFillOf,
} from '../tone';

/** WCAG's relative luminance and contrast ratio, for `#rgb` / `#rrggbb`. */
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

const MODES = ['light', 'dark'] as const;
const root = join(__dirname, '..', '..');
/** The code without its comments. */
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
function filesIn(dir: string): string[] {
    const abs = join(root, dir);
    if (!existsSync(abs)) return [];
    return readdirSync(abs).flatMap((n) => {
        const rel = `${dir}/${n}`;
        if (n === '__tests__' || n === 'node_modules') return [];
        if (statSync(join(root, rel)).isDirectory()) return filesIn(rel);
        return /\.tsx?$/.test(n) ? [rel] : [];
    });
}
const uiFiles = [...filesIn('screens'), ...filesIn('components'), 'App.tsx'];

describe('a block\'s tone (utils/tone.ts, task 46 = weAndMe\'s 51, R10)', () => {
    it('every tone\'s word reads at 4.5 : 1 or more on what it is drawn on, in light and in dark', () => {
        for (const mode of MODES) {
            for (const k of TONE_KINDS) {
                const { text, surface } = toneColors(palettes[mode], k);
                const r = contrast(text, surface);
                assert.ok(r >= 4.5, `${mode} ${k}: ${TONE_TEXT[k]} on ${TONE_SURFACE[k]} ${r.toFixed(2)}`);
            }
        }
    });

    it('the five kinds: good, warn, bad on the surface; the problem tile and the amber tile colour the whole tile', () => {
        assert.deepEqual(TONE_TEXT, { good: 'success', warn: 'warning', bad: 'danger', alert: 'danger', notice: 'warning' });
        assert.deepEqual([...SURFACE_TONES].sort(), ['alert', 'notice']);
        assert.equal(TONE_SURFACE.alert, 'dangerSurface');
        assert.equal(TONE_SURFACE.notice, 'warningSurface');
        for (const k of TONE_KINDS) if (!SURFACE_TONES.includes(k)) assert.equal(TONE_SURFACE[k], 'surface', k);
        // On the two whole-tile surfaces the tile's label and context take the tone's words; textSecondary reads there too.
        for (const mode of MODES) for (const on of ['dangerSurface', 'warningSurface'] as const) {
            const c = palettes[mode];
            assert.ok(contrast(c.textSecondary, c[on]) >= 4.5, `${mode} textSecondary on ${on}`);
        }
    });

    it('a tone without its word is no tone', () => {
        assert.deepEqual(toneOf({ kind: 'good', word: 'Plaćeno' }), { kind: 'good', word: 'Plaćeno' });
        assert.equal(toneOf({ kind: 'bad', word: '  ' }), null);
        assert.equal(toneOf(null), null);
        assert.equal(toneOf(undefined), null);
    });

    it('a person\'s colour comes with the person\'s name (components/Tile `person`)', () => {
        assert.equal(personLabel('Luka', 'Trening'), 'Luka · Trening');
        assert.equal(personLabel('Luka', 'Trening', ['Luka: U11', null]), 'Trening', 'the context names him');
        assert.equal(personLabel('Ema', 'Ema, U9'), 'Ema, U9', 'the label names her');
        assert.equal(personLabel('luka', 'LUKA · TRENING'), 'LUKA · TRENING', 'case does not matter');
        assert.equal(personLabel('  ', 'Trening'), 'Trening', 'no name, no change');
        // The tile draws the label it is given through it, and its VoiceOver label is built from that one.
        const tile = code('components/Tile/index.tsx');
        assert.match(tile, /const shownLabel = person \? personLabel\(person\.name, label, \[main, context\]\) : label;/);
        assert.match(tile, /accessibilityLabel=\{accessibilityLabel \?\? \[shownLabel, main, context\]/);
    });
});

/**
 * Task 46's measure of the colours used for words (docs/LAYOUT-ONE-HAND.md §7.1, found 7), weAndMe's task 51 on the same
 * values: three light colours that are only words got darker shades (stylesheets/__tests__/shared.test.ts `CHANGED`):
 * `warning` #e65100 → #a33c00, `notice` #f57f17 → #965500, `accentOrange` #c2610a → #9c4f09 (the last two drawn nowhere here
 * yet). `primary` (dark 3.4 : 1 as words) and `primaryBright` (light 3.8 : 1) are fills too ("Klub" mode's tab bar, the Klub
 * card on Početna, the buttons), so they keep their values and the words take `linkColor`.
 */
describe('the words\' colours (task 46)', () => {
    /** A words' colour and what it is drawn on in the app. */
    const WORDS: [text: keyof AppColors, on: (keyof AppColors)[]][] = [
        ['textPrimary', ['surface', 'appBackground', 'surfaceMuted', 'warningSurface', 'dangerSurface']],
        // A second line, a tile's label, the Više group's title: never textMuted.
        ['textSecondary', ['surface', 'appBackground', 'surfaceMuted', 'warningSurface', 'dangerSurface']],
        ['textHeading', ['surface', 'appBackground', 'headerBackground']],
        ['textBody', ['surface', 'appBackground']],
        ['success', ['surface', 'appBackground', 'successSurface']],
        ['danger', ['surface', 'appBackground', 'dangerSurface']],
        ['warning', ['surface', 'appBackground', 'warningSurface']],
        ['notice', ['surface', 'appBackground', 'noticeSurface']],
        ['accentOrange', ['surface', 'appBackground', 'accentOrangeSurface']],
        ['primaryStrong', ['surface', 'appBackground', 'primarySurface']],
        ['onPrimary', ['primary', 'dangerFill', 'successFill']],
    ];

    it('each reads at 4.5 : 1 or more on what it is drawn on, in light and dark', () => {
        for (const mode of MODES) {
            const c = palettes[mode];
            for (const [text, ons] of WORDS) {
                for (const on of ons) {
                    const r = contrast(c[text], c[on]);
                    assert.ok(r >= 4.5, `${mode}: ${text} ${c[text]} on ${on} ${c[on]} ${r.toFixed(2)}`);
                }
            }
        }
    });

    it('blue words: light primary, dark primaryBright, 4.5 : 1 on the surfaces, the page and the primary tint', () => {
        assert.deepEqual(LINK_TEXT, { light: 'primary', dark: 'primaryBright' });
        assert.equal(linkColor(palettes.light, 'light'), '#1565c0');
        assert.equal(linkColor(palettes.dark, 'dark'), '#7aabff');
        for (const mode of MODES) {
            const c = palettes[mode];
            for (const on of ['surface', 'appBackground', 'surfaceSubtle', 'surfaceMuted', 'primarySurface', 'headerBackground'] as const) {
                const r = contrast(linkColor(c, mode), c[on]);
                assert.ok(r >= 4.5, `${mode}: blue words on ${on} ${r.toFixed(2)}`);
            }
        }
        // Why not the names themselves: each is under 4.5 : 1 as words in one mode, and a fill in both.
        assert.ok(contrast(palettes.dark.primary, palettes.dark.surface) < 4.5);
        assert.ok(contrast(palettes.light.primaryBright, palettes.light.surface) < 4.5);
        // "Klub" mode's tab bar and the Klub card stay primary fills with white words: 4.5 : 1 or more in both modes.
        for (const mode of MODES) assert.ok(contrast(palettes[mode].onPrimary, palettes[mode].primary) >= 4.5, mode);
    });

    it('the measured shades: before and after, the fills keep theirs', () => {
        const L = palettes.light;
        const was = before.light as Record<string, string>;
        assert.deepEqual([was.warning, was.notice, was.accentOrange], ['#e65100', '#f57f17', '#c2610a']);
        assert.deepEqual([L.warning, L.notice, L.accentOrange], ['#a33c00', '#965500', '#9c4f09']);
        for (const name of ['warning', 'notice', 'accentOrange'] as const) {
            assert.ok(contrast(was[name], L.surface) < 4.5, `${name} was under 4.5 : 1`);
            assert.ok(contrast(L[name], L.surface) >= 4.5, `${name} is 4.5 : 1 or more`);
        }
        // Dark was already fine, and is the same.
        for (const name of ['warning', 'notice', 'accentOrange', 'primary', 'primaryBright'] as const) {
            assert.equal(palettes.dark[name], (before.dark as Record<string, string>)[name], name);
        }
        // `warning` as a fill: the value it had, in both modes.
        assert.deepEqual(WARNING_FILL, { light: 'warningFill', dark: 'warning' });
        assert.equal(warningFillOf(L, 'light'), was.warning);
        assert.equal(warningFillOf(palettes.dark, 'dark'), (before.dark as Record<string, string>).warning);
        assert.equal(L.warningFill, '#e65100');
        assert.equal(L.primaryBright, '#2f7ff7');
        assert.equal(palettes.dark.primary, '#2563eb');
    });

    it('what is still under 4.5 : 1 is its step\'s (docs/LAYOUT-ONE-HAND.md §7.4), and nothing else', () => {
        /**
         * - textMuted as words (3.2 : 1 on white): many screens' hints and second lines; each step's blocks use textSecondary
         *   (tasks 47–65), task 66 checks what is left.
         * - headerTextMuted, the tab bar's grey labels (3.2 : 1 on the white bar): task 47 took weAndMe's #646b7a (5.4 : 1), so it
         *   is off this list and stays in `pairs` (a lighter grey again would fail here).
         * - white on warningFill (3.8 : 1): the update card's "Ažuriraj" button on Početna was the one, and task 48 took it off: the
         *   card became the Nova verzija tile (the notice / alert tone, its words at 4.5 : 1) and its page's Ažuriraj a primary
         *   BottomButton. No screen or component fills a background with warningFill now (held below).
         */
        const KNOWN = ['light textMuted on surface'];
        const pairs: [keyof AppColors, keyof AppColors][] = [['textMuted', 'surface'], ['headerTextMuted', 'headerBackground']];
        const under: string[] = [];
        for (const mode of MODES) for (const [text, on] of pairs) {
            if (contrast(palettes[mode][text], palettes[mode][on]) < 4.5) under.push(`${mode} ${text} on ${on}`);
        }
        // When a step fixes one, it comes off this list.
        assert.deepEqual(under.sort(), KNOWN.sort());
        // Task 48: white on warningFill is gone with the update card's button; nothing fills a background with it again.
        assert.deepEqual(uiFiles.filter((f) => /backgroundColor: *(c|colors)\.warningFill\b/.test(code(f))), []);
    });

    it('no screen or component draws words in primary or primaryBright: they take linkColor', () => {
        const words = /(?<![A-Za-z])color: *(c|colors)\.(primary|primaryBright)\b(?!Surface|Strong|Border)/;
        const found = uiFiles.filter((f) => words.test(code(f)));
        assert.deepEqual(found, [], 'words in blue: `color: linkColor(c, mode)` (utils/tone.ts)');
        // The sweep (task 46): 40 word styles in 26 files took it, with the mode as their sheet's second argument (three inline,
        // with `mode` from useTheme()); the blocks' own (Row, BottomButton) too. Task 48: Početna's and Izbornik's sheets drew
        // their links and badges in it and draw blocks now (two files fewer: 26). Task 50: Danas' cards (components/KlubTodayCards)
        // went with their › arrows, their lines now Rows and Tiles (25). Task 52: MemberFeesBlock's outlined "Naplati gotovinu"
        // became the fees page's BottomButton (24). Task 55: AnnouncementRows' and PollRows' 12 pt ● went, their rows Row blocks
        // with "Novo" / "čeka vaš odgovor" in words (22). Task 57: Anketa's "Ova anketa je savjetovala odluku kluba ›" link became a
        // Row under Više (21). Task 58: Članarine's "Prikažite karticu" and "Potvrda o uplati (PDF)" links, Uplatnica's outlined
        // Kopiraj and Podijeli buttons and Privole's "Pročitajte tekst" / "Prikažite povijest" / "Otvorite pravila kluba" links
        // became Rows, CopyRows and the page's BottomButton (18; ConsentTextBlock keeps its link for the sign-up form, task 61).
        // Task 59: the child's page's "Kartica člana ›" / "Otvorite privole ›" links (components/ChildOverview) and the medical
        // block's "▸ Tko je gledao" link became Rows (16). Task 60: Moji klubovi' blue ✓ / › on its cards went: the clubs are Tiles
        // with "✓ Odabran" in words, the memberships and the rest Rows (15). Task 61: the sign-up form's "Otvorite pravila kluba"
        // link became an external Row and ConsentTextBlock's "Pročitajte tekst" went (each consent's text is on its own page) (13).
        // Task 63: Obveze' "Otvorite gdje se to rješava ›" / "Propis ›" links and Upisi' blue status line became Rows and a status
        // in its tone's word (11). Task 64: Profil's blue "Promijenite fotografiju" under the photo became the photo tile's value, and ListRow (its
        // blue primary button words) went with its last two screens, Obavijesti and Profil (9). Task 65: Postavke' sheet (shared by
        // O aplikaciji and Novosti) lost its blue ✓, the update button's words, the outlined buttons and the "Ova verzija" pill:
        // Choices, Rows, BottomButtons and the word in grey (8). Task 66: Moja djeca's old card sheet (screens/ChildrenScreen/styles.ts,
        // no screen had read it since task 59) went with its two blue word styles (7).
        const users = uiFiles.filter((f) => /\blinkColor\((c|colors), mode\)/.test(code(f)));
        assert.ok(users.length >= 7, `${users.length} files`);
        for (const f of users) {
            const src = code(f);
            if (/\blinkColor\(c, mode\)/.test(src)) assert.match(src, /\(c: (AppColors|ThemeColors), mode: ThemeMode\) => StyleSheet\.create\(/, f);
            if (/\blinkColor\(colors, mode\)/.test(src)) assert.match(src, /const \{[^}]*\bmode\b[^}]*\} = useTheme\(\);/, f);
        }
    });

    it('warning as a fill keeps its value: the clash card\'s border (the update card\'s stripe went with the card, task 48)', () => {
        const fills = uiFiles.filter((f) => /\bwarningFillOf\(/.test(code(f))).sort();
        // Task 53: the event form's styles moved into their own file with the screen's rebuild.
        assert.deepEqual(fills, ['screens/KlubEventFormScreen/styles.ts']);
        // Nothing else draws `warning` but as words (color:).
        const other = uiFiles.filter((f) => /(?<![A-Za-z])(backgroundColor|borderColor|borderLeftColor|fill|stroke)[:=] *\{?(c|colors)\.warning\b(?!Fill|Surface|Border)/.test(code(f)));
        assert.deepEqual(other, []);
    });

    it('the slip\'s barcode keeps its fixed black on white (a scanner reads it, whatever the theme)', () => {
        const slip = code('components/SlipBarcode/index.tsx');
        assert.match(slip, /fill="#ffffff"/);
        assert.match(slip, /<Path d=\{barcode\.Path\} fill="#000000" \/>/);
        assert.match(slip, /box: \{ backgroundColor: '#ffffff'/);
    });
});
