import { HttpException, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hostname } from 'os';

import { DatabaseService } from '../database/mysql2.db.service';
import { cellText, pickRow, pickSet } from '../database/resultSets';
import { asOfDay, nextDay, zagrebAt, zagrebHour, zagrebToday } from './zagrebDay';

/** What a step is handed on each run. */
export interface DailyStepContext {
    requestID: string;
    /** The step's day: Zagreb's today, or a test's "as of" day (the code profile only). */
    day: string;
    /** Asked for by hand (the console's "run now"): a day already done runs again. */
    forced: boolean;
}

/** What a run did (JobRuns.Summary, shown in the console). */
export type DailyStepSummary = Record<string, unknown>;

/** A step a module registers (in its onModuleInit). */
export interface DailyStep {
    /** JobRuns.JobKey: lower-case letters, digits, '.' and '-', at most 40 ('s3-sweep', 'mail-log-prune'). */
    name: string;
    /** Steps run together by hand (runGroup). */
    group?: string;
    /** Zagreb's hour (0-23) from which the day's run may start; a function is read at each look (an env setting). */
    hour: number | (() => number);
    /** Croatian, for the console. */
    label: string;
    /** The work. IDEMPOTENT: a second run of the same day must change nothing new. Throws = the day's run failed. */
    run: (ctx: DailyStepContext) => Promise<DailyStepSummary>;
}

/** One run's outcome. */
export interface DailyRunResult {
    step: string;
    day: string;
    /** This process got the day's lock and ran the step. */
    claimed: boolean;
    /** Why not: running (now, here or in another process) | done (the day ran already) | failed (retried after 30 minutes). */
    reason: string;
    status: 'done' | 'failed' | null;
    summary: DailyStepSummary | null;
    /** A failed run's code or message. */
    error?: string;
}

/** A step's line in the console (GET /admin/daily-job). */
export interface DailyStepStatus {
    name: string;
    group: string | null;
    label: string;
    hour: number;
    /** When the timer runs it next (ISO), null while the timer is off. */
    nextRunAt: string | null;
    /** Due now: the hour has come and today's run has not been done (the timer takes it within a minute). */
    due: boolean;
    runs: Array<{
        RunDate: string; Status: string; Forced: number; Runs: number; RunBy: string;
        StartedAt: unknown; FinishedAt: unknown; Summary: unknown;
    }>;
}

const NAME_RE = /^[a-z0-9][a-z0-9.-]{0,39}$/;
const TICK_MS = 60 * 1000;
/** GET /check/health calls the worker stalled when no tick has STARTED for this long (a tick is due every minute). */
export const JOBS_STALE_MS = 5 * 60 * 1000;
/** After a look that could not run a step (running elsewhere, failed lately) the timer asks again this much later. */
const RETRY_MS = 10 * 60 * 1000;

/** The uptime check: the worker's heartbeat -- 'ok' while a tick started in the last JOBS_STALE_MS, 'off' with the timer
 * off (JOBS=0: on a server no reminder would go out and no daily step would run), else 'stalled'. */
export function jobsHeartbeat(timerOn: boolean, lastTickAt: number, now: number): 'ok' | 'off' | 'stalled' {
    if (!timerOn) return 'off';
    return now - lastTickAt <= JOBS_STALE_MS ? 'ok' : 'stalled';
}

export const isDailyStepName = (v: unknown): v is string => typeof v === 'string' && NAME_RE.test(v);

/** The hour a step runs from. */
export const stepHour = (s: Pick<DailyStep, 'hour'>): number => {
    const h = typeof s.hour === 'function' ? s.hour() : s.hour;
    return Number.isInteger(h) && h >= 0 && h <= 23 ? h : 0;
};

/**
 * When the timer runs a step next. `doneToday` = today's (Zagreb's) run is done or running. Due (the hour has come, not
 * done) answers `now`.
 */
export function nextRunOf(now: Date, hour: number, doneToday: boolean): { at: Date; due: boolean } {
    const today = zagrebToday(now);
    if (doneToday) return { at: zagrebAt(nextDay(today), hour), due: false };
    if (zagrebHour(now) < hour) return { at: zagrebAt(today, hour), due: false };
    return { at: now, due: true };
}

