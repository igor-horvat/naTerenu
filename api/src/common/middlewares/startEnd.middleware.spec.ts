import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

import { redactLocationParams, StartEndMiddleware } from './startEnd.middleware';

/**
 * A token or a code in a URL must never reach a log (task 32, weAndMe's task 37 from tempoLab): the access log's line,
 * and every other line that names a URL (the exception filter has its own spec beside it; MaintenanceGuard's is in
 * runtime.spec.ts). Na Terenu's credential paths: an invitation (/invites/<token>: a club role, a child's adult, a member
 * claim), the e-mail verification (/user/verifyemail/<uuid>) and a slip's link (/public/slips/<token>: a member's debt).
 */
const UUID = '0b7c9e1e-1111-4222-8333-444455556666';
const SECRETS = [UUID, 'SECRET123', 'ana%40example.com', 'ana@example.com', 'ExponentPushToken[abc]', 'K7M2PXQ4RT', 'hunter2', '45.81', '15.97'];
const leaks = (line: string): string[] => SECRETS.filter((s) => line.includes(s));

/** Every string the spies were called with, joined. */
const logged = (...spies: Array<{ mock: { calls: unknown[][] } }>): string =>
    spies.flatMap((s) => s.mock.calls.map((c) => JSON.stringify(c))).join('\n');

afterEach(() => { jest.restoreAllMocks(); });

describe('redactLocationParams', () => {
    it('cuts the credential path segments: an invitation, the e-mail verification, a slip\'s link', () => {
        expect(redactLocationParams(`/api/v1/user/verifyemail/${UUID}`)).toBe('/api/v1/user/verifyemail/***');
        expect(redactLocationParams(`/api/v1/invites/${UUID}`)).toBe('/api/v1/invites/***');
        expect(redactLocationParams(`/api/v1/invites/${UUID}/accept`)).toBe('/api/v1/invites/***/accept');
        expect(redactLocationParams(`/api/v1/invites/${UUID}/signup`)).toBe('/api/v1/invites/***/signup');
        expect(redactLocationParams(`/api/v1/public/slips/${UUID}/png?Lang=hr`)).toBe('/api/v1/public/slips/***/png?Lang=hr');
        expect(redactLocationParams('/api/v1/PUBLIC/SLIPS/SECRET123')).toBe('/api/v1/PUBLIC/SLIPS/***');
    });

    it('leaves the ordinary routes and their ids', () => {
        expect(redactLocationParams('/api/v1/clubs/12/members/7')).toBe('/api/v1/clubs/12/members/7');
        expect(redactLocationParams('/api/v1/clubs/1/fees/slips/send')).toBe('/api/v1/clubs/1/fees/slips/send');
        expect(redactLocationParams('/api/v1/invites')).toBe('/api/v1/invites');
    });

    it('cuts identifying, locating and secret query params, any case, and keeps the rest', () => {
        const url = '/api/v1/x?token=SECRET123&Email=ana%40example.com&PushToken=ExponentPushToken[abc]'
            + '&code=K7M2PXQ4RT&password=hunter2&lat=45.81&lng=15.97&q=ana&limit=20&offset=0';
        const out = redactLocationParams(url);
        expect(out).toBe('/api/v1/x?token=***&Email=***&PushToken=***&code=***&password=***&lat=***&lng=***&q=***&limit=20&offset=0');
        expect(leaks(out)).toEqual([]);
    });

    it('cuts a param with no value and both a path and a query at once', () => {
        expect(redactLocationParams('/api/v1/x?token')).toBe('/api/v1/x?token=***');
        expect(redactLocationParams(`/api/v1/user/verifyemail/${UUID}?token=SECRET123&v=2`)).toBe('/api/v1/user/verifyemail/***?token=***&v=2');
    });
});

describe('StartEndMiddleware', () => {
    it('logs the method and the redacted URL, never the token', () => {
        const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        const req = {
            ip: '10.0.0.1', method: 'GET', originalUrl: `/api/v1/public/slips/${UUID}/pdf?email=ana%40example.com&Lang=hr`,
            get: () => 'jest',
        } as unknown as Request;
        const res = { locals: { requestID: 'r1' }, on: jest.fn() } as unknown as Response;
        const next = jest.fn() as unknown as NextFunction;

        new StartEndMiddleware().use(req, res, next);

        const line = logged(log);
        expect(line).toContain('GET /api/v1/public/slips/***/pdf?email=***&Lang=hr');
        expect(leaks(line)).toEqual([]);
        expect(next).toHaveBeenCalled();
    });
});
