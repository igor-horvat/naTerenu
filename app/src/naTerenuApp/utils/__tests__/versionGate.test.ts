/**
 * The forced update (task 35; utils/versionGate.ts, utils/updateDeadline.ts; the runtime is hooks/useVersionGate.ts,
 * stores/useVersionCheckStore.ts, screens/HomeScreen/UpdateAvailableCard.tsx -- eventDrawMe's test): versions compared as
 * the API compares them, the floor, what an answer of GET /check/version puts in the store (and what a non-answer leaves
 * alone), the stored gate lifted at hydration by a build that meets the floor, the foreground re-check, the deadline's
 * tiers in local days, when Home's update card shows -- and that the runtime calls these rules and no copy of its own.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { VersionCheckResult } from '@library/services/checkService';
import type { ApiResponse } from '@library/types';

import { isCalendarDay, updateDeadline, UPDATE_DEADLINE_DAYS } from '../updateDeadline';
import {
    compareVersions, foregroundCheckDue, FOREGROUND_RECHECK_MS, isNewerVersion, meetsVersionFloor, mergeStoredGate,
    readVersionAnswer, updateCard, type UpdateCardInput,
} from '../versionGate';

const APP = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(APP, rel), 'utf8');

/** 10:00 local time on 20 Nov 2026; every day below is a LOCAL calendar day. */
const NOW = new Date(2026, 10, 20, 10, 0);
/** NOW's local day plus `n` days, as 'YYYY-MM-DD'. */
const day = (n: number, from: Date = NOW) => {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

describe('versions, as the API compares them', () => {
    it('numbers, not text; a missing part is 0', () => {
        assert.ok(compareVersions('1.10', '1.9') > 0);
        assert.ok(compareVersions('0.0.1', '0.1') < 0);
        assert.ok(compareVersions('2', '1.9.9.9') > 0);
        assert.equal(compareVersions('1.2', '1.2.0'), 0);
        assert.equal(compareVersions('0.0.1', '0.0.1.0'), 0);
    });

    it('newer: only above, and only for real versions', () => {
        assert.equal(isNewerVersion('0.0.2', '0.0.1'), true);
        assert.equal(isNewerVersion('0.1.0', '0.0.9'), true);
        assert.equal(isNewerVersion('0.0.1', '0.0.1'), false);
        assert.equal(isNewerVersion('0.0', '0.0.1'), false);
        for (const bad of [null, undefined, '', 'v0.2.0', '0.2.0-beta', '1.2.3.4.5', 'latest']) {
            assert.equal(isNewerVersion(bad, '0.0.1'), false, String(bad));
            assert.equal(isNewerVersion('9.9.9', bad), false, String(bad));
        }
    });

    it('the floor: at or above it passes; anything unreadable never does', () => {
        assert.equal(meetsVersionFloor('0.0.1', '0.0.1'), true);
        assert.equal(meetsVersionFloor('0.1.0', '0.1'), true);
        assert.equal(meetsVersionFloor('0.2.0', '0.1.9'), true);
        assert.equal(meetsVersionFloor('0.0.1', '0.0.2'), false);
        assert.equal(meetsVersionFloor('0.9.0', '0.10.0'), false, '10 is above 9');
        for (const bad of [null, undefined, '', 'none', '0.0.1 ', '1.0.0.0.0']) {
            assert.equal(meetsVersionFloor('9.9.9', bad), false, `floor ${String(bad)}`);
            assert.equal(meetsVersionFloor(bad, '0.0.1'), false, `installed ${String(bad)}`);
        }
    });
});

describe('an answer of GET /check/version', () => {
    const answer = (data: Partial<VersionCheckResult> | string | null, success = true) =>
        ({ success, data }) as ApiResponse<VersionCheckResult>;
    const full: VersionCheckResult = {
        ok: true, minVersion: '0.0.1', expireWarning: false, expireDate: '2026-11-30', app: 'naterenu', latestVersion: '0.0.2',
        maintenance: { enabled: false, message: '' }, storeUrl: { ios: 'https://apps.apple.com/app/id1', android: null },
    };

    it('a whole answer: the verdict, the store link, no maintenance', () => {
        assert.deepEqual(readVersionAnswer(answer(full)), {
            verdict: {
                updateRequired: false, minVersion: '0.0.1', expireWarning: false, expireDate: '2026-11-30', latestVersion: '0.0.2',
                storeUrl: { ios: 'https://apps.apple.com/app/id1', android: null },
            },
            maintenance: null,
        });
    });

    it('ok false raises the gate', () => {
        assert.equal(readVersionAnswer(answer({ ...full, ok: false }))?.verdict.updateRequired, true);
    });

    it('no answer changes nothing: an error, no connection, an empty body, a proxy\'s page, a body without ok', () => {
        assert.equal(readVersionAnswer(answer(full, false)), null);
        assert.equal(readVersionAnswer({ success: false, error: 'x', unreachable: true } as ApiResponse<VersionCheckResult>), null);
        assert.equal(readVersionAnswer(answer(null)), null);
        assert.equal(readVersionAnswer(answer('<html>502 Bad Gateway</html>')), null);
        assert.equal(readVersionAnswer(answer({ minVersion: '9.9.9' })), null);
        assert.equal(readVersionAnswer(answer({ ...full, ok: 'false' as unknown as boolean })), null);
    });

    it('an older API: what it does not send reads as none, and the stored store link is kept', () => {
        const v = readVersionAnswer(answer({ ok: true, minVersion: '0.0.1', expireWarning: false }))?.verdict;
        assert.deepEqual(v, { updateRequired: false, minVersion: '0.0.1', expireWarning: false, expireDate: null, latestVersion: null });
        assert.equal(v && 'storeUrl' in v, false, 'no storeUrl key: setState keeps the old link');
    });

    it('odd values: only a real day is a deadline, only true warns, only a string is a version', () => {
        const odd = (patch: Record<string, unknown>) => readVersionAnswer(answer({ ...full, ...patch }))?.verdict;
        assert.equal(odd({ expireDate: '2026-02-30' })?.expireDate, null);
        assert.equal(odd({ expireDate: '2026-11-30T00:00:00Z' })?.expireDate, null);
        assert.equal(odd({ expireDate: 20261130 })?.expireDate, null);
        assert.equal(odd({ expireWarning: 'yes' })?.expireWarning, false);
        assert.equal(odd({ expireWarning: true })?.expireWarning, true);
        assert.equal(odd({ minVersion: 1 })?.minVersion, null);
        assert.equal(odd({ latestVersion: null })?.latestVersion, null);
    });

    it('maintenance: the window with its message while it is on, even an empty one; none when off or absent', () => {
        const maintenance = (m: unknown) => readVersionAnswer(answer({ ...full, maintenance: m as VersionCheckResult['maintenance'] }))?.maintenance;
        assert.deepEqual(maintenance({ enabled: true, message: 'Radovi do 10:00' }), { message: 'Radovi do 10:00' });
        assert.deepEqual(maintenance({ enabled: true, message: '' }), { message: '' });
        assert.equal(maintenance({ enabled: false, message: 'old' }), null);
        assert.equal(maintenance(undefined), null);
    });
});

describe('the stored gate, at hydration (useVersionCheckStore merge)', () => {
    const current = { updateRequired: false, minVersion: null as string | null, latestVersion: null as string | null };

    it('lifted when this build meets the stored floor (installed from the store since)', () => {
        assert.equal(mergeStoredGate({ updateRequired: true, minVersion: '0.0.2' }, current, '0.0.2').updateRequired, false);
        assert.equal(mergeStoredGate({ updateRequired: true, minVersion: '0.0.2' }, current, '0.1.0').updateRequired, false);
    });

    it('kept below the floor, and when the floor is missing or unreadable: the start check settles it', () => {
        assert.equal(mergeStoredGate({ updateRequired: true, minVersion: '0.0.2' }, current, '0.0.1').updateRequired, true);
        assert.equal(mergeStoredGate({ updateRequired: true, minVersion: null }, current, '9.9.9').updateRequired, true);
        assert.equal(mergeStoredGate({ updateRequired: true, minVersion: 'soon' }, current, '9.9.9').updateRequired, true);
    });

    it('everything else stored comes back as it was; nothing stored = the defaults', () => {
        assert.deepEqual(mergeStoredGate({ updateRequired: true, minVersion: '0.0.2', latestVersion: '0.0.3' }, current, '0.0.2'),
            { updateRequired: false, minVersion: '0.0.2', latestVersion: '0.0.3' });
        assert.deepEqual(mergeStoredGate(undefined, current, '0.0.1'), current);
    });
});

describe('a return to the foreground', () => {
    const t0 = Date.UTC(2026, 10, 20, 9, 0);

    it('asks while no check has got through this run, and always while the gate is up', () => {
        assert.equal(foregroundCheckDue({ settled: false, updateRequired: false, lastCheckedAt: t0 }, t0 + 1000), true);
        assert.equal(foregroundCheckDue({ settled: true, updateRequired: true, lastCheckedAt: t0 }, t0 + 1000), true);
    });

    it('otherwise at most once an hour after the last answer', () => {
        assert.equal(FOREGROUND_RECHECK_MS, 60 * 60 * 1000);
        assert.equal(foregroundCheckDue({ settled: true, updateRequired: false, lastCheckedAt: t0 }, t0 + FOREGROUND_RECHECK_MS - 1), false);
        assert.equal(foregroundCheckDue({ settled: true, updateRequired: false, lastCheckedAt: t0 }, t0 + FOREGROUND_RECHECK_MS), true);
        assert.equal(foregroundCheckDue({ settled: true, updateRequired: false, lastCheckedAt: null }, t0), true);
    });
});

describe('the deadline (updateDeadline), in local calendar days', () => {
    it('today, tomorrow, a week, a month; nothing past it, before it or unreadable', () => {
        assert.deepEqual([updateDeadline(day(0), NOW)?.tier, updateDeadline(day(0), NOW)?.days], ['today', 0]);
        assert.deepEqual([updateDeadline(day(1), NOW)?.tier, updateDeadline(day(1), NOW)?.days], ['tomorrow', 1]);
        assert.equal(updateDeadline(day(2), NOW)?.tier, 'week');
        assert.equal(updateDeadline(day(7), NOW)?.tier, 'week');
        assert.equal(updateDeadline(day(8), NOW)?.tier, 'month');
        assert.equal(updateDeadline(day(UPDATE_DEADLINE_DAYS), NOW)?.tier, 'month');
        assert.equal(updateDeadline(day(UPDATE_DEADLINE_DAYS + 1), NOW), null);
        assert.equal(updateDeadline(day(-1), NOW), null);
        assert.equal(updateDeadline('2099-12-31', NOW), null, 'the default row');
        for (const bad of [null, undefined, '', '2026-11-31', '30.11.2026', '2026-11-30T00:00:00Z']) {
            assert.equal(updateDeadline(bad, NOW), null, String(bad));
        }
    });

    it('a day is the local day, whatever the hour and across a daylight-saving change', () => {
        const lateNight = new Date(2026, 10, 20, 23, 59);
        assert.equal(updateDeadline(day(1, lateNight), lateNight)?.tier, 'tomorrow');
        const justAfterMidnight = new Date(2026, 10, 21, 0, 1);
        assert.equal(updateDeadline(day(0, justAfterMidnight), justAfterMidnight)?.tier, 'today');
        // Europe moves its clocks on 29 March 2026 and 25 October 2026: a 23- and a 25-hour day.
        assert.equal(updateDeadline('2026-03-30', new Date(2026, 2, 28, 12, 0))?.days, 2);
        assert.equal(updateDeadline('2026-10-26', new Date(2026, 9, 24, 12, 0))?.days, 2);
        assert.equal(updateDeadline(day(3), NOW)?.date.getHours(), 0, 'local midnight, for formatting');
    });

    it('isCalendarDay: real days only', () => {
        assert.equal(isCalendarDay('2028-02-29'), true);
        assert.equal(isCalendarDay('2026-02-29'), false);
        assert.equal(isCalendarDay('2026-13-01'), false);
        assert.equal(isCalendarDay(new Date()), false);
    });
});

describe('Home\'s "Nova verzija" card', () => {
    const card = (patch: Partial<UpdateCardInput>, now = NOW) => updateCard({
        latestVersion: '0.0.2', current: '0.0.1', updateRequired: false, dismissedUpdateVersion: null, expireDate: null,
        dismissedDeadline: null, ...patch,
    }, now);

    it('only below an announced version, and never under the gate', () => {
        assert.deepEqual(card({}), { deadline: null, deadlineKey: null });
        assert.equal(card({ latestVersion: null }), null);
        assert.equal(card({ latestVersion: '0.0.1' }), null);
        assert.equal(card({ current: '0.1.0' }), null);
        assert.equal(card({ updateRequired: true }), null, 'Update required stands in for it');
    });

    it('✕ hides that version; the next announcement brings it back', () => {
        assert.equal(card({ dismissedUpdateVersion: '0.0.2' }), null);
        assert.notEqual(card({ dismissedUpdateVersion: '0.0.2', latestVersion: '0.0.3' }), null);
    });

    it('with a deadline: ✕ hides that tier of that date; a nearer tier comes back, even for a closed version', () => {
        const expireDate = day(10);
        const month = card({ expireDate });
        assert.equal(month?.deadline?.tier, 'month');
        assert.equal(month?.deadlineKey, `${expireDate}|month`);
        assert.notEqual(card({ expireDate, dismissedUpdateVersion: '0.0.2' }), null, 'a deadline beats the closed plain card');
        assert.equal(card({ expireDate, dismissedUpdateVersion: '0.0.2', dismissedDeadline: `${expireDate}|month` }), null);
        const fourDaysLater = new Date(2026, 10, 24, 10, 0);
        assert.equal(card({ expireDate, dismissedUpdateVersion: '0.0.2', dismissedDeadline: `${expireDate}|month` }, fourDaysLater)?.deadline?.tier, 'week');
        assert.notEqual(card({ expireDate: day(11), dismissedUpdateVersion: '0.0.2', dismissedDeadline: `${expireDate}|month` }), null, 'another date');
    });
});

describe('the runtime calls these rules (read as text)', () => {
    it('useVersionGate: the answer read by readVersionAnswer, the foreground by foregroundCheckDue; offline and unsettled stores ask nothing', () => {
        const hook = read('hooks/useVersionGate.ts');
        assert.match(hook, /const answer = readVersionAnswer\(res\);\s*if \(!answer\) return false;/);
        assert.match(hook, /\.\.\.answer\.verdict/);
        assert.match(hook, /foregroundCheckDue\(\{ settled: gateSettled, updateRequired, lastCheckedAt \}, Date\.now\(\)\)/);
        assert.match(hook, /if \(!storesReady\(\) \|\| useOfflineModeStore\.getState\(\)\.isOffline\) return Promise\.resolve\(false\);/);
        assert.match(hook, /versionCheck\(INSTALLED_VERSION\)/);
        assert.match(hook, /const INSTALLED_VERSION: string = appJson\.expo\.version;/);
        for (const copy of ['FOREGROUND_RECHECK_MS =', 'typeof data.ok', 'isCalendarDay(']) assert.ok(!hook.includes(copy), `no copy of ${copy}`);
    });

    it('the store lifts the gate with mergeStoredGate against app.json\'s version; the card asks updateCard', () => {
        assert.match(read('stores/useVersionCheckStore.ts'), /mergeStoredGate\(persisted as Partial<VersionCheckState> \| undefined, current, appJson\.expo\.version\)/);
        const cardSrc = read('screens/HomeScreen/UpdateAvailableCard.tsx');
        assert.match(cardSrc, /STORE_UPDATES_APPLY\s*\?\s*updateCard\(/);
        assert.ok(!cardSrc.includes('isNewerVersion('), 'no copy of the rule in the card');
    });
});