/** The steps in the order the timer takes them: by hour, then as registered. */
export function orderSteps<T extends Pick<DailyStep, 'hour'>>(steps: T[]): T[] {
    return steps.map((s, i) => ({ s, i, h: stepHour(s) })).sort((a, b) => a.h - b.h || a.i - b.i).map((x) => x.s);
}

/** A minute job a module registers (in its onModuleInit): a queue or a poller (PLAN §5.11). */
export interface MinuteJob {
    /** JobLocks.JobKey: the same rule as a step's name ('reminders'). */
    name: string;
    /** Croatian, for the console. */
    label: string;
    /** How long a run may hold the lock before another process may take over (its holder died). Default 300 s. */
    leaseSeconds?: number;
    /**
     * At most once per this many seconds, counted from the last start in ANY process (JobLocks.LastStartedAt): an hourly
     * step is a minute job with 3600 (task 16: the RSVP reminders). Unset = every minute.
     */
    everySeconds?: number;
    /** The work: drain what is due. Must be safe to run again; a throw is a failed run (tried again next minute). */
    run: (ctx: { requestID: string }) => Promise<DailyStepSummary>;
}

/** One minute job's outcome. */
export interface MinuteRunResult {
    job: string;
    claimed: boolean;
    status: 'done' | 'failed' | null;
    summary: DailyStepSummary | null;
    error?: string;
}

