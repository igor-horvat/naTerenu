/**
 * The offline attendance queue (task 35; utils/attendanceOutbox.ts, kept by stores/useAttendanceOutboxStore.ts and sent
 * by hooks/useAttendanceOutbox.ts; PLAN §4.8 step 2, task 17). THE SERVER HERE IS THE API'S OWN RULE: attendanceRules.ts'
 * applyMarks -- AttendanceSave's twin, which `npx jest attendance.db` holds to the procedure on 400 random taps -- behind
 * a fake PUT /events/:id/attendance that can lose its answer, be out of reach, or refuse. So: A BATCH SENT TWICE CHANGES
 * NOTHING (the answer lost, the same taps again: 'same', no change logged, the sheet as it was); no answer keeps the taps
 * and tries nothing else; a tap made while one is on its way stays and goes right after; an offline phone's older tap
 * loses to a newer one ('stale'); a refusal keeps the sentence and is not sent again. And the queue's own rules: one mark
 * per person, "Svi prisutni" once, the cache of 20.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { AttendanceSaveAnswer, AttendanceSaveBody, AttendanceSheet, AttendanceStatus } from '@library/services/attendanceService';
import type { ApiResponse } from '@library/types';

import { applyMarks, normTappedAt, type AttendanceChangeLog, type SheetRow } from '../../../../../api/src/modules/core/attendance/attendanceRules';
import {
    addTap, CACHE_MAX, createOutboxFlush, failSheet, pendingCount, rememberSheet, saveBody, takeSent, triedSheet,
    type OutboxIO, type OutboxSheets, type OutboxState, type PendingMark,
} from '../attendanceOutbox';
import { sheetKey } from '../attendance';

const EVENT = 41;
const DAY = '2026-11-20';
const KEY = sheetKey(EVENT, DAY);
const META = { key: KEY, eventID: EVENT, date: DAY, title: 'Trening U11', startLocal: `${DAY} 17:00` };
/** The occurrence's list: Luka, Ema, Petar (MemberIDs 7, 8, 9). */
const LISTED = ['m:7', 'm:8', 'm:9'];
const at = (hhmmss: string) => `${DAY}T${hhmmss}.000Z`;
const tap = (MemberID: number, Status: AttendanceStatus, TappedAt: string, label?: string): PendingMark =>
    ({ key: `m:${MemberID}`, MemberID, Status, TappedAt, ...(label ? { label } : {}) });

/** PUT /events/:id/attendance over the API's applyMarks. `mode` is what the next request meets. */
function fakeApi() {
    const rows = new Map<string, SheetRow>();
    const changes: AttendanceChangeLog[] = [];
    const calls: AttendanceSaveBody[] = [];
    const api = {
        rows, changes, calls,
        mode: 'online' as 'online' | 'lostAnswer' | 'offline' | 'refuse',
        refuseMember: 0,
        /** Runs while a request is on its way (a tap made meanwhile). */
        during: null as null | (() => void),
        save: async (eventID: number, body: AttendanceSaveBody): Promise<ApiResponse<AttendanceSaveAnswer>> => {
            assert.equal(eventID, EVENT);
            calls.push(JSON.parse(JSON.stringify(body)) as AttendanceSaveBody);
            const d = api.during; api.during = null; d?.();
            await new Promise((r) => setImmediate(r));
            if (api.mode === 'offline') return { success: false, error: 'Nema veze s poslužiteljem.', unreachable: true };
            if (api.mode === 'refuse') return { success: false, error: 'Evidenciju trener može mijenjati 7 dana.', errorCode: '117725' };
            const refusedIdx = body.Marks.findIndex((m) => m.MemberID === api.refuseMember);
            const marks = body.Marks.filter((_, i) => i !== refusedIdx).map((m) => ({
                key: m.MemberID ? `m:${m.MemberID}` : `c:${String(m.CoachUserID)}`, Status: m.Status, Reason: m.Reason, Guest: m.Guest,
                TappedAt: normTappedAt(m.TappedAt) ?? '2026-11-20 23:59:59.000',
            }));
            const out = applyMarks(rows, { allPresentAt: normTappedAt(body.AllPresentAt), listed: LISTED, marks, now: '2026-11-21 00:00:00.000' });
            changes.push(...out.changes);
            const results: AttendanceSaveAnswer['results'] = [];
            let j = 0;
            body.Marks.forEach((_, i) => results.push(i === refusedIdx ? { Idx: i + 1, Result: 'refused', Code: 117726 } : { Idx: i + 1, Result: out.outcomes[j++], Code: 0 }));
            const answer: AttendanceSaveAnswer = {
                results, saved: { AllPresentNew: out.allPresentNew, New: out.outcomes.filter((o) => o === 'new').length, Changed: out.changes.length },
                sheet: { players: [] } as unknown as AttendanceSheet,
            };
            if (api.mode === 'lostAnswer') return { success: false, error: 'Zahtjev je trajao predugo.', unreachable: true };
            return { success: true, data: answer };
        },
        snapshot: () => JSON.stringify([...rows.entries()].sort()),
    };
    return api;
}

