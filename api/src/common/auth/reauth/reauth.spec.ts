import { describe, expect, it, jest } from '@jest/globals';
import { HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';

import {
    REAUTH_PROOF_TTL_SECONDS, checkReauthProof, deriveReauthProofKey, reauthProofAudience, signReauthProof,
} from './reauthProof';
import { ReauthService } from './reauth.service';
import { ReauthGuard, type RequireReauthOptions } from './reauth.guard';
import type { OwnPasswordService } from '../ownPassword.service';
import type { AuditService } from '../../../modules/core/audit/audit.service';

const SECRET = 'test-access-secret';
const KEY = deriveReauthProofKey(SECRET);
const AUD = reauthProofAudience('code');

const codeOf = async (p: Promise<unknown>): Promise<string> => {
    try { await p; return 'ok'; } catch (e) { return e instanceof HttpException ? e.message : 'other'; }
};

describe('reauth proof', () => {
    it('is accepted for the same admin and session, and only for them', () => {
        const { proof } = signReauthProof(KEY, AUD, 7, 'jti-a');
        expect(checkReauthProof(KEY, AUD, proof, 7, 'jti-a').ok).toBe(true);
        expect(checkReauthProof(KEY, AUD, proof, 8, 'jti-a')).toEqual({ ok: false, reason: 'other_admin' });
        expect(checkReauthProof(KEY, AUD, proof, 7, 'jti-b')).toEqual({ ok: false, reason: 'other_session' });
    });

    it('is refused in another environment, once expired, and when altered', () => {
        const { proof } = signReauthProof(KEY, AUD, 7, 'jti-a');
        expect(checkReauthProof(KEY, reauthProofAudience('prod'), proof, 7, 'jti-a')).toEqual({ ok: false, reason: 'invalid' });
        const old = signReauthProof(KEY, AUD, 7, 'jti-a', Date.now() - (REAUTH_PROOF_TTL_SECONDS + 5) * 1000);
        expect(checkReauthProof(KEY, AUD, old.proof, 7, 'jti-a')).toEqual({ ok: false, reason: 'expired' });
        const tampered = `${proof.slice(0, -3)}${proof.slice(-3) === 'AAA' ? 'BBB' : 'AAA'}`;
        expect(checkReauthProof(KEY, AUD, tampered, 7, 'jti-a')).toEqual({ ok: false, reason: 'invalid' });
    });

    it('an access token signed with the raw secret is not a proof', () => {
        const access = new JwtService({}).sign({ userID: 7, jti: 'jti-a' }, { secret: SECRET, algorithm: 'HS256' });
        expect(checkReauthProof(KEY, AUD, access, 7, 'jti-a')).toEqual({ ok: false, reason: 'invalid' });
    });

    it('missing and malformed are told apart', () => {
        expect(checkReauthProof(KEY, AUD, undefined, 7, 'j')).toEqual({ ok: false, reason: 'missing' });
        expect(checkReauthProof(KEY, AUD, ['a', 'b'], 7, 'j')).toEqual({ ok: false, reason: 'malformed' });
        expect(checkReauthProof(KEY, AUD, 'x'.repeat(5000), 7, 'j')).toEqual({ ok: false, reason: 'malformed' });
    });

    it('refuses to sign or check without a secret', () => {
        expect(() => deriveReauthProofKey('')).toThrow();
    });
});

const configFor = () => ({
    get: (key: string) => (key === 'config' ? 'code' : key === 'tokens' ? { secret: SECRET } : undefined),
}) as unknown as ConfigService;

const passwordFor = (right: string) => ({
    verify: jest.fn((_r: string, _u: number, password: unknown) => (password === right
        ? Promise.resolve()
        : Promise.reject(new HttpException('115658', 406)))),
}) as unknown as OwnPasswordService;

describe('ReauthService', () => {
    it('issues only after the right password, and the proof then steps up', async () => {
        const s = new ReauthService(configFor(), passwordFor('right'));
        expect(await codeOf(s.issue('r', 7, 'jti-a', 'wrong'))).toBe('115658');
        const issued = await s.issue('r', 7, 'jti-a', 'right');
        expect(await s.stepUp('r', { actorUserID: 7, sessionJti: 'jti-a', proof: issued.proof, password: undefined })).toBe('proof');
    });

    it('46901 with nothing, 46902 for a foreign proof, password path wins when sent', async () => {
        const s = new ReauthService(configFor(), passwordFor('right'));
        expect(await codeOf(s.stepUp('r', { actorUserID: 7, sessionJti: 'j', proof: undefined, password: undefined }))).toBe('46901');
        const other = signReauthProof(KEY, AUD, 8, 'j').proof;
        expect(await codeOf(s.stepUp('r', { actorUserID: 7, sessionJti: 'j', proof: other, password: undefined }))).toBe('46902');
        expect(await s.stepUp('r', { actorUserID: 7, sessionJti: 'j', proof: other, password: 'right' })).toBe('password');
        expect(await codeOf(s.stepUp('r', { actorUserID: 7, sessionJti: 'j', proof: undefined, password: 'nope' }))).toBe('115658');
    });
});

describe('ReauthGuard', () => {
    const contextFor = (body: Record<string, unknown>, headers: Record<string, string> = {}, params: Record<string, string> = {}) => ({
        getHandler: () => null,
        switchToHttp: () => ({
            getRequest: () => ({ body, headers, params }),
            getResponse: () => ({ locals: { requestID: 'r', decoded: { userID: 7, jti: 'jti-a' } } }),
        }),
    }) as unknown as ExecutionContext;

    const guardFor = (options: RequireReauthOptions | undefined) => {
        const logRefusal = jest.fn((...args: unknown[]) => Promise.resolve(args.length));
        const reflector = { get: () => options } as unknown as Reflector;
        const service = new ReauthService(configFor(), passwordFor('right'));
        const guard = new ReauthGuard(reflector, service, { logRefusal } as unknown as AuditService);
        return { guard, logRefusal, service };
    };

    it('takes Password out of the body whatever it decides', async () => {
        const { guard } = guardFor({ action: 'user.erase', targetType: 'user' });
        const body: Record<string, unknown> = { Password: 'right', ConfirmEmail: 'a@b.c' };
        expect(await guard.canActivate(contextFor(body))).toBe(true);
        expect(body).toEqual({ ConfirmEmail: 'a@b.c' });
    });

    it('lets the harmless form through without asking', async () => {
        const { guard } = guardFor({ action: 'storage.sweep.apply', targetType: 'system', when: (b) => Number(b.Apply) === 1 });
        expect(await guard.canActivate(contextFor({ Apply: 0 }))).toBe(true);
        expect(await codeOf(guard.canActivate(contextFor({ Apply: 1 })))).toBe('46901');
    });

    it('accepts a proof in the header', async () => {
        const { guard, service } = guardFor({ action: 'user.erase', targetType: 'user' });
        const { proof } = await service.issue('r', 7, 'jti-a', 'right');
        expect(await guard.canActivate(contextFor({}, { 'x-reauth-proof': proof }))).toBe(true);
    });

    it('audits a refusal under the endpoint’s own action and target', async () => {
        const { guard, logRefusal } = guardFor({ action: 'user.erase', targetType: 'user', targetParam: 'UserID' });
        expect(await codeOf(guard.canActivate(contextFor({ Password: 'wrong' }, {}, { UserID: '42' })))).toBe('115658');
        expect(logRefusal).toHaveBeenCalledWith('r',
            { actorUserID: 7, action: 'user.erase', targetType: 'user', targetID: 42 }, '115658', { reauth: 'password' });
    });

    it('fails closed without options', async () => {
        const { guard } = guardFor(undefined);
        expect(await codeOf(guard.canActivate(contextFor({})))).toBe('46901');
    });
});
