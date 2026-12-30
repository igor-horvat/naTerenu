/**
 * THE ONE OVER-THE-AIR CHECK → DOWNLOAD, the manual check's time limits and when Restart waits (task 37; weAndMe's
 * hooks/useAppUpdates.ts `startRun` / `check` / `isSaving`, after tempoLab's state/useAppUpdates.ts) -- pure, with
 * expo-updates and the stores passed in, as task 35 moved every rule out of the hooks (tested by
 * utils/__tests__/updateRun.test.ts). hooks/useAppUpdates.ts gives it the real module and stores.
 *
 *   - ONE RUN IN FLIGHT, SHARED: the automatic check (hooks/useOtaUpdateCheck, its timing in utils/otaCheck.ts) and a tap
 *     on "Provjeri ažuriranja" both take `start()`; a tap while the automatic one runs waits for that one instead of asking
 *     again. Either way a downloaded fix calls `onReady` (the bar and Settings read it).
 *   - A fix is DOWNLOADED, never applied here: it starts at the next cold start, or when the person taps Restart.
 *     A rollback (`eas update:rollback` to the build's own code) counts as a fix too.
 *   - A tap waits at most 30 s for the check and 3 min for the download (expo-updates' own requests give up after 60 s);
 *     the run itself goes on, and a fix it brings later still reads as ready.
 *   - Restart waits while something is being saved or sent (a write in flight: a payment recorded, a message, a photo),
 *     while attendance taps wait in the phone's outbox (the offline queue is sent first), and while a screen holds it
 *     (an open attendance sheet, a message being typed).
 */
import { checkFailure, UpdateTimeout, type CheckPhase } from './updateStatus';

/** How long a tap in Settings waits for the check, then for the download. */
export const CHECK_MS = 30_000;
export const DOWNLOAD_MS = 180_000;

/** The two expo-updates calls a run makes (the module itself, or a test's fake). */
export interface UpdatesCalls {
    checkForUpdateAsync: () => Promise<{ isAvailable: boolean; isRollBackToEmbedded?: boolean }>;
    fetchUpdateAsync: () => Promise<{ isNew: boolean; isRollBackToEmbedded?: boolean }>;
}

/** The check → download in flight: `found` once the server answered, `done` once a fix is downloaded (true) or there is none. */
export interface UpdateRun { found: Promise<boolean>; done: Promise<boolean> }

/** `start()` returns the run in flight, or begins one; `onReady` is told when a run downloaded a fix. */
export function createUpdateRunner(u: UpdatesCalls, onReady: () => void): () => UpdateRun {
    let current: UpdateRun | null = null;
    return () => {
        if (current) return current;
        // A call that throws at once rejects `found` like a refused one.
        const found = new Promise<{ isAvailable: boolean; isRollBackToEmbedded?: boolean }>((resolve) => resolve(u.checkForUpdateAsync()))
            .then((r) => r.isAvailable || r.isRollBackToEmbedded === true);
        const done = found.then(async (yes) => {
            if (!yes) return false;
            const got = await u.fetchUpdateAsync();
            const ready = got.isNew || got.isRollBackToEmbedded === true;
            if (ready) onReady();
            return ready;
        });
        const run: UpdateRun = { found, done };
        current = run;
        // Handled here, so a run that fails after a waiting tap gave up is never an unhandled rejection.
        const clear = () => { if (current === run) current = null; };
        done.then(clear, clear);
        return run;
    };
}

/** `p`, or an UpdateTimeout after `ms`. */
export function within<T>(p: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new UpdateTimeout()), ms);
        p.then((v) => { clearTimeout(timer); resolve(v); }, (e: unknown) => { clearTimeout(timer); reject(e); });
    });
}

export interface ManualCheckDeps {
    start: () => UpdateRun;
    /** The app's offline mode: the person chose to keep the app off the network, so nothing is asked. */
    offlineMode: () => boolean;
    set: (patch: { phase: CheckPhase; message?: string | null }) => void;
    checkMs?: number;
    downloadMs?: number;
}

/** "Provjeri ažuriranja": check → download through the shared run. Never throws; the outcome is the last `set`. */
export async function manualCheck(d: ManualCheckDeps): Promise<void> {
    if (d.offlineMode()) { d.set({ phase: 'offlineMode', message: null }); return; }
    d.set({ phase: 'checking', message: null });
    try {
        const run = d.start();
        if (!(await within(run.found, d.checkMs ?? CHECK_MS))) { d.set({ phase: 'none' }); return; }
        d.set({ phase: 'downloading' });
        d.set({ phase: (await within(run.done, d.downloadMs ?? DOWNLOAD_MS)) ? 'ready' : 'none' });
    } catch (e) {
        d.set(checkFailure(e));
    }
}

/**
 * What a downloaded fix does to Settings' state: a tap still waiting sets its own phase; an earlier one that gave up
 * (no answer in time) or failed, or none at all, reads as ready now.
 */
export const readyPatch = (phase: CheckPhase): { downloaded: true; phase?: 'ready'; message?: null } =>
    (phase === 'checking' || phase === 'downloading' ? { downloaded: true } : { downloaded: true, phase: 'ready', message: null });

/** Why Restart waits: attendance taps still to be sent, or something being saved, sent or typed; null = it may go. */
export type RestartHold = 'attendance' | 'saving' | null;

export interface BusyState {
    /** Writes in flight (ApiConfig.onWriteChange: every POST / PUT / PATCH / DELETE and upload until its answer is read). */
    writes: number;
    /** Screens holding it (useHoldRestart: an open attendance sheet, a message being typed). */
    holds: number;
    /** Attendance taps waiting in the outbox to be sent (utils/attendanceOutbox.ts `waitingToSend`). */
    attendanceWaiting: number;
    /** A match's taps waiting on the phone (task 79: utils/teamMatchOutbox.ts `matchTapsWaiting`): something still being sent. */
    matchWaiting?: number;
}

/** The attendance queue first: it may wait for a connection for a long time, and the sentence says so. */
export const restartHold = (s: BusyState): RestartHold =>
    (s.attendanceWaiting > 0 ? 'attendance' : s.writes > 0 || s.holds > 0 || (s.matchWaiting ?? 0) > 0 ? 'saving' : null);