/** The store, in memory, with the module's own reducers (what useAttendanceOutboxStore does, without persisting). */
function memoryStore() {
    const s = { sheets: {} as OutboxSheets, sending: {} as Record<string, boolean>, cache: {} as Record<string, unknown>, now: 1_000 };
    const state = (): OutboxState => ({
        sheets: s.sheets,
        setSending: (key, on) => { s.sending[key] = on; },
        sent: (key, all, marks) => { s.sheets = takeSent(s.sheets, key, all, marks); },
        remember: (key, sheet) => { s.cache = rememberSheet(s.cache as never, key, sheet, s.now); },
        fail: (key, message) => { s.sheets = failSheet(s.sheets, key, message); },
        tried: (key) => { s.sheets = triedSheet(s.sheets, key, s.now); },
    });
    return { s, state, add: (op: Parameters<typeof addTap>[2], meta = META) => { s.sheets = addTap(s.sheets, meta, op); } };
}

function rig() {
    const api = fakeApi();
    const store = memoryStore();
    const flush = createOutboxFlush();
    const io: OutboxIO = { store: store.state, save: api.save, codeText: (c) => `kod ${c}`, sendFailedText: () => 'Nije poslano.' };
    return { api, store, flush: () => flush(io) };
}

describe('the queue (what a tap does)', () => {
    it('one mark per person: a newer tap replaces the older one waiting; "Svi prisutni" keeps its first time', () => {
        let q: OutboxSheets = {};
        q = addTap(q, META, { allPresentAt: at('17:00:01') });
        q = addTap(q, META, { mark: tap(7, 'absent', at('17:00:05')) });
        q = addTap(q, META, { mark: tap(8, 'late', at('17:00:06')) });
        q = addTap(q, META, { mark: tap(7, 'present', at('17:00:09')) });
        q = addTap(q, META, { allPresentAt: at('17:05:00') });
        assert.equal(q[KEY].allPresentAt, at('17:00:01'));
        assert.deepEqual(q[KEY].marks.map((m) => [m.key, m.Status]), [['m:8', 'late'], ['m:7', 'present']], 'in tap order, the last one per person');
        assert.equal(pendingCount(q[KEY]), 3);
        assert.equal(pendingCount(undefined), 0);
    });

    it('the request: "Svi prisutni", then the marks in tap order with their instants; the queue\'s own fields stay home', () => {
        const q = addTap(addTap({}, META, { allPresentAt: at('17:00:01') }), META, { mark: { ...tap(9, 'excused', at('17:00:03'), 'Petar K.'), Reason: 'bolest', groupName: 'U11' } });
        assert.deepEqual(saveBody(q[KEY]), { Date: DAY, AllPresentAt: at('17:00:01'), Marks: [{ MemberID: 9, Status: 'excused', Reason: 'bolest', TappedAt: at('17:00:03') }] });
        assert.deepEqual(saveBody({ date: DAY, allPresentAt: null, marks: [] }), { Date: DAY, Marks: [] });
    });

    it('taken out: exactly what went (person AND instant); nothing left -> the sheet goes; the same answer twice changes nothing', () => {
        const sent = [tap(7, 'absent', at('17:00:05'))];
        let q = addTap(addTap({}, META, { mark: sent[0] }), META, { mark: tap(8, 'late', at('17:00:06')) });
        q = takeSent(q, KEY, null, sent);
        assert.deepEqual(q[KEY].marks.map((m) => m.key), ['m:8']);
        assert.deepEqual(takeSent(q, KEY, null, sent), q, 'taken out twice: nothing more goes');
        q = takeSent(q, KEY, null, [tap(8, 'late', at('17:00:06'))]);
        assert.deepEqual(q, {});
        assert.equal(takeSent(q, 'x|y', null, sent), q, 'an unknown sheet: unchanged');
        // a newer tap of the same person made while the older one was on its way stays
        let r = addTap({}, META, { mark: tap(7, 'present', at('17:00:09')) });
        r = takeSent(r, KEY, null, [tap(7, 'absent', at('17:00:05'))]);
        assert.deepEqual(r[KEY].marks.map((m) => [m.Status, m.TappedAt]), [['present', at('17:00:09')]]);
    });

    it('a refusal stays with its sentence (also for a sheet not queued); a try without an answer is timed; the cache keeps the 20 newest', () => {
        const q = failSheet({}, `${EVENT}|${DAY}`, 'Ne može.');
        assert.deepEqual([q[KEY].eventID, q[KEY].date, q[KEY].failed, pendingCount(q[KEY])], [EVENT, DAY, 'Ne može.', 0]);
        assert.deepEqual(takeSent(q, KEY, null, []), q, 'a refused sheet with nothing waiting stays until "Odbaci"');
        assert.equal(triedSheet(addTap({}, META, { mark: tap(7, 'absent', at('17:00:05')) }), KEY, 5_000)[KEY].lastTryAt, 5_000);
        let cache = {};
        for (let i = 0; i < CACHE_MAX + 5; i++) cache = rememberSheet(cache, `${i}|${DAY}`, {} as AttendanceSheet, i);
        assert.equal(Object.keys(cache).length, CACHE_MAX);
        assert.ok(!(`0|${DAY}` in cache) && `${CACHE_MAX + 4}|${DAY}` in cache, 'the oldest go');
    });
});

