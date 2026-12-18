/**
 * The one over-the-air check → download, the manual check's time limits and when Restart waits (task 37;
 * utils/updateRun.ts, the rules of weAndMe's hooks/useAppUpdates.ts moved into a pure module), with expo-updates mocked:
 * one run in flight shared by the automatic check and the button, a fix downloaded and never applied, a rollback counted,
 * a failure that rejects without an unhandled rejection; the button's phases, its 30 s / 3 min limits and offline mode;
 * Restart held by the attendance outbox (the API's own queue rules: utils/attendanceOutbox.ts), by a write in flight and
 * by a screen. Then, from the sources: expo-updates loaded only when its native module is in the build and never on the
 * web, nothing restarts on its own, the bar only above the tab bar, every write counted.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

import { addTap, failSheet, takeSent, waitingToSend, type OutboxSheets } from '../attendanceOutbox';
import {
    CHECK_MS, createUpdateRunner, DOWNLOAD_MS, manualCheck, readyPatch, restartHold, within, type UpdatesCalls,
} from '../updateRun';
import { UpdateTimeout, type CheckPhase } from '../updateStatus';

const tick = () => new Promise((r) => setImmediate(r));

/** expo-updates, mocked: what the server says, and every call that reached it. `hold`: the first check waits for `release()`. */
function fakeUpdates(o: { available?: boolean; rollback?: boolean; isNew?: boolean; failCheck?: string; failFetch?: string; hold?: boolean } = {}) {
    const calls: string[] = [];
    let release: (() => void) | null = null;
    let held = false;
    const u: UpdatesCalls = {
        checkForUpdateAsync: async () => {
            calls.push('check');
            if (o.hold && !held) { held = true; await new Promise<void>((r) => { release = r; }); }
            if (o.failCheck) throw new Error(o.failCheck);
            return { isAvailable: o.available ?? false, isRollBackToEmbedded: o.rollback ?? false };
        },
        fetchUpdateAsync: async () => {
            calls.push('fetch');
            if (o.failFetch) throw new Error(o.failFetch);
            return { isNew: o.isNew ?? true, isRollBackToEmbedded: o.rollback ?? false };
        },
    };
    return { u, calls, release: () => release?.() };
}

describe('one check → download, shared', () => {
    it('nothing there: one check, no download, not ready', async () => {
        const f = fakeUpdates();
        let ready = 0;
        const start = createUpdateRunner(f.u, () => { ready += 1; });
        assert.equal(await start().done, false);
        assert.deepEqual(f.calls, ['check']);
        assert.equal(ready, 0);
    });

    it('a fix there: checked, downloaded, ready -- and never applied (the runner has no reload)', async () => {
        const f = fakeUpdates({ available: true });
        let ready = 0;
        const start = createUpdateRunner(f.u, () => { ready += 1; });
        assert.equal(await start().done, true);
        assert.deepEqual(f.calls, ['check', 'fetch']);
        assert.equal(ready, 1);
    });

    it('a rollback to the build\'s own code (eas update:rollback) counts as a fix', async () => {
        const f = fakeUpdates({ rollback: true, isNew: false });
        let ready = 0;
        assert.equal(await createUpdateRunner(f.u, () => { ready += 1; })().done, true);
        assert.equal(ready, 1);
    });

    it('downloaded but nothing new: not ready', async () => {
        const f = fakeUpdates({ available: true, isNew: false });
        assert.equal(await createUpdateRunner(f.u, () => assert.fail('not ready'))().done, false);
    });

    it('one run at a time: the automatic check and a tap during it share it; the next one asks again', async () => {
        const f = fakeUpdates({ hold: true });
        const start = createUpdateRunner(f.u, () => {});
        const a = start();
        const b = start();
        assert.equal(a, b, 'the same run');
        await tick();
        f.release();
        await a.done;
        assert.deepEqual(f.calls, ['check']);
        await start().done;
        assert.deepEqual(f.calls, ['check', 'check'], 'a finished run is not reused');
    });

    it('a failure rejects the run (the automatic check is silent about it) and the next one starts fresh', async () => {
        const f = fakeUpdates({ failCheck: 'Failed to connect to u.expo.dev' });
        const start = createUpdateRunner(f.u, () => {});
        await assert.rejects(start().done, /Failed to connect/);
        await assert.rejects(start().found, /Failed to connect/);
        assert.deepEqual(f.calls, ['check', 'check']);
        const g = fakeUpdates({ available: true, failFetch: 'Failed to download' });
        await assert.rejects(createUpdateRunner(g.u, () => {})().done, /Failed to download/);
    });
});

