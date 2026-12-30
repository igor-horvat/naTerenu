/**
 * Task 51 (docs/LAYOUT-ONE-HAND.md §2 "The attendance sheet and Dolasci" and "The coach on the field, counted", §6 question
 * 11, Appendix A.7 items 83-95 and A.8 items 96-101): utils/sheetView.ts -- what the sheet shows over the API's answer and the
 * outbox (the rows, the counts, each player's status in its tone with its word, "Svi prisutni" only for a writer while anyone
 * is unmarked, the banner's Pošalji sada / Odbaci, the facts, the coaches), how the four status buttons stand (one row of four
 * where the labels fit, else two rows of two), and Dolasci' answer, its waiting sheets, its last 7 days and its numbers.
 * Then the two screens' sources: THE SAME TAPS INTO THE SAME OUTBOX (nothing about how a tap is kept, sent, resent or refused
 * changed), ONE MEDICAL READ PER OPENING (never on a pull, the bump or a timer), Odbaci asking on the page, the bottom button,
 * the testIDs the UI scripts drive.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { AttendanceSheet, SheetCoach, SheetPlayer } from '@library/services/attendanceService';

import type { OutboxSheet, OutboxSheets } from '../attendanceOutbox';
import { sheetKey } from '../attendance';
import {
    LABEL_MARGIN, STATUS_BUTTON_PAD, allPresentShown, bannerView, changesRowShown, coachGroups, coachHours, dayTime, dolasciAnswer, groupRowShown,
    guestQueryReady, labelWidth, overlay, periodFrom, recentKey, recentRows, recentValue, sheetCounts, sheetFacts, statsNumbers, statusButtons,
    statusColumns, statusRows, statusShown, waitingSheets, type RecentEventLike,
} from '../sheetView';

const root = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const code = (rel: string) => read(rel).replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
const HR = JSON.parse(read('../assets/i18n/app/HR.json')) as { attendance: Record<string, string> };
const EN = JSON.parse(read('../assets/i18n/app/EN.json')) as { attendance: Record<string, string> };

const DAY = '2026-12-08';
const KEY = sheetKey(41, DAY);

const player = (id: number, more: Partial<SheetPlayer> = {}): SheetPlayer => ({
    MemberID: id, MemberNo: id, Name: `N${String(id)}`, Surname: `S${String(id)}`, GroupID: 3, GroupName: 'U11', OnList: 1, Guest: 0, Rsvp: null, RsvpReason: null,
    Status: null, Reason: null, FromRsvp: null, MarkedAt: null, ByName: null, Suggest: null, ...more,
});
const coach = (id: number | null, more: Partial<SheetCoach> = {}): SheetCoach => ({ UserID: id, Name: `C${String(id)}`, Role: 'coach', OfGroup: 1, Status: null, MarkedAt: null, ...more });
const sheetOf = (players: SheetPlayer[], coaches: SheetCoach[] = []): AttendanceSheet => ({
    occurrence: null, my: { CanWrite: 1, WriteCode: 0, IsBoard: 0, Until: null, Taken: 0, FirstSavedAt: null, ManagersTakeAttendance: 1 },
    players, coaches, counts: { Listed: 0, Marked: 0, Present: 0, Late: 0, Excused: 0, Absent: 0, Guests: 0, CoachesPresent: 0 }, changes: [],
});
const outbox = (more: Partial<OutboxSheet> = {}): OutboxSheet => ({ key: KEY, eventID: 41, date: DAY, title: 'Trening U11', startLocal: `${DAY} 17:00`, allPresentAt: null, marks: [], failed: null, lastTryAt: 0, ...more });

describe('S1: the sheet over the outbox (task 17\'s overlay, moved unchanged)', () => {
    it('a waiting tap wins over the API\'s mark; "Svi prisutni" waiting fills the unmarked on the list, "Ne dolazim" as excused with its reason', () => {
        const s = sheetOf([player(7, { Status: 'present' }), player(8, { Rsvp: 'no', RsvpReason: 'Prehlada' }), player(9), player(10, { OnList: 0, Status: 'late' })]);
        const v = overlay(s, outbox({ allPresentAt: '2026-12-08T16:00:00Z', marks: [{ key: 'm:7', MemberID: 7, Status: 'absent', Reason: '' }] }));
        assert.deepEqual(v.players.map((p) => [p.MemberID, p.shown, p.shownReason, p.unsent]), [[7, 'absent', '', true], [8, 'excused', 'Prehlada', true], [9, 'present', '', true], [10, 'late', '', false]]);
    });
    it('nothing waiting: the API\'s marks; a "Ne dolazim" with no mark is a suggestion', () => {
        const v = overlay(sheetOf([player(7, { Suggest: 'excused', Rsvp: 'no' }), player(8, { Status: 'late', Reason: '' })]), undefined);
        assert.deepEqual(v.players.map((p) => [p.shown, p.suggested, p.unsent]), [[null, true, false], ['late', false, false]]);
    });
    it('a guest tapped here and not back from the API yet is drawn from the tap; a coach\'s waiting tap wins', () => {
        const v = overlay(sheetOf([player(7)], [coach(5), coach(6, { Status: 'present' })]),
            outbox({ marks: [{ key: 'm:99', MemberID: 99, Status: 'present', Guest: 1, label: 'Ana Gost', groupName: 'U13' }, { key: 'c:5', CoachUserID: 5, Status: 'present' }] }));
        assert.deepEqual(v.players.map((p) => [p.MemberID, p.Guest, p.Name, p.GroupName, p.shown]), [[7, 0, 'N7', 'U11', null], [99, 1, 'Ana Gost', 'U13', 'present']]);
        assert.deepEqual(v.coaches.map((c) => [c.UserID, c.shown, c.unsent]), [[5, 'present', true], [6, 'present', false]]);
    });
    it('no sheet yet (offline, never opened): nothing to draw', () => {
        assert.deepEqual(overlay(null, undefined), { players: [], coaches: [] });
    });
});

describe('S2: the counts, "Svi prisutni", each player\'s status in its tone with its word', () => {
    const shown = overlay(sheetOf([
        player(1, { Status: 'present' }), player(2, { Status: 'late' }), player(3, { Status: 'excused', Reason: 'Bolest' }), player(4, { Status: 'absent' }),
        player(5), player(6, { Guest: 1, OnList: 0, Status: 'present' }), player(7, { Guest: 1, OnList: 0, Status: 'absent' }), player(8, { OnList: 0 }),
    ]), undefined).players;
    it('the counts line: the group\'s own marks, the unmarked on the list, the guests who came', () => {
        assert.deepEqual(sheetCounts(shown), { present: 1, late: 1, excused: 1, absent: 1, unmarked: 1, guests: 1 });
    });
    it('"✓ Svi prisutni (n)" is the bottom button only for a writer, only while anyone on the list is unmarked', () => {
        assert.equal(allPresentShown(true, 1), true);
        assert.equal(allPresentShown(true, 0), false);
        assert.equal(allPresentShown(false, 5), false);
    });
    it('the status: its icon, its word, the reason, "nije poslano", absent bad, late warn, a mark good, no mark in words only', () => {
        assert.deepEqual(statusShown({ shown: 'absent', shownReason: '', unsent: false, suggested: false }), { key: 'app:attendance.status.absent', icon: '✗', reason: '', unsent: false, tone: 'bad' });
        assert.deepEqual(statusShown({ shown: 'late', shownReason: '', unsent: true, suggested: false }), { key: 'app:attendance.status.late', icon: '⏱', reason: '', unsent: true, tone: 'warn' });
        assert.deepEqual(statusShown({ shown: 'excused', shownReason: 'Bolest', unsent: false, suggested: false }), { key: 'app:attendance.status.excused', icon: '✉', reason: 'Bolest', unsent: false, tone: 'good' });
        assert.equal(statusShown({ shown: 'present', shownReason: '', unsent: false, suggested: false }).tone, 'good');
        assert.deepEqual(statusShown({ shown: null, shownReason: '', unsent: false, suggested: true }), { key: 'app:attendance.suggestExcused', icon: null, reason: '', unsent: false, tone: null });
        assert.equal(statusShown({ shown: null, shownReason: '', unsent: false, suggested: false }).key, 'app:attendance.unmarked');
    });
    it('the four buttons in the coach\'s order, one tap each; the chosen one filled (Nema in red), the rest the secondary look', () => {
        assert.deepEqual(statusButtons(null).map((b) => [b.status, b.chosen, b.look]), [['present', false, 'secondary'], ['late', false, 'secondary'], ['excused', false, 'secondary'], ['absent', false, 'secondary']]);
        assert.deepEqual(statusButtons('absent').map((b) => b.look), ['secondary', 'secondary', 'secondary', 'danger']);
        assert.deepEqual(statusButtons('late').map((b) => [b.chosen, b.look]), [[false, 'secondary'], [true, 'primary'], [false, 'secondary'], [false, 'secondary']]);
    });
});

describe('S3: the four status buttons -- one row of four where the labels fit, else two rows of two (§6, 11)', () => {
    // Measured in Chrome on 2026-12-08, 600 weight at 16 px, the system font (SF Pro) and Roboto: the widest of the two.
    const MEASURED: Record<string, number> = {
        '✓ Tu': 36.6, Kasni: 43.6, 'Ispričan': 61.4, '✗ Nema': 61, '✓ Here': 54.4, Late: 33.1, Excused: 65.8, '✗ Away': 57.1,
    };
    const HR_LABELS = ['✓ Tu', 'Kasni', 'Ispričan', '✗ Nema'];
    const EN_LABELS = ['✓ Here', 'Late', 'Excused', '✗ Away'];
    // A player's card inside its padding (12 on each side): a 393 pt phone's page is 361 wide (16 on each side), 600 the wide window's column.
    const inner = (window: number) => Math.min(window, 600) - 2 * 16 - 2 * 12;
    it('the label estimate with its margin is never narrower than the label measured, nor far wider', () => {
        for (const [label, w] of Object.entries(MEASURED)) {
            const est = labelWidth(label, 16) * LABEL_MARGIN;
            assert.ok(est >= w, `${label}: ${String(est)} < ${String(w)}`);
            assert.ok(est <= w * 1.3, `${label}: ${String(est)} too wide for ${String(w)}`);
        }
        assert.equal(labelWidth('Kasni', 16 * 1.18) > labelWidth('Kasni', 16), true);
    });
    it('the app\'s own labels are these (the test above measured them)', () => {
        assert.deepEqual(['present', 'late', 'excused', 'absent'].map((s) => (JSON.parse(read('../assets/i18n/app/HR.json')) as { attendance: { short: Record<string, string> } }).attendance.short[s]), HR_LABELS);
        assert.deepEqual(['present', 'late', 'excused', 'absent'].map((s) => (JSON.parse(read('../assets/i18n/app/EN.json')) as { attendance: { short: Record<string, string> } }).attendance.short[s]), EN_LABELS);
    });
    it('a phone (320, 375, 393 pt) at Manja, Srednja and Veća: two rows of two -- four 50 pt buttons with these words need about 400 pt at Srednja', () => {
        for (const w of [320, 375, 393]) {
            for (const [scale, gap] of [[0.88, 9], [1, 10], [1.18, 12]] as const) {
                assert.equal(statusColumns(inner(w), scale, gap, HR_LABELS), 2, `${String(w)} × ${String(scale)}`);
                assert.equal(statusColumns(inner(w), scale, gap, EN_LABELS), 2, `${String(w)} × ${String(scale)} en`);
            }
        }
        // a 430 pt phone: four in a row only at Manja in Croatian (the English "Excused" is wider), two rows at Srednja and Veća
        assert.deepEqual([[0.88, 9], [1, 10], [1.18, 12]].map(([s, g]) => statusColumns(inner(430), s, g, HR_LABELS)), [4, 2, 2]);
        assert.deepEqual([[0.88, 9], [1, 10], [1.18, 12]].map(([s, g]) => statusColumns(inner(430), s, g, EN_LABELS)), [2, 2, 2]);
    });
    it('the wide window\'s 600 pt column (a laptop, a tablet): one row of four at every step', () => {
        for (const [scale, gap] of [[0.88, 9], [1, 10], [1.18, 12]] as const) {
            assert.equal(statusColumns(inner(1280), scale, gap, HR_LABELS), 4);
            assert.equal(statusColumns(inner(1280), scale, gap, EN_LABELS), 4);
        }
    });
    it('the rule itself: four when 4 × (the widest label + its padding) + 3 gaps fit, not measured yet two', () => {
        const need = labelWidth('✗ Nema', 16) * LABEL_MARGIN + STATUS_BUTTON_PAD;
        assert.equal(statusColumns(4 * need + 30, 1, 10, ['✗ Nema']), 4);
        assert.equal(statusColumns(4 * need + 29, 1, 10, ['✗ Nema']), 2);
        assert.equal(statusColumns(0, 1, 10, HR_LABELS), 2);
        assert.equal(statusColumns(Number.NaN, 1, 10, HR_LABELS), 2);
    });
    it('the rows: ✓ Tu · Kasni over Ispričan · ✗ Nema, or the four in one', () => {
        assert.deepEqual(statusRows(['a', 'b', 'c', 'd'], 2), [['a', 'b'], ['c', 'd']]);
        assert.deepEqual(statusRows(['a', 'b', 'c', 'd'], 4), [['a', 'b', 'c', 'd']]);
    });
});

describe('S4: the banner, the facts, the coaches, the change log, the guest\'s search', () => {
    it('the banner: Pošalji sada while taps wait and none is on its way; "Šaljem…" without a button; a refusal offers Odbaci (asking), never Pošalji sada', () => {
        assert.deepEqual(bannerView(undefined, false), { shown: false, line: null, failed: false, sendNow: false, discard: false });
        assert.deepEqual(bannerView(outbox({ marks: [{ key: 'm:7', MemberID: 7, Status: 'late' }] }), false), { shown: true, line: 'unsent', failed: false, sendNow: true, discard: false });
        assert.deepEqual(bannerView(outbox({ allPresentAt: 'x' }), true), { shown: true, line: 'sending', failed: false, sendNow: false, discard: false });
        assert.deepEqual(bannerView(outbox({ marks: [{ key: 'm:7', MemberID: 7, Status: 'late' }], failed: 'Nije na popisu.' }), false), { shown: true, line: 'unsent', failed: true, sendNow: false, discard: true });
        assert.deepEqual(bannerView(outbox({ failed: 'Nije na popisu.' }), false), { shown: true, line: null, failed: true, sendNow: false, discard: true });
    });
    it('the facts: cancelled with its reason; read only with the API\'s reason in the app\'s words; a coach\'s "until"; the board none', () => {
        const my = { CanWrite: 1, WriteCode: 0, IsBoard: 0, Until: '2026-12-15' };
        assert.deepEqual(sheetFacts({ occurrence: { Cancelled: 0, CancelReason: '' }, my }), { cancelled: null, readOnlyKey: null, until: '15.12.' });
        assert.deepEqual(sheetFacts({ occurrence: { Cancelled: 0, CancelReason: '' }, my: { ...my, IsBoard: 1 } }), { cancelled: null, readOnlyKey: null, until: null });
        assert.deepEqual(sheetFacts({ occurrence: { Cancelled: 1, CancelReason: 'Kiša' }, my: { ...my, CanWrite: 0, WriteCode: 117722 } }),
            { cancelled: 'Kiša', readOnlyKey: 'app:attendance.why.cancelled', until: null });
        assert.equal(sheetFacts({ occurrence: null, my: { ...my, CanWrite: 0, WriteCode: 117725 } }).readOnlyKey, 'app:attendance.why.late');
        assert.equal(sheetFacts({ occurrence: null, my: { ...my, CanWrite: 0, WriteCode: 1 } }).readOnlyKey, 'app:attendance.why.other');
        assert.equal(sheetFacts({ occurrence: { Cancelled: 1, CancelReason: '' }, my }).cancelled, '—');
        assert.deepEqual(sheetFacts(null), { cancelled: null, readOnlyKey: null, until: null });
    });
    it('the coaches: the group\'s, anyone present or tapped on the sheet; the club\'s others behind "Ostali treneri kluba"', () => {
        const all = [
            { OfGroup: 1, Status: null, unsent: false, n: 'a' }, { OfGroup: 0, Status: 'present' as const, unsent: false, n: 'b' },
            { OfGroup: 0, Status: null, unsent: true, n: 'c' }, { OfGroup: 0, Status: null, unsent: false, n: 'd' },
        ];
        const g = coachGroups(all);
        assert.deepEqual([g.ofGroup.map((c) => c.n), g.others.map((c) => c.n)], [['a', 'b', 'c'], ['d']]);
    });
    it('Više › Promjene evidencije once the sheet was first saved or has changes; the times as "dd.mm. HH:MM"', () => {
        assert.equal(changesRowShown({ FirstSavedAt: null }, 0), false);
        assert.equal(changesRowShown({ FirstSavedAt: '2026-12-08 17:42:00' }, 0), true);
        assert.equal(changesRowShown({ FirstSavedAt: null }, 2), true);
        assert.equal(dayTime('2026-11-16 18:40:12'), '16.11. 18:40');
    });
    it('the guest\'s search from two characters (as before)', () => {
        assert.equal(guestQueryReady(' a '), false);
        assert.equal(guestQueryReady('Ho'), true);
    });
});

describe('S5: Dolasci -- the answer, Nije poslano, the last 7 days, Brojke dolazaka', () => {
    const NOW = Date.parse('2026-12-08T16:00:00Z');
    const ev = (id: number, day: string, start: string, more: Partial<RecentEventLike> = {}): RecentEventLike =>
        ({ EventID: id, OccurDate: day, StartLocal: `${day} ${start}`, StartUtc: new Date(Date.parse(`${day}T${start}:00+01:00`)).toISOString(), Cancelled: 0, AttMarked: 0, AttCanWrite: 1, Listed: 14, ...more });
    it('Nije poslano: every sheet with taps on this phone or refused; the answer says so first, else the last 7 days', () => {
        const sheets: OutboxSheets = {
            a: outbox({ key: 'a', marks: [{ key: 'm:1', MemberID: 1, Status: 'late' }] }), b: outbox({ key: 'b' }), c: outbox({ key: 'c', failed: 'Ne.' }),
        };
        assert.deepEqual(waitingSheets(sheets).map((s) => s.key), ['a', 'c']);
        assert.deepEqual(dolasciAnswer(2, 4), { kind: 'unsent', n: 2 });
        assert.deepEqual(dolasciAnswer(0, 4), { kind: 'recent', n: 4 });
        assert.deepEqual([1, 2, 4, 5, 11, 21].map(recentKey), [
            'app:attendance.answerRecentOne', 'app:attendance.answerRecentMany', 'app:attendance.answerRecentMany', 'app:attendance.answerRecentMany',
            'app:attendance.answerRecentMany', 'app:attendance.answerRecentOne']);
    });
    it('the last 7 days as before: held, begun or within two hours, the newest first; a cancelled or a later one not', () => {
        const rows = [ev(1, '2026-12-02', '17:00'), ev(2, '2026-12-07', '17:00', { Cancelled: 1 }), ev(3, '2026-12-08', '16:30'), ev(4, '2026-12-08', '20:00'), ev(5, '2026-12-09', '17:00')];
        assert.deepEqual(recentRows(rows, '2026-12-08', NOW).map((e) => e.EventID), [3, 1]);
        assert.deepEqual(recentRows(rows, '2026-12-08', Date.parse('2026-12-08T17:30:00Z')).map((e) => e.EventID), [4, 3, 1]);
    });
    it('a row\'s value: "Evidentirano: n od m" (good) or not taken (warn), read only, not sent', () => {
        assert.deepEqual(recentValue(ev(1, DAY, '16:30', { AttMarked: 12 }), {}), { marked: 12, of: 14, tone: 'good', readOnly: false, unsent: false });
        assert.deepEqual(recentValue(ev(41, DAY, '16:30', { AttCanWrite: 0, AttMarked: null }), { [KEY]: outbox({ allPresentAt: 'x' }) }), { marked: null, of: 14, tone: 'warn', readOnly: true, unsent: true });
    });
    it('Brojke dolazaka: this month from its 1st, the season from its start but at most a year back', () => {
        assert.equal(periodFrom('month', DAY, '2026-09-01'), '2026-12-01');
        assert.equal(periodFrom('season', DAY, '2026-09-01'), '2026-09-01');
        assert.equal(periodFrom('season', DAY, '2024-09-01'), '2025-12-08');
        assert.equal(periodFrom('season', DAY, null), '2025-12-08');
    });
    it('Grupa: with more than one group; a line\'s numbers (present and late of all but the excused); a coach\'s hours', () => {
        assert.deepEqual([0, 1, 2].map(groupRowShown), [false, false, true]);
        assert.deepEqual(statsNumbers({ Present: 15, Late: 3, Excused: 1, Absent: 2, Guest: 1, Percent: 90 }), { came: 18, of: 20, percent: 90, excused: 1, guest: 1 });
        assert.equal(coachHours(1080), 18);
        assert.equal(coachHours(95), 1.6);
    });
});

describe('S6: the screens\' sources -- the same taps, one medical read, Odbaci asking, the blocks, the testIDs', () => {
    const sheet = code('screens/AttendanceSheetScreen/index.tsx');
    const list = code('screens/KlubAttendanceScreen/index.tsx');
    const app = code('App.tsx');
    it('THE SAME TAPS INTO THE SAME OUTBOX: add + flush per tap, "Svi prisutni" as allPresentAt, the restart\'s hold, the pull sends too', () => {
        assert.match(sheet, /const tapAll = \(\) => \{ add\(meta, \{ allPresentAt: tapNow\(\) \}\); void flush\(\); \};/);
        assert.match(sheet, /useHoldRestart\(true\);/);
        assert.match(sheet, /void Promise\.all\(\[load\(\), flush\(\)\]\)/);
        assert.equal(count(sheet, /\badd\(meta, /g), 6, 'Svi prisutni, a status, a reason, a coach, a guest, a scanned card (task 78)');
        assert.equal(count(sheet, /void flush\(\);/g), 6);
        assert.match(sheet, /if \(o\.kind !== 'yes'\) return;\s+add\(meta, \{ mark: scanMark\(o, tapNow\(\)\) \}\);\s+void flush\(\);/);
    });
    it('ONE MEDICAL READ PER OPENING: useMedicalIcons once, by the occurrence; never again on a pull, the bump or a timer', () => {
        assert.equal(count(sheet, /useMedicalIcons\(/g), 1);
        assert.match(sheet, /const medical = useMedicalIcons\(\{ eventID, date \}\);/);
        assert.doesNotMatch(sheet, /medical\.reload|setInterval|setTimeout/);
        assert.doesNotMatch(list, /useMedicalIcons|medicalService/);
    });
    it('the 🩺 dot with its word (MEDICAL_STATUS_KEY) where the role sees it, grey and wordless where not', () => {
        assert.match(sheet, /<MedicalDot row=\{m\} testID=\{`\$\{id\}-medical`\} \/>\s*\{m \? \(/);
        assert.match(sheet, /\{t\(MEDICAL_STATUS_KEY\[m\.Status\]\)\}/);
    });
    it('ODBACI ASKS ON THE PAGE (an Ask level): the banner\'s Odbaci opens it, only its answer discards; Dolasci discards nothing', () => {
        assert.match(sheet, /testID="attendance-discard"/);
        assert.match(sheet, /onPress=\{\(\) => setPage\('discard'\)\} testID="attendance-discard"/);
        assert.equal(count(sheet, /\bdiscard\(key\)/g), 1);
        assert.match(sheet, /const doDiscard = \(\) => \{ discard\(key\); void load\(\); closePage\(\); \};/);
        assert.match(sheet, /<Ask[^]*question=\{t\('attendance\.discardTitle'\)\}[^]*testID: 'attendance-discard-ok'/);
        assert.doesNotMatch(list, /\bdiscard\b/);
        assert.doesNotMatch(sheet + list, /appAlert/);
    });
    it('"✓ Svi prisutni" is the page\'s bottom button; the statuses inCard BottomButtons; the reason a 50 pt field; no TouchableOpacity, no literal font size', () => {
        assert.match(sheet, /bottom=\{allPresentShown\(canWrite, counts\.unmarked\)\s*\? <BottomButton label=\{`✓ \$\{t\('attendance\.allPresent', \{ n: counts\.unmarked \}\)\}`\} onPress=\{tapAll\} testID="attendance-all" \/>/);
        assert.match(sheet, /placement="inCard" beside=\{statusAction\(p, r\[0\], id\)\} \{\.\.\.statusAction\(p, r\[1\], id\)\}/);
        assert.match(sheet, /statusColumns\(listWidth - 2 \* PLAYER_PAD, fontScale, sizes\.gap, labels\)/);
        assert.match(sheet, /minHeight: sizes\.heights\.bottomButton/);
        for (const s of [sheet, list]) {
            assert.doesNotMatch(s, /TouchableOpacity|fontSize: \d|height: \d/);
        }
    });
    it('the guest\'s search, the change log, the question: inner levels of the sheet (the search autofocused); Dolasci\' Brojke and Koja grupa? nested levels', () => {
        assert.match(sheet, /<SwipeBackWrapper parent=\{sheetLevel\} onBack=\{closePage\}>/);
        assert.match(sheet, /autoFocus/);
        assert.match(list, /<SwipeBackWrapper parent=\{mainLevel\} onBack=\{back\}>/);
        assert.match(list, /<Segment options=\{\[\['month', t\('attendance\.periodMonth'\)\], \['season', t\('attendance\.periodSeason'\)\]\]\}/);
    });
    it('the testIDs the UI scripts and webShot drive stay on what does the same thing', () => {
        for (const id of ['attendance-screen', 'attendance-all', 'attendance-counts', 'attendance-unsent', 'attendance-send-now', 'attendance-discard', 'attendance-failed',
            'attendance-error', 'attendance-offline', 'attendance-occurrence', 'attendance-readonly', 'attendance-players', 'attendance-coaches', 'attendance-coaches-more',
            'attendance-guest-add', 'attendance-guest-form', 'attendance-guest-q', 'attendance-guest-find', 'attendance-changes']) {
            assert.match(sheet, new RegExp(`testID="${id}"`), id);
        }
        assert.match(sheet, /const id = `attendance-player-\$\{String\(p\.MemberID\)\}`;[^]*testID=\{id\}/);
        for (const id of ['attendance-coach-', 'attendance-guest-']) assert.match(sheet, new RegExp(`testID=\\{\`${id}`), id);
        for (const id of ['-status', '-medical', '-reason', '-reason-save']) assert.match(sheet, new RegExp(`testID=\\{\`\\$\\{id\\}${id}\``), id);
        assert.match(sheet, /testID: `\$\{id\}-\$\{b\.status\}`/);
        for (const id of ['klub-attendance-screen', 'klub-attendance-unsent', 'klub-attendance-send-now', 'klub-attendance-groups', 'klub-attendance-players', 'klub-attendance-period', 'klub-attendance-coaches']) {
            assert.match(list, new RegExp(`testID="${id}"`), id);
        }
        for (const id of ['klub-attendance-sheet-', 'klub-attendance-player-', 'klub-attendance-group-']) assert.match(list, new RegExp(`testID=\\{\`${id}`), id);
        // e2eTask17ui opens Više › Brojke dolazaka before the period's Segment (the numbers moved one tap deeper), once the last 7
        // days' row is drawn: a covered level is frozen, so a row that arrives under Brojke shows only on the way back
        assert.match(read('../../../api/bin/e2eTask17ui.sh'),
            /\$\(w "klub-attendance-sheet-\$EV-\$TODAY" 30000\),\$\(w klub-attendance-numbers 30000\),\$\(c klub-attendance-numbers\),\$\(w klub-attendance-period-season 30000\)/);
    });
    it('AppContent hands both their Što je ovo? (a push) and the help', () => {
        assert.match(app, /<AttendanceSheetScreen eventID=\{s\.eventID\} date=\{s\.date\} onClose=\{popScreen\} onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>/);
        assert.match(app, /<KlubAttendanceScreen[^]*?onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s*onOpenHelp=\{onOpenHelp\}/);
    });
    it('the new words in both languages, "vi", one form for every number', () => {
        for (const k of ['discardTitle', 'discardBody', 'refused', 'factCancelled', 'factReadOnly', 'factUntil', 'coachesHint', 'guestHint', 'changesRow', 'changesHeading',
            'changesNone', 'answerRecentOne', 'answerRecentMany', 'answerUnsent', 'answerUnsentLine', 'numbersRow', 'hoursN']) {
            assert.ok(HR.attendance[k] && EN.attendance[k], k);
        }
        assert.equal(HR.attendance.discardTitle, 'Odbaciti neposlane dodire?');
        assert.equal(HR.attendance.discardBody, 'Dodiri koje poslužitelj nije primio brišu se s ovog telefona.');
        for (const gone of ['cancelled', 'until', 'coachLine', 'changesTitle', 'changeLine']) assert.equal(HR.attendance[gone], undefined, gone);
    });
});
