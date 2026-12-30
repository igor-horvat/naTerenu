import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { MAIL_LOG_PRUNE_STEP } from '../../modules/core/audit/mailLogPrune.worker';
import { LADDER_CONFIRM_JOB, LADDER_STEP } from '../../modules/core/ladder/ladderStepRules';
import { TOURNAMENT_CONFIRM_JOB } from '../../modules/core/tournaments/tournamentStepRules';
import { S3_SWEEP_STEP } from '../../modules/core/storage/s3Sweep.service';
import { REMINDERS_JOB } from '../../modules/core/reminders/remindersJob';
import { VOLUNTEERS_STEP } from '../../modules/core/volunteers/volunteerRules';
import { JobsService, isDailyStepName, nextRunOf, orderSteps, stepHour, type DailyStep, type MinuteJob } from './jobs.service';
import { asOfDay, nextDay, zagrebAt, zagrebHour, zagrebToday } from './zagrebDay';

const API = join(__dirname, '../../..');
const proc = (dir: string, name: string): string => readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');

/**
 * JobRuns in memory with JobRunClaim's rules (the row's primary key lets one claim through; a forced run never overlaps
 * a running one), and JobLocks with JobLockClaim's (free or the lease ran out; only the holder releases).
 */
function fakeDb() {
    const rows = new Map<string, { Status: string; Runs: number; RunBy: string; Summary?: string }>();
    const locks = new Map<string, { LockedBy: string; Until: number; Runs: number; LastStatus: string; LastSummary?: string; StartedAt?: number }>();
    const calls: string[] = [];
    const db = {
        procedureExecute: (_r: string, sql: string, p: unknown[]) => {
            calls.push(sql);
            if (sql.startsWith('CALL JobRunClaim')) {
                const [name, day, force, by] = p as [string, string, number, string];
                const k = `${name}|${day}`;
                const row = rows.get(k);
                if (!row) { rows.set(k, { Status: 'running', Runs: 1, RunBy: by }); return Promise.resolve({ data: [[{ _set: 'run', Claimed: 1, Reason: '' }]] }); }
                if (force === 1 && row.Status !== 'running') { row.Status = 'running'; row.Runs += 1; row.RunBy = by; return Promise.resolve({ data: [[{ _set: 'run', Claimed: 1, Reason: '' }]] }); }
                return Promise.resolve({ data: [[{ _set: 'run', Claimed: 0, Reason: row.Status }]] });
            }
            if (sql.startsWith('CALL JobLockClaim')) {
                const [name, by, lease, every] = p as [string, string, number, number];
                const l = locks.get(name) ?? { LockedBy: '', Until: 0, Runs: 0, LastStatus: '', StartedAt: 0 };
                locks.set(name, l);
                if ((l.LockedBy === '' || l.Until < Date.now()) && (!every || !l.StartedAt || l.StartedAt <= Date.now() - (every - 30) * 1000)) {
                    l.LockedBy = by; l.Until = Date.now() + lease * 1000; l.Runs += 1; l.StartedAt = Date.now();
                    return Promise.resolve({ data: [[{ _set: 'lock', Claimed: 1, LockedBy: by }]] });
                }
                return Promise.resolve({ data: [[{ _set: 'lock', Claimed: 0, LockedBy: l.LockedBy }]] });
            }
            if (sql.startsWith('CALL JobLockRelease')) {
                const [name, by, status, summary] = p as [string, string, string, string];
                const l = locks.get(name);
                if (l && l.LockedBy === by) { l.LockedBy = ''; l.Until = 0; l.LastStatus = status; l.LastSummary = summary; }
                return Promise.resolve({ data: [] });
            }
            if (sql.startsWith('CALL JobRunFinish')) {
                const [name, day, status, summary] = p as [string, string, string, string];
                const row = rows.get(`${name}|${day}`);
                if (row) { row.Status = status; row.Summary = summary; }
                return Promise.resolve({ data: [] });
            }
            return Promise.resolve({ data: [] });
        },
    };
    return { db, rows, locks, calls };
}

