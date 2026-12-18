import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { CHAT_LIMITS, type ConcernClub } from '@library/services/chatService';
import {
    CONCERN_WHAT_IS, concernFirstClub, concernLoadState, concernPicksClub, concernReceiver, concernSendReason, concernSentLine,
} from '../concernView';

/**
 * Task 63 (docs/LAYOUT-ONE-HAND.md §2 "The board's records", §4 the duty to report and the police's 192, §7.1 found 4, Appendix
 * A.28 items 266–267): Prijavi zabrinutost as utils/concernView.ts works it out, held against THE OLD SCREEN (screens/ConcernScreen
 * before task 63): the club preselected as before, the receiver's words, the send off exactly when it was (now with its reason), a
 * failed load no longer "none"; and the sources: the police's line on top dialling 192 on a phone only, the duty to report word for
 * word, the same call, the blocks only.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);
const club = (ClubID: number, ContactSet = 1): ConcernClub => ({ ClubID, ClubName: `Klub ${String(ClubID)}`, ContactName: 'Tanja Tajnica', ContactSet });

describe('Prijavi zabrinutost: the club, the receiver, the send (A 266–267)', () => {
    it('the active club preselected when the list has it, else the first, else none -- as before', () => {
        assert.equal(concernFirstClub([club(1), club(2)], 2), 2);
        assert.equal(concernFirstClub([club(1), club(2)], 9), 1);
        assert.equal(concernFirstClub([], 2), 0);
        assert.equal(concernPicksClub([club(1)]), false);
        assert.equal(concernPicksClub([club(1), club(2)]), true);
        assert.equal(concernPicksClub(null), false);
    });

    it('FIXED: a failed load says so (it said "Niste ni u jednom klubu…"); "none" only when the API sent none', () => {
        assert.equal(concernLoadState(null, false), 'loading');
        assert.equal(concernLoadState(null, true), 'failed');
        assert.equal(concernLoadState([], false), 'none');
        assert.equal(concernLoadState([club(1)], false), 'form');
    });

    it('"Prijavu prima: …" or the president, as before', () => {
        assert.equal(concernReceiver(club(1), tr), 'Prijavu prima: Tanja Tajnica (osoba za zaštitu djece u klubu).');
        assert.equal(concernReceiver(club(1, 0), tr), 'Klub nije odredio osobu za zaštitu djece: prijavu prima predsjednik kluba.');
        assert.equal(concernSentLine(true, 'NK Primjer', tr), 'Osoba za zaštitu djece u klubu NK Primjer dobila je obavijest.');
        assert.equal(concernSentLine(false, 'NK Primjer', tr), 'Predsjednik kluba NK Primjer dobio je obavijest.');
    });

    it('Pošalji prijavu is off exactly when it was (no club, under the API\'s 10 characters), and now SAYS the minimum', () => {
        assert.equal(CHAT_LIMITS.concernMin, 10);
        for (const clubID of [0, 1]) {
            for (const text of ['', '   abc   ', '123456789', ' 1234567890 ', 'Nešto me brine.']) {
                const oldValid = clubID > 0 && text.trim().length >= CHAT_LIMITS.concernMin;
                assert.equal(concernSendReason(clubID, text, CHAT_LIMITS.concernMin) === null, oldValid, `${String(clubID)} "${text}"`);
            }
        }
        assert.equal(concernSendReason(1, 'abc', 10), 'app:concern.minText');
        assert.equal(tr('app:concern.minText', { n: 10 }), 'Upišite barem 10 znakova.');
        assert.equal(trOf(EN)('app:concern.minText', { n: 10 }), 'Type at least 10 characters.');
    });

    it('the police\'s line and the duty to report are the old words; the intro is in Što je ovo?', () => {
        assert.equal(tr('app:concern.police'), 'Hitni slučajevi: odmah nazovite policiju na 192.');
        assert.match(tr('app:concern.duty'), /^Svatko u sportu dužan je prijaviti zlostavljanje djeteta \(Zakon o sportu, čl\. 29\. st\. 2\.\)\./);
        assert.deepEqual([...CONCERN_WHAT_IS], ['app:concern.intro']);
        for (const k of ['pickClub', 'minText', 'again']) {
            assert.equal(typeof lookup(HR, `concern.${k}`), 'string', `HR concern.${k}`);
            assert.equal(typeof lookup(EN, `concern.${k}`), 'string', `EN concern.${k}`);
        }
    });
});

describe('Prijavi zabrinutost: the screen\'s source', () => {
    const src = code('screens/ConcernScreen/index.tsx');

    it('the police\'s line first on the page: a row dialling 192 on a phone, text in a browser (nothing to dial), as before', () => {
        assert.match(src, /const call192 = \(\) => \{ if \(Platform\.OS !== 'web'\) void Linking\.openURL\('tel:192'\); \};/);
        assert.match(src, /<Row title=\{`🚨 \$\{t\('concern\.police'\)\}`\} wrap strong external onPress=\{call192\} testID="concern-police" \/>/);
        assert.match(src, /accessibilityRole="text" testID="concern-police"/);
        assert.match(src, /bottom=\{bottom\}>\s*\{police\}/);
        assert.match(src, /<PageAnswer line=\{t\('concern\.duty'\)\} \/>/);
    });

    it('the same call, unasked (the page is the question), Pošalji prijavu at the bottom with its reason; a failure in words', () => {
        assert.equal(src.match(/chat\.concern\(/g)?.length, 1);
        assert.match(src, /const res = await chat\.concern\(clubID, text\.trim\(\)\);/);
        assert.match(src, /<BottomButton label=\{t\('concern\.send'\)\} disabled=\{!!reasonKey\} busy=\{busy\} reason=\{reasonKey \? t\(reasonKey, \{ n: CHAT_LIMITS\.concernMin \}\) : null\}/);
        assert.match(src, /testID="concern-load-error"/);
        assert.match(src, /testID="concern-error"/);
        assert.ok(!src.includes('appAlert'));
        for (const gone of ['TouchableOpacity', 'ScrollView', 'MessagesScreen/styles', 'fontSize', 'chip']) assert.ok(!src.includes(gone), gone);
        assert.doesNotMatch(src, /(height|width|minHeight): *\d/);
    });

    it('AppContent hands it Što je ovo? and the help', () => {
        assert.match(code('App.tsx'), /<ConcernScreen onClose=\{popScreen\} onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>/);
    });
});
