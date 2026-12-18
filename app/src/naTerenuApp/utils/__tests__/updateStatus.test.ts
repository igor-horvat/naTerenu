/**
 * Postavke › O aplikaciji › Verzija's over-the-air lines and the ready bar's words (task 37; utils/updateStatus.ts, weAndMe's
 * utils/__tests__/updateStatus.test.ts after tempoLab's) with expo-updates mocked: each case is the module's constants as
 * a build would give them (a dev store build on its built-in code, one running an update, no channel, updates off as in
 * the coding build and every build until its EAS project exists), then how a check from Settings reads, which failures
 * are no connection at all (`noConnection`, task 44, weAndMe's 47), and why Restart waits. English and Croatian, and
 * both languages having every string with the same placeholders.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import i18next from 'i18next';

import EN from '../../../assets/i18n/app/EN.json';
import HR from '../../../assets/i18n/app/HR.json';
import {
    barText, checkFailure, checkText, holdText, noConnection, runningText, shortUpdateId, shownPhase, UpdateTimeout, UPDATES_OFF,
    versionSuffix, type CheckPhase, type RunningUpdate, type Translate,
} from '../updateStatus';

// As the app's i18n/i18n.ts: no escaping, v4 JSON; the app's own namespace.
const i18n = i18next.createInstance();
i18n.init({
    lng: 'en', fallbackLng: false, ns: ['app'], defaultNS: 'app',
    resources: { en: { app: EN }, hr: { app: HR } },
    interpolation: { escapeValue: false }, compatibilityJSON: 'v4', initAsync: false,
});
const tOf = (lng: string): Translate => {
    const fixed = i18n.getFixedT(lng, 'app');
    return (key, params) => String(fixed(key, params));
};
const t = tOf('en');
const tHr = tOf('hr');
const day = (d: Date) => d.toISOString().slice(0, 10);

/** expo-updates' constants, mocked: a TestFlight / Play internal build of the dev variant on its built-in code. */
const mocked = (patch: Partial<RunningUpdate>): RunningUpdate => ({
    isEnabled: true,
    isEmbeddedLaunch: true,
    isEmergencyLaunch: false,
    updateId: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0', // the embedded manifest has an ID too
    createdAt: new Date('2026-11-10T09:00:00Z'),
    channel: 'development',
    ...patch,
});
const update = { isEmbeddedLaunch: false, updateId: '1a2b3c4d-5e6f-4a1b-9c8d-7e6f5a4b3c2d', createdAt: new Date('2026-11-19T14:05:00Z') };
const OFF = 'Over-the-air updates are off in this build';

describe('which code is running', () => {
    it('built-in: the code that came with the build, and its channel', () => {
        assert.equal(runningText(t, mocked({}), day), 'Built-in code · channel development');
        assert.equal(runningText(t, mocked({ channel: 'production' }), day), 'Built-in code · channel production');
        assert.equal(runningText(tHr, mocked({}), day), 'Ugrađeni kod · kanal development');
    });

    it('an update: its short ID and date, and the channel', () => {
        assert.equal(runningText(t, mocked(update), day), 'Update 1a2b3c4d · 2026-11-19 · channel development');
        assert.equal(runningText(tHr, mocked(update), day), 'Ažuriranje 1a2b3c4d · 2026-11-19 · kanal development');
        assert.equal(shortUpdateId(update.updateId), '1a2b3c4d');
        assert.equal(runningText(t, mocked({ ...update, createdAt: null }), day), 'Update 1a2b3c4d · channel development');
    });

    it('no channel: the line without it', () => {
        assert.equal(runningText(t, mocked({ channel: null }), day), 'Built-in code');
        assert.equal(runningText(t, mocked({ ...update, channel: null }), day), 'Update 1a2b3c4d · 2026-11-19');
    });

    it('off (the coding build in Metro, a build without its EAS project, no expo-updates): one line, nothing else', () => {
        assert.equal(runningText(t, UPDATES_OFF, day), OFF);
        assert.equal(runningText(tHr, UPDATES_OFF, day), 'Ažuriranja preko zraka isključena su u ovom izdanju');
        // Whatever else the module says, off is off.
        assert.equal(runningText(t, mocked({ ...update, isEnabled: false }), day), OFF);
    });

    it('back on the built-in code after an update failed to start (the emergency fallback)', () => {
        assert.equal(runningText(t, mocked({ isEmergencyLaunch: true }), day), 'Built-in code (an update failed to start) · channel development');
        assert.equal(runningText(tHr, mocked({ isEmergencyLaunch: true }), day), 'Ugrađeni kod (ažuriranje se nije pokrenulo) · kanal development');
        // Launched as an update but with no ID: as built-in, never "Update undefined".
        assert.equal(runningText(t, mocked({ isEmbeddedLaunch: false, updateId: null }), day), 'Built-in code · channel development');
    });

    it('after the version number: " · 1a2b3c4d" only while an update runs (task 28)', () => {
        assert.equal(versionSuffix(mocked(update)), ' · 1a2b3c4d');
        assert.equal(versionSuffix(mocked({})), '');
        assert.equal(versionSuffix(mocked({ isEmbeddedLaunch: false, updateId: null })), '');
        assert.equal(versionSuffix(mocked({ ...update, isEnabled: false })), '');
        assert.equal(versionSuffix(UPDATES_OFF), '');
    });
});

