import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { CheckinList } from '@library/services/cardsService';
import * as api from '../../../../../api/src/modules/core/cards/cardRules';
import {
    CHECKIN_MAX, DEBOUNCE_MS, FEEDBACK, SCAN_WHAT_IS, SCAN_WORD_KEY, changeLine, feeWord, feedbackOf, listLine, rememberList, scanMark, scanStep,
    scanWords, viaWordKey, type CheckinLists, type ScanPlayer,
} from '../checkinView';

/**
 * CHECK-IN BY CARD (task 78; PLAN §4.23 steps 4-6): utils/checkinView.ts with codes MADE BY THE API'S OWN cardRules.ts (imported),
 * as the holder's phone shows them: what one scanned code does, with the list kept on the coach's phone and the API's clock;
 * the mark it puts into the outbox; the fee only as the role sees it; the change log's lost row; and the sheet's source.
 */
const root = join(__dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
const HR = JSON.parse(read('..', 'assets', 'i18n', 'app', 'HR.json')) as Record<string, Record<string, string>>;
const EN = JSON.parse(read('..', 'assets', 'i18n', 'app', 'EN.json')) as Record<string, Record<string, string>>;

const T0 = Date.parse('2026-12-27T17:00:00Z');
const luka = { CardID: 1, MemberID: 11, Kind: 'app' as const, Ref: api.newRef(), Key: api.newKeyHex() };
const filip = { CardID: 2, MemberID: 12, Kind: 'print' as const, Ref: api.newRef(), Key: api.newKeyHex() };
const goneRef = api.newRef();
const list = (over: Partial<CheckinList> = {}): CheckinList => ({
    my: { CanWrite: 1, WriteCode: 0, Fees: 'state', ServerTime: new Date(T0).toISOString() },
    cards: [luka, filip], cancelled: [{ MemberID: 13, Kind: 'app', Ref: goneRef, CancelledAt: '2026-12-20 10:00' }], fees: [],
    ...over,
});
const players: ScanPlayer[] = [
    { MemberID: 11, Name: 'Luka', Surname: 'Horvat', shown: null },
    { MemberID: 12, Name: 'Filip', Surname: 'Kovač', shown: 'present' },
    { MemberID: 13, Name: 'Mia', Surname: 'Babić', shown: null },
];
/** The coach's phone read the list at T0 with ITS clock 10 minutes slow (the API's clock counts). */
const SLOW = 10 * 60_000;
const entry = (l = list()): CheckinLists[string] => rememberList({}, 'k', l, T0 - SLOW).k;

describe('one scanned code', () => {
    it('a fresh app card: yes, with the name; with the phone\'s clock 10 minutes off (the API\'s clock is used)', () => {
        const code = api.appCode(luka.Ref, luka.Key, T0 + 5000, false);
        const r = scanStep({ text: code, entry: entry(), players, phoneMs: T0 - SLOW + 5000, seen: {} });
        assert.deepEqual(r.outcome, { kind: 'yes', memberID: 11, name: 'Luka Horvat', offline: false });
        assert.ok(r.seen[luka.Ref] !== undefined);
    });

    it('the same card again within DEBOUNCE_MS says nothing (the camera sees it many times a second); after it, it answers again', () => {
        const code = api.appCode(luka.Ref, luka.Key, T0, false);
        const first = scanStep({ text: code, entry: entry(), players, phoneMs: T0 - SLOW, seen: {} });
        const again = scanStep({ text: code, entry: entry(), players, phoneMs: T0 - SLOW + DEBOUNCE_MS - 1, seen: first.seen });
        assert.equal(again.outcome, null);
        const later = scanStep({ text: code, entry: entry(), players, phoneMs: T0 - SLOW + DEBOUNCE_MS + 1, seen: first.seen });
        assert.equal(later.outcome?.kind, 'yes');
    });

    it('a card shown from the holder\'s copy (no signal) is a yes WITH the mark; an already present member is "Već upisan"', () => {
        const off = api.appCode(luka.Ref, luka.Key, T0, true);
        assert.deepEqual(scanStep({ text: off, entry: entry(), players, phoneMs: T0 - SLOW, seen: {} }).outcome, { kind: 'yes', memberID: 11, name: 'Luka Horvat', offline: true });
        const printed = api.printCode(filip.Ref, filip.Key);
        assert.deepEqual(scanStep({ text: printed, entry: entry(), players, phoneMs: T0 - SLOW, seen: {} }).outcome, { kind: 'already', memberID: 12, name: 'Filip Kovač', offline: false });
    });

    it('every no and why: not a card, a stranger\'s card, cancelled (named), forged, a screenshot (expired), a clock ahead, no list', () => {
        const at = (text: string) => scanStep({ text, entry: entry(), players, phoneMs: T0 - SLOW, seen: {} }).outcome;
        assert.deepEqual(at('https://example.com/x'), { kind: 'no', why: 'notOurs' });
        assert.deepEqual(at(api.appCode(api.newRef(), api.newKeyHex(), T0, false)), { kind: 'no', why: 'unknown' });
        assert.deepEqual(at(api.appCode(goneRef, api.newKeyHex(), T0, false)), { kind: 'no', why: 'cancelled', memberID: 13, name: 'Mia Babić' });
        assert.deepEqual(at(api.appCode(luka.Ref, api.newKeyHex(), T0, false)), { kind: 'no', why: 'forged' });
        assert.deepEqual(at(api.printCode(luka.Ref, luka.Key)), { kind: 'no', why: 'forged' }, 'an app card\'s key on a printed code');
        assert.deepEqual(at(api.appCode(luka.Ref, luka.Key, T0 - (api.PAST_WINDOWS + 1) * api.WINDOW_SECONDS * 1000, false)), { kind: 'no', why: 'expired', memberID: 11, name: 'Luka Horvat' });
        assert.deepEqual(at(api.appCode(luka.Ref, luka.Key, T0 + (api.FUTURE_WINDOWS + 1) * api.WINDOW_SECONDS * 1000, false)), { kind: 'no', why: 'clock', memberID: 11, name: 'Luka Horvat' });
        assert.deepEqual(scanStep({ text: api.appCode(luka.Ref, luka.Key, T0, false), entry: undefined, players, phoneMs: T0, seen: {} }).outcome, { kind: 'no', why: 'noList' });
    });

    it('THE VERDICTS ARE THE API\'S: on 600 random codes and moments the phone says yes exactly where cardRules.verifyCode does', () => {
        for (let i = 0; i < 600; i++) {
            const card = Math.random() < 0.5 ? luka : filip;
            const key = Math.random() < 0.8 ? card.Key : api.newKeyHex();
            const shown = T0 + Math.floor((Math.random() - 0.5) * 16 * api.WINDOW_SECONDS * 1000);
            const text = card.Kind === 'app' ? api.appCode(card.Ref, key, shown, Math.random() < 0.3) : api.printCode(card.Ref, key);
            const mine = scanStep({ text, entry: entry(), players: players.map((p) => ({ ...p, shown: null })), phoneMs: T0 - SLOW, seen: {} }).outcome;
            const theirs = api.verifyCode(text, [luka, filip], [], T0);
            assert.equal(mine?.kind === 'yes', theirs.ok, text);
            if (!theirs.ok && mine?.kind === 'no') assert.equal(mine.why, theirs.why, text);
        }
    });
});

describe('what a yes does, and what is said', () => {
    it('the mark: present, by scan, its instant, offline only for a card from a copy -- the outbox\'s shape', () => {
        assert.deepEqual(scanMark({ memberID: 11, name: 'Luka Horvat', offline: true }, '2026-12-27T17:00:01.000Z'),
            { key: 'm:11', MemberID: 11, Status: 'present', TappedAt: '2026-12-27T17:00:01.000Z', Via: 'scan', ScanMark: 'offline', label: 'Luka Horvat' });
        assert.equal(scanMark({ memberID: 11, name: '', offline: false }, 'x').ScanMark, '');
        assert.equal(scanMark({ memberID: 11, name: '', offline: false }, 'x').label, '#11');
    });

    it('the big answer: yes and already good, every no bad; a word for each, in HR and EN', () => {
        assert.deepEqual(scanWords({ kind: 'yes', memberID: 11, name: 'Luka Horvat', offline: true }), { key: 'checkin.yes', name: 'Luka Horvat', tone: 'good', offline: true });
        assert.equal(scanWords({ kind: 'no', why: 'expired' }).tone, 'bad');
        for (const k of Object.values(SCAN_WORD_KEY)) {
            const [sec, name] = k.split('.');
            assert.ok(HR[sec][name] && EN[sec][name], k);
        }
        assert.deepEqual([feedbackOf({ kind: 'yes', memberID: 1, name: '', offline: false }), feedbackOf({ kind: 'no', why: 'forged' })], ['yes', 'no']);
        assert.ok(FEEDBACK.no.reduce((a, b) => a + b, 0) > FEEDBACK.yes.reduce((a, b) => a + b, 0), 'a no buzzes longer than a yes');
    });

    it('THE FEE, SMALL, ONLY AS THE ROLE SEES IT: the board owes or not; the treasurer and a coach the state; never for "ok"', () => {
        assert.equal(feeWord(list({ fees: [] }), 11), null);
        assert.deepEqual(feeWord(list({ my: { ...list().my, Fees: 'owes' }, fees: [{ MemberID: 11, Owes: 1 }] }), 11), { key: 'checkin.feeOwes', tone: 'warn' });
        assert.equal(feeWord(list({ fees: [{ MemberID: 11, Owes: 0 }] }), 11), null);
        assert.deepEqual(feeWord(list({ fees: [{ MemberID: 11, FeeState: 'warn' }] }), 11), { key: 'checkin.feeWarn', tone: 'warn' });
        assert.deepEqual(feeWord(list({ fees: [{ MemberID: 11, FeeState: 'bad' }] }), 11), { key: 'checkin.feeBad', tone: 'bad' });
        assert.equal(feeWord(list({ fees: [{ MemberID: 11, FeeState: 'ok' }] }), 11), null);
        assert.equal(feeWord(list({ fees: [{ MemberID: 12, FeeState: 'bad' }] }), 11), null, 'another member\'s');
        assert.equal(feeWord(undefined, 11), null);
    });

    it('the kept lists: the API\'s clock as an offset, at most CHECKIN_MAX, the newest kept', () => {
        assert.equal(entry().offsetMs, SLOW);
        let lists: CheckinLists = {};
        for (let i = 0; i < CHECKIN_MAX + 3; i++) lists = rememberList(lists, `k${String(i)}`, list(), T0 + i);
        assert.equal(Object.keys(lists).length, CHECKIN_MAX);
        assert.ok(!lists.k0 && !lists.k2 && lists.k3 && lists[`k${String(CHECKIN_MAX + 2)}`]);
        assert.equal(rememberList({}, 'x', list({ my: { ...list().my, ServerTime: '' } }), T0).x.offsetMs, 0);
    });

    it('the list\'s line, the sheet\'s "skenirano", the lost row with both names', () => {
        assert.deepEqual(listLine(undefined, T0), { key: 'checkin.listNone', vars: {} });
        assert.deepEqual(listLine(entry(), T0 - SLOW + 30_000), { key: 'checkin.listNow', vars: { n: 2 } });
        assert.deepEqual(listLine(entry(), T0 - SLOW + 12 * 60_000), { key: 'checkin.listAgo', vars: { n: 2, min: 12 } });
        assert.equal(viaWordKey('scan', 'offline'), 'checkin.viaScanOffline');
        assert.equal(viaWordKey('scan', ''), 'checkin.viaScan');
        assert.equal(viaWordKey('tap', ''), null);
        assert.equal(viaWordKey(undefined, undefined), null, 'an older API sends neither');
        assert.equal(changeLine({ Outcome: 'changed', OldStatus: 'present', NewStatus: 'absent', ByName: 'Iva' }), null);
        assert.equal(changeLine({ OldStatus: 'present', NewStatus: 'absent', ByName: 'Iva' }), null, 'an older API: a change');
        assert.deepEqual(changeLine({ Outcome: 'lost', OldStatus: 'present', NewStatus: 'absent', ByName: 'Iva Trenerica', PrevByName: 'Toni Trener' }),
            { lost: true, key: 'checkin.lostLine', vars: { by: 'Iva Trenerica', who: 'Toni Trener' }, lostStatus: 'absent', keptStatus: 'present' });
    });

    it('the words, in HR and EN with the same variables', () => {
        for (const k of ['row', 'title', 'hint', 'done', 'offlineCard', 'listNone', 'listNow', 'listAgo', 'viaScan', 'viaScanOffline', 'lostLine', 'cameraNeed', 'cameraDenied',
            'feeOwes', 'feeWarn', 'feeBad', ...SCAN_WHAT_IS.map((x) => x.split('.')[1])]) {
            assert.ok(HR.checkin[k] && EN.checkin[k], k);
            const vars = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort().join();
            assert.equal(vars(HR.checkin[k]), vars(EN.checkin[k]), k);
        }
        assert.match(HR.checkin.whatIs3, /ne izgovara/, 'the fee never aloud');
    });
});

describe('the sheet\'s source (screens/AttendanceSheetScreen)', () => {
    const sheet = read('screens', 'AttendanceSheetScreen', 'index.tsx');
    it('Skeniraj iskaznice for a writer with a camera; the page an inner level; a yes into the same outbox, then the same flush', () => {
        assert.match(sheet, /\{canWrite && scannerAvailable \? \(\s*<Row title=\{`🪪 \$\{t\('checkin\.row'\)\}`\}/);
        assert.match(sheet, /type SheetPage = 'guest' \| 'changes' \| 'discard' \| 'scan';/);
        assert.match(sheet, /const step = scanStep\(\{ text, entry: checkin, players: shown\.players, phoneMs: Date\.now\(\), seen: seenRef\.current \}\);/);
        assert.match(sheet, /signal\(feedbackOf\(o\)\);/);
        for (const id of ['attendance-scan', 'checkin-page', 'checkin-camera', 'checkin-answer', 'checkin-done', 'checkin-list', 'checkin-what-is']) assert.ok(sheet.includes(id), id);
    });
    it('the check-in list is read on opening and when the page opens (never on a timer); the medical dot the sheet\'s one read', () => {
        assert.match(sheet, /useEffect\(\(\) => \{ void loadCards\(\); \}, \[loadCards\]\);/);
        assert.match(sheet, /const openScan = \(\) => \{ seenRef\.current = \{\}; setScanned\(null\); setPage\('scan'\); void loadCards\(\); \};/);
        assert.match(sheet, /const dot = id \? medical\.icons\?\.get\(id\) : undefined;/);
        assert.doesNotMatch(sheet, /\.Owes\b|BalanceCents|Amount/, 'no amount on the sheet');
    });
});
