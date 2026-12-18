/**
 * The over-the-air update check's timing (task 35; utils/otaCheck.ts, mounted by hooks/useOtaUpdateCheck.ts): with a
 * fake clock, a fake offline-mode store and expo-updates mocked -- at launch, then at most once every 30 minutes on the
 * returns to the foreground, one at a time, never in offline mode (and offline is not a check: the first foreground after
 * it asks at once), never before the offline store has been read, a failure silent and counted -- except one that found
 * no connection at all (task 44, weAndMe's 47, tempoLab's rule: not a check) --, an update downloaded and never applied;
 * nothing at all on the web, in __DEV__ or without updates. Since task 37 the check → download is the one
 * Settings' button shares (utils/updateRun.ts, tested in updateRun.test.ts): the rig runs it over the mocked module.
 * Then, from the source, the hook keeps them.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { AUTO_CHECK_INTERVAL_MS, autoCheckDue, autoChecksRun, createOtaChecker } from '../otaCheck';
import { createUpdateRunner } from '../updateRun';
import { UpdateTimeout } from '../updateStatus';

const MIN = 60 * 1000;
const OFFLINE_IOS = 'The Internet connection appears to be offline.';

/** expo-updates and the stores, mocked; `calls` is what reached expo-updates. */
function rig(opts: { available?: boolean; fail?: boolean } = {}) {
    // `fail`: every check fails (a server out of reach); `failNext`: what the next checks throw, in order (task 44).
    const st = { now: Date.UTC(2026, 10, 20, 8, 0), offline: false, settled: true, calls: [] as string[], available: opts.available ?? false, fail: opts.fail ?? false, failNext: [] as unknown[] };
    let release: (() => void) | null = null;
    // The shared run (hooks/useAppUpdates.ts `checkAndFetchNow`) over expo-updates, mocked.
    const startRun = createUpdateRunner({
        checkForUpdateAsync: async () => {
            st.calls.push('check');
            if (st.failNext.length) throw st.failNext.shift();
            if (st.fail) throw new Error('Failed to connect to u.expo.dev');
            return { isAvailable: st.available };
        },
        fetchUpdateAsync: async () => { st.calls.push('fetch'); return { isNew: true }; },
    }, () => {});
    const check = createOtaChecker({
        now: () => st.now,
        offlineSettled: () => (st.settled ? Promise.resolve() : new Promise<void>((r) => { release = r; })),
        isOffline: () => st.offline,
        checkAndFetch: () => startRun().done,
    });
    const settle = () => { st.settled = true; release?.(); };
    return { st, check, settle, later: (minutes: number) => { st.now += minutes * MIN; } };
}

describe('the rules', () => {
    it('30 minutes, one at a time, never offline', () => {
        const now = Date.UTC(2026, 10, 20, 8, 0);
        assert.equal(AUTO_CHECK_INTERVAL_MS, 30 * MIN);
        assert.equal(autoCheckDue({ now, lastCheckAt: 0, running: false, offlineMode: false }), true, 'the first, at launch');
        assert.equal(autoCheckDue({ now, lastCheckAt: now - 29 * MIN, running: false, offlineMode: false }), false);
        assert.equal(autoCheckDue({ now, lastCheckAt: now - 30 * MIN, running: false, offlineMode: false }), true);
        assert.equal(autoCheckDue({ now, lastCheckAt: 0, running: true, offlineMode: false }), false);
        assert.equal(autoCheckDue({ now, lastCheckAt: 0, running: false, offlineMode: true }), false);
    });

    it('only in a store build with updates: never on the web, in __DEV__, or where Updates.isEnabled is false', () => {
        assert.equal(autoChecksRun({ web: false, dev: false, updatesEnabled: true }), true);
        assert.equal(autoChecksRun({ web: true, dev: false, updatesEnabled: true }), false, 'the web app gets the next deploy');
        assert.equal(autoChecksRun({ web: false, dev: true, updatesEnabled: true }), false);
        assert.equal(autoChecksRun({ web: false, dev: false, updatesEnabled: false }), false, 'the coding variant, no EAS project yet');
    });
});

describe('the check, over a morning', () => {
    it('at launch; the foreground within 30 minutes asks nothing; after 30 it asks again', async () => {
        const { st, check, later } = rig();
        await check();
        assert.deepEqual(st.calls, ['check']);
        later(10); await check();
        later(19); await check();
        assert.deepEqual(st.calls, ['check'], '29 minutes after: nothing');
        later(1); await check();
        assert.deepEqual(st.calls, ['check', 'check'], '30 minutes after: again');
    });

    it('an update there: downloaded, never applied (no reload here: it starts at the next cold start)', async () => {
        const { st, check } = rig({ available: true });
        await check();
        assert.deepEqual(st.calls, ['check', 'fetch']);
    });

    it('one at a time: the foreground and the launch at once make one check', async () => {
        const { st, check } = rig();
        await Promise.all([check(), check(), check()]);
        assert.deepEqual(st.calls, ['check']);
    });

    it('offline mode: nothing asked, and it is NOT a check -- the first foreground after it asks at once', async () => {
        const { st, check, later } = rig();
        st.offline = true;
        await check();
        later(45); await check();
        assert.deepEqual(st.calls, []);
        st.offline = false;
        later(1); await check();
        assert.deepEqual(st.calls, ['check'], 'at once, not 30 minutes after switching back');
    });

    it('waits for the offline store to be read: a check never goes out on the default `false`', async () => {
        const { st, check, settle } = rig();
        st.settled = false;
        st.offline = true; // what the store will say once read
        const pending = check();
        await new Promise((r) => setImmediate(r));
        assert.deepEqual(st.calls, [], 'nothing before the read');
        settle();
        await pending;
        assert.deepEqual(st.calls, [], 'and the read said offline');
    });

    it('a failed check is silent, counts as a check, and the next one comes after the interval', async () => {
        const { st, check, later } = rig({ fail: true });
        await check(); // no throw
        later(5); await check();
        assert.deepEqual(st.calls, ['check']);
        st.fail = false;
        later(25); await check();
        assert.deepEqual(st.calls, ['check', 'check']);
    });
});

