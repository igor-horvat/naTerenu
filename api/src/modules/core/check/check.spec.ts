import { describe, expect, it } from '@jest/globals';
import type { Response } from 'express';

import { CheckController, DAILY_LATE_SECONDS, dailyStateOf, healthOf } from './check.controller';
import { JOBS_STALE_MS, jobsHeartbeat, type JobsService } from '../../../common/jobs/jobs.service';
import type { DatabaseService } from '../../../common/database';
import type { UserService } from '../user/user.service';
import type { RuntimeFlagsService } from '../../../common/runtime/runtimeFlags.service';

/** GET /check/health, the address the uptime check asks, and GET /check (RUNBOOK-environments.md §7; task 27). */
describe('GET /check/health (the uptime check)', () => {
    it('the jobs worker\'s heartbeat: ok while a tick started in the last 5 minutes; off with the timer off; else stalled', () => {
        const now = 1_800_000_000_000;
        expect(jobsHeartbeat(true, now - 61_000, now)).toBe('ok');
        expect(jobsHeartbeat(true, now - JOBS_STALE_MS, now)).toBe('ok');
        expect(jobsHeartbeat(true, now - JOBS_STALE_MS - 1, now)).toBe('stalled');
        expect(jobsHeartbeat(false, now, now)).toBe('off');
    });

    it('ok only when the database answers, the worker ticks AND the daily steps are neither late nor failing', () => {
        expect(healthOf(true, 'ok')).toEqual({ ok: true, db: 'ok', jobs: 'ok', daily: 'ok' });
        expect(healthOf(false, 'ok', 'unknown')).toEqual({ ok: false, db: 'down', jobs: 'ok', daily: 'unknown' });
        expect(healthOf(true, 'stalled')).toEqual({ ok: false, db: 'ok', jobs: 'stalled', daily: 'ok' });
        expect(healthOf(true, 'off')).toEqual({ ok: false, db: 'ok', jobs: 'off', daily: 'ok' });
        expect(healthOf(true, 'ok', 'late')).toEqual({ ok: false, db: 'ok', jobs: 'ok', daily: 'late' });
        expect(healthOf(true, 'ok', 'failing')).toEqual({ ok: false, db: 'ok', jobs: 'ok', daily: 'failing' });
    });

    it('the daily steps (task 27): late after 26 hours without a finished step -- unless the process is younger than that', () => {
        const day = DAILY_LATE_SECONDS;
        expect(dailyStateOf(false, 10, 0, 10)).toBe('unknown');
        expect(dailyStateOf(true, 3600, 0, 10 * day)).toBe('ok');
        expect(dailyStateOf(true, day, 0, 10 * day)).toBe('ok');
        expect(dailyStateOf(true, day + 1, 0, 10 * day)).toBe('late');
        expect(dailyStateOf(true, null, 0, 10 * day)).toBe('late');
        expect(dailyStateOf(true, null, 0, 3600)).toBe('ok');               // a fresh box: its first 03:00 step is still to come
        expect(dailyStateOf(true, day + 1, 0, day - 1)).toBe('ok');         // restarted after a long pause: it gets a day
        expect(dailyStateOf(true, 60, 1, 10 * day)).toBe('failing');        // a failed step wins over a recent other one
    });

    const controller = (db: boolean, jobs: 'ok' | 'off' | 'stalled', sets: unknown[] = []): CheckController =>
        new CheckController({} as UserService, {} as RuntimeFlagsService,
            { ping: () => Promise.resolve(db), procedureExecute: () => Promise.resolve({ data: sets }) } as unknown as DatabaseService,
            { heartbeat: () => jobs } as unknown as JobsService);
    const call = async (c: CheckController, route: 'health' | 'ping'): Promise<{ status: number; body: unknown; headers: Record<string, string> }> => {
        const out = { status: 200, body: null as unknown, headers: {} as Record<string, string> };
        const res = {
            status(code: number) { out.status = code; return this; },
            set(k: string, v: string) { out.headers[k] = v; return this; },
            json(b: unknown) { out.body = b; return this; },
        } as unknown as Response;
        await c[route]('test', res);
        return out;
    };
    // a proc's answer is an array of result sets, each an array of rows tagged with `_set`
    const lastSet = [[{ _set: 'last', JobKey: 'charge-run', RunDate: '2026-11-13', FinishedAtUtc: '2026-11-13T04:00:03Z', AgeSeconds: 3600 }]];

    it('GET /check/health: 200 when well, 503 (which part) when not; never cached', async () => {
        expect(await call(controller(true, 'ok', lastSet), 'health')).toEqual({ status: 200, body: { ok: true, db: 'ok', jobs: 'ok', daily: 'ok' }, headers: { 'Cache-Control': 'no-store' } });
        expect(await call(controller(false, 'ok'), 'health')).toMatchObject({ status: 503, body: { ok: false, db: 'down', daily: 'unknown' } });
        expect(await call(controller(true, 'stalled', lastSet), 'health')).toMatchObject({ status: 503, body: { ok: false, jobs: 'stalled' } });
        expect(await call(controller(true, 'ok', [...lastSet, [{ _set: 'failing', JobKey: 'dunning', RunDate: '2026-11-13' }]]), 'health'))
            .toMatchObject({ status: 503, body: { ok: false, daily: 'failing' } });
    });

    it('GET /check (task 27): always 200, with the latest finished daily step and the failing ones', async () => {
        const out = await call(controller(true, 'ok', [...lastSet, [{ _set: 'failing', JobKey: 'dunning', RunDate: '2026-11-12' }, { _set: 'failing', JobKey: 'dunning', RunDate: '2026-11-13' }]]), 'ping');
        expect(out.status).toBe(200);
        expect(out.body).toEqual({
            api: 'ok', ok: false, db: 'ok', jobs: 'ok', daily: 'failing',
            lastDailyStep: { step: 'charge-run', day: '2026-11-13', finishedAt: '2026-11-13T04:00:03Z', ageSeconds: 3600 },
            failingSteps: ['dunning'],
        });
        const down = await call(controller(false, 'ok'), 'ping');
        expect(down).toMatchObject({ status: 200, body: { api: 'ok', ok: false, db: 'down', daily: 'unknown', lastDailyStep: null, failingSteps: [] } });
        const throws = new CheckController({} as UserService, {} as RuntimeFlagsService,
            { ping: () => Promise.resolve(true), procedureExecute: () => Promise.reject(new Error('gone')) } as unknown as DatabaseService,
            { heartbeat: () => 'ok' } as unknown as JobsService);
        // the database answers, the steps' record cannot be read (a missing procedure): not "db down", the daily part unknown
        expect(await call(throws, 'health')).toEqual({ status: 503, body: { ok: false, db: 'ok', jobs: 'ok', daily: 'unknown' }, headers: { 'Cache-Control': 'no-store' } });
    });
});