describe('"Provjeri ažuriranja"', () => {
    const rig = (f: ReturnType<typeof fakeUpdates>, opts: { offline?: boolean; checkMs?: number; downloadMs?: number } = {}) => {
        const phases: { phase: CheckPhase; message?: string | null }[] = [];
        const start = createUpdateRunner(f.u, () => {});
        const run = () => manualCheck({
            start, offlineMode: () => opts.offline ?? false, set: (p) => { phases.push(p); },
            checkMs: opts.checkMs, downloadMs: opts.downloadMs,
        });
        return { phases, run, names: () => phases.map((p) => p.phase) };
    };

    it('the limits: 30 s for the check, 3 min for the download', () => {
        assert.equal(CHECK_MS, 30_000);
        assert.equal(DOWNLOAD_MS, 180_000);
    });

    it('checking → none; checking → downloading → ready', async () => {
        const a = rig(fakeUpdates());
        await a.run();
        assert.deepEqual(a.names(), ['checking', 'none']);
        const b = rig(fakeUpdates({ available: true }));
        await b.run();
        assert.deepEqual(b.names(), ['checking', 'downloading', 'ready']);
    });

    it('offline mode: nothing asked, and it says so', async () => {
        const f = fakeUpdates({ available: true });
        const a = rig(f, { offline: true });
        await a.run();
        assert.deepEqual(a.phases, [{ phase: 'offlineMode', message: null }]);
        assert.deepEqual(f.calls, []);
    });

    it('no answer in time: "offline" (the tap stops waiting; the run goes on)', async () => {
        const f = fakeUpdates({ hold: true });
        const a = rig(f, { checkMs: 20 });
        await a.run();
        assert.deepEqual(a.phases.at(-1), { phase: 'offline', message: 'timeout' });
        f.release();
    });

    it('a failure: offline when the phone says so, else the error with its message', async () => {
        const a = rig(fakeUpdates({ failCheck: 'The Internet connection appears to be offline.' }));
        await a.run();
        assert.equal(a.names().at(-1), 'offline');
        const b = rig(fakeUpdates({ available: true, failFetch: 'Failed to parse manifest JSON' }));
        await b.run();
        assert.deepEqual(b.phases.at(-1), { phase: 'error', message: 'Failed to parse manifest JSON' });
    });

    it('within(): the value in time, an UpdateTimeout after', async () => {
        assert.equal(await within(Promise.resolve(7), 50), 7);
        await assert.rejects(within(new Promise(() => {}), 10), (e: unknown) => e instanceof UpdateTimeout);
    });

    it('a fix arriving: a tap still waiting keeps its own phase; otherwise Settings reads ready at once', () => {
        assert.deepEqual(readyPatch('checking'), { downloaded: true });
        assert.deepEqual(readyPatch('downloading'), { downloaded: true });
        for (const p of ['idle', 'none', 'offline', 'offlineMode', 'error', 'ready'] as CheckPhase[]) {
            assert.deepEqual(readyPatch(p), { downloaded: true, phase: 'ready', message: null }, p);
        }
    });
});

