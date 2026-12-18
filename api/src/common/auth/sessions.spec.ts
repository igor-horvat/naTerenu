import { describe, expect, it, jest } from '@jest/globals';
import { HttpException } from '@nestjs/common';

import { SessionDenylistService } from './sessionDenylist.service';
import { OWN_PASSWORD_MAX_WRONG, OWN_PASSWORD_WINDOW_MS, OwnPasswordService } from './ownPassword.service';
import type { DatabaseService } from '../database/mysql2.db.service';

const codeOf = async (p: Promise<unknown>): Promise<string> => {
    try { await p; return 'ok'; } catch (e) { return e instanceof HttpException ? e.message : 'other'; }
};

describe('SessionDenylistService', () => {
    it('refuses a revoked jti and accepts others and tokens with no jti', async () => {
        const db = { procedureExecute: jest.fn(() => Promise.resolve({ data: [[{ Jti: 'cut' }]] })) } as unknown as DatabaseService;
        const s = new SessionDenylistService(db);
        expect(await s.isRevoked('r', 'cut')).toBe(true);
        expect(await s.isRevoked('r', 'live')).toBe(false);
        expect(await s.isRevoked('r', undefined)).toBe(false);
    });

    it('reads the database at most once per TTL, again after invalidate()', async () => {
        const call = jest.fn(() => Promise.resolve({ data: [[]] }));
        const s = new SessionDenylistService({ procedureExecute: call } as unknown as DatabaseService);
        await s.isRevoked('r', 'a'); await s.isRevoked('r', 'b'); await s.isRevoked('r', 'c');
        expect(call).toHaveBeenCalledTimes(1);
        s.invalidate();
        await s.isRevoked('r', 'a');
        expect(call).toHaveBeenCalledTimes(2);
    });

    it('fails OPEN when the list cannot be read, and stays quiet after a failure', async () => {
        const call = jest.fn(() => Promise.reject(new Error('db down')));
        const s = new SessionDenylistService({ procedureExecute: call } as unknown as DatabaseService);
        expect(await s.isRevoked('r', 'anything')).toBe(false);
        expect(await s.isRevoked('r', 'anything')).toBe(false);
        expect(call).toHaveBeenCalledTimes(1);
    });
});

describe('OwnPasswordService', () => {
    // Salt query answers a row; the match query answers a row only for 'right'.
    const dbFor = () => ({
        queryExecute: jest.fn((_r: string, sql: string, params: unknown[]) => {
            if (sql.includes('`Salt`')) return Promise.resolve([{ s: 'salt' }]);
            return Promise.resolve(params[1] === RIGHT_HASH ? [{ ok: 1 }] : []);
        }),
    }) as unknown as DatabaseService;
    // kriptiraj('right' + 'salt'), computed by the service itself below.
    let RIGHT_HASH = '';

    it('accepts the right password and refuses a wrong one with 115658', async () => {
        const { kriptiraj } = await import('../misc/stuff');
        RIGHT_HASH = kriptiraj('rightsalt');
        const s = new OwnPasswordService(dbFor());
        expect(await codeOf(s.verify('r', 1, 'right'))).toBe('ok');
        expect(await codeOf(s.verify('r', 1, 'wrong'))).toBe('115658');
    });

    it('refuses a missing or oversized password with 115660 without asking the database', async () => {
        const db = dbFor();
        const s = new OwnPasswordService(db);
        expect(await codeOf(s.verify('r', 1, undefined))).toBe('115660');
        expect(await codeOf(s.verify('r', 1, ''))).toBe('115660');
        expect(await codeOf(s.verify('r', 1, 'x'.repeat(101)))).toBe('115660');
        expect((db as unknown as { queryExecute: jest.Mock }).queryExecute).not.toHaveBeenCalled();
    });

    it('pauses after ten wrong in the window (115659), per account, and lifts when they age out', async () => {
        const s = new OwnPasswordService(dbFor());
        let t = 1_000_000;
        s.now = () => t;
        for (let i = 0; i < OWN_PASSWORD_MAX_WRONG; i++) expect(await codeOf(s.verify('r', 1, 'wrong'))).toBe('115658');
        expect(await codeOf(s.verify('r', 1, 'right'))).toBe('115659');
        expect(await codeOf(s.verify('r', 2, 'right'))).toBe('ok');
        t += OWN_PASSWORD_WINDOW_MS + 1;
        expect(await codeOf(s.verify('r', 1, 'right'))).toBe('ok');
    });

    it('a burst of parallel guesses cannot pass the limit', async () => {
        const s = new OwnPasswordService(dbFor());
        const codes = await Promise.all(Array.from({ length: 50 }, () => codeOf(s.verify('r', 9, 'wrong'))));
        expect(codes.filter((c) => c === '115658').length).toBe(OWN_PASSWORD_MAX_WRONG);
        expect(codes.filter((c) => c === '115659').length).toBe(50 - OWN_PASSWORD_MAX_WRONG);
    });
});
