import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { MIN_TARGET } from '../stylesheets/sizes';

/**
 * Task 66 (docs/LAYOUT-ONE-HAND.md §7.3 R4, the last step of the one-hand redesign): NO LITERAL HEIGHT OR FONT SIZE IS LEFT IN
 * A REBUILT SCREEN but a picture or one that says why. Every number written as a `fontSize`, `height`, `minHeight`,
 * `maxHeight`, `width`, `minWidth` or `maxWidth` in `screens/` and `components/` -- outside the blocks, which hold the sizes
 * (`stylesheets/sizes.ts`) -- is listed here with its reason, so a new one fails until it is a block's size or says why here.
 * `0` (a text allowed to shrink in a row) is not a size. The frame's own fonts are `__tests__/frame.test.ts`' (F2: 11 pt or more
 * at Manja); the library's forms are weAndMe's (§6, 26) and not read here.
 */

const root = join(__dirname, '..');
const BLOCKS = ['Tile', 'Row', 'BottomButton', 'RoundButton', 'Segment', 'Stepper', 'DateStep', 'TimeStep', 'Choice', 'MoreGroup', 'Facts',
    'PageAnswer', 'WhatIsRow', 'Ask', 'Page'];

const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((n) => {
    const rel = `${dir}/${n}`;
    if (['node_modules', '__tests__'].includes(n)) return [];
    if (dir === 'components' && BLOCKS.includes(n)) return [];
    return statSync(join(root, rel)).isDirectory() ? walk(rel) : /\.tsx?$/.test(n) ? [rel] : [];
});

type Kind = 'reading' | 'picture' | 'frame' | 'floor';
/** `<file> <style key>.<property>` → why it stays. */
const LEFT: Record<string, Kind> = {};
const allow = (file: string, kind: Kind, entries: string) => {
    for (const e of entries.split(/\s+/).filter(Boolean)) LEFT[`${file} ${e}`] = kind;
};

// The chat's thread (task 54, §2 "Poruke"): a messenger's reading text in and around the bubbles, none under 12.5 pt, scaled by
// the Size as FONTS are (the sheet's own comment says so).
allow('screens/MessagesScreen/styles.ts', 'reading', `
    error.fontSize empty.fontSize hint.fontSize dayLineText.fontSize systemText.fontSize senderName.fontSize bubbleText.fontSize
    deletedText.fontSize bubbleTime.fontSize tick.fontSize quoteName.fontSize quoteText.fontSize cardTitle.fontSize pollMeta.fontSize
    composerInput.fontSize noticeText.fontSize typing.fontSize reactionsText.fontSize messageText.fontSize messageMeta.fontSize
    reportedTitle.fontSize reportedBody.fontSize composerInput.maxHeight`);
// The chat's photos, the composer's thumbnails and the "+N" drawn over the last one.
allow('screens/MessagesScreen/styles.ts', 'picture', `
    photoOne.width photoOne.height photoMany.width photoMany.height photoMoreText.fontSize stagedThumb.width stagedThumb.height`);
// The frame (task 47; frame.test.ts holds them): the titles, Back's word, the ‹ drawing, the get-the-app bar's words (its icon
// the app's picture).
allow('components/ScreenHeader/styles.ts', 'frame', 'title.fontSize pillText.fontSize chevron.width chevron.height');
allow('components/AppHeaderNav/styles.ts', 'frame', 'title.fontSize');
allow('components/GetAppBar/index.tsx', 'frame', 'title.fontSize body.fontSize buttonText.fontSize');
allow('components/GetAppBar/index.tsx', 'picture', 'icon.width icon.height');
// The ready bar's two buttons: the floor itself.
allow('components/UpdateReadyBar/styles.ts', 'floor', 'later.minWidth restart.minWidth');
// Pictures with their words beside them: the medical dot (🩺, ✎ unconfirmed; its label says it), the roster's dots (the row says
// them in words since task 52), the scanner's frame (§4: never).
allow('components/MedicalDot.tsx', 'picture', 'dot.width dot.height icon.fontSize mark.fontSize');
allow('components/RosterStatusIcons/index.tsx', 'picture', 'icon.fontSize');
allow('components/CodeScanner.tsx', 'picture', 'frame.width frame.height');

const SIZE = /(?<![A-Za-z])(fontSize|height|minHeight|maxHeight|width|minWidth|maxWidth): *(\d+(?:\.\d+)?)\b/g;

function sizesIn(file: string): { at: string; value: number }[] {
    const src = readFileSync(join(root, file), 'utf8');
    const out: { at: string; value: number }[] = [];
    for (const m of src.matchAll(SIZE)) {
        const value = Number(m[2]);
        if (value === 0) continue;
        const style = src.slice(0, m.index).match(/(\w+): \{[^{}]*$/)?.[1] ?? '?';
        out.push({ at: `${file} ${style}.${m[1]}`, value });
    }
    return out;
}

describe('R4 in the code: the literal sizes left outside the blocks, each with its reason (task 66)', () => {
    const files = [...walk('screens'), ...walk('components')];
    const found = files.flatMap(sizesIn);

    it('every literal size is a picture, the frame\'s, the floor, or the chat thread\'s reading text -- and nothing else', () => {
        for (const f of found) assert.ok(LEFT[f.at], `${f.at}: ${f.value} -- a block's size (useSizes, FONTS), or say why in this test`);
    });

    it('each one listed is still there (a size that went comes off the list)', () => {
        const at = new Set(found.map((f) => f.at));
        for (const k of Object.keys(LEFT)) assert.ok(at.has(k), `${k} is listed but not in the code`);
    });

    it('no text under 12.5 pt but a picture\'s; no height under 44 pt but a picture\'s or the frame\'s drawing', () => {
        for (const f of found) {
            const kind = LEFT[f.at];
            if (/\.fontSize$/.test(f.at) && kind !== 'picture') assert.ok(f.value >= 12.5, `${f.at}: ${f.value}`);
            if (/\.(height|minHeight|width|minWidth)$/.test(f.at) && kind !== 'picture' && !/chevron\./.test(f.at)) {
                assert.ok(f.value >= MIN_TARGET, `${f.at}: ${f.value}`);
            }
        }
    });

    it('the old shared sheets went: the card sheet, the screens\' sheet, the placeholders (task 66)', () => {
        for (const gone of ['screens/ChildrenScreen/styles.ts', 'stylesheets/screenStyles.ts', 'components/ComingSoon', 'screens/SoonScreen',
            'screens/SoonTabScreen']) {
            assert.throws(() => statSync(join(root, gone)), gone);
        }
        const messages = readFileSync(join(root, 'screens/MessagesScreen/styles.ts'), 'utf8');
        for (const dead of ['lockCard', 'emojiInput', 'stepperRow', 'stepperButton', 'whenSummary', 'photoButtons', 'chipRow', 'formCard', 'primaryButton']) {
            assert.doesNotMatch(messages, new RegExp(`\\b${dead}:`), dead);
        }
    });

    it('the chat\'s error line, which a tap hides, is a target of the round button\'s height (task 66)', () => {
        const src = readFileSync(join(root, 'screens/MessagesScreen/index.tsx'), 'utf8');
        assert.match(src, /<TouchableOpacity onPress=\{\(\) => setError\(null\)\} accessibilityRole="button" style=\{\{ minHeight: sizes\.heights\.roundButton, justifyContent: 'center' \}\}>/);
    });
});