describe('Restart waits', () => {
    const meta = { key: '41|2026-11-20', eventID: 41, date: '2026-11-20', title: 'U11 trening', startLocal: '17:00' };
    const tap = (sheets: OutboxSheets, memberID: number) =>
        addTap(sheets, meta, { mark: { key: `m:${memberID}`, MemberID: memberID, Status: 'present', TappedAt: '2026-11-20T17:05:00.000Z' } });

    it('for the attendance outbox first: a coach\'s taps still on the phone (offline at training) are sent before', () => {
        let sheets: OutboxSheets = {};
        assert.equal(restartHold({ writes: 0, holds: 0, attendanceWaiting: waitingToSend(sheets) }), null);
        sheets = tap(tap(sheets, 7), 8);
        assert.equal(waitingToSend(sheets), 2);
        assert.equal(restartHold({ writes: 0, holds: 0, attendanceWaiting: waitingToSend(sheets) }), 'attendance');
        // Before anything else: a write in flight too still reads "the attendance first".
        assert.equal(restartHold({ writes: 1, holds: 1, attendanceWaiting: waitingToSend(sheets) }), 'attendance');
        // The API took them: nothing waits.
        sheets = takeSent(sheets, meta.key, null, sheets[meta.key].marks);
        assert.equal(waitingToSend(sheets), 0);
        assert.equal(restartHold({ writes: 0, holds: 0, attendanceWaiting: 0 }), null);
    });

    it('a refused sheet does not hold it: it waits for the coach ("Odbaci"), is on the phone, and survives the restart', () => {
        const sheets = failSheet(tap({}, 7), meta.key, 'Prošlo je 7 dana.');
        assert.equal(waitingToSend(sheets), 0);
    });

    it('while something is being saved or sent (a payment recorded, a message, a photo), or a screen holds it', () => {
        assert.equal(restartHold({ writes: 1, holds: 0, attendanceWaiting: 0 }), 'saving');
        assert.equal(restartHold({ writes: 0, holds: 1, attendanceWaiting: 0 }), 'saving');
        assert.equal(restartHold({ writes: 0, holds: 0, attendanceWaiting: 0 }), null);
    });
});