/**
 * THE JOBS WORKER (PLAN §5.1, §5.11; iZgrada's common/dailyJob with naRedu's minute worker): EVERY SCHEDULED PIECE OF WORK
 * OF THE API RUNS HERE, never inside a request and never as an @Cron of its own (ported from weAndMe without its feeders; the
 * worker starts with the platform's reminder queue and its two daily steps). Two kinds, both locked IN THE DATABASE, so of two API
 * processes only one does each piece of work -- "one instance per profile":
 *
 *   * MINUTE JOBS (`registerMinute`): queues and pollers -- the reminder queue, the invitation batches, the slips' and
 *     reminders' mails; with `everySeconds` an INTERVAL job: the hourly RSVP reminders (task 16; PLAN §5.11). Every tick each one is CLAIMED with JobLockClaim
 *     (one UPDATE on JobLocks: free, or the holder's lease ran out), run, and released (JobLockRelease, with its status
 *     and counts). A job still running in this process is skipped, not overlapped.
 *   * DAILY STEPS (`register`): once a day from an hour in ZAGREB -- the S3 orphan sweep (03:00), the mail log's prune
 *     (04:00); later the charge run, dunning, medical and licence reminders, obligations (PLAN §5.11). Claimed per day with JobRunClaim (JobRuns: the
 *     primary key lets one through; a run "running" for an hour is taken over; a failed day is tried again after
 *     30 minutes). Every step is idempotent, so a forced run (the console's "run now") does nothing twice.
 *
 * ONE TIMER (every minute, 20 s after boot): minute jobs first, then due daily steps, one at a time. JOBS=0 (or the
 * old DAILY_JOB=0) turns the timer off -- a second API process for a load test, say; runNow still works; jest never
 * starts it. DAILY_JOB_TODAY=YYYY-MM-DD (the code profile only) makes the timer take that day as today with every step
 * due, to test the lock with two processes.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
    private readonly logger = new Logger(JobsService.name);
    private readonly steps: DailyStep[] = [];
    private readonly minuteJobs: MinuteJob[] = [];
    private readonly minuteRunning = new Set<string>();
    private readonly state = new Map<string, { doneDay: string; retryAt: number }>();
    private readonly running = new Set<string>();
    private timer: NodeJS.Timeout | null = null;
    private first: NodeJS.Timeout | null = null;
    private ticking = false;
    /** When the latest tick STARTED (or the timer did): the heartbeat of GET /check/health. */
    private lastTickAt = 0;
    readonly runBy = `${hostname()}:${String(process.pid)}`.slice(0, 80);

    constructor(
        private readonly db: DatabaseService,
        private readonly config: ConfigService,
    ) { }

    /** Add a minute job (a module's onModuleInit). A name twice (with a step's too) is a programming error. */
    registerMinute(job: MinuteJob): void {
        if (!isDailyStepName(job.name)) throw new Error(`jobs: bad job name ${JSON.stringify(job.name)}`);
        if (this.minuteJobs.some((j) => j.name === job.name) || this.steps.some((s) => s.name === job.name)) {
            throw new Error(`jobs: "${job.name}" registered twice`);
        }
        this.minuteJobs.push(job);
    }

    /** The registered minute jobs, in order. */
    listMinute(): MinuteJob[] { return [...this.minuteJobs]; }

    /** Add a daily step (a module's onModuleInit). A name twice is a programming error. */
    register(step: DailyStep): void {
        if (!isDailyStepName(step.name)) throw new Error(`daily job: bad step name ${JSON.stringify(step.name)}`);
        if (this.steps.some((s) => s.name === step.name) || this.minuteJobs.some((j) => j.name === step.name)) {
            throw new Error(`daily job: step "${step.name}" registered twice`);
        }
        this.steps.push(step);
        this.state.set(step.name, { doneDay: '', retryAt: 0 });
    }

    /** The registered steps, in the timer's order. */
    list(): DailyStep[] { return orderSteps(this.steps); }

    has(name: string): boolean { return this.steps.some((s) => s.name === name); }

    hasMinute(name: string): boolean { return this.minuteJobs.some((j) => j.name === name); }

    hasGroup(group: string): boolean { return this.steps.some((s) => s.group === group); }

    /** Is this the code profile (the only one that takes another day). */
    isCodeProfile(): boolean { return this.config.get('config') === 'code'; }

    timerOn(): boolean { return this.timer !== null; }

    /** The worker's heartbeat for the uptime check (GET /check/health): see jobsHeartbeat. */
    heartbeat(now = Date.now()): 'ok' | 'off' | 'stalled' { return jobsHeartbeat(this.timerOn(), this.lastTickAt, now); }

    onApplicationBootstrap(): void {
        if (process.env.JEST_WORKER_ID !== undefined) return;
        if (process.env.JOBS === '0' || process.env.DAILY_JOB === '0') {
            this.logger.log({ requestID: 'jobs', message: '|jobs: timer off (JOBS=0)' });
            return;
        }
        this.timer = setInterval(() => { void this.tick(); }, TICK_MS);
        this.timer.unref();
        this.lastTickAt = Date.now();
        this.first = setTimeout(() => { void this.tick(); }, 20 * 1000);
        this.first.unref();
        const forced = this.forcedToday();
        this.logger.log({
            requestID: 'jobs',
            message: `|jobs: ${String(this.minuteJobs.length)} minute job(s)${this.minuteJobs.length ? `: ${this.minuteJobs.map((j) => j.name).join(', ')}` : ''}; `
                + `${String(this.steps.length)} daily step(s): ${this.list().map((s) => `${s.name}@${String(stepHour(s))}`).join(', ')}${forced ? ` -- DAILY_JOB_TODAY ${forced}` : ''}`,
        });
    }

    onModuleDestroy(): void {
        if (this.timer) clearInterval(this.timer);
        if (this.first) clearTimeout(this.first);
        this.timer = null;
        this.first = null;
    }

    /** DAILY_JOB_TODAY in the code profile: the timer's "today" (every step due). */
    private forcedToday(): string | null {
        if (!this.isCodeProfile()) return null;
        return asOfDay(process.env.DAILY_JOB_TODAY);
    }

    private async tick(): Promise<void> {
        if (this.ticking) return;
        this.ticking = true;
        this.lastTickAt = Date.now();
        try {
            for (const job of this.minuteJobs) {
                await this.runMinute(`job-${job.name}-${String(Date.now())}`, job);
            }
            const now = new Date();
            const forced = this.forcedToday();
            const today = forced ?? zagrebToday(now);
            const hour = forced ? 24 : zagrebHour(now);
            for (const step of this.list()) {
                const st = this.state.get(step.name);
                if (!st || st.doneDay === today || hour < stepHour(step) || Date.now() < st.retryAt) continue;
                const r = await this.execute(`dailyjob-${String(Date.now())}`, step, today, false);
                if ((r.claimed && r.status === 'done') || (!r.claimed && r.reason === 'done')) st.doneDay = today;
                else st.retryAt = Date.now() + RETRY_MS;
            }
        } catch (err) {
            this.logger.warn({ requestID: 'jobs', message: `|jobs: tick failed: ${err instanceof Error ? err.message : String(err)}` });
        } finally {
            this.ticking = false;
        }
    }

    /** One minute job now (the console's "run now"), under the same lock; an interval job runs whatever its interval. Unknown job: 118601. */
    async runMinuteNow(requestID: string, name: string): Promise<MinuteRunResult> {
        const job = this.minuteJobs.find((j) => j.name === name);
        if (!job) throw new HttpException('118601', 406);
        return this.runMinute(requestID, job, true);
    }

    /** Claim the job's lock (JobLockClaim; an interval job only when its interval is over, unless forced), run it, release it with how it ended. */
    private async runMinute(requestID: string, job: MinuteJob, forced = false): Promise<MinuteRunResult> {
        const base = { job: job.name };
        if (this.minuteRunning.has(job.name)) return { ...base, claimed: false, status: null, summary: null };
        const claim = pickRow((await this.db.procedureExecute(requestID, 'CALL JobLockClaim(?,?,?,?)',
            [job.name, this.runBy, job.leaseSeconds ?? 300, forced ? 0 : (job.everySeconds ?? 0)]))['data'], 'lock') ?? {};
        if (Number(claim['Claimed'] ?? 0) !== 1) return { ...base, claimed: false, status: null, summary: null };
        this.minuteRunning.add(job.name);
        const outcome: { status: 'done' | 'failed'; summary: DailyStepSummary; error?: string } = await Promise.resolve().then(() => job.run({ requestID }))
            .then((summary) => ({ status: 'done' as const, summary: summary ?? {} }))
            .catch((err: unknown) => {
                const error = err instanceof HttpException ? err.message : err instanceof Error ? err.message : String(err);
                this.logger.error({ requestID, message: `|minute job ${job.name} failed: ${error}` });
                return { status: 'failed' as const, summary: { error: error.slice(0, 300) }, error };
            });
        this.minuteRunning.delete(job.name);
        try {
            await this.db.procedureExecute(requestID, 'CALL JobLockRelease(?,?,?,?)', [job.name, this.runBy, outcome.status, JSON.stringify(outcome.summary)]);
        } catch (err) {
            this.logger.warn({ requestID, message: `|minute job ${job.name}: releasing the lock failed: ${err instanceof Error ? err.message : String(err)}` });
        }
        return { ...base, claimed: true, status: outcome.status, summary: outcome.summary, error: outcome.error };
    }

    /** One step, forced, for `asOf` (default: Zagreb's today). Unknown step: 118601. */
    async runNow(requestID: string, name: string, asOf: string | null = null): Promise<DailyRunResult> {
        const step = this.steps.find((s) => s.name === name);
        if (!step) throw new HttpException('118601', 406);
        return this.execute(requestID, step, asOf ?? zagrebToday(), true);
    }

    /** A module's steps, forced, in order. */
    async runGroup(requestID: string, group: string, asOf: string | null = null): Promise<DailyRunResult[]> {
        const day = asOf ?? zagrebToday();
        const out: DailyRunResult[] = [];
        for (const step of this.list().filter((s) => s.group === group)) out.push(await this.execute(requestID, step, day, true));
        return out;
    }

    private async execute(requestID: string, step: DailyStep, day: string, forced: boolean): Promise<DailyRunResult> {
        const base = { step: step.name, day };
        if (this.running.has(step.name)) return { ...base, claimed: false, reason: 'running', status: null, summary: null };
        const claim = pickRow((await this.db.procedureExecute(requestID, 'CALL JobRunClaim(?,?,?,?)',
            [step.name, day, forced ? 1 : 0, this.runBy]))['data'], 'run') ?? {};
        if (Number(claim['Claimed'] ?? 0) !== 1) {
            const reason = cellText(claim['Reason']) || 'running';
            this.logger.log({ requestID, message: `|daily job ${step.name} ${day}: not run by this process (${reason})` });
            return { ...base, claimed: false, reason, status: null, summary: null };
        }
        this.running.add(step.name);
        const started = Date.now();
        try {
            const summary = await step.run({ requestID, day, forced });
            await this.finish(requestID, step.name, day, 'done', summary);
            this.logger.log({ requestID, message: `|daily job ${step.name} ${day}${forced ? ' (forced)' : ''}: done in ${String(Date.now() - started)} ms` });
            return { ...base, claimed: true, reason: '', status: 'done', summary };
        } catch (err) {
            const error = err instanceof HttpException ? err.message : err instanceof Error ? err.message : String(err);
            this.logger.error({ requestID, message: `|daily job ${step.name} ${day} failed: ${error}` });
            await this.finish(requestID, step.name, day, 'failed', { error: error.slice(0, 300) });
            return { ...base, claimed: true, reason: '', status: 'failed', summary: null, error };
        } finally {
            this.running.delete(step.name);
        }
    }

    private async finish(requestID: string, name: string, day: string, status: 'done' | 'failed', summary: DailyStepSummary): Promise<void> {
        try {
            await this.db.procedureExecute(requestID, 'CALL JobRunFinish(?,?,?,?)', [name, day, status, JSON.stringify(summary ?? {})]);
        } catch (err) {
            this.logger.warn({ requestID, message: `|daily job ${name} ${day}: recording the end failed: ${err instanceof Error ? err.message : String(err)}` });
        }
    }

    /** The console's view: every step, its last runs (newest first), the next run. Staff only (the proc checks). */
    async status(requestID: string, actorUserID: number): Promise<{
        today: string; timer: boolean; runBy: string; asOfAllowed: boolean; steps: DailyStepStatus[];
        minuteJobs: Array<{ name: string; label: string; lock: Record<string, unknown> | null }>;
    }> {
        const ret = await this.db.procedureExecute(requestID, 'CALL AdminJobRunsGet(?)', [actorUserID]);
        const rows = pickSet(ret['data'], 'runs');
        const locks = pickSet(ret['data'], 'locks');
        const minuteJobs = this.minuteJobs.map((j) => {
            const lock = locks.find((l) => cellText(l['JobKey']) === j.name) ?? null;
            return { name: j.name, label: j.label, lock: lock ? { ...lock, LastSummary: jsonOf(lock['LastSummary']) } : null };
        });
        const now = new Date();
        const today = zagrebToday(now);
        const steps = this.list().map((s): DailyStepStatus => {
            const runs = rows.filter((r) => cellText(r['JobKey']) === s.name).slice(0, 10).map((r) => ({
                RunDate: dayOf(r['RunDate']), Status: cellText(r['Status']), Forced: Number(r['Forced'] ?? 0), Runs: Number(r['Runs'] ?? 0),
                RunBy: cellText(r['RunBy']), StartedAt: r['StartedAt'] ?? null, FinishedAt: r['FinishedAt'] ?? null, Summary: jsonOf(r['Summary']),
            }));
            const todays = runs.find((r) => r.RunDate === today);
            const next = nextRunOf(now, stepHour(s), !!todays && (todays.Status === 'done' || todays.Status === 'running'));
            return {
                name: s.name, group: s.group ?? null, label: s.label, hour: stepHour(s),
                nextRunAt: this.timerOn() ? next.at.toISOString() : null, due: next.due, runs,
            };
        });
        return { today, timer: this.timerOn(), runBy: this.runBy, asOfAllowed: this.isCodeProfile(), steps, minuteJobs };
    }
}

/** A DATE cell as 'YYYY-MM-DD' (mysql2 gives a Date at local midnight, or a string). */
function dayOf(v: unknown): string {
    if (v instanceof Date) {
        return `${String(v.getFullYear())}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
    }
    return cellText(v).slice(0, 10);
}

function jsonOf(v: unknown): unknown {
    if (typeof v !== 'string') return v ?? null;
    try { return JSON.parse(v) as unknown; } catch { return v; }
}
