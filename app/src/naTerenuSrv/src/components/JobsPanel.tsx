import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n, { dateLocale } from '@/i18n';
import {
    useAdminService, type DailyJobRun, type DailyJobRunResult, type DailyJobStatus, type DailyJobStep, type MinuteJob,
} from '@/services/adminService';
import { ActionButton } from './ActionButton';
import { DataTable, type Column } from './DataTable';
import { Badge, Card, Notice, formatDateTime } from './ui';

// System -> the jobs worker (api/src/common/jobs/, GET /admin/jobs; modelled on iZgrada's
// DailyJobCard). EVERY scheduled piece of work of the API runs there, in two kinds:
//   * DAILY STEPS, once a day from an hour in Zagreb, one API process per step and day (a
//     database lock, JobRuns): the S3 orphan sweep (03:00), the mail log's prune (04:00);
//     later the charge run, dunning and the obligations list. Per step: the hour, the last run
//     (its day, state, how many times, by hand or not, which process), the result in
//     words, the next run.
//   * MINUTE JOBS, every minute under a lease (JobLocks): the reminder queue now, others
//     as the tasks that need them register them.
//     Per job: the lock (who holds it, until when), the last run and its counts.
// "Run now" (both kinds) is forced and audited (jobs.run); every job is idempotent, so it
// does nothing twice. The code profile also offers "On the day" for a daily step.
//
// The jobs' labels are the API's own (Croatian) and are shown as they are.


const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);

