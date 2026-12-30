import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { MyCardMember } from '@library/services/cardsService';
import * as api from '../../../../../api/src/modules/core/cards/cardRules';
import { CARDS_WHAT_IS, CATEGORY_KEY, cardCodeAt, cardDay, cardFacts, cardMore, cardPdfName, cardRow, cardState, cardsAnswer, refreshedLine } from '../cardView';

/**
 * MOJE › ČLANSKA ISKAZNICA (task 78; PLAN §4.23 steps 1-3): utils/cardView.ts -- the list, a card's facts by level, THE CODE ON THE
 * SCREEN checked by the API's own cardRules.ts (imported) with the phone's clock off, "Osvježeno …", Više by level -- and the
 * screen's source: the asks on the page, each write once, the photo never sent, the timer.
 */
const root = join(__dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
const HR = JSON.parse(read('..', 'assets', 'i18n', 'app', 'HR.json')) as Record<string, Record<string, unknown>>;
const EN = JSON.parse(read('..', 'assets', 'i18n', 'app', 'EN.json')) as Record<string, Record<string, unknown>>;
const word = (d: Record<string, Record<string, unknown>>, key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], d);

const T0 = Date.parse('2026-12-27T17:00:00Z');
const ref = api.newRef();
const key = api.newKeyHex();
const luka = (over: Partial<MyCardMember> = {}): MyCardMember => ({
    MemberID: 11, ClubID: 1, ClubName: 'NK Primjer', ClubStatus: 'active', Name: 'Luka', Surname: 'Horvat', Level: 'full',
    MemberNo: 7, Category: 'active', Groups: 'U11', Season: '2026./2027.', CanPrint: 1,
    card: { CardID: 5, Ref: ref, Key: key, IssuedAt: '2026-12-27 10:00' }, printed: null, ...over,
});

describe('the list and the card', () => {
    it('a row: the name, the club and the groups, the state (ready, the club paused, not issued) in words', () => {
        assert.deepEqual(cardRow(luka()), { title: 'Luka Horvat', line: 'NK Primjer · U11', valueKey: 'cards.stateReady', tone: null });
        assert.equal(cardState(luka({ card: null, ClubStatus: 'paused' })), 'paused');
        assert.equal(cardRow(luka({ card: null })).tone, 'warn');
        assert.equal(cardState(luka({ card: null })), 'none');
        assert.deepEqual(cardsAnswer([luka(), luka({ MemberID: 12, card: null })]), { key: 'cards.answerSome', n: 1 });
        assert.deepEqual(cardsAnswer([]), { key: 'cards.answerNone', n: 0 });
        assert.deepEqual(cardsAnswer(undefined), { key: 'cards.answerNone', n: 0 });
    });

    it('the facts: the club, the groups, the season, the category and the number -- A HELPER GETS NEITHER (the API sends none)', () => {
        assert.deepEqual(cardFacts(luka()), [['cards.factClub', 'NK Primjer'], ['cards.factGroups', 'U11'], ['cards.factSeason', '2026./2027.'],
            ['cards.factCategory', 'cards.category.active'], ['cards.factMemberNo', '7']]);
        assert.deepEqual(cardFacts(luka({ Level: 'helper', MemberNo: null, Category: null })).map((f) => f[0]), ['cards.factClub', 'cards.factGroups', 'cards.factSeason']);
    });

    it('THE CODE ON THE SCREEN IS ONE THE API ACCEPTS: made with the API\'s clock (a phone 7 minutes fast), fresh or from the copy', () => {
        const FAST = 7 * 60_000;
        for (const offline of [false, true]) {
            const code = cardCodeAt(luka(), T0 + FAST, -FAST, offline);
            assert.ok(code);
            const v = api.verifyCode(code, [{ CardID: 5, MemberID: 11, Kind: 'app', Ref: ref, Key: key }], [], T0 + 20_000);
            assert.deepEqual(v.ok ? { ok: true, offline: v.offline } : v, { ok: true, offline });
            // THE CODE HOLDS NO NAME, NO OIB, NO HEALTH DATA: letters, digits and dots, the card's random Ref
            assert.match(code, /^NT1A\.[0-9A-Z]{16}\.[0-9A-Z]+\.[NO]\.[0-9A-Z]{16}$/);
            assert.doesNotMatch(code, /LUKA|HORVAT|http/i);
        }
        // a screenshot: the same picture 3 minutes later is refused
        const shot = cardCodeAt(luka(), T0, 0, false) ?? '';
        assert.deepEqual(api.verifyCode(shot, [{ CardID: 5, MemberID: 11, Kind: 'app', Ref: ref, Key: key }], [], T0 + 3 * 60_000), { ok: false, why: 'expired', memberID: 11 });
        assert.equal(cardCodeAt(luka({ card: null }), T0, 0, false), null);
    });

    it('"Osvježeno …": never, just now, minutes, then the day and the time', () => {
        assert.deepEqual(refreshedLine(0, T0), { key: 'cards.refreshedNever', vars: {} });
        assert.deepEqual(refreshedLine(T0, T0 + 59_000), { key: 'cards.refreshedNow', vars: {} });
        assert.deepEqual(refreshedLine(T0, T0 + 12 * 60_000), { key: 'cards.refreshedMin', vars: { n: 12 } });
        const at = refreshedLine(Date.parse('2026-12-26T16:05:00'), Date.parse('2026-12-27T09:00:00'));
        assert.deepEqual(at, { key: 'cards.refreshedAt', vars: { day: '26. 12.', time: '16:05' } });
    });

    it('Više by level: print, cancel the printed one, a new card -- the holder and a parent online, never a helper; the photo own and full', () => {
        assert.deepEqual(cardMore(luka(), true), { print: true, cancelPrinted: false, renew: true, photo: true });
        assert.deepEqual(cardMore(luka({ printed: { CardID: 9, PrintNo: 2, IssuedAt: '2026-12-20 10:00' } }), true).cancelPrinted, true);
        assert.deepEqual(cardMore(luka({ Level: 'helper', CanPrint: 0 }), true), { print: false, cancelPrinted: false, renew: false, photo: false });
        assert.deepEqual(cardMore(luka(), false), { print: false, cancelPrinted: false, renew: false, photo: true }, 'offline: only the photo (it stays on the phone)');
        assert.equal(cardMore(luka({ ClubStatus: 'paused' }), true).print, false);
        assert.equal(cardMore(luka({ Level: 'own' }), true).photo, true);
    });

    it('the PDF\'s name ("Iskaznica Luka H. 2.pdf", no surname), the day in words, every word in HR and EN', () => {
        assert.equal(cardPdfName(luka(), 2), 'Iskaznica Luka H. 2.pdf');
        assert.equal(cardDay('2026-12-07 10:00'), '7. 12. 2026.');
        assert.equal(cardDay(''), '');
        for (const k of [...CARDS_WHAT_IS, ...Object.values(CATEGORY_KEY), 'cards.stateReady', 'cards.statePaused', 'cards.stateNone', 'cards.offlineNote',
            'cards.codeChanges', 'cards.printBody', 'cards.printedLine', 'cards.refreshedAt', 'menu.card', 'menu.desc.card']) {
            assert.ok(word(HR, k) && word(EN, k), k);
            const vars = (s: unknown) => (String(s).match(/\{\{\w+\}\}/g) ?? []).sort().join();
            assert.equal(vars(word(HR, k)), vars(word(EN, k)), k);
        }
    });
});