describe('a check from Settings, in words', () => {
    it('every phase has its line; none before a check', () => {
        const lines: Record<CheckPhase, string | null> = {
            idle: null,
            checking: 'Checking for an update…',
            downloading: 'Downloading the update…',
            none: 'No update: this is the latest.',
            ready: 'An update is downloaded.',
            offline: 'No connection to the update server. Check the internet and try again.',
            offlineMode: 'Offline mode is on, so nothing was asked.',
            error: 'Could not check for updates: Unexpected manifest',
        };
        for (const [phase, line] of Object.entries(lines)) assert.equal(checkText(t, phase as CheckPhase, 'Unexpected manifest'), line, phase);
        assert.equal(checkText(t, 'error'), 'Could not check for updates: ?');
        assert.equal(checkText(tHr, 'none'), 'Nema ažuriranja: ovo je najnovije.');
        assert.equal(checkText(tHr, 'error', 'x'), 'Provjera ažuriranja nije uspjela: x');
    });

    it('a downloaded fix reads as ready, except while a new check runs or after an error', () => {
        // The restart needs no connection, so "offline" and offline mode give way to it too.
        for (const p of ['idle', 'none', 'offline', 'offlineMode', 'ready'] as CheckPhase[]) assert.equal(shownPhase(p, true), 'ready', p);
        for (const p of ['checking', 'downloading', 'error'] as CheckPhase[]) assert.equal(shownPhase(p, true), p, p);
        // Nothing downloaded: the phase as it is.
        for (const p of ['idle', 'none', 'checking', 'offline', 'offlineMode', 'error'] as CheckPhase[]) assert.equal(shownPhase(p, false), p, p);
    });

    it('offline: iOS says so in English or Croatian, Android in English, or there was no answer in time', () => {
        for (const m of [
            'The Internet connection appears to be offline.',
            'A server with the specified hostname could not be found.',
            'The request timed out.',
            'The network connection was lost.',
            'Could not connect to the server.',
            'Unable to resolve host "u.expo.dev": No address associated with hostname',
            'Failed to connect to u.expo.dev/104.18.0.1:443',
            'Čini se da internetska veza nije aktivna.',
            'Mrežna veza je izgubljena.',
            'Zahtjevu je istekla vremenska granica.',
        ]) assert.equal(checkFailure(new Error(m)).phase, 'offline', m);
        assert.deepEqual(checkFailure(new UpdateTimeout()), { phase: 'offline', message: 'timeout' });
    });

    it('no connection at all (the automatic check does not count it, task 44, weAndMe\'s 47, tempoLab\'s) is only the phone\'s own offline, not a server out of reach', () => {
        for (const m of [
            'The Internet connection appears to be offline.',
            'The network connection was lost.',
            'Čini se da internetska veza nije aktivna.',
            'Mrežna veza je izgubljena.',
        ]) assert.equal(noConnection(new Error(m)), true, m);
        for (const m of [
            'A server with the specified hostname could not be found.',
            'The request timed out.',
            'Zahtjevu je istekla vremenska granica.',
            'Could not connect to the server.',
            // Android's words, which it also gives in Airplane mode: they count (tempoLab's rule, kept as weAndMe's).
            'Unable to resolve host "u.expo.dev": No address associated with hostname',
            'Failed to connect to u.expo.dev/104.18.0.1:443',
            'Failed to parse manifest JSON',
        ]) assert.equal(noConnection(new Error(m)), false, m);
        assert.equal(noConnection(new UpdateTimeout()), false);
        assert.equal(noConnection('ERR_UPDATES_CHECK'), false);
    });

    it('anything else is an error, with its message', () => {
        assert.deepEqual(checkFailure(new Error('Failed to parse manifest JSON')), { phase: 'error', message: 'Failed to parse manifest JSON' });
        assert.deepEqual(checkFailure('ERR_UPDATES_DISABLED'), { phase: 'error', message: 'ERR_UPDATES_DISABLED' });
    });
});

describe('why Restart waits: the bar and the button', () => {
    it('the bar: "Ispravak je spreman." -- or what it waits for: the attendance first, then anything being saved or sent', () => {
        assert.equal(barText(tHr, null), 'Ispravak je spreman.');
        assert.equal(barText(tHr, 'attendance'), 'Ispravak je spreman. Prvo se mora poslati evidencija dolazaka.');
        assert.equal(barText(tHr, 'saving'), 'Ispravak je spreman. Ponovno pokrenite kad se sve spremi i pošalje.');
        assert.equal(barText(t, null), 'A fix is ready.');
        assert.equal(barText(t, 'attendance'), 'A fix is ready. The attendance has to be sent first.');
        assert.equal(t('settings.updates.barRestart'), 'Restart');
        assert.equal(tHr('settings.updates.barRestart'), 'Ponovno pokreni');
        assert.equal(tHr('settings.updates.barLater'), 'Kasnije');
    });

    it('the button\'s line: nothing while it may go, else why it waits', () => {
        assert.equal(holdText(t, null), null);
        assert.equal(holdText(tHr, 'attendance'), 'Evidencija dolazaka još nije poslana. Ponovno pokrenite kad se pošalje.');
        assert.equal(holdText(t, 'saving'), 'Something is still being saved, sent or typed. Restart once it is done.');
        assert.equal(tHr('settings.updates.restart'), 'Ponovno pokreni za ažuriranje');
        assert.equal(tHr('settings.updates.check'), 'Provjeri ažuriranja');
    });
});

describe('both languages', () => {
    const ours = EN.settings.updates as Record<string, string>;
    const theirs = HR.settings.updates as Record<string, string>;
    const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

    it('HR has every update string, with the same placeholders, and none left in English', () => {
        assert.deepEqual(Object.keys(theirs).sort(), Object.keys(ours).sort());
        for (const k of Object.keys(ours)) {
            assert.ok(theirs[k].trim() !== '' && ours[k].trim() !== '', `${k} empty`);
            assert.deepEqual(vars(theirs[k]), vars(ours[k]), k);
            assert.notEqual(theirs[k], ours[k], `HR ${k} is the English text`);
        }
    });
});