describe('a check that found no connection at all is not a check (task 44, weAndMe\'s 47, tempoLab\'s rule)', () => {
    it('Airplane mode at launch ("The Internet connection appears to be offline."): the first foreground back online asks at once', async () => {
        const { st, check, later } = rig();
        st.failNext.push(new Error(OFFLINE_IOS));
        await check(); // no throw
        assert.deepEqual(st.calls, ['check']);
        later(1); await check(); // back online, a minute later
        assert.deepEqual(st.calls, ['check', 'check'], 'asked at once, not 30 minutes later');
        // That one answered, so it counts as any check does.
        later(5); await check();
        assert.deepEqual(st.calls, ['check', 'check']);
    });

    it('no answer in time ("The request timed out."): counts, asked again only after the interval', async () => {
        const { st, check, later } = rig();
        st.failNext.push(new Error('The request timed out.'));
        await check();
        later(5); await check();
        assert.deepEqual(st.calls, ['check'], 'five minutes later: nothing');
        later(25); await check();
        assert.deepEqual(st.calls, ['check', 'check'], 'after the interval: again');
    });

    it('the phone\'s other words for no connection do not count either; a server out of reach and any other error do', async () => {
        for (const e of [
            new Error('The network connection was lost.'),
            new Error('Čini se da internetska veza nije aktivna.'),
            new Error('Mrežna veza je izgubljena.'),
        ]) {
            const { st, check, later } = rig();
            st.failNext.push(e);
            await check();
            later(1); await check();
            assert.equal(st.calls.length, 2, e.message);
        }
        for (const e of [
            new UpdateTimeout(),
            new Error('A server with the specified hostname could not be found.'),
            new Error('Could not connect to the server.'),
            new Error('Failed to connect to u.expo.dev/104.18.0.1:443'),
            new Error('Failed to parse manifest JSON'),
            'ERR_UPDATES_CHECK',
        ]) {
            const { st, check, later } = rig();
            st.failNext.push(e);
            await check();
            later(1); await check();
            assert.equal(st.calls.length, 1, String(e));
        }
    });

    it('a tunnel after a check that answered: the interval still runs from that one', async () => {
        const { st, check, later } = rig();
        await check(); // 08:00, answered
        later(30);
        st.failNext.push(new Error(OFFLINE_IOS));
        await check(); // 08:30, in a tunnel
        later(1); await check(); // 08:31, back online: 31 minutes after the last check that counted
        assert.equal(st.calls.length, 3);
    });
});

describe('the hook keeps them (hooks/useOtaUpdateCheck.ts, read as text)', () => {
    const hook = readFileSync(join(__dirname, '..', '..', 'hooks', 'useOtaUpdateCheck.ts'), 'utf8');
    const updates = readFileSync(join(__dirname, '..', '..', 'hooks', 'useAppUpdates.ts'), 'utf8');

    it('one checker over the real clock, the offline store and the shared check → download', () => {
        assert.match(hook, /const checkAndFetch = createOtaChecker\(\{/);
        assert.match(hook, /offlineSettled: offlineStoreSettled,/);
        assert.match(hook, /isOffline: \(\) => useOfflineModeStore\.getState\(\)\.isOffline,/);
        assert.match(hook, /checkAndFetch: checkAndFetchNow,/);
        assert.match(hook, /import \{ checkAndFetchNow, updatesOn \} from '\.\/useAppUpdates';/);
    });

    it('the check it is given rejects on a failure, so the checker sees the message; Settings\' tap does not go through it', () => {
        assert.match(updates, /export async function checkAndFetchNow\(\): Promise<void> \{\s*if \(!startRun\) return;\s*await startRun\(\)\.done;\s*\}/);
        assert.doesNotMatch(updates, /createOtaChecker/, 'the tap does not count for the interval');
        const ota = readFileSync(join(__dirname, '..', 'otaCheck.ts'), 'utf8');
        assert.match(ota, /const before = lastCheckAt;/);
        assert.match(ota, /\} catch \(e\) \{[^}]*if \(noConnection\(e\)\) lastCheckAt = before;/);
    });

    it('at launch and on every return to the foreground, only where updates run; never a reload', () => {
        assert.match(updates, /export const updatesOn = autoChecksRun\(\{ web: Platform\.OS === 'web', dev: __DEV__, updatesEnabled: Updates\?\.isEnabled === true \}\);/);
        assert.match(hook, /if \(!updatesOn\) return;\s*void checkAndFetch\(\);/);
        assert.match(hook, /AppState\.addEventListener\('change', \(state\) => \{\s*if \(state === 'active'\) void checkAndFetch\(\);/);
        assert.ok(!/reloadAsync/.test(hook.replace(/\/\/.*$|^\s*\*.*$/gm, '')), 'nothing applies an update in front of the user');
    });
});
