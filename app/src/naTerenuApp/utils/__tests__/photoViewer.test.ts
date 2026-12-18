import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { pageAt, photoButtons, photoCounter, photoStep } from '../photoViewer';

/**
 * Task 55 (docs/LAYOUT-ONE-HAND.md §2 "The photo viewer", §7.1 found 1, Appendix A.17 item 167): the chat's photo viewer, from
 * utils/photoViewer.ts. The pages turned only by a swipe: ‹ Prethodna and Sljedeća › now, each off at its end; ✕ a 44 pt round
 * button; "2 / 5"; a photo that cannot be loaded says so (it stayed black).
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('the photo viewer', () => {
    it('‹ and › step one page and never past an end', () => {
        assert.equal(photoStep(0, 5, 1), 1);
        assert.equal(photoStep(4, 5, 1), 4);
        assert.equal(photoStep(0, 5, -1), 0);
        assert.equal(photoStep(3, 5, -1), 2);
        assert.equal(photoStep(0, 0, 1), 0);
    });
    it('the buttons with two photos or more, each off at its end', () => {
        assert.deepEqual(photoButtons(0, 1), { shown: false, prev: false, next: false });
        assert.deepEqual(photoButtons(0, 3), { shown: true, prev: false, next: true });
        assert.deepEqual(photoButtons(1, 3), { shown: true, prev: true, next: true });
        assert.deepEqual(photoButtons(2, 3), { shown: true, prev: true, next: false });
    });
    it('"2 / 5" with several, nothing with one (as before)', () => {
        assert.equal(photoCounter(1, 5), '2 / 5');
        assert.equal(photoCounter(0, 1), '');
    });
    it('the page a swipe lands on', () => {
        assert.equal(pageAt(786, 393, 5), 2);
        assert.equal(pageAt(9999, 393, 3), 2);
        assert.equal(pageAt(-20, 393, 3), 0);
        assert.equal(pageAt(100, 0, 3), 0);
    });
    it('✕, ‹ and › are blocks with testIDs; a failed photo says so; a tap on the photo still closes it', () => {
        const v = code('screens/MessagesScreen/PhotoViewer.tsx');
        assert.match(v, /<RoundButton glyph="✕" label=\{t\('chat\.close'\)\} onPress=\{onClose\} testID="chat-photo-close" \/>/);
        assert.ok(v.includes('testID="chat-photo-next"') && v.includes("testID: 'chat-photo-prev'"));
        assert.match(v, /t\('chat\.photoLoadFailed'\)/);
        assert.match(v, /onPress=\{onClose\} style=\{\[styles\.viewerPage/);
    });
});
