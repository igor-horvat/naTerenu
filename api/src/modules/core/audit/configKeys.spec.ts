import { describe, expect, it, jest } from '@jest/globals';

// The real S3Service pulls in the AWS SDK (ESM-only uuid), which jest cannot load; the controller is imported only for
// its decorators.
jest.mock('../../../common/s3/s3.service', () => ({ S3Service: class { } }));

import { REQUIRE_REAUTH_KEY, RequireReauthOptions } from '../../../common/auth/reauth/reauth.guard';
import { AdminController } from './admin.controller';
import { CONFIG_WRITABLE, configWriteRefusal, isFloorKey, needsStepUp } from './configKeys';

const NOW = {
    app_version_naterenu: '1.2.0', min_required_version_naterenu: '1.0.0',
    app_version: '0.0.1', min_required_version: '0.0.1',
};

describe('configWriteRefusal', () => {
    it('writes only the version rows and the store links, never the switches', () => {
        expect(configWriteRefusal('maintenance_enabled', '1', NOW)).toBe('115205');
        expect(configWriteRefusal('nonsense', 'x', NOW)).toBe('115205');
        expect(configWriteRefusal('toString', 'x', NOW)).toBe('115205');
        expect(configWriteRefusal('__proto__', 'x', NOW)).toBe('115205');
        // 4 suffixes ('', naterenu, srv, web) x 3 version rows + 1 store app x (2 store links + announce_from)
        expect(Object.keys(CONFIG_WRITABLE)).toHaveLength(15);
    });

    it('checks the shape of each kind of value', () => {
        expect(configWriteRefusal('app_version_naterenu', '1.3', NOW)).toBeNull();
        expect(configWriteRefusal('app_version_naterenu', 'v1.3', NOW)).toBe('115206');
        expect(configWriteRefusal('min_required_version_expire_naterenu', '2027-02-28', NOW)).toBeNull();
        expect(configWriteRefusal('min_required_version_expire_naterenu', '2027-02-30', NOW)).toBe('115206');
        expect(configWriteRefusal('min_required_version_expire_naterenu', '31.12.2099', NOW)).toBe('115206');
        expect(configWriteRefusal('store_url_ios_naterenu', '', NOW)).toBeNull();
        expect(configWriteRefusal('store_url_ios_naterenu', 'https://apps.apple.com/app/id1', NOW)).toBeNull();
        expect(configWriteRefusal('store_url_ios_naterenu', 'http://apps.apple.com/app/id1', NOW)).toBe('115206');
    });

    it('never lets a floor pass the released version, nor a release fall below its floor', () => {
        expect(configWriteRefusal('min_required_version_naterenu', '1.2.0', NOW)).toBeNull();
        expect(configWriteRefusal('min_required_version_naterenu', '1.2.1', NOW)).toBe('115207');
        expect(configWriteRefusal('app_version_naterenu', '0.9', NOW)).toBe('115207');
        expect(configWriteRefusal('min_required_version', '0.0.2', NOW)).toBe('115207');
        // A suffix with no released row of its own is not compared.
        expect(configWriteRefusal('min_required_version_web', '3.0', NOW)).toBeNull();
    });

    it('announce_from_naterenu takes an instant with a zone, or empty (DB 53)', () => {
        expect(configWriteRefusal('announce_from_naterenu', '', NOW)).toBeNull();
        expect(configWriteRefusal('announce_from_naterenu', '2026-10-28T14:00:00.000Z', NOW)).toBeNull();
        expect(configWriteRefusal('announce_from_naterenu', '2026-10-28T16:00+02:00', NOW)).toBeNull();
        // no zone, not a date, an impossible day
        expect(configWriteRefusal('announce_from_naterenu', '2026-10-28T14:00', NOW)).toBe('115206');
        expect(configWriteRefusal('announce_from_naterenu', 'in an hour', NOW)).toBe('115206');
        expect(configWriteRefusal('announce_from_naterenu', '2026-02-30T10:00Z', NOW)).toBe('115206');
        // never the srv / web twins: only the phone app goes through a store
        expect(configWriteRefusal('announce_from_srv', '', NOW)).toBe('115205');
    });

    it('floors (not their expire dates) want the password', () => {
        expect(isFloorKey('min_required_version_naterenu')).toBe(true);
        expect(isFloorKey('min_required_version')).toBe(true);
        expect(isFloorKey('min_required_version_srv')).toBe(true);
        expect(isFloorKey('min_required_version_expire_naterenu')).toBe(false);
        expect(isFloorKey('app_version_naterenu')).toBe(false);
        expect(isFloorKey(undefined)).toBe(false);
    });
});

describe('needsStepUp (task 32, as weAndMe\'s task 37)', () => {
    it('the step-up is wanted for the floors and nothing else writable', () => {
        const stepUp = Object.keys(CONFIG_WRITABLE).filter((k) => needsStepUp(k)).sort();
        expect(stepUp).toEqual(['min_required_version', 'min_required_version_naterenu', 'min_required_version_srv', 'min_required_version_web']);
        expect(needsStepUp('min_required_version_expire_naterenu')).toBe(false);
        expect(needsStepUp('announce_from_naterenu')).toBe(false);
        expect(needsStepUp('store_url_ios_naterenu')).toBe(false);
        expect(needsStepUp(undefined)).toBe(false);
        expect(needsStepUp(42)).toBe(false);
    });

    it('a floor with spaces round it still wants the password: the route trims the key before it writes', () => {
        for (const k of [' min_required_version_naterenu', 'min_required_version_naterenu ', '\tmin_required_version_naterenu\n']) {
            expect({ k, stepUp: needsStepUp(k) }).toEqual({ k, stepUp: true });
            // ... because this is what PUT /admin/config then writes.
            expect(configWriteRefusal(k.trim(), '1.1.0', NOW)).toBeNull();
        }
    });

    it('PUT /admin/config asks for the password through needsStepUp, on the raw body', () => {
        const handler = Object.getOwnPropertyDescriptor(AdminController.prototype, 'configSet')?.value as object;
        const options = Reflect.getMetadata(REQUIRE_REAUTH_KEY, handler) as RequireReauthOptions;
        expect(options).toMatchObject({ action: 'config.set', targetType: 'system' });
        expect(options.when?.({ Key: 'min_required_version_naterenu ', Value: '9.9.9' })).toBe(true);
        expect(options.when?.({ Key: 'min_required_version_srv', Value: '1.0.0' })).toBe(true);
        expect(options.when?.({ Key: 'app_version_naterenu', Value: '1.3.0' })).toBe(false);
        expect(options.when?.({ Key: 'store_url_ios_naterenu', Value: '' })).toBe(false);
        expect(options.when?.({})).toBe(false);
    });
});