const formatBytes = (n: number): string => {
    if (!Number.isFinite(n) || n <= 0) return '0 B';
    const units = ['B', 'kB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
    return `${(n / 1024 ** i).toLocaleString(dateLocale(), { minimumFractionDigits: i ? 1 : 0, maximumFractionDigits: i ? 1 : 0 })} ${units[i]}`;
};

/** 'YYYY-MM-DD' (a Zagreb day, as the API gives it) in the console's language; read at midday so no zone can move it. */
const dayText = (day: string | null | undefined): string => {
    if (!day || !/^\d{4}-\d{2}-\d{2}/.test(day)) return day ?? '—';
    return new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' });
};

/** A cell that wraps (the console's table cells do not by default). */
const WRAP = (maxWidth: number): React.CSSProperties => ({ whiteSpace: 'normal', minWidth: Math.min(160, maxWidth), maxWidth });

/** A summary any job may write, in short: its numbers and words as `key: value`, a list by its length. */
const genericSummary = (summary: unknown): string => {
    if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return i18n.t('srv:jobsPanel.done');
    const parts = Object.entries(summary as Record<string, unknown>)
        .map(([k, v]) => {
            if (Array.isArray(v)) return `${k}: ${v.length.toLocaleString(dateLocale())}`;
            if (typeof v === 'number') return `${k}: ${v.toLocaleString(dateLocale())}`;
            if (typeof v === 'string' || typeof v === 'boolean') return `${k}: ${String(v)}`;
            return null;
        })
        .filter((x): x is string => x !== null)
        .slice(0, 6);
    return parts.length ? parts.join(', ') : i18n.t('srv:jobsPanel.done');
};

/** A daily step's run in words, per step; any other step by its summary's numbers. */
const runResult = (step: string, run: DailyJobRun | undefined): string => {
    if (!run) return i18n.t('srv:jobsPanel.notRunYet');
    if (run.Status === 'running') return i18n.t('srv:jobsPanel.runningNow');
    const s = (run.Summary ?? {}) as Record<string, unknown>;
    if (run.Status === 'failed') return i18n.t('srv:jobsPanel.failedWith', { error: typeof s['error'] === 'string' ? s['error'] : i18n.t('srv:jobsPanel.errorWord') });
    if (step === 's3-sweep') {
        if (s['s3Enabled'] === false) return i18n.t('srv:jobsPanel.sweep.disabled');
        const parts = [i18n.t('srv:jobsPanel.sweep.counts', {
            scanned: num(s['scanned']), referenced: num(s['referenced']), orphans: num(s['orphanCount']), size: formatBytes(num(s['orphanBytes'])),
        })];
        if (num(s['tooYoung']) > 0) parts.push(i18n.t('srv:jobsPanel.sweep.young', { count: num(s['tooYoung']) }));
        if (s['dryRun'] !== false) return i18n.t('srv:jobsPanel.sweep.dry', { counts: parts.join(', ') });
        parts.push(i18n.t('srv:jobsPanel.sweep.deleted', { count: num(s['deleted']) }));
        return parts.join(', ');
    }
    if (step === 'mail-log-prune') return i18n.t('srv:jobsPanel.mailLogPrune', { count: num(s['deleted']) });
    return genericSummary(run.Summary);
};

const runBadge = (status: string | undefined): React.ReactNode => {
    if (!status) return <Badge tone="neutral">{i18n.t('srv:jobsPanel.badge.never')}</Badge>;
    if (status === 'done') return <Badge tone="success">{i18n.t('srv:jobsPanel.badge.done')}</Badge>;
    if (status === 'running') return <Badge tone="warning">{i18n.t('srv:jobsPanel.badge.running')}</Badge>;
    if (status === 'failed') return <Badge tone="danger">{i18n.t('srv:jobsPanel.badge.failed')}</Badge>;
    return <Badge tone="neutral">{status}</Badge>;
};

/** POST /admin/jobs/run's answer in words. */
const ranWords = (step: string, d: DailyJobRunResult): string => {
    if (d.Status === 'failed') return i18n.t('srv:jobsPanel.failedWith', { error: d.Error ?? i18n.t('srv:jobsPanel.errorWord') });
    if (!Number(d.Claimed)) return i18n.t('srv:jobsPanel.notClaimed', { reason: d.Reason || '—' });
    return runResult(step, { RunDate: d.Day, Status: d.Status ?? 'done', Forced: 1, Runs: 1, RunBy: '', StartedAt: null, FinishedAt: null, Summary: d.Summary });
};

const text = (v: unknown): string => (v == null ? '' : String(v));

/** The minute job's lease is held: somebody's name on it, and its end still ahead. */
const lockHeld = (lock: Record<string, unknown> | null): boolean => {
    if (!lock || !text(lock['LockedBy'])) return false;
    const until = Date.parse(text(lock['LockedUntil']));
    return Number.isFinite(until) && until > Date.now();
};

interface Props {
    /** Bumped by the screen's Refresh: the panel reloads. */
    refreshToken?: number;
    /** After a successful "run now": the screen refreshes its audit entries (jobs.run). */
    onRan?: () => void;
}

export const JobsPanel: React.FC<Props> = ({ refreshToken = 0, onRan }) => {
    const { t: tr } = useTranslation('srv');
    const { dailyJob, runDailyStep } = useAdminService();
    const [status, setStatus] = useState<DailyJobStatus | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [asOf, setAsOf] = useState('');
    const [result, setResult] = useState<string | null>(null);

    const load = useCallback(async () => {
        const res = await dailyJob();
        if (res.success && res.data) { setStatus(res.data); setError(null); } else setError(res.error ?? tr('jobsPanel.loadError'));
        // dailyJob() comes from a hook returning a fresh object each render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load, refreshToken]);

    const run = (name: string, label: string, day?: string) => async () => {
        setResult(null);
        const res = await runDailyStep(name, day);
        if (res.success && res.data) {
            setResult(tr('jobsPanel.ranLine', { job: label, day: dayText(res.data.Day), result: ranWords(name, res.data) }));
            void load();
            onRan?.();
        }
        return res;
    };

    const stepColumns: Array<Column<DailyJobStep>> = [
        {
            key: 'step', header: tr('jobsPanel.colStep'), sortValue: (r) => r.name, csvValue: (r) => r.name, render: (r) => (
                <div style={WRAP(300)}>
                    <div>{r.label}</div>
                    <code className="mono table__muted">{r.name}</code>
                </div>
            ),
        },
        {
            key: 'last', header: tr('jobsPanel.colLast'), render: (r) => {
                const last = r.runs[0];
                return (
                    <div style={WRAP(230)}>
                        {runBadge(last?.Status)}{' '}
                        {last ? (
                            <span>
                                {tr('jobsPanel.forDay', { day: dayText(last.RunDate) })}
                                {last.Runs > 1 ? ` · ${String(last.Runs)}×` : ''}
                                {Number(last.Forced) ? ` · ${tr('jobsPanel.byHand')}` : ''}
                                <div className="table__muted">{formatDateTime(last.FinishedAt ?? last.StartedAt)} · {last.RunBy}</div>
                            </span>
                        ) : null}
                    </div>
                );
            },
        },
        { key: 'result', header: tr('jobsPanel.colResult'), csvValue: (r) => runResult(r.name, r.runs[0]), render: (r) => <div style={WRAP(260)}>{runResult(r.name, r.runs[0])}</div> },
        {
            key: 'next', header: tr('jobsPanel.colNext'), sortValue: (r) => r.nextRunAt ?? '', render: (r) => (
                <div style={WRAP(170)}>
                    <span>{!r.nextRunAt ? tr('jobsPanel.timerOff') : r.due ? tr('jobsPanel.due') : formatDateTime(r.nextRunAt)}</span>
                    <div className="table__muted">{tr('jobsPanel.everyDayFrom', { hour: `${String(r.hour).padStart(2, '0')}:00` })}</div>
                </div>
            ),
        },
        {
            key: 'run', header: '', render: (r) => (
                <div className="actionrow" style={{ margin: 0 }}>
                    <ActionButton
                        look="btn"
                        label={tr('jobsPanel.runNow')}
                        pendingLabel={tr('jobsPanel.runPending')}
                        run={run(r.name, r.label)}
                        confirm={{ title: tr('jobsPanel.runConfirmTitle', { job: r.label }), body: tr('jobsPanel.runConfirmBody'), okLabel: tr('jobsPanel.runConfirmOk') }}
                    />
                    {status?.asOfAllowed ? (
                        <ActionButton
                            look="ghost"
                            label={tr('jobsPanel.onDay')}
                            pendingLabel={tr('jobsPanel.runPending')}
                            disabled={!asOf}
                            disabledReason={tr('jobsPanel.pickDayFirst')}
                            run={run(r.name, r.label, asOf)}
                        />
                    ) : null}
                </div>
            ),
        },
    ];

    const minuteColumns: Array<Column<MinuteJob>> = [
        {
            key: 'job', header: tr('jobsPanel.colJob'), sortValue: (r) => r.name, csvValue: (r) => r.name, render: (r) => (
                <div style={WRAP(300)}>
                    <div>{r.label}</div>
                    <code className="mono table__muted">{r.name}</code>
                </div>
            ),
        },
        {
            key: 'lock', header: tr('jobsPanel.colLock'), render: (r) => (
                <div style={WRAP(230)}>
                    {lockHeld(r.lock) ? (
                        <>
                            <Badge tone="warning">{tr('jobsPanel.lockHeld')}</Badge>
                            <div className="table__muted">
                                {tr('jobsPanel.lockHeldBy', { by: text(r.lock?.['LockedBy']), until: formatDateTime(r.lock?.['LockedUntil']) })}
                            </div>
                        </>
                    ) : <Badge tone="neutral">{tr('jobsPanel.lockFree')}</Badge>}
                </div>
            ),
        },
        {
            key: 'last', header: tr('jobsPanel.colLast'), render: (r) => {
                const lock = r.lock;
                const last = text(lock?.['LastStatus']);
                return (
                    <div style={WRAP(230)}>
                        {runBadge(last || undefined)}
                        {lock && last ? (
                            <div className="table__muted">
                                {formatDateTime(lock['LastFinishedAt'] ?? lock['LastStartedAt'])}
                                {' · '}{tr('jobsPanel.runsTotal', { count: num(lock['Runs']) })}
                            </div>
                        ) : null}
                    </div>
                );
            },
        },
        {
            key: 'result', header: tr('jobsPanel.colResult'),
            csvValue: (r) => (text(r.lock?.['LastStatus']) ? genericSummary(r.lock?.['LastSummary']) : ''),
            render: (r) => {
                const last = text(r.lock?.['LastStatus']);
                if (!last) return <span className="table__muted">{tr('jobsPanel.notRunYet')}</span>;
                const summary = r.lock?.['LastSummary'] as Record<string, unknown> | null | undefined;
                if (last === 'failed') {
                    return <div style={WRAP(260)}>{tr('jobsPanel.failedWith', { error: typeof summary?.['error'] === 'string' ? summary['error'] : tr('jobsPanel.errorWord') })}</div>;
                }
                return <div style={WRAP(260)}>{genericSummary(summary)}</div>;
            },
        },
        {
            key: 'run', header: '', render: (r) => (
                <div className="actionrow" style={{ margin: 0 }}>
                    <ActionButton
                        look="btn"
                        label={tr('jobsPanel.runNow')}
                        pendingLabel={tr('jobsPanel.runPending')}
                        run={run(r.name, r.label)}
                        confirm={{ title: tr('jobsPanel.runConfirmTitle', { job: r.label }), body: tr('jobsPanel.runMinuteConfirmBody'), okLabel: tr('jobsPanel.runConfirmOk') }}
                    />
                </div>
            ),
        },
    ];

    return (
        <Card title={tr('jobsPanel.title')}>
            <p className="table__muted">
                {tr('jobsPanel.intro')}
                {status
                    ? ` ${tr(status.timer ? 'jobsPanel.timerOnLine' : 'jobsPanel.timerOffLine', { today: dayText(status.today), runBy: status.runBy })}`
                    : ''}
            </p>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {status?.asOfAllowed ? (
                <div className="actionrow">
                    <label className="table__muted" htmlFor="jobs-asof">{tr('jobsPanel.asOfLabel')}</label>
                    <input id="jobs-asof" className="input" style={{ width: 190 }} type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
                </div>
            ) : null}

            <h3 className="card__title" style={{ marginTop: 14 }}>{tr('jobsPanel.dailyTitle')}</h3>
            <DataTable
                columns={stepColumns}
                rows={status?.steps ?? []}
                rowKey={(r) => r.name}
                loading={!status && !error}
                emptyMessage={tr('jobsPanel.dailyEmpty')}
            />

            <h3 className="card__title" style={{ marginTop: 18 }}>{tr('jobsPanel.minuteTitle')}</h3>
            <DataTable
                columns={minuteColumns}
                rows={status?.minuteJobs ?? []}
                rowKey={(r) => r.name}
                loading={!status && !error}
                emptyMessage={tr('jobsPanel.minuteEmpty')}
            />

            {result ? <Notice kind="success">{result}</Notice> : null}
        </Card>
    );
};
