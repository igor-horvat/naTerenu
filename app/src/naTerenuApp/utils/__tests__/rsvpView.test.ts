import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    NO_REASON_IDS, REASON_MAX, REASON_MIN, answerLine, deadlineState, noTapAction, reasonReady, replyGroups, replyWord, rsvpButtonsShow,
    type RsvpLike,
} from '../rsvpView';

/**
 * Task 49 (docs/LAYOUT-ONE-HAND.md §2 "Raspored and Termin", §6 questions 7 and 8): Dolazim · Ne dolazim as utils/rsvpView.ts
 * rules them -- when the buttons show, when Ne dolazim asks a reason (Zašto ne dolazi?, its page), what the answer line says
 * before and after the deadline, the staff's list in its order. Who may answer is the API's (`CanAnswer`, `CanAnswerStaff`):
 * these rules only read it. The callers are held to the rules by their sources.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);

const row = (p: Partial<RsvpLike> = {}): RsvpLike => ({
    RsvpOn: 1, Cancelled: 0, CanAnswer: 1, Answer: null, Reason: null, ByName: null, ByLevel: null, DeadlineUtc: '2026-12-09T14:00:00.000Z', ...p,
});

describe('Dolazim · Ne dolazim (task 49): when the buttons show', () => {
    it('while the API lets me answer an occurrence that asks who comes and is not cancelled', () => {
        assert.equal(rsvpButtonsShow(row()), true);
        // MySQL's flags as strings too.
        assert.equal(rsvpButtonsShow(row({ RsvpOn: '1' as unknown as number, CanAnswer: '1' as unknown as number })), true);
    });
    it('not after the deadline (the API: CanAnswer 0), not on a cancelled one, not when nobody is asked', () => {
        assert.equal(rsvpButtonsShow(row({ CanAnswer: 0 })), false);
        assert.equal(rsvpButtonsShow(row({ Cancelled: 1 })), false);
        assert.equal(rsvpButtonsShow(row({ RsvpOn: 0 })), false);
    });
    it('an answer given keeps the buttons (it can be changed, never cleared)', () => {
        assert.equal(rsvpButtonsShow(row({ Answer: 'no', Reason: 'Bolest' })), true);
    });
});

describe('Ne dolazim: a reason only where the event asks one (§6, 8)', () => {
    it('sends at once without a reason, opens Zašto ne dolazi? with one', () => {
        assert.equal(noTapAction(0), 'send');
        assert.equal(noTapAction(false), 'send');
        assert.equal(noTapAction(null), 'send');
        assert.equal(noTapAction(1), 'ask');
        assert.equal(noTapAction('1'), 'ask');
        assert.equal(noTapAction(true), 'ask');
    });
    it('a typed reason from two characters (as before), the field holds 300', () => {
        assert.equal(REASON_MIN, 2);
        assert.equal(REASON_MAX, 300);
        assert.equal(reasonReady(''), false);
        assert.equal(reasonReady(' a '), false);
        assert.equal(reasonReady('ab'), true);
        assert.equal(reasonReady('  Prehlada  '), true);
    });
    it('Bolest · Škola · Putujemo in their order, each with its words in HR and EN', () => {
        assert.deepEqual([...NO_REASON_IDS], ['ill', 'school', 'away']);
        const events = code('utils/events.ts');
        assert.match(events, /NO_REASON_KEYS = \['app:events\.reason\.ill', 'app:events\.reason\.school', 'app:events\.reason\.away'\]/);
        for (const lang of ['HR', 'EN'] as const) for (const id of NO_REASON_IDS) assert.ok(lookup(locale(lang), `events.reason.${id}`), `${lang} ${id}`);
        assert.equal(lookup(locale('HR'), 'events.reasonAsk'), 'Zašto ne dolazi? (klub to traži)');
        assert.equal(lookup(locale('HR'), 'events.reasonOther'), 'Drugi razlog');
        assert.equal(lookup(locale('HR'), 'events.noSend'), 'Pošalji: ne dolazi');
    });
});

describe('the answer line, before and after the deadline', () => {
    it('who answered what, the same before and after the deadline', () => {
        assert.deepEqual(answerLine(row({ Answer: 'yes', ByName: 'Ana Horvat', ByLevel: 'full' })), { kind: 'yes', by: { name: 'Ana Horvat', level: 'full' } });
        assert.deepEqual(answerLine(row({ Answer: 'yes', CanAnswer: 0, ByName: 'Ana Horvat', ByLevel: 'full' })), { kind: 'yes', by: { name: 'Ana Horvat', level: 'full' } });
        assert.deepEqual(answerLine(row({ Answer: 'no', Reason: ' Bolest ', ByName: 'Marija', ByLevel: 'helper' })), { kind: 'no', reason: 'Bolest', by: { name: 'Marija', level: 'helper' } });
        assert.deepEqual(answerLine(row({ Answer: 'no', Reason: null })), { kind: 'no', reason: '', by: null });
    });
    it('no answer: until when I may (before), the deadline passed (after)', () => {
        assert.deepEqual(answerLine(row()), { kind: 'open', deadlineUtc: '2026-12-09T14:00:00.000Z' });
        assert.deepEqual(answerLine(row({ CanAnswer: 0 })), { kind: 'closed' });
    });
    it('no line on a cancelled occurrence or one that asks nobody', () => {
        assert.deepEqual(answerLine(row({ Cancelled: 1, Answer: 'yes' })), { kind: 'none' });
        assert.deepEqual(answerLine(row({ RsvpOn: 0 })), { kind: 'none' });
    });
    it('Termin\'s fact: "Odgovorite do" before, "Rok za odgovor je prošao" after (before task 49 it said "Odgovorite do" after it too)', () => {
        const at = Date.parse('2026-12-09T14:00:00.000Z');
        assert.equal(deadlineState('2026-12-09T14:00:00.000Z', at - 1), 'open');
        assert.equal(deadlineState('2026-12-09T14:00:00.000Z', at), 'passed');
        assert.equal(deadlineState('2026-12-09T14:00:00.000Z', at + 60_000), 'passed');
        assert.equal(deadlineState('', at), null);
        assert.equal(deadlineState(null, at), null);
        assert.equal(deadlineState('nonsense', at), null);
        assert.equal(lookup(locale('HR'), 'events.deadlinePassed'), 'Rok za odgovor je prošao');
        assert.ok(lookup(locale('EN'), 'events.deadlinePassed'));
    });
});

describe('the staff\'s list (Tko dolazi)', () => {
    it('the answer in words; nobody can answer in the app only where the API says so', () => {
        assert.equal(replyWord({ Answer: 'yes' }), 'yes');
        assert.equal(replyWord({ Answer: 'no', Reachable: 0 }), 'no');
        assert.equal(replyWord({ Answer: null, Reachable: 1 }), 'none');
        assert.equal(replyWord({ Answer: null, Reachable: 0 }), 'unreachable');
        assert.equal(replyWord({ Answer: null }), 'none');
    });
    it('Bez odgovora first, then Ne dolaze, then Dolaze; the API\'s order inside each', () => {
        const rows = [
            { MemberID: 1, Answer: 'yes' as const }, { MemberID: 2, Answer: null }, { MemberID: 3, Answer: 'no' as const },
            { MemberID: 4, Answer: null }, { MemberID: 5, Answer: 'yes' as const },
        ];
        const g = replyGroups(rows);
        assert.deepEqual(g.pending.map((r) => r.MemberID), [2, 4]);
        assert.deepEqual(g.no.map((r) => r.MemberID), [3]);
        assert.deepEqual(g.yes.map((r) => r.MemberID), [1, 5]);
    });
});

describe('the callers keep to the rules (their sources)', () => {
    const buttons = code('components/RsvpButtons/index.tsx');
    const card = code('components/EventCard/index.tsx');

    it('RsvpButtons: one inCard pair of 50 pt (BottomButton), Ne dolazim through noTapAction, the reason a page, never the old box', () => {
        assert.match(buttons, /<BottomButton\s+placement="inCard"\s+beside=\{\{/);
        assert.match(buttons, /if \(noTapAction\(reasonNeeded\) === 'ask'\) \{/);
        assert.match(buttons, /onAskReason\(\{ eventID, date, memberID, about: about \?\? '', testID, onDone \}\)/);
        assert.doesNotMatch(buttons, /TouchableOpacity|compact|setAsking|fontSize: \d/);
        // Zašto ne dolazi?: a Choice per quick reason that sends at once, the typed one through reasonReady, Pošalji at the bottom.
        assert.match(buttons, /NO_REASON_IDS\.map\(\(id, i\) => \(\s*<Choice key=\{id\} label=\{t\(NO_REASON_KEYS\[i\]\)\} disabled=\{!!sending\} onPress=\{\(\) => void send\(id, t\(NO_REASON_KEYS\[i\]\)\)\}/);
        assert.match(buttons, /const ready = reasonReady\(typed\);/);
        assert.match(buttons, /if \(r\.success\) \{ ask\.onDone\?\.\('no', why\); onBack\(\); \}\s*else setError\(r\.error \?\? t\('events\.replyFailed'\)\);/);
        // The testIDs e2eTask16ui drives on the page: the typed reason and Pošalji.
        assert.match(buttons, /testID=\{`\$\{ask\.testID\}-reason`\}/);
        assert.match(buttons, /testID=\{`\$\{ask\.testID\}-send`\}/);
    });

    it('EventCard: the buttons by rsvpButtonsShow, the line by answerLine, the name always in words (the Tile\'s person)', () => {
        assert.match(card, /\{rsvpButtonsShow\(row\) \? \(/);
        assert.match(card, /const line = answerLine\(row\);/);
        assert.match(card, /person=\{\{ name, color \}\}/);
        assert.doesNotMatch(card, /showPerson/);
        for (const id of ['`${id}-open`', '`${id}-cancelled`', '`${id}-answer`', '`${id}-rsvp`']) assert.ok(card.includes(id), id);
    });

    it('every screen with the buttons hosts Zašto ne dolazi? as its inner level', () => {
        // Početna: one of its pages; Raspored: its tab's level; Termin: one of its steps; Moja djeca: over the child.
        const home = code('screens/HomeScreen/index.tsx');
        assert.match(home, /onAskReason=\{\(ask\) => setPage\(\{ kind: 'reason', ask \}\)\}/);
        assert.match(home, /case 'reason':\s*return <RsvpReasonPage ask=\{p\.ask\} onBack=\{closePage\} \/>;/);
        const schedule = code('screens/ScheduleScreen/index.tsx');
        assert.match(schedule, /const reason = useRsvpReason\(\);/);
        assert.match(schedule, /<SwipeBackWrapper parent=\{scheduleLevel\} onBack=\{reason\.close\}>\s*\{reason\.page \? <View style=\{styles\.container\} onAccessibilityEscape=\{reason\.close\}>/);
        assert.match(schedule, /onAskReason=\{reason\.open\}/);
        const event = code('screens/EventScreen/index.tsx');
        assert.match(event, /const askReason = \(ask: RsvpReasonAsk\) => push\(\{ kind: 'reason', ask \}\);/);
        assert.match(event, /case 'reason':\s*return <RsvpReasonPage ask=\{s\.ask\} onBack=\{back\} \/>;/);
        const children = code('screens/ChildrenScreen/index.tsx');
        assert.match(children, /const rsvpReason = useRsvpReason\(\);/);
        assert.match(children, /if \(rsvpReason\.ask\) \{ rsvpReason\.close\(\); return; \}/);
        assert.match(children, /onAskReason=\{rsvpReason\.open\}/);
        assert.match(code('components/ChildOverview/index.tsx'), /onAskReason=\{onAskReason\}/);
    });
});
