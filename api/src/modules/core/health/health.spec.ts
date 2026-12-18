import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import { GUARDS_METADATA } from '@nestjs/common/constants';

import type { DatabaseService } from '../../../common/database';
import { IS_PUBLIC_KEY } from '../../../common/decorators';
import { apiPackageVersion } from '../../../_globals/globals.controller';
import { HealthController } from './health.controller';
import { DB_CHECK_MS, HealthService } from './health.service';

/** A DatabaseService whose procedureExecute answers `answer` (a promise or a function making one). */
const dbWith = (answer: () => Promise<unknown>) => {
    const procedureExecute = jest.fn<(requestID: string, procedure: string, parameters: unknown[]) => Promise<unknown>>(() => answer());
    return { db: { procedureExecute } as unknown as DatabaseService, procedureExecute };
};
const versionSet = (v: unknown) => Promise.resolve({ data: [[{ _set: 'version', Version: v }]], exitCode: 0 });

describe('HealthService.database (GET /health, task 30)', () => {
    afterEach(() => { jest.useRealTimers(); });

    it('one CALL VersionDBGet(), no parameters: up, with VersionDB\'s number', async () => {
        const { db, procedureExecute } = dbWith(() => versionSet(20));
        expect(await new HealthService(db).database('r')).toEqual({ ok: true, schema: 20 });
        expect(procedureExecute).toHaveBeenCalledWith('r', 'CALL VersionDBGet()', []);
    });

    it('a proc that is missing, or a database that is down, is db false -- never a throw', async () => {
        const { db } = dbWith(() => Promise.reject(new Error('PROCEDURE naTerenu_code.VersionDBGet does not exist')));
        expect(await new HealthService(db).database('r')).toEqual({ ok: false, schema: null });
    });

    it('up with no readable number: schema null', async () => {
        const { db } = dbWith(() => Promise.resolve({ data: [[]], exitCode: 0 }));
        expect(await new HealthService(db).database('r')).toEqual({ ok: true, schema: null });
    });

    it(`a database slower than ${String(DB_CHECK_MS)} ms is down`, async () => {
        jest.useFakeTimers();
        const { db } = dbWith(() => new Promise(() => { /* never answers */ }));
        const pending = new HealthService(db).database('r');
        jest.advanceTimersByTime(DB_CHECK_MS);
        expect(await pending).toEqual({ ok: false, schema: null });
    });
});

describe('HealthController', () => {
    const config = { get: (k: string) => (k === 'config' ? 'code' : undefined) } as unknown as ConfigService;

    it('answers the six fields and nothing else: no user, no club, no secret', async () => {
        const { db } = dbWith(() => versionSet(20));
        const answer = await new HealthController(config, new HealthService(db)).health('r');
        expect(Object.keys(answer).sort()).toEqual(['config', 'db', 'ok', 'schema', 'time', 'version']);
        expect(answer).toMatchObject({ ok: true, config: 'code', version: apiPackageVersion(), db: true, schema: 20 });
        expect(Number.isNaN(Date.parse(answer.time))).toBe(false);
        expect(answer.time.endsWith('Z')).toBe(true);
    });

    it('is 200 (ok true) with the database down: db says so', async () => {
        const { db } = dbWith(() => Promise.reject(new Error('down')));
        expect(await new HealthController(config, new HealthService(db)).health('r'))
            .toMatchObject({ ok: true, db: false, schema: null });
    });

    it('is public: no token asked, no guard of its own', () => {
        const handler = Object.getOwnPropertyDescriptor(HealthController.prototype, 'health')?.value as object;
        expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
        expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toBeUndefined();
        expect(Reflect.getMetadata(GUARDS_METADATA, HealthController)).toBeUndefined();
    });
});
