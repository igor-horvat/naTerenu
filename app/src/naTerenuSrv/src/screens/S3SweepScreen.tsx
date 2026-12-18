import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminService, type AdminSweepReport } from '@/services/adminService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, Card, Notice, Stat, formatDateTime } from '@/components/ui';
import { dateLocale } from '@/i18n';

// Orphaned files in the file storage: what a check finds, and deleting them on demand
// (busLineSrv's screen, cut down to what Na Terenu's API offers).
//
// One endpoint, two strengths: POST /storage/admin/sweep is a DRY RUN unless Apply is
// 1. "Check" asks for the dry run and shows what it found. "Delete" does NOT send that
// list back: the API scans the bucket and the database again and deletes only what is
// STILL an orphan, so a file some row started using since the check is spared. It also
// refuses a run that would delete most of what it sees -- what a broken reference query
// looks like (refuseReason in s3Sweep.ts). Its refusals are the API's own English text,
// shown as they come.
//
// busLine's screen also deletes a selection; the API deletes all orphans or none, so that
// is not here. The DAILY run is a step of the API's jobs worker (s3-sweep, 03:00 Zagreb):
// it deletes only when S3_SWEEP_ENABLED is set, otherwise it is a dry run.

/** The prefixes the API sweeps (SWEPT_PREFIXES, api/src/modules/core/storage/s3Sweep.ts). */
const SWEPT_PREFIXES = ['avatars/', 'persons/', 'clubs/', 'contracts/'];

const formatBytes = (n: number): string => {
    if (!Number.isFinite(n) || n <= 0) return '0 B';
    const units = ['B', 'kB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
    const digits = i === 0 ? 0 : 1;
    return `${(n / 1024 ** i).toLocaleString(dateLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${units[i]}`;
};

type Orphan = AdminSweepReport['orphans'][number];

export const S3SweepScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { s3Sweep } = useAdminService();
    const [report, setReport] = useState<AdminSweepReport | null>(null);

    useHeaderTools(t('s3Sweep.title'), [], [], t('s3Sweep.subtitle'));

    const columns = useMemo<Array<Column<Orphan>>>(() => [
        { key: 'key', header: t('s3Sweep.col.key'), sortValue: (r) => r.key, render: (r) => <code className="mono">{r.key}</code> },
        { key: 'size', header: t('s3Sweep.col.size'), numeric: true, sortValue: (r) => r.size, render: (r) => formatBytes(r.size) },
        { key: 'modified', header: t('s3Sweep.col.modified'), sortValue: (r) => r.lastModified, render: (r) => formatDateTime(r.lastModified) },
        // t changes with the language; i18n.language is what says so.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    ], [i18n.language]);

    const check = async () => {
        const res = await s3Sweep(false);
        if (res.success && res.data) setReport(res.data);
        return res;
    };

    const apply = async (_typed: string, proof: string) => {
        const res = await s3Sweep(true, proof);
        if (res.success && res.data) setReport(res.data);
        return res;
    };

    const orphans = report?.orphanCount ?? 0;
    const num = (n: number) => n.toLocaleString(dateLocale());

    return (
        <div className="page">
            <Notice kind="info">{t('s3Sweep.info', { prefixes: SWEPT_PREFIXES.join(', ') })}</Notice>

            <div className="actionrow">
                {/* A dry run changes nothing but writes an audit row, so read-only mode allows it. */}
                <ActionButton
                    look="btn"
                    label={report ? t('s3Sweep.checkAgain') : t('s3Sweep.check')}
                    pendingLabel={t('s3Sweep.scanning')}
                    allowedInReadOnly
                    run={check}
                />
                {report && report.dryRun && orphans > 0 ? (
                    <ActionButton
                        look="btn"
                        tone="danger"
                        label={t('s3Sweep.deleteLabel', { n: num(orphans) })}
                        pendingLabel={t('s3Sweep.deleting')}
                        confirm={{
                            title: t('s3Sweep.confirmTitle', { n: num(orphans), size: formatBytes(report.orphanBytes) }),
                            body: t('s3Sweep.confirmBody'),
                            okLabel: t('s3Sweep.confirmOk'),
                        }}
                        confirmWord={t('s3Sweep.confirmWord')}
                        reauth
                        run={apply}
                    />
                ) : null}
            </div>

            {report && !report.s3Enabled ? (
                <Notice kind="warning">{t('s3Sweep.noStorage')}</Notice>
            ) : null}
            {report?.refused ? <Notice kind="error">{report.refused}</Notice> : null}
            {report && !report.dryRun && !report.refused ? (
                <Notice kind="success">{t('s3Sweep.deleted', { n: num(report.deleted) })}</Notice>
            ) : null}

            {report && report.s3Enabled ? (
                <>
                    <div className="statgrid">
                        <Stat label={t('s3Sweep.stat.scanned')} value={num(report.scanned)} />
                        <Stat label={t('s3Sweep.stat.referenced')} value={num(report.referenced)} hint={t('s3Sweep.stat.referencedHint')} />
                        <Stat label={t('s3Sweep.stat.tooYoung')} value={num(report.tooYoung)} hint={t('s3Sweep.stat.tooYoungHint')} />
                        <Stat label={t('s3Sweep.stat.orphans')} value={num(report.orphanCount)} hint={formatBytes(report.orphanBytes)} />
                    </div>

                    <Card title={report.dryRun ? t('s3Sweep.wouldRemove') : t('s3Sweep.foundBefore')}>
                        {report.orphanCount > report.orphans.length ? (
                            <p className="table__muted">
                                {t('s3Sweep.firstN', { shown: num(report.orphans.length), total: num(report.orphanCount) })}
                            </p>
                        ) : null}
                        <DataTable
                            columns={columns}
                            rows={report.orphans}
                            rowKey={(r) => r.key}
                            csvName="naterenu-s3-orphans.csv"
                            emptyMessage={<><Badge tone="success">{t('s3Sweep.clean')}</Badge> {t('s3Sweep.allInUse')}</>}
                        />
                    </Card>
                </>
            ) : null}
        </div>
    );
};