describe('the send, against the API\'s rule', () => {
    it('online: one request with both taps, the queue empties, the sheet answered is kept', async () => {
        const { api, store, flush } = rig();
        store.add({ allPresentAt: at('17:00:01') });
        store.add({ mark: tap(7, 'absent', at('17:00:05')) });
        await flush();
        assert.equal(api.calls.length, 1);
        assert.deepEqual([...api.rows.entries()].map(([k, r]) => [k, r.Status]), [['m:7', 'absent'], ['m:8', 'present'], ['m:9', 'present']]);
        assert.deepEqual(store.s.sheets, {});
        assert.ok(KEY in store.s.cache);
        assert.equal(store.s.sending[KEY], false);
    });

    it('A BATCH SENT TWICE CHANGES NOTHING: the answer lost, the same taps go again -- "same", no change logged, the sheet as it was', async () => {
        const { api, store, flush } = rig();
        store.add({ allPresentAt: at('17:00:01') });
        store.add({ mark: tap(7, 'absent', at('17:00:05')) });
        store.add({ mark: tap(8, 'late', at('17:00:06')) });
        api.mode = 'lostAnswer'; // it reached the server; the answer did not come back
        await flush();
        assert.equal(api.calls.length, 1);
        assert.equal(pendingCount(store.s.sheets[KEY]), 3, 'no answer: every tap stays');
        assert.equal(store.s.sheets[KEY].lastTryAt, store.s.now);
        const after1 = api.snapshot();
        const logged = api.changes.length;
        api.mode = 'online';
        await flush();
        assert.equal(api.calls.length, 2);
        assert.deepEqual(api.calls[1], api.calls[0], 'the very same batch');
        assert.equal(api.snapshot(), after1, 'the sheet on the server is as it was');
        assert.equal(api.changes.length, logged, 'no change logged');
        assert.deepEqual(store.s.sheets, {}, 'and now it leaves the queue');
        // and sent once more on top: still nothing
        const r = await api.save(EVENT, api.calls[0]);
        assert.deepEqual(r.data?.results.map((x) => x.Result), ['same', 'same']);
        assert.equal(r.data?.saved.AllPresentNew, 0, '"Svi prisutni" again adds nobody');
        assert.equal(api.snapshot(), after1);
    });

    it('out of reach: nothing reaches the server, the taps stay, and no other sheet is tried until the next round', async () => {
        const { api, store, flush } = rig();
        store.add({ mark: tap(7, 'absent', at('17:00:05')) });
        store.add({ mark: tap(8, 'late', at('18:30:00')) }, { ...META, key: sheetKey(EVENT, '2026-11-21'), date: '2026-11-21' });
        api.mode = 'offline';
        await flush();
        assert.equal(api.calls.length, 1, 'stopped at the first sheet with no answer');
        assert.equal(api.rows.size, 0);
        assert.equal(Object.values(store.s.sheets).reduce((n, x) => n + pendingCount(x), 0), 2);
    });

    it('a tap made while one is on its way stays, and goes right after (one send at a time)', async () => {
        const { api, store, flush } = rig();
        store.add({ mark: tap(7, 'absent', at('17:00:05')) });
        api.during = () => {
            store.add({ mark: tap(7, 'present', at('17:00:09')) }); // Luka came after all
            store.add({ mark: tap(9, 'late', at('17:00:10')) });
            void flush(); // the tap's own send, while the first is on its way
        };
        await flush();
        assert.equal(api.calls.length, 2, 'one more round, not a second request in parallel');
        assert.deepEqual(api.calls[1].Marks.map((m) => [m.MemberID, m.Status]), [[7, 'present'], [9, 'late']]);
        assert.deepEqual([api.rows.get('m:7')?.Status, api.rows.get('m:9')?.Status], ['present', 'late']);
        assert.deepEqual(api.changes.map((c) => [c.key, c.OldStatus, c.NewStatus]), [['m:7', 'absent', 'present']]);
        assert.deepEqual(store.s.sheets, {});
    });

    it('an offline phone\'s older tap loses to a newer one another phone saved: "stale", and it leaves the queue', async () => {
        const { api, store, flush } = rig();
        await api.save(EVENT, { Date: DAY, Marks: [{ MemberID: 7, Status: 'present', TappedAt: at('17:10:00') }] }); // the assistant's phone
        store.add({ mark: tap(7, 'absent', at('17:02:00')) }); // the coach's, offline at 17:02
        await flush();
        assert.equal(api.rows.get('m:7')?.Status, 'present', 'the newer tap stands');
        assert.equal(api.changes.length, 0);
        assert.deepEqual(store.s.sheets, {}, 'stale is an answer, not a refusal');
    });

    it('a refusal: the sentence stays on the sheet and nothing is sent again until "Odbaci"', async () => {
        const { api, store, flush } = rig();
        store.add({ mark: tap(7, 'absent', at('17:00:05')) });
        api.mode = 'refuse';
        await flush();
        assert.equal(store.s.sheets[KEY].failed, 'Evidenciju trener može mijenjati 7 dana.');
        assert.equal(pendingCount(store.s.sheets[KEY]), 1, 'the tap is kept, shown as not sent');
        api.mode = 'online';
        await flush();
        assert.equal(api.calls.length, 1, 'not resent');
    });

    it('one mark refused inside a batch: the others are saved, the refused one named in the sentence', async () => {
        const { api, store, flush } = rig();
        store.add({ mark: tap(7, 'absent', at('17:00:05')) });
        store.add({ mark: tap(12, 'present', at('17:00:06'), 'Gost Ivo') });
        api.refuseMember = 12;
        await flush();
        assert.equal(api.rows.get('m:7')?.Status, 'absent');
        assert.equal(store.s.sheets[KEY].failed, 'Gost Ivo: kod 117726');
        assert.equal(pendingCount(store.s.sheets[KEY]), 0, 'what went is out of the queue');
    });
});

describe('the app keeps it (read as text)', () => {
    const APP = join(__dirname, '..', '..');

    it('the hook: one send for the app, over the store, the API and the texts', () => {
        const hook = readFileSync(join(APP, 'hooks', 'useAttendanceOutbox.ts'), 'utf8');
        assert.match(hook, /const flushOutbox = createOutboxFlush\(\);/);
        assert.match(hook, /store: \(\) => useAttendanceOutboxStore\.getState\(\),/);
        assert.match(hook, /save: \(eventID, body\) => svcRef\.current\.save\(eventID, body\),/);
    });

    it('the store: the module\'s reducers, persisted (sheets and cache, never `sending`)', () => {
        const store = readFileSync(join(APP, 'stores', 'useAttendanceOutboxStore.ts'), 'utf8');
        for (const fn of ['addTap(st.sheets', 'takeSent(st.sheets', 'failSheet(st.sheets', 'triedSheet(st.sheets', 'rememberSheet(st.cache']) assert.ok(store.includes(fn), fn);
        assert.match(store, /partialize: \(s\) => \(\{ sheets: s\.sheets, cache: s\.cache \}\)/);
    });
});