describe('the sources keep it (read as text)', () => {
    const APP = join(__dirname, '..', '..');
    const LIB = join(APP, '..', 'library');
    const read = (...p: string[]) => readFileSync(join(...p), 'utf8');
    const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    /** Every .ts / .tsx of the app (not node_modules, the native folders, the builds, the tests). */
    const sources = (dir: string, out: string[] = []): string[] => {
        for (const name of readdirSync(dir)) {
            if (['node_modules', 'ios', 'android', 'dist', 'dist-update', '__tests__', '.expo'].includes(name)) continue;
            const p = join(dir, name);
            if (statSync(p).isDirectory()) sources(p, out);
            else if (/\.tsx?$/.test(name)) out.push(p);
        }
        return out;
    };
    const all = sources(APP).map((p) => ({ rel: relative(APP, p), text: code(readFileSync(p, 'utf8')) }));

    it('expo-updates is loaded in one place, only when its native module is in the build, and never on the web', () => {
        const hook = read(APP, 'hooks', 'useAppUpdates.ts');
        assert.match(hook, /Platform\.OS !== 'web' && requireOptionalNativeModule\('ExpoUpdates'\)\s*\n[^\n]*\n\s*\? \(require\('expo-updates'\) as UpdatesModule\)\s*:\s*null;/);
        const loaders = all.filter((f) => /from 'expo-updates'|require\('expo-updates'\)/.test(f.text)).map((f) => f.rel);
        assert.deepEqual(loaders, ['hooks/useAppUpdates.ts']);
        assert.match(hook, /export const updatesOn = autoChecksRun\(\{ web: Platform\.OS === 'web', dev: __DEV__, updatesEnabled: Updates\?\.isEnabled === true \}\);/);
        assert.match(hook, /export const updatesShown = Platform\.OS !== 'web';/);
    });

    it('the app never restarts on its own: reloadAsync only in restart(), after the hold is asked', () => {
        const users = all.filter((f) => /reloadAsync/.test(f.text)).map((f) => f.rel);
        assert.deepEqual(users, ['hooks/useAppUpdates.ts']);
        assert.match(read(APP, 'hooks', 'useAppUpdates.ts'), /async restart\(\) \{\s*if \(!Updates \|\| !updatesOn \|\| restartHoldNow\(\) !== null\) return;\s*try \{\s*await Updates\.reloadAsync\(\);/);
        // Only a tap calls restart(): the bar's and the About page's buttons (Postavke › O aplikaciji since task 39).
        const callers = all.filter((f) => /\brestart\(\)/.test(f.text) && f.rel !== 'hooks/useAppUpdates.ts').map((f) => f.rel).sort();
        assert.deepEqual(callers, ['components/UpdateReadyBar/index.tsx', 'screens/AboutScreen/UpdatesRow.tsx']);
        for (const rel of callers) assert.match(read(APP, rel), /onPress=\{\(\) => \{ void restart\(\); \}\}\s*disabled=\{waits\}/, rel);
    });

    it('the bar only above the tab bar; the block only on the About page (Postavke › O aplikaciji, task 39)', () => {
        const bar = all.filter((f) => /<UpdateReadyBar\b/.test(f.text)).map((f) => f.rel);
        assert.deepEqual(bar, ['components/AppFooterNav/index.tsx']);
        const row = all.filter((f) => /<UpdatesRow\b/.test(f.text)).map((f) => f.rel);
        assert.deepEqual(row, ['screens/AboutScreen/index.tsx']);
        // The footer is drawn by the tab screens only (App.tsx renderTabScreen); a pushed screen covers it.
        const footers = all.filter((f) => /<AppFooterNav\b/.test(f.text)).map((f) => f.rel.split('/')[1]).sort();
        assert.deepEqual(footers, ['GroupsTabScreen', 'HomeScreen', 'KlubTodayScreen', 'MessagesScreen', 'ScheduleScreen', 'YouScreen']);
    });

    it('the automatic check and the button share the run; the timing is otaCheck.ts\'', () => {
        const hook = read(APP, 'hooks', 'useAppUpdates.ts');
        assert.match(hook, /const startRun = Updates && updatesOn\s*\? createUpdateRunner\(Updates, \(\) => useAppUpdates\.setState\(\(s\) => readyPatch\(s\.phase\)\)\)/);
        assert.match(hook, /export async function checkAndFetchNow\(\): Promise<void> \{\s*if \(!startRun\) return;\s*await startRun\(\)\.done;/);
        assert.match(hook, /await manualCheck\(\{\s*start: startRun,\s*offlineMode: \(\) => useOfflineModeStore\.getState\(\)\.isOffline,/);
    });

    it('every write is counted: the API client wraps them all (not get), the app passes the counter', () => {
        const client = read(LIB, 'providers', 'ApiClientProvider.tsx');
        for (const w of ['post: counted(post)', 'put: counted(put)', 'delete: counted(deleteRequest)', 'patch: counted(patch)', 'upload: counted(upload)', 'uploadFiles: counted(uploadFiles)']) {
            assert.ok(client.includes(w), w);
        }
        assert.match(client, /const value: ApiClientContextType = \{\s*get,/);
        assert.match(read(APP, 'App.tsx'), /onWriteChange: countWrite,/);
        // What reads both stores is a hook since task 44 (no store imports another): the restart and the buttons.
        const hold = read(APP, 'hooks', 'useRestartHold.ts');
        assert.match(hold, /attendanceWaiting: waitingToSend\(useAttendanceOutboxStore\.getState\(\)\.sheets\)/);
        assert.match(hold, /const attendanceWaiting = useAttendanceOutboxStore\(\(s\) => waitingToSend\(s\.sheets\)\);/);
    });

    it('the two screens named hold it: an open attendance sheet, a message or pictures in the composer', () => {
        assert.match(read(APP, 'screens', 'AttendanceSheetScreen', 'index.tsx'), /useHoldRestart\(true\);/);
        assert.match(read(APP, 'screens', 'MessagesScreen', 'Composer.tsx'), /useHoldRestart\(draft\.trim\(\) !== '' \|\| staged\.length > 0\);/);
    });
});
