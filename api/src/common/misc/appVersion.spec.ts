import { describe, expect, it } from '@jest/globals';

import { announcedVersion, compareVersions, expireCalendarDay, resolveVersionGate } from './appVersion';

describe('announcedVersion (GET /check/version latestVersion, 2026-10-14)', () => {
    const config = {
        app_version: '9.9.9',
        app_version_naterenu: '0.3.9',
        app_version_srv: '0.0.25',
    };

    it('answers with the row of the app that asked', () => {
        expect(announcedVersion(config, 'naterenu')).toBe('0.3.9');
        expect(announcedVersion(config, 'srv')).toBe('0.0.25');
    });

    it('accepts the full slug, as the gate does', () => {
        expect(announcedVersion(config, 'naTerenu')).toBe('0.3.9');
        expect(announcedVersion(config, 'NATERENU')).toBe('0.3.9');
    });

    it('never falls back to the unsuffixed row: it speaks for builds that never read this', () => {
        expect(announcedVersion(config, undefined)).toBeNull();
        expect(announcedVersion(config, null)).toBeNull();
        expect(announcedVersion(config, 'web')).toBeNull();
        expect(announcedVersion(config, 'web')).toBeNull();
    });

    it('drops a value that is not a version, as AdminConfigSet would have (115223)', () => {
        expect(announcedVersion({ app_version_naterenu: '' }, 'naterenu')).toBeNull();
        expect(announcedVersion({ app_version_naterenu: 'next' }, 'naterenu')).toBeNull();
        expect(announcedVersion({ app_version_naterenu: '0.3.9-beta' }, 'naterenu')).toBeNull();
        expect(announcedVersion({ app_version_naterenu: '1.2.3.4.5' }, 'naterenu')).toBeNull();
        expect(announcedVersion({ app_version_naterenu: ' 0.3.9 ' }, 'naterenu')).toBe('0.3.9');
        expect(announcedVersion({ app_version_naterenu: '1' }, 'naterenu')).toBe('1');
    });
});

describe('announcedVersion held back by announce_from_<app> (2026-10-22)', () => {
    const at = Date.parse('2026-10-22T14:30:00Z');
    const config = { app_version_naterenu: '0.3.12', announce_from_naterenu: '2026-10-22T14:30:00Z' };

    it('answers nothing before the instant, the version from it on', () => {
        expect(announcedVersion(config, 'naterenu', at - 1)).toBeNull();
        expect(announcedVersion(config, 'naterenu', at)).toBe('0.3.12');
        expect(announcedVersion(config, 'naterenu', at + 60_000)).toBe('0.3.12');
    });

    it('reads an instant in any zone', () => {
        const local = { ...config, announce_from_naterenu: '2026-10-22T16:30:00+02:00' };
        expect(announcedVersion(local, 'naterenu', at - 1)).toBeNull();
        expect(announcedVersion(local, 'naterenu', at)).toBe('0.3.12');
    });

    it('holds nothing back when the row is empty, missing or unreadable', () => {
        for (const value of ['', '  ', 'in an hour', '2026-10-22 14:30', '2026-02-30T10:00:00Z']) {
            expect(announcedVersion({ ...config, announce_from_naterenu: value }, 'naterenu', at - 1)).toBe('0.3.12');
        }
        expect(announcedVersion({ app_version_naterenu: '0.3.12' }, 'naterenu', at - 1)).toBe('0.3.12');
    });

    it('holds back only the app whose row it is', () => {
        const both = { ...config, app_version_srv: '0.0.28' };
        expect(announcedVersion(both, 'srv', at - 1)).toBe('0.0.28');
    });
});

describe('resolveVersionGate', () => {
    it('takes the per-app floor over the global one', () => {
        const gate = resolveVersionGate(
            { min_required_version: '0.0.1', min_required_version_naterenu: '0.3.4' }, '0.3.3', 'naterenu',
        );
        expect(gate).toMatchObject({ minVersion: '0.3.4', ok: false, appName: 'naterenu' });
    });

    it('falls back to the global floor, then to 0.0.1', () => {
        expect(resolveVersionGate({ min_required_version: '0.2.0' }, '0.1.9', 'srv').ok).toBe(false);
        expect(resolveVersionGate({}, '0.0.1', 'naterenu')).toMatchObject({ minVersion: '0.0.1', ok: true });
    });

    it('refuses a client that sent no version', () => {
        expect(resolveVersionGate({}, '', 'naterenu').ok).toBe(false);
    });

    it('sends the expire date as a calendar day, per-app row first (2026-10-26)', () => {
        const config = { min_required_version_expire: '2099-12-31', min_required_version_expire_naterenu: '2026-11-30' };
        expect(resolveVersionGate(config, '0.3.13', 'naterenu').expireDate).toBe('2026-11-30');
        expect(resolveVersionGate(config, '0.0.28', 'srv').expireDate).toBe('2099-12-31');
        expect(resolveVersionGate({}, '0.3.13', 'naterenu').expireDate).toBeNull();
    });
});

describe('expireCalendarDay', () => {
    it('passes a day through unchanged: never an instant, never shifted by a zone', () => {
        expect(expireCalendarDay('2026-11-30')).toBe('2026-11-30');
        expect(expireCalendarDay(' 2026-11-30 ')).toBe('2026-11-30');
    });

    it('reads what STR_TO_DATE(v, "%Y-%m-%d") lets AdminConfigSet store', () => {
        expect(expireCalendarDay('2026-1-5')).toBe('2026-01-05');
        expect(expireCalendarDay('2026-11-30 12:00:00')).toBe('2026-11-30');
        expect(expireCalendarDay('2026-11-30T23:00:00Z')).toBe('2026-11-30');
    });

    it('is null for anything that is not a real day', () => {
        for (const value of [undefined, null, '', 'soon', '30.11.2026', '2026-02-30', '2026-13-01', '2026-11-301']) {
            expect(expireCalendarDay(value)).toBeNull();
        }
        expect(expireCalendarDay('2028-02-29')).toBe('2028-02-29');
    });
});

describe('compareVersions', () => {
    it('compares numerically, missing parts as 0', () => {
        expect(compareVersions('0.3.10', '0.3.9')).toBeGreaterThan(0);
        expect(compareVersions('0.3', '0.3.0')).toBe(0);
        expect(compareVersions('0.3.8', '0.3.9')).toBeLessThan(0);
    });
});
