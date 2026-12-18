import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    cancelAsksScope, cancelCall, cancelDefaultScope, cancelsWholeSeries, eventView, restoreCall, restoresWholeSeries, type EventViewInput,
} from '../eventView';

/**
 * Task 49 (docs/LAYOUT-ONE-HAND.md §2 "Raspored and Termin", Appendix A.5): Termin's parts as utils/eventView.ts places them, for
 * exactly the people who saw them before -- the writer's rows under Više (`my.CanWrite`), the staff's list behind the Tko dolazi
 * tile (`my.CanSeeReplies`: its counts arrive only then, with a day), the sheet's tile on the day, my members' buttons; the
 * cancel's, the restore's and the delete's calls as before. And the screen's source: the medical dots read ONCE per opening of
 * Termin, as before (a look the API logs), never on a socket event.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

const base: EventViewInput = {
    hasDay: true, rsvpOn: true, cancelled: false, canWrite: false, hasReplies: false, answered: null, dayCame: false, mine: 0, upcoming: 0,
};

describe('Termin\'s parts (task 49), each for whom it showed before', () => {
    it('a parent with a child on the list: Dolazi li?; nothing of the staff\'s, nothing under Više', () => {
        const v = eventView({ ...base, mine: 1 });
        assert.equal(v.mine, true);
        assert.equal(v.whoComes, false);
        assert.equal(v.attendance, false);
        assert.deepEqual(v.more, []);
    });

    it('opened without a day (an alert): Sljedeći termini, no Dolazi li?, no list', () => {
        const v = eventView({ ...base, hasDay: false, mine: 2, upcoming: 3, hasReplies: true, answered: 0 });
        assert.equal(v.upcoming, true);
        assert.equal(v.mine, false);
        assert.equal(v.whoComes, false);
        assert.equal(eventView({ ...base, hasDay: false, upcoming: 0 }).upcoming, false);
    });

    it('the staff with the list (CanSeeReplies): the Tko dolazi tile; the sheet\'s tile on the day, never on a cancelled one', () => {
        const before = eventView({ ...base, hasReplies: true, answered: 2 });
        assert.equal(before.whoComes, true);
        assert.equal(before.attendance, false);
        assert.equal(before.attendanceLater, true);
        const onDay = eventView({ ...base, hasReplies: true, answered: 2, dayCame: true });
        assert.equal(onDay.attendance, true);
        assert.equal(onDay.attendanceLater, false);
        // Cancelled: no sheet and (since task 49) no "it opens on the day" either.
        const off = eventView({ ...base, hasReplies: true, answered: 2, dayCame: true, cancelled: true });
        assert.equal(off.attendance, false);
        assert.equal(off.attendanceLater, false);
        // Without the list (a coach of another group, the treasurer): neither.
        assert.equal(eventView({ ...base, dayCame: true }).attendance, false);
    });

    it('a writer (CanWrite): Uredi termin, Otkaži termin; cancelled Vrati termin instead; Obriši only with a day and nobody answered', () => {
        assert.deepEqual(eventView({ ...base, canWrite: true, hasReplies: true, answered: 3 }).more, ['edit', 'cancel']);
        assert.deepEqual(eventView({ ...base, canWrite: true, hasReplies: true, answered: 0 }).more, ['edit', 'cancel', 'delete']);
        assert.deepEqual(eventView({ ...base, canWrite: true, hasReplies: true, answered: 0, cancelled: true }).more, ['edit', 'restore', 'delete']);
        // No counts (without a day): never Obriši, as before.
        assert.deepEqual(eventView({ ...base, hasDay: false, canWrite: true }).more, ['edit', 'cancel']);
        // Not a writer: nothing, whatever else.
        assert.deepEqual(eventView({ ...base, hasReplies: true, answered: 0, cancelled: true }).more, []);
    });

    it('Što je ovo?: no RSVP, the sheet later, the cancel\'s hint for whom may cancel', () => {
        assert.equal(eventView({ ...base, rsvpOn: false }).noRsvp, true);
        assert.equal(eventView(base).noRsvp, false);
        assert.equal(eventView({ ...base, canWrite: true }).cancelHint, true);
        assert.equal(eventView({ ...base, canWrite: true, cancelled: true }).cancelHint, false);
        assert.equal(eventView(base).cancelHint, false);
    });
});

describe('the writer\'s calls, as before task 49', () => {
    it('Otkaži: a series with a day asks the scope, Samo ovaj termin preselected', () => {
        assert.equal(cancelAsksScope(true, true), true);
        assert.equal(cancelDefaultScope(true, true), 'one');
        assert.equal(cancelAsksScope(true, false), false);
        assert.equal(cancelDefaultScope(true, false), 'all');
        assert.equal(cancelAsksScope(false, true), false);
        assert.equal(cancelDefaultScope(false, true), 'all');
    });
    it('without a day a series is cancelled whole, and the question says so (before task 49 without a word)', () => {
        assert.equal(cancelsWholeSeries(true, false), true);
        assert.equal(cancelsWholeSeries(true, true), false);
        assert.equal(cancelsWholeSeries(false, false), false);
    });
    it('what POST /cancel gets', () => {
        assert.deepEqual(cancelCall(true, 'one', '2026-12-09'), { scope: 'one', date: '2026-12-09' });
        assert.deepEqual(cancelCall(true, 'following', '2026-12-09'), { scope: 'following', date: '2026-12-09' });
        assert.deepEqual(cancelCall(true, 'all', '2026-12-09'), { scope: 'all', date: null });
        assert.deepEqual(cancelCall(false, 'one', '2026-12-09'), { scope: 'all', date: null });
        assert.deepEqual(cancelCall(true, 'all', null), { scope: 'all', date: null });
    });
    it('what POST /restore gets: the whole event unless one occurrence of a series was cancelled', () => {
        assert.deepEqual(restoreCall(false, false, '2026-12-09'), { scope: 'all', date: null });
        assert.deepEqual(restoreCall(true, true, '2026-12-09'), { scope: 'all', date: null });
        assert.deepEqual(restoreCall(true, false, '2026-12-09'), { scope: 'one', date: '2026-12-09' });
        assert.equal(restoresWholeSeries(true, true, '2026-12-09'), true);
        assert.equal(restoresWholeSeries(true, false, '2026-12-09'), false);
        assert.equal(restoresWholeSeries(false, false, '2026-12-09'), false);
    });
});

describe('Termin\'s source (screens/EventScreen)', () => {
    const src = code('screens/EventScreen/index.tsx');

    it('the medical dots: ONE read when Termin opens with the list, keyed by the occurrence (never on bump); the page only draws them', () => {
        assert.equal(count(src, /useMedicalIcons\(/g), 1);
        assert.match(src, /const medicalOn = !!data\?\.replies && data\.replies\.length > 0;\s*const medical = useMedicalIcons\(medicalOn && occ \? \{ eventID, date: occ\.OccurDate \} : null\);/);
        assert.doesNotMatch(src, /medical\.reload|useMedicalService|useOnTopAgain/);
        // The hook reads once per key: a socket's bump re-reads the event, not the dots.
        const hook = code('hooks/useMedicalIcons.ts');
        assert.match(hook, /useEffect\(\(\) => \{ void reload\(\); \}, \[reload\]\);/);
        assert.match(hook, /\}, \[key\]\);/);
    });

    it('what is drawn follows eventView; the questions are asked on the page (Ask), no appAlert', () => {
        assert.match(src, /const view = eventView\(\{/);
        assert.match(src, /hasReplies: !!data\?\.counts,/);
        assert.match(src, /canWrite: !!data\?\.my\.CanWrite,/);
        assert.doesNotMatch(src, /appAlert|kind: 'text', id: 'edit'/);
        assert.equal(count(src, /<Ask\b/g), 2);
        assert.match(src, /const call = cancelCall\(series, scope, date \?\? null\);/);
        assert.match(src, /const call = restoreCall\(series, !!ev\.CancelledAt, date \?\? null\);/);
        // The staff's answer-for buttons only with CanAnswerStaff; my members' with their CanAnswer.
        assert.match(src, /\{data\?\.my\.CanAnswerStaff && occ \? \(\s*<RsvpButtons /);
        assert.match(src, /canAnswer=\{m\.CanAnswer === 1\}/);
    });

    it('the testIDs e2eTask16ui drives, each on the element that does the same thing', () => {
        for (const id of ['"event-replies-open"', '"event-replies"', '"event-counts"', '`event-reply-${String(r.MemberID)}`', '"event-cancel"',
            '"event-cancel-reason"', '"event-cancel-next"', '"event-cancel-scope"', '`event-cancel-scope-${x}`', '"event-cancel-ok"',
            '"event-done"', '\'event-cancelled\'', '"event-attendance"', '"event-edit"', '"event-restore"', '"event-delete"']) {
            assert.ok(src.includes(id), id);
        }
        const e2e = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask16ui.sh'), 'utf8');
        for (const id of ['event-replies-open', 'event-cancel-next', 'event-cancel-scope', 'event-cancel-scope-one', 'event-cancel-ok', 'event-done', 'event-cancelled']) {
            assert.ok(e2e.includes(id), `e2eTask16ui: ${id}`);
        }
    });
});
