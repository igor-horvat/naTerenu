import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminService, type AdminDbState } from '@/services/adminService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { dateLocale } from '@/i18n';

// What this database is, versus what the repo on the API host says it should be
// (busLineSrv's DatabaseScreen, cut down; 2026-10-13).
//
// The gap between those two is the recurring deploy problem: a transform that ran and
// procedures that were not re-imported, or a proc edited and never imported. Neither
// side can see it alone — information_schema knows what is installed, the repo knows
// what should be, and only the comparison is the answer.
//
// If mysql/ is not deployed next to the API, the scan says it could not read it. "Could
// not look" must never render as "nothing pending".

const ProcList: React.FC<{ rows: Array<{ name: string; file?: string; modifiedAt?: string; lastAltered?: string }> }> = ({ rows }) => {
    const { t } = useTranslation('srv');
    return (
        <ul>
            {rows.slice(0, 50).map((r) => (
                <li key={r.name} className="mono">
                    {r.file ?? r.name}
                    {r.lastAltered ? <span className="table__muted"> · {t('database.imported', { when: formatDateTime(r.lastAltered) })}</span> : null}
                    {r.modifiedAt ? <span className="table__muted"> · {t('database.fileChanged', { when: formatDateTime(r.modifiedAt) })}</span> : null}
                </li>
            ))}
            {rows.length > 50 ? <li className="table__muted">{t('database.more', { n: rows.length - 50 })}</li> : null}
        </ul>
    );
};

export const DatabaseScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { dbState } = useAdminService();
    const [data, setData] = useState<AdminDbState | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await dbState();
        setLoading(false);
        if (res.success && res.data) { setData(res.data); setError(null); } else setError(res.error ?? t('database.loadError'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('database.title'), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading }],
        [loading, load, i18n.language], t('database.subtitle'));

    if (!data) return loading ? <Spinner label={t('database.loading')} /> : <div className="page"><Notice kind="error">{error}</Notice></div>;

    const counts = data.counts ?? {};
    const applied = Number(counts.VersionDB ?? 0);
    const behind = data.expectedVersion != null && applied < data.expectedVersion;
    const problems = data.pendingMigrations.length + data.missingProcs.length + data.staleProcs.length;

    return (
        <div className="page">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {!data.repo.ok ? (
                <Notice kind="error">
                    {t('database.repoUnreadable')} <code className="mono">{data.repo.root}</code> ({data.repo.error}).{' '}
                    {t('database.repoUnreadableNote')}
                </Notice>
            ) : problems === 0 && !behind ? (
                <Notice kind="success">{t('database.inStep')}</Notice>
            ) : null}

            <div className="detailgrid">
                <Panel title={t('database.schema')}>
                    <div className="kv">
                        <KV label={t('database.database')}>{String(counts.DbName ?? '—')}</KV>
                        <KV label="MySQL">{String(counts.ServerVersion ?? '—')}</KV>
                        <KV label="VersionDB">
                            {applied}{' '}
                            {data.expectedVersion == null
                                ? <span className="table__muted">{t('database.repoVersionUnknown')}</span>
                                : behind
                                    ? <Badge tone="danger">{t('database.repoSays', { version: data.expectedVersion })}</Badge>
                                    : <Badge tone="success">{t('database.equalsRepo')}</Badge>}
                        </KV>
                        <KV label={t('database.applied')}>{data.versions.join(', ') || '—'}</KV>
                        <KV label={t('database.tables')}>{String(counts.TableCount ?? '—')}</KV>
                        <KV label={t('database.routines')}>{t('database.routinesValue', { installed: String(counts.RoutineCount ?? '—'), repo: data.repo.procCount })}</KV>
                    </div>
                </Panel>

                <Panel title={t('database.apiBuild')}>
                    {data.api.ok ? (
                        <div className="kv">
                            <KV label={t('database.version')}>{data.api.name} {data.api.version}</KV>
                            <KV label={t('database.filesChanged')}>{formatDateTime(data.api.deployedAt)}</KV>
                            <KV label={t('database.processStarted')}>{formatDateTime(data.api.startedAt)}</KV>
                            <KV label={t('database.uptime')}>{t('database.hours', { n: Math.round(data.api.uptimeSeconds / 3600) })}</KV>
                        </div>
                    ) : <Notice kind="warning">{t('database.packageUnreadable', { error: data.api.error ?? '' })}</Notice>}
                    {data.api.deployedAt && new Date(data.api.deployedAt) > new Date(data.api.startedAt) ? (
                        // Files newer than the process: deployed, and pm2 never picked it up.
                        <Notice kind="warning">{t('database.notRestarted')}</Notice>
                    ) : null}
                </Panel>
            </div>

            <Panel title={t('database.pendingTitle')} count={data.pendingMigrations.length} hint={t('database.pendingHint')}>
                {data.pendingMigrations.length === 0 ? <span className="table__muted">{t('database.none')}</span> : (
                    <ul>{data.pendingMigrations.map((m) => <li key={m.file} className="mono">{m.file} → {m.targetVersion}</li>)}</ul>
                )}
            </Panel>

            <Panel title={t('database.missingTitle')} count={data.missingProcs.length} hint={t('database.missingHint')}>
                {data.missingProcs.length === 0 ? <span className="table__muted">{t('database.none')}</span> : <ProcList rows={data.missingProcs} />}
            </Panel>

            <Panel title={t('database.staleTitle')} count={data.staleProcs.length} hint={t('database.staleHint')}>
                {data.staleProcs.length === 0 ? <span className="table__muted">{t('database.none')}</span> : <ProcList rows={data.staleProcs} />}
            </Panel>

            <Panel title={t('database.orphanTitle')} count={data.orphanProcs.length} hint={t('database.orphanHint')}>
                {data.orphanProcs.length === 0 ? <span className="table__muted">{t('database.none')}</span> : <ProcList rows={data.orphanProcs} />}
            </Panel>

            <Panel title={t('database.tables')} count={data.tables.length} hint={t('database.tablesHint')}>
                <table className="table">
                    <tbody>
                        {data.tables.map((tb) => (
                            <tr key={tb.Name}>
                                <td className="mono">{tb.Name}</td>
                                <td className="table__num">~{Number(tb.ApproxRows ?? 0).toLocaleString(dateLocale())}</td>
                                <td className="table__muted">{tb.UpdatedAt ? formatDateTime(tb.UpdatedAt) : ''}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Panel>
        </div>
    );
};
