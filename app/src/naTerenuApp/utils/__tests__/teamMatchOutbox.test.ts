import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { TeamMatchDetail, TeamMatchTapInput, TeamMatchTapsAnswer, TeamMatchTapsBody } from '@library/services/teamMatchesService';
import type { ApiResponse } from '@library/types';
import {
    BATCH_MAX, CACHE_MAX, addMatchTap, createMatchTapFlush, discardFailed, failMatch, matchKey, matchTapsWaiting, newClientID, rememberMatch,
    takeSentTaps, tapsBody, triedMatch, type MatchOutboxIO, type OutboxMatches,
} from '../teamMatchOutbox';
import { restartHold } from '../updateRun';

/**
 * THE MATCH'S TAPS ON THE PHONE (task 79; PLAN §4.24 step 4: "it works without a signal"): utils/teamMatchOutbox.ts, the store's
 * reducers and the sender's rules, over a FAKE API that keeps every ClientID it took, as TeamMatchEventsSave does ('same' for one it
 * has). A batch sent twice changes nothing; no answer keeps the taps; a refusal is kept until "Odbaci"; an undo of a tap still on the
 * phone goes in the same batch; Preuzmi zapisnik waits with the next batch; the restart into an update waits for the taps.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8');

const KEY = matchKey(40, '2027-03-06');
const META = { key: KEY, eventID: 40, date: '2027-03-06' };
const tap = (id: string, o: Partial<TeamMatchTapInput> = {}): TeamMatchTapInput => ({ ClientID: id, Kind: 'goal', Side: 'us', Period: 1, Minute: 3, TappedAt: '2027-03-06T09:03:00.000Z', ...o });

/** The store as the zustand store keeps it (the same reducers). */
function fakeStore(start: OutboxMatches = {}) {
    let matches = start;
    return {
        get matches() { return matches; },
        add: (t: TeamMatchTapInput | null, takeOver = 0) => { matches = addMatchTap(matches, META, t, takeOver); },
        state: () => ({
            matches,
            sent: (k: string, ids: string[], took: boolean) => { matches = takeSentTaps(matches, k, ids, took); },
            fail: (k: string, msg: string) => { matches = failMatch(matches, k, msg); },
            tried: (k: string) => { matches = triedMatch(matches, k, 1); },
        }),
        discard: () => { matches = discardFailed(matches, KEY); },
    };
}
type Mode = 'ok' | 'lost' | 'unreachable' | 'refuseBatch';
/** The API: every ClientID once; `lost` stores the batch and the answer never comes back. */
function fakeApi(refuse: ReadonlySet<string> = new Set()) {
    const stored: string[] = [];
    const bodies: TeamMatchTapsBody[] = [];
    let mode: Mode = 'ok';
    let during: (() => void) | null = null;
    const send = async (_eventID: number, body: TeamMatchTapsBody): Promise<ApiResponse<TeamMatchTapsAnswer>> => {
        bodies.push(body);
        await Promise.resolve();
        if (during) { const f = during; during = null; f(); }
        if (mode === 'unreachable') return { success: false, unreachable: true, error: 'Nema veze' } as ApiResponse<TeamMatchTapsAnswer>;
        if (mode === 'refuseBatch') return { success: false, error: 'Utakmica je otkazana.' } as ApiResponse<TeamMatchTapsAnswer>;
        const results = body.Taps.map((t, Idx) => {
            if (refuse.has(t.ClientID)) return { Idx, Result: 'refused' as const, Code: 118197 };
            if (stored.includes(t.ClientID)) return { Idx, Result: 'same' as const, Code: 0 };
            stored.push(t.ClientID);
            return { Idx, Result: 'new' as const, Code: 0 };
        });
        if (mode === 'lost') return { success: false, unreachable: true, error: 'Timeout' } as ApiResponse<TeamMatchTapsAnswer>;
        return { success: true, data: { results, match: { TeamMatchID: 7, ClubID: 10, EventID: 40, Status: 'live', OurScore: 0, TheirScore: 0, ScoreText: '' } } } as ApiResponse<TeamMatchTapsAnswer>;
    };
    return {
        stored, bodies, send,
        set mode(m: Mode) { mode = m; },
        set during(f: (() => void) | null) { during = f; },
    };
}
const ioOf = (store: ReturnType<typeof fakeStore>, apiF: ReturnType<typeof fakeApi>, sentKeys: string[] = []): MatchOutboxIO => ({
    store: () => store.state(),
    send: apiF.send,
    codeText: (c) => `kod ${String(c)}`,
    sendFailedText: () => 'Nije poslano.',
    onSent: (k) => sentKeys.push(k),
});