const service = (db: ReturnType<typeof fakeDb>['db'], profile = 'code') =>
    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-explicit-any
    new JobsService(db as any, { get: () => profile } as any);

const step = (name: string, hour: number, run: DailyStep['run'], group?: string): DailyStep => ({ name, hour, label: name, run, group });
const minute = (name: string, run: MinuteJob['run'], leaseSeconds?: number): MinuteJob => ({ name, label: name, run, leaseSeconds });

describe('the jobs worker: Zagreb\'s day and hour', () => {
    it('today and the hour are Zagreb\'s, in winter (UTC+1) and summer (UTC+2)', () => {
        expect(zagrebToday(new Date('2026-11-04T23:30:00Z'))).toBe('2026-11-05');
        expect(zagrebHour(new Date('2026-11-04T05:00:00Z'))).toBe(6);
        expect(zagrebHour(new Date('2026-07-01T04:00:00Z'))).toBe(6);
        expect(zagrebToday(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02');
    });
    it('the instant of an hour on a day; the next day; "as of"', () => {
        expect(zagrebAt('2026-11-05', 6).toISOString()).toBe('2026-11-05T05:00:00.000Z');
        expect(zagrebAt('2026-07-01', 6).toISOString()).toBe('2026-07-01T04:00:00.000Z');
        expect(nextDay('2026-12-31')).toBe('2027-01-01');
        expect(nextDay('2028-02-28')).toBe('2028-02-29');
        expect(asOfDay('2026-11-06')).toBe('2026-11-06');
        expect(asOfDay('2026-02-30')).toBeNull();
        expect(asOfDay('6.11.2026')).toBeNull();
    });
});

describe('the jobs worker: when a daily step runs', () => {
    it('before its hour: today at the hour; after it and not done: due now; done: tomorrow', () => {
        const before = nextRunOf(new Date('2026-11-05T01:00:00Z'), 6, false);       // 02:00 Zagreb
        expect(before).toEqual({ at: new Date('2026-11-05T05:00:00Z'), due: false });
        const now = new Date('2026-11-05T09:00:00Z');
        expect(nextRunOf(now, 6, false)).toEqual({ at: now, due: true });
        expect(nextRunOf(now, 6, true)).toEqual({ at: new Date('2026-11-06T05:00:00Z'), due: false });
    });
    it('steps go by hour, then as registered; a function hour is read each time', () => {
        const noop = () => Promise.resolve({});
        const list = orderSteps([step('c', 6, noop), step('a', 3, noop), step('d', 6, noop), step('b', 4, noop)]);
        expect(list.map((s) => s.name)).toEqual(['a', 'b', 'c', 'd']);
        expect(stepHour({ hour: () => 7 })).toBe(7);
        expect(stepHour({ hour: 99 })).toBe(0);
    });
    it('a step name is a JobRuns key: lower-case, dots and hyphens, at most 40', () => {
        expect(isDailyStepName('reminders')).toBe(true);
        expect(isDailyStepName('s3-sweep')).toBe(true);
        expect(isDailyStepName('Contract End')).toBe(false);
        expect(isDailyStepName('x'.repeat(41))).toBe(false);
    });
});

describe('the jobs worker: the daily lock and the runs', () => {
    it('registering: a bad name or the same name twice is refused', () => {
        const d = service(fakeDb().db);
        d.register(step('a-step', 3, () => Promise.resolve({})));
        expect(() => d.register(step('a-step', 4, () => Promise.resolve({})))).toThrow(/twice/);
        expect(() => d.register(step('Bad Name', 4, () => Promise.resolve({})))).toThrow(/bad step name/);
        // a minute job may not take a step's name, nor the other way round
        expect(() => d.registerMinute(minute('a-step', () => Promise.resolve({})))).toThrow(/twice/);
        d.registerMinute(minute('a-queue', () => Promise.resolve({})));
        expect(() => d.register(step('a-queue', 4, () => Promise.resolve({})))).toThrow(/twice/);
    });
    it('a run claims the day, runs the step with the day and records its summary', async () => {
        const f = fakeDb();
        const d = service(f.db);
        const seen: string[] = [];
        d.register(step('s', 3, ({ day, forced }) => { seen.push(`${day}:${String(forced)}`); return Promise.resolve({ n: 1 }); }));
        const r = await d.runNow('t', 's', '2026-11-06');
        expect(r).toMatchObject({ step: 's', day: '2026-11-06', claimed: true, status: 'done', summary: { n: 1 } });
        expect(seen).toEqual(['2026-11-06:true']);
        expect(f.rows.get('s|2026-11-06')).toMatchObject({ Status: 'done', Summary: '{"n":1}' });
    });
    it('a SECOND PROCESS does not run a step another process is running; once done, only a forced run takes the day again', async () => {
        const f = fakeDb();
        const a = service(f.db);
        const b = service(f.db);
        let runs = 0;
        let release: () => void = () => undefined;
        const slow = () => { runs += 1; return new Promise<Record<string, unknown>>((res) => { release = () => res({}); }); };
        a.register(step('s', 3, slow));
        b.register(step('s', 3, slow));
        const first = a.runNow('t', 's', '2026-11-06');
        await Promise.resolve();
        const second = await b.runNow('t', 's', '2026-11-06');
        expect(second).toMatchObject({ claimed: false, reason: 'running' });
        release();
        expect(await first).toMatchObject({ claimed: true, status: 'done' });
        expect(runs).toBe(1);
        // the timer's (unforced) claim of a day that is done answers 'done'
        expect((await f.db.procedureExecute('t', 'CALL JobRunClaim(?,?,?,?)', ['s', '2026-11-06', 0, 'b'])).data[0][0]).toMatchObject({ Claimed: 0, Reason: 'done' });
        // a forced run (the console) runs the day again: every step is idempotent
        const again = b.runNow('t', 's', '2026-11-06');
        await Promise.resolve();
        release();
        expect(await again).toMatchObject({ claimed: true, status: 'done' });
        expect(f.rows.get('s|2026-11-06')?.Runs).toBe(2);
    });
    it('a step that throws is the day\'s FAILED run (retried by the timer after 30 minutes); runNow never throws for it', async () => {
        const f = fakeDb();
        const d = service(f.db);
        d.register(step('s', 3, () => Promise.reject(new Error('listing failed'))));
        const r = await d.runNow('t', 's', '2026-11-06');
        expect(r).toMatchObject({ claimed: true, status: 'failed', error: 'listing failed' });
        expect(f.rows.get('s|2026-11-06')?.Status).toBe('failed');
    });
    it('an unknown step is 118601; a group runs its steps in order', async () => {
        const d = service(fakeDb().db);
        await expect(d.runNow('t', 'nope')).rejects.toThrow('118601');
        const order: string[] = [];
        const mk = (n: string) => () => { order.push(n); return Promise.resolve({}); };
        d.register(step('g.b', 6, mk('b'), 'g'));
        d.register(step('other', 3, mk('o')));
        d.register(step('g.c', 6, mk('c'), 'g'));
        d.register(step('g.a', 5, mk('a'), 'g'));
        const runs = await d.runGroup('t', 'g', '2026-11-06');
        expect(runs.map((r) => r.step)).toEqual(['g.a', 'g.b', 'g.c']);
        expect(order).toEqual(['a', 'b', 'c']);
    });
});

describe('the jobs worker: the minute lane (PLAN §5.11: one job with a lock)', () => {
    it('a minute job claims its lock, runs, and releases it with its status and counts', async () => {
        const f = fakeDb();
        const d = service(f.db);
        d.registerMinute(minute('reminders', () => Promise.resolve({ sent: 3 })));
        const r = await d.runMinuteNow('t', 'reminders');
        expect(r).toMatchObject({ job: 'reminders', claimed: true, status: 'done', summary: { sent: 3 } });
        expect(f.locks.get('reminders')).toMatchObject({ LockedBy: '', LastStatus: 'done', LastSummary: '{"sent":3}', Runs: 1 });
    });
    it('a SECOND PROCESS does not run a minute job another one holds; a lease that ran out is taken over', async () => {
        const f = fakeDb();
        const a = service(f.db);
        const b = service(f.db);
        let runs = 0;
        let release: () => void = () => undefined;
        const slow = () => { runs += 1; return new Promise<Record<string, unknown>>((res) => { release = () => res({}); }); };
        a.registerMinute(minute('rsvp-poll', slow));
        b.registerMinute(minute('rsvp-poll', slow));
        const first = a.runMinuteNow('t', 'rsvp-poll');
        await Promise.resolve();
        await Promise.resolve();
        expect(await b.runMinuteNow('t', 'rsvp-poll')).toMatchObject({ claimed: false, status: null });
        release();
        expect(await first).toMatchObject({ claimed: true, status: 'done' });
        expect(runs).toBe(1);
        // a holder that died: its lease is over, so the next claim takes it
        f.locks.get('rsvp-poll')!.LockedBy = 'dead:1';
        f.locks.get('rsvp-poll')!.Until = Date.now() - 1;
        const again = b.runMinuteNow('t', 'rsvp-poll');
        await Promise.resolve();
        await Promise.resolve();
        release();
        expect(await again).toMatchObject({ claimed: true, status: 'done' });
        expect(runs).toBe(2);
    });
    it('an INTERVAL job (task 16: the hourly RSVP reminders) runs once an hour whichever process ticks; "run now" runs it anyway', async () => {
        const f = fakeDb();
        const a = service(f.db);
        const b = service(f.db);
        let runs = 0;
        const job: MinuteJob = { name: 'hourly', label: 'hourly', everySeconds: 3600, run: () => { runs += 1; return Promise.resolve({}); } };
        a.registerMinute(job);
        b.registerMinute(job);
        type Tick = { runMinute: (r: string, j: MinuteJob, forced?: boolean) => Promise<{ claimed: boolean }> };
        expect(await (a as unknown as Tick).runMinute('t', job)).toMatchObject({ claimed: true });
        expect(await (b as unknown as Tick).runMinute('t', job)).toMatchObject({ claimed: false });
        expect(await (a as unknown as Tick).runMinute('t', job)).toMatchObject({ claimed: false });
        expect(runs).toBe(1);
        expect(f.calls.filter((c) => c.startsWith('CALL JobLockClaim(?,?,?,?)')).length).toBe(3);
        expect(await b.runMinuteNow('t', 'hourly')).toMatchObject({ claimed: true, status: 'done' });
        expect(runs).toBe(2);
        // an hour later the timer takes it again
        f.locks.get('hourly')!.StartedAt = Date.now() - 3600 * 1000;
        expect(await (b as unknown as Tick).runMinute('t', job)).toMatchObject({ claimed: true });
        expect(runs).toBe(3);
    });
    it('a minute job that throws (even synchronously) is a failed run and frees the lock; an unknown one is 118601', async () => {
        const f = fakeDb();
        const d = service(f.db);
        d.registerMinute(minute('boom', () => { throw new Error('no network'); }));
        expect(await d.runMinuteNow('t', 'boom')).toMatchObject({ claimed: true, status: 'failed', error: 'no network' });
        expect(f.locks.get('boom')).toMatchObject({ LockedBy: '', LastStatus: 'failed' });
        await expect(d.runMinuteNow('t', 'nope')).rejects.toThrow('118601');
    });
});

describe('the jobs worker: the procs and the conventions', () => {
    it('the day\'s lock is one statement; a forced run never overlaps one that is running; a dead run is taken over', () => {
        const c = strip(proc('Jobs', 'JobRunClaim'));
        expect(c).toMatch(/INSERT IGNORE INTO `JobRuns`[\s\S]*?ROW_COUNT\(\) = 1/);
        expect(c).toMatch(/IFNULL\(_Force, 0\) = 1 AND `Status` <> 'running'/);
        expect(c).toMatch(/`Status` = 'running' AND `StartedAt` < NOW\(\) - INTERVAL 60 MINUTE/);
        expect(c).toMatch(/`Status` = 'failed' AND `StartedAt` < NOW\(\) - INTERVAL 30 MINUTE/);
    });
    it('the minute lock is one UPDATE that passes only a free lock or a lease that ran out; only the holder releases it', () => {
        const c = strip(proc('Jobs', 'JobLockClaim'));
        expect(c).toMatch(/UPDATE `JobLocks`[\s\S]*?WHERE `JobKey` = _JobKey AND \(`LockedBy` = '' OR `LockedUntil` IS NULL OR `LockedUntil` < UTC_TIMESTAMP\(\)\)/);
        expect(c).toMatch(/ROW_COUNT\(\) = 1/);
        // task 16: an interval job passes only when its last start (in any process) is that long ago
        expect(c).toMatch(/AND \(IFNULL\(_EverySeconds, 0\) = 0 OR `LastStartedAt` IS NULL\s+OR `LastStartedAt` <= UTC_TIMESTAMP\(\) - INTERVAL \(LEAST\(_EverySeconds, 86400\) - 30\) SECOND\)/);
        expect(strip(proc('Jobs', 'JobLockRelease'))).toMatch(/WHERE `JobKey` = _JobKey AND `LockedBy` = LEFT\(IFNULL\(_RunBy, ''\), 80\)/);
    });
    it('the console\'s list is staff only', () => {
        expect(strip(proc('Jobs', 'AdminJobRunsGet'))).toMatch(/myrole IS NULL OR myrole > 1[\s\S]*?115202/);
    });
    it('NO @Cron / @nestjs/schedule anywhere: scheduled work registers with the jobs worker (ported from weAndMe without its feeders)', () => {
        const files: string[] = [];
        const walk = (dir: string) => {
            for (const n of readdirSync(dir)) {
                const p = join(dir, n);
                if (statSync(p).isDirectory()) walk(p);
                else if (p.endsWith('.ts') && !p.endsWith('.spec.ts')) files.push(p);
            }
        };
        walk(join(API, 'src'));
        const offenders = files.filter((p) => /@nestjs\/schedule|@Cron\(|@Interval\(|@Timeout\(/.test(readFileSync(p, 'utf8')));
        expect(offenders).toEqual([]);
        expect(readFileSync(join(API, 'package.json'), 'utf8')).not.toMatch(/@nestjs\/schedule/);
        const registering = files.filter((p) => /this\.jobs\.register(Minute)?\(/.test(readFileSync(p, 'utf8'))).map((p) => p.slice(API.length + 1)).sort();
        expect(registering).toEqual([
            'src/modules/core/audit/mailLogPrune.worker.ts',
            'src/modules/core/background/background.step.ts',
            'src/modules/core/calendar/rsvpReminders.step.ts',
            'src/modules/core/chat/chatJobs.worker.ts',
            'src/modules/core/clubAnnouncements/announcementMail.worker.ts',
            'src/modules/core/clubExit/clubExport.worker.ts',
            'src/modules/core/dunning/dunning.step.ts',
            'src/modules/core/dunning/dunningMessage.worker.ts',
            'src/modules/core/fees/chargeRun.worker.ts',
            'src/modules/core/ladder/ladder.step.ts',
            'src/modules/core/medical/medical.step.ts',
            'src/modules/core/members/guardiansAge18.worker.ts',
            'src/modules/core/members/importFilesPrune.worker.ts',
            'src/modules/core/members/memberInvite.worker.ts',
            'src/modules/core/obligations/obligations.step.ts',
            'src/modules/core/reminders/reminders.service.ts',
            'src/modules/core/slips/slipMail.worker.ts',
            'src/modules/core/storage/s3Sweep.service.ts',
            'src/modules/core/subscriptions/subscriptions.step.ts',
            'src/modules/core/tournaments/tournaments.step.ts',
            'src/modules/core/volunteers/volunteers.step.ts',
            'src/modules/core/votes/votes.step.ts',
        ]);
        for (const n of [S3_SWEEP_STEP, MAIL_LOG_PRUNE_STEP, REMINDERS_JOB, LADDER_STEP, LADDER_CONFIRM_JOB, TOURNAMENT_CONFIRM_JOB, VOLUNTEERS_STEP]) expect(isDailyStepName(n)).toBe(true);
    });
});