describe('the screen\'s source (screens/CardsScreen)', () => {
    const screen = read('screens', 'CardsScreen', 'index.tsx');
    it('each write once, from its own asking page (no Alert.alert, appAlert only to report)', () => {
        assert.equal((screen.match(/svc\.print\(/g) ?? []).length, 1);
        assert.equal((screen.match(/svc\.cancel\(/g) ?? []).length, 1);
        assert.equal((screen.match(/svc\.mine\(/g) ?? []).length, 1);
        assert.doesNotMatch(screen, /Alert\.alert|TouchableOpacity/);
        for (const id of ['card-print-ask', 'card-cancel-printed-ask', 'card-renew-ask', 'card-photo-ask', 'card-photo-remove-ask']) assert.match(screen, new RegExp(`testID="${id}"`), id);
    });
    it('THE PHOTO NEVER LEAVES THE PHONE: no upload, no API call with it; the card read once per opening and on a pull', () => {
        assert.doesNotMatch(screen, /upload|FormData/);
        assert.match(screen, /setPhoto\(m\.MemberID, r\.uri\);/);
        assert.match(screen, /useEffect\(\(\) => \{ void load\(\); \}, \[load\]\);/);
        assert.match(screen, /const code = cardCodeAt\(m, Date\.now\(\), offsetMs, !fresh\);/);
    });
    it('the testIDs, App\'s case and the ☰ row', () => {
        for (const id of ['cards-screen', 'cards-answer', 'cards-offline', 'cards-list', 'cards-none', 'cards-what-is', 'card-name', 'card-code', 'card-refreshed', 'card-offline', 'card-facts', 'card-what-is']) {
            assert.ok(screen.includes(id), id);
        }
        assert.match(read('App.tsx'), /case 'cards':\s+return <CardsScreen onClose=\{popScreen\} onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>;/);
        assert.match(read('navigation', 'appTabs.ts'), /\{ key: 'card', path: '\/iskaznica', icon: '🪪', labelKey: 'app:menu\.card', descKey: 'app:menu\.desc\.card', screen: \{ screen: 'cards' \} \}/);
    });
});