describe('the queue: a tap once, in tap order; what the API took leaves; the count that holds the restart', () => {
    it('the same ClientID twice is one; Preuzmi zapisnik waits as a flag; the count leaves a refused match out', () => {
        let m = addMatchTap({}, META, tap('a'));
        m = addMatchTap(m, META, tap('a'));
        m = addMatchTap(m, META, tap('b'));
        assert.deepEqual(m[KEY].taps.map((t) => t.ClientID), ['a', 'b']);
        m = addMatchTap(m, META, null, 1);
        assert.equal(m[KEY].takeOver, 1);
        assert.equal(matchTapsWaiting(m), 3, 'two taps and the take-over');
        assert.equal(matchTapsWaiting(failMatch(m, KEY, 'x')), 0, 'a refused match waits for the scorer, not for a connection');
        assert.deepEqual(tapsBody(m[KEY]), { Date: '2027-03-06', TakeOver: 1, Taps: m[KEY].taps });
    });
    it('exactly the ClientIDs answered leave (a tap made meanwhile stays); an empty match goes', () => {
        let m = addMatchTap(addMatchTap({}, META, tap('a')), META, tap('b'));
        m = takeSentTaps(m, KEY, ['a'], false);
        assert.deepEqual(m[KEY].taps.map((t) => t.ClientID), ['b']);
        assert.deepEqual(takeSentTaps(m, KEY, ['b'], false), {});
        assert.equal(takeSentTaps(m, 'nope', ['b'], false), m);
    });
    it('a body takes at most BATCH_MAX taps, in tap order', () => {
        let m: OutboxMatches = {};
        for (let i = 0; i < BATCH_MAX + 5; i++) m = addMatchTap(m, META, tap(`t${String(i).padStart(4, '0')}`));
        const b = tapsBody(m[KEY]);
        assert.equal(b.Taps.length, BATCH_MAX);
        assert.equal(b.Taps[0].ClientID, 't0000');
        assert.equal(b.TakeOver, undefined);
    });
    it('the restart into an update waits while taps wait (the same hold as a write in flight)', () => {
        assert.equal(restartHold({ attendanceWaiting: 0, writes: 0, holds: 0, matchWaiting: 2 }), 'saving');
        assert.equal(restartHold({ attendanceWaiting: 0, writes: 0, holds: 0, matchWaiting: 0 }), null);
        assert.equal(restartHold({ attendanceWaiting: 1, writes: 0, holds: 0, matchWaiting: 2 }), 'attendance');
    });
});

describe('the send (createMatchTapFlush) over a fake API', () => {
    it('A BATCH SENT TWICE CHANGES NOTHING: the answer lost, the same taps again -> "same", each stored once', async () => {
        const store = fakeStore(); const a = fakeApi(); const flush = createMatchTapFlush();
        store.add(tap('a')); store.add(tap('b'));
        a.mode = 'lost';
        await flush(ioOf(store, a));
        assert.deepEqual(a.stored, ['a', 'b'], 'the server has them');
        assert.deepEqual(store.matches[KEY].taps.map((t) => t.ClientID), ['a', 'b'], 'the phone does not know: they stay');
        a.mode = 'ok';
        await flush(ioOf(store, a));
        assert.deepEqual(a.stored, ['a', 'b'], 'nothing twice');
        assert.deepEqual(store.matches, {});
        assert.equal(a.bodies.length, 2);
    });
    it('no connection keeps every tap and tries nothing else now; the next round sends them in order', async () => {
        const store = fakeStore(); const a = fakeApi(); const flush = createMatchTapFlush();
        store.add(tap('a')); store.add(tap('b')); store.add(tap('c'));
        a.mode = 'unreachable';
        await flush(ioOf(store, a));
        assert.equal(store.matches[KEY].taps.length, 3);
        assert.equal(store.matches[KEY].lastTryAt, 1, 'tried');
        a.mode = 'ok';
        const sent: string[] = [];
        await flush(ioOf(store, a, sent));
        assert.deepEqual(a.stored, ['a', 'b', 'c']);
        assert.deepEqual(sent, [KEY], 'the open page reads the match again');
    });
    it('A REFUSAL IS KEPT until Odbaci: the sentence in words, the match not sent meanwhile; after Odbaci the next taps go', async () => {
        const store = fakeStore(); const a = fakeApi(new Set(['bad1'])); const flush = createMatchTapFlush();
        store.add(tap('ok1')); store.add(tap('bad1', { Kind: 'yellow', MemberID: 999 }));
        await flush(ioOf(store, a));
        assert.deepEqual(a.stored, ['ok1'], 'the good tap counts');
        assert.equal(store.matches[KEY].failed, 'kod 118197');
        assert.equal(store.matches[KEY].taps.length, 0, 'the refused one left the queue with its answer');
        store.add(tap('ok2'));
        await flush(ioOf(store, a));
        assert.deepEqual(a.stored, ['ok1'], 'nothing goes while the refusal waits for the scorer');
        store.discard();
        assert.equal(store.matches[KEY].failed, null);
        await flush(ioOf(store, a));
        assert.deepEqual(a.stored, ['ok1', 'ok2']);
        assert.deepEqual(store.matches, {});
    });
    it('a refused batch (the match cancelled meanwhile) keeps every tap and the API\'s sentence', async () => {
        const store = fakeStore(); const a = fakeApi(); const flush = createMatchTapFlush();
        store.add(tap('a'));
        a.mode = 'refuseBatch';
        await flush(ioOf(store, a));
        assert.deepEqual([store.matches[KEY].failed, store.matches[KEY].taps.length], ['Utakmica je otkazana.', 1]);
        store.discard();
        assert.deepEqual(store.matches[KEY].taps.map((t) => t.ClientID), ['a'], 'Odbaci takes the sentence; the taps wait for the next try');
    });
    it('an undo of a tap still on the phone goes in the same batch, after it', async () => {
        const store = fakeStore(); const a = fakeApi(); const flush = createMatchTapFlush();
        store.add(tap('g1')); store.add(tap('u1', { Kind: 'undo', UndoesClientID: 'g1', Period: 0, Minute: null }));
        await flush(ioOf(store, a));
        assert.deepEqual(a.bodies[0].Taps.map((t) => [t.ClientID, t.UndoesClientID ?? null]), [['g1', null], ['u1', 'g1']]);
    });
    it('Preuzmi zapisnik goes with the next batch, alone too, and is cleared when taken', async () => {
        const store = fakeStore(); const a = fakeApi(); const flush = createMatchTapFlush();
        store.add(null, 1);
        await flush(ioOf(store, a));
        assert.deepEqual(a.bodies[0], { Date: '2027-03-06', TakeOver: 1, Taps: [] });
        assert.deepEqual(store.matches, {});
    });
    it('a tap made while a batch is on its way goes right after it; more than BATCH_MAX in two requests', async () => {
        const store = fakeStore(); const a = fakeApi(); const flush = createMatchTapFlush();
        store.add(tap('a'));
        a.during = () => { store.add(tap('late')); void flush(ioOf(store, a)); };
        await flush(ioOf(store, a));
        assert.deepEqual(a.stored, ['a', 'late']);
        assert.deepEqual(store.matches, {});
        for (let i = 0; i < BATCH_MAX + 3; i++) store.add(tap(`n${String(i).padStart(4, '0')}`));
        const before = a.bodies.length;
        await flush(ioOf(store, a));
        assert.deepEqual(a.bodies.slice(before).map((b) => b.Taps.length), [BATCH_MAX, 3]);
        assert.deepEqual(store.matches, {});
    });
});

