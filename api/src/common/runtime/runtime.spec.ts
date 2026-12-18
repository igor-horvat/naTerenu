import { describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';

import { MaintenanceGuard } from './maintenance.guard';
import { RuntimeFlagsService } from './runtimeFlags.service';
import type { DatabaseService } from '../database/mysql2.db.service';

const flagsWith = (rows: Array<{ ConfigKey: string; ConfigValue: string }> | 'fail') =>
    new RuntimeFlagsService({
        procedureExecute: jest.fn(() => (rows === 'fail' ? Promise.reject(new Error('down')) : Promise.resolve({ data: [rows] }))),
    } as unknown as DatabaseService);

const ctx = (url: string): ExecutionContext => ({
    switchToHttp: () => ({ getRequest: () => ({ originalUrl: url }), getResponse: () => ({ locals: { requestID: 'r' } }) }),
}) as unknown as ExecutionContext;

describe('MaintenanceGuard', () => {
    const on = [{ ConfigKey: 'maintenance_enabled', ConfigValue: '1' }, { ConfigKey: 'maintenance_message', ConfigValue: 'Back at 10' }];

    it('lets everything through when maintenance is off', async () => {
        expect(await new MaintenanceGuard(flagsWith([])).canActivate(ctx('/api/v1/user/profile/me'))).toBe(true);
    });
    it('refuses an ordinary route with 503 and the message when it is on', async () => {
        await expect(new MaintenanceGuard(flagsWith(on)).canActivate(ctx('/api/v1/user/profile/me?x=1'))).rejects.toMatchObject({ status: 503, message: 'Back at 10' });
    });
    it('keeps the version check, sign-in and the console open', async () => {
        const g = new MaintenanceGuard(flagsWith(on));
        for (const u of ['/api/v1/check/version?v=1', '/api/v1/defaults/languages', '/api/v1/login', '/api/v1/refresh/token', '/api/v1/admin/flags', '/api/v1/user/admin/list', '/api/v1/clubs/admin/list']) {
            expect(await g.canActivate(ctx(u))).toBe(true);
        }
    });
    it('keeps the public /health open (task 30), and nothing else that starts with it', async () => {
        const g = new MaintenanceGuard(flagsWith(on));
        for (const u of ['/api/v1/health', '/api/v1/health?x=1', '/health']) {
            expect(await g.canActivate(ctx(u))).toBe(true);
        }
        await expect(g.canActivate(ctx('/api/v1/healthx'))).rejects.toMatchObject({ status: 503 });
        await expect(g.canActivate(ctx('/api/v1/medical/health'))).rejects.toMatchObject({ status: 503 });
    });
    it('does not treat a lookalike as an open prefix', async () => {
        await expect(new MaintenanceGuard(flagsWith(on)).canActivate(ctx('/api/v1/adminx'))).rejects.toMatchObject({ status: 503 });
    });
    it('names the refused route in its log line without a link\'s token (task 32)', async () => {
        const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        const token = '0b7c9e1e-1111-4222-8333-444455556666';
        await expect(new MaintenanceGuard(flagsWith(on)).canActivate(ctx(`/api/v1/public/slips/${token}/pdf?Lang=hr`))).rejects.toMatchObject({ status: 503 });
        await expect(new MaintenanceGuard(flagsWith(on)).canActivate(ctx(`/api/v1/invites/${token}/accept`))).rejects.toMatchObject({ status: 503 });
        const lines = log.mock.calls.map((c) => JSON.stringify(c)).join('\n');
        log.mockRestore();
        expect(lines).toContain('|Maintenance=> refused /public/slips/***/pdf');
        expect(lines).toContain('|Maintenance=> refused /invites/***/accept');
        expect(lines).not.toContain(token);
    });

    it('reads as OFF when the flags cannot be read', async () => {
        expect(await new MaintenanceGuard(flagsWith('fail')).canActivate(ctx('/api/v1/user/profile/me'))).toBe(true);
    });
});

