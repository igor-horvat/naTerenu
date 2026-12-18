/**
 * Over-the-air updates in words (Postavke › O aplikaciji › Verzija, tasks 37 and 39; weAndMe's utils/updateStatus.ts, after tempoLab's
 * ui/updateStatus.ts): which JS is running, how a check from Settings went, and why Restart waits. Pure: it takes what
 * `expo-updates` gives and a `t`; the runtime part (loading the module, check → download → restart) is
 * hooks/useAppUpdates.ts over utils/updateRun.ts. Tested in utils/__tests__/updateStatus.test.ts.
 *
 * Not the store version (hooks/useVersionGate, utils/versionGate.ts): an over-the-air update keeps the build's version
 * number.
 */
import type { RestartHold } from './updateRun';

/** A translate function, as `useTranslation('app').t` (and the test's i18next instance) gives one. */
export type Translate = (key: string, params?: Record<string, unknown>) => string;

/** The `expo-updates` constants the Version line needs (type only: nothing is loaded here). */
export type RunningUpdate = Pick<typeof import('expo-updates'),
    'isEnabled' | 'isEmbeddedLaunch' | 'isEmergencyLaunch' | 'updateId' | 'createdAt' | 'channel'>;

/** What a build with updates off (or no expo-updates at all, or the web) reads as. */
export const UPDATES_OFF: RunningUpdate = {
    isEnabled: false, isEmbeddedLaunch: true, isEmergencyLaunch: false, updateId: null, createdAt: null, channel: null,
};

/** The update's ID as Settings shows it: the first 8 characters, as on expo.dev and in `eas update`'s output. */
export const shortUpdateId = (id: string) => id.slice(0, 8);

/**
 * " · 1a2b3c4d" after the version number while an update is running (task 28), so two bundles of the same build read
 * apart in a report; empty for the built-in code and wherever updates are off.
 */
export function versionSuffix(u: RunningUpdate): string {
    return u.isEnabled && !u.isEmbeddedLaunch && u.updateId ? ` · ${shortUpdateId(u.updateId)}` : '';
}

/**
 * Which JS is running, one line: "Ugrađeni kod · kanal development", "Ažuriranje 1a2b3c4d · 20. studenoga 2026. 14:05 ·
 * kanal development", or that updates are off in this build (the coding build, Metro, and every build until its EAS
 * project exists: app.config.js).
 */
export function runningText(t: Translate, u: RunningUpdate, formatDate: (d: Date) => string): string {
    if (!u.isEnabled) return t('settings.updates.off');
    const what = u.isEmbeddedLaunch || !u.updateId
        // After an update failed to start, expo-updates falls back to the built-in code.
        ? t(u.isEmergencyLaunch ? 'settings.updates.builtInFallback' : 'settings.updates.builtIn')
        : [t('settings.updates.update', { id: shortUpdateId(u.updateId) }), u.createdAt ? formatDate(u.createdAt) : null]
            .filter(Boolean).join(' · ');
    return u.channel ? `${what} · ${t('settings.updates.channel', { channel: u.channel })}` : what;
}

/**
 * Where a check from Settings is. `ready` also covers a fix the automatic check (hooks/useOtaUpdateCheck) downloaded.
 * `offlineMode`: the app's offline mode is on, so nothing was asked (not the same as `offline`, a check that found no
 * connection).
 */
export type CheckPhase = 'idle' | 'checking' | 'downloading' | 'none' | 'ready' | 'offline' | 'offlineMode' | 'error';

/** A check that does not answer in time (expo-updates' own requests time out after 60 s). */
export class UpdateTimeout extends Error {
    constructor() { super('timeout'); this.name = 'UpdateTimeout'; }
}

/**
 * iOS's words for "no connection" (NSURLError, in the phone's language; English and Croatian here; Android's are
 * English). expo-updates rejects with the native message and one code for every failure (ERR_UPDATES_CHECK /
 * ERR_UPDATES_FETCH), so the message is all there is.
 */
const OFFLINE = /offline|internet|network connection|not connected|could not connect|unable to resolve host|failed to connect|hostname|timed out|timeout|mrež|istek/i;

/**
 * The part of OFFLINE that means THIS PHONE has no connection at all (iOS's
 * NSURLErrorNotConnectedToInternet "The Internet connection appears to be offline.",
 * NSURLErrorNetworkConnectionLost "The network connection was lost.", their Croatian
 * "…internetska veza…" / "Mrežna veza…", and "not connected"), not that the update server
 * could not be reached: a hostname not found, a server that does not answer, no answer in
 * time (`UpdateTimeout`, "The request timed out."). Those still read as `offline` to
 * Postavke (checkFailure), but they count as a check. tempoLab's NO_CONNECTION, by way of
 * weAndMe's task 47 (here task 44): the automatic check (utils/otaCheck.ts) does not count a
 * check that failed this way, so the first return to the foreground once online asks at once.
 */
const NO_CONNECTION = /offline|internet|network connection|not connected|mrež/i;

/** A failed check or download: offline (or no answer in time), or another error with its message. */
export function checkFailure(e: unknown): { phase: 'offline' | 'error'; message: string } {
    const message = e instanceof Error ? e.message : String(e);
    return { phase: e instanceof UpdateTimeout || OFFLINE.test(message) ? 'offline' : 'error', message };
}

/** Whether a failed check or download failed because the phone has no connection at all (see NO_CONNECTION). */
export function noConnection(e: unknown): boolean {
    return !(e instanceof UpdateTimeout) && NO_CONNECTION.test(e instanceof Error ? e.message : String(e));
}

/** Each phase's line. Literal keys, so bin/CheckI18nCodeKeys.sh sees every one. */
const PHASE_KEYS: Record<Exclude<CheckPhase, 'idle' | 'error'>, string> = {
    checking: 'settings.updates.checking',
    downloading: 'settings.updates.downloading',
    none: 'settings.updates.none',
    ready: 'settings.updates.ready',
    offline: 'settings.updates.offline',
    offlineMode: 'settings.updates.offlineMode',
};

/** The line under "Provjeri ažuriranja"; null before any check. */
export function checkText(t: Translate, phase: CheckPhase, message: string | null = null): string | null {
    switch (phase) {
        case 'idle': return null;
        case 'error': return t('settings.updates.error', { message: message || '?' });
        default: return t(PHASE_KEYS[phase]);
    }
}

/**
 * The phase Settings shows: a fix already downloaded (by the automatic check, or by an earlier tap) reads as ready --
 * also after a check that found no connection, since the restart needs none -- except while a new check runs, or after
 * an error (a restart that failed says why).
 */
export function shownPhase(phase: CheckPhase, downloaded: boolean): CheckPhase {
    return downloaded && phase !== 'checking' && phase !== 'downloading' && phase !== 'error' ? 'ready' : phase;
}

/** Why Restart waits, under the Settings button (null: it does not). Literal keys, as above. */
export function holdText(t: Translate, hold: RestartHold): string | null {
    switch (hold) {
        case 'attendance': return t('settings.updates.waitAttendance');
        case 'saving': return t('settings.updates.waitSaving');
        default: return null;
    }
}

/** The ready bar's sentence: ready, or ready but Restart waits (and for what). */
export function barText(t: Translate, hold: RestartHold): string {
    switch (hold) {
        case 'attendance': return t('settings.updates.barAttendance');
        case 'saving': return t('settings.updates.barBusy');
        default: return t('settings.updates.bar');
    }
}