describe('the cache and the ids', () => {
    it('the last CACHE_MAX matches read open again with no signal (the newest kept)', () => {
        let c = {};
        for (let i = 0; i < CACHE_MAX + 3; i++) c = rememberMatch(c, `k${String(i)}`, { match: { TeamMatchID: i } } as unknown as TeamMatchDetail, 1000 + i);
        const keys = Object.keys(c).sort();
        assert.equal(keys.length, CACHE_MAX);
        assert.ok(!keys.includes('k0') && keys.includes(`k${String(CACHE_MAX + 2)}`));
    });
    it('a ClientID is what the API takes (8-36 of [0-9A-Za-z-]), a UUID\'s form', () => {
        let s = 1;
        const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        const seen = new Set<string>();
        for (let i = 0; i < 500; i++) {
            const id = newClientID(rand);
            assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
            seen.add(id);
        }
        assert.equal(seen.size, 500);
        assert.match(newClientID(), /^[0-9A-Za-z-]{8,36}$/);
    });
});

describe('THE SOURCES: persisted, wiped at a sign-out, run with the attendance outbox, counted at the sign-out', () => {
    it('the store keeps the reducers and its name; clearAllAppData clears it; the runner and the restart hold read it', () => {
        const store = code('stores/useTeamMatchOutboxStore.ts');
        assert.match(store, /name: 'team-match-outbox'/);
        assert.match(store, /persistJSONStorage\(\)/);
        for (const f of ['addMatchTap(', 'takeSentTaps(', 'failMatch(', 'triedMatch(', 'discardFailed(', 'rememberMatch(']) assert.ok(store.includes(f), f);
        assert.match(code('utils/clearAllAppData.ts'), /useTeamMatchOutboxStore\.getState\(\)\.clear\(\)/);
        assert.match(code('components/AttendanceOutboxRunner.tsx'), /await flushSheets\(\); await flushTaps\(\);/);
        assert.match(code('hooks/useRestartHold.ts'), /matchWaiting: matchTapsWaiting\(useTeamMatchOutboxStore\.getState\(\)\.matches\)/);
        assert.match(code('hooks/useTeamMatchOutbox.ts'), /const flushTaps = createMatchTapFlush\(\);/);
    });
    it('the sign-out question names taps still on the phone (they would be lost)', () => {
        const app = code('App.tsx');
        assert.match(app, /const unsentMatchTaps = useTeamMatchOutboxStore\(\(s\) => matchTapsWaiting\(s\.matches\)\);/);
        assert.match(app, /unsentMatchTaps > 0 \? t\('match\.logoutUnsent'/);
    });
});
