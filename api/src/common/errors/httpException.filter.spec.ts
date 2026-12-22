import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, HttpException, HttpStatus, Logger, NotFoundException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';

import { AllExceptionFilter, redactErrorText } from './httpException.filter';
import { CodedException } from './codedException';
import { ErrorCodeService } from './errorCode.service';

/**
 * The exception filter's logs and answers (task 32: weAndMe's task 37, tempoLab's redactLocationParams in the UNHANDLED
 * line; Na Terenu's own: the answer's `path`, and the framework's messages that quote the request). A crash on a URL that
 * carries a token logged the URL as it came in; a body that is not JSON was logged AS TYPED (Node quotes it).
 */
const UUID = '0b7c9e1e-1111-4222-8333-444455556666';
const URL = `/api/v1/invites/${UUID}/accept?token=SECRET123&email=ana%40example.com&limit=5`;
const SECRETS = [UUID, 'SECRET123', 'ana%40example.com', 'hunter2'];

function run(exception: unknown, url = URL) {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const reply = jest.fn();
    const adapterHost = {
        httpAdapter: { getRequestUrl: (req: { originalUrl: string }) => req.originalUrl, reply },
    } as unknown as HttpAdapterHost;
    const host = {
        switchToHttp: () => ({
            getRequest: () => ({ originalUrl: url }),
            getResponse: () => ({ locals: { requestID: 'r1' } }),
        }),
    } as unknown as ArgumentsHost;

    new AllExceptionFilter(adapterHost, new ErrorCodeService()).catch(exception, host);

    const lines = (spy: typeof log) => spy.mock.calls.map((c) => JSON.stringify(c)).join('\n');
    const answer = JSON.stringify(reply.mock.calls[0]?.[1] ?? null);
    return { logged: lines(log), errored: lines(error), reply, answer };
}

/** What Node's JSON.parse says about a body, as body-parser hands it on. */
const parseError = (body: string): string => { try { JSON.parse(body); return ''; } catch (e) { return (e as Error).message; } };

afterEach(() => { jest.restoreAllMocks(); });

describe('AllExceptionFilter', () => {
    it('logs an unhandled error with the URL redacted, and answers with the redacted path: no token, no address', () => {
        const { errored, reply, answer } = run(new TypeError('boom'));
        expect(errored).toContain('|UNHANDLED /api/v1/invites/***/accept?token=***&email=***&limit=5: boom');
        expect(SECRETS.filter((s) => errored.includes(s))).toEqual([]);
        expect(reply).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ statusCode: 500, path: '/api/v1/invites/***/accept?token=***&email=***&limit=5' }), 500);
        expect(SECRETS.filter((s) => answer.includes(s))).toEqual([]);
    });

    it('a thrown non-Error is logged the same way', () => {
        const { errored } = run('a string', `/api/v1/public/slips/${UUID}`);
        expect(errored).toContain('|UNHANDLED /api/v1/public/slips/***: a string');
        expect(SECRETS.filter((s) => errored.includes(s))).toEqual([]);
    });

    it('logs an HttpException as its code and text only, with no URL at all', () => {
        const { logged, errored, reply } = run(new HttpException('100901', HttpStatus.NOT_ACCEPTABLE));
        expect(errored).toBe('');
        expect(logged).toMatch(/\|(System|Valid)Error=/);
        expect(logged).toContain('100901');
        expect(logged).toContain('Korisnik već postoji.');
        expect(logged).not.toContain('invites');
        expect(SECRETS.filter((s) => logged.includes(s))).toEqual([]);
        expect(reply).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ statusCode: 406, message: '100901' }), 406);
    });

    it('a refusal that names something (CodedException, task 71) carries its params; a plain one none', () => {
        const coded = run(new CodedException(118078, { rule: 'Večer' }));
        expect(coded.reply).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ statusCode: 406, message: '118078', params: { rule: 'Večer' } }), 406);
        const plain = run(new HttpException('118078', HttpStatus.NOT_ACCEPTABLE));
        expect(plain.answer).not.toContain('params');
    });

    it('A BODY THAT IS NOT JSON: neither the log nor the answer quotes it (a sign-in with a typo carried its password)', () => {
        for (const body of ['{"Email":"ana@example.com","Password":"hunter2",}', '{"Password":"hunter2" x}', '{"Password":"hunter2"', 'Password=hunter2']) {
            const message = parseError(body);
            expect(message.length).toBeGreaterThan(0);
            const { logged, answer } = run(new BadRequestException(message), '/api/v1/login');
            expect({ body, leaks: SECRETS.filter((s) => logged.includes(s) || answer.includes(s)) }).toEqual({ body, leaks: [] });
            expect(answer).toContain('The request body is not valid JSON.');
        }
    });

    it('a route that does not exist: Nest names the URL, the token cut', () => {
        const { logged, answer } = run(new NotFoundException(`Cannot POST /api/v1/invites/${UUID}/nothing?token=SECRET123`));
        expect(logged).toContain('Cannot POST /api/v1/invites/***/nothing?token=***');
        expect(SECRETS.filter((s) => logged.includes(s) || answer.includes(s))).toEqual([]);
    });
});

describe('redactErrorText', () => {
    it('leaves our codes, the maintenance message and the framework\'s plain texts as they are', () => {
        for (const m of ['100208', '46901', 'Na održavanju do 10 h.', 'Forbidden resource', 'Too Many Requests', 'Cannot GET /api/v1/clubs/3/nothing']) {
            expect(redactErrorText(m)).toBe(m);
        }
    });
});
