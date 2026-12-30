import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useHeaderTools } from '@/components/AppShell';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, Notice, Panel, Stat } from '@/components/ui';
import { useClubsAdminService, type AdminClubRow } from '@/services/clubsAdminService';
import { StatusBadge } from '@/components/clubParts';

/**
 * Ugovori i paketi (our admin; PLAN §2.5): every club with its plan and whether a signed data processing agreement is
 * on record -- the two things that must be right before a club sends to parents (§3.1 step 3). The record itself (the
 * contract's dates, the signed PDF, the plan switch) is on the club's page: this is the overview that finds the club
 * to open. An active club without a signed DPA is the line to act on.
 */
export const ContractsPlansScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useClubsAdminService();
    const [rows, setRows] = useState<AdminClubRow[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [onlyMissing, setOnlyMissing] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        const r = await svc.clubs();
        setLoading(false);
        if (r.success && r.data) { setRows(r.data.rows ?? []); setError(null); } else { setRows([]); setError(r.error ?? null); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('staffMenu.contracts'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t]);

    const open = rows.filter((r) => r.Status !== 'closed');
    const missing = open.filter((r) => Number(r.HasDpa) !== 1);
    const sending = missing.filter((r) => r.Status === 'active');
    const shown = onlyMissing ? missing : rows;

    const columns: Array<Column<AdminClubRow>> = [
        {
            key: 'club', header: t('adminClubs.col.club'), sortValue: (r) => r.ShortName.toLowerCase(),
            render: (r) => <Link to={`/admin/clubs/${String(r.ClubID)}`} className="table__link">{r.ShortName}</Link>,
        },
        { key: 'oib', header: 'OIB', sortValue: (r) => r.Oib, render: (r) => <span className="mono">{r.Oib}</span> },
        { key: 'status', header: t('adminClubs.col.status'), sortValue: (r) => r.Status, csvValue: (r) => t(`clubStatus.${r.Status}`), render: (r) => <StatusBadge status={r.Status} /> },
        {
            key: 'dpa', header: t('adminClubs.col.dpa'), sortValue: (r) => Number(r.HasDpa), csvValue: (r) => (Number(r.HasDpa) === 1 ? t('common.yes') : t('common.no')),
            render: (r) => (Number(r.HasDpa) === 1
                ? <Badge tone="success">{t('adminClubs.dpaSigned')}</Badge>
                : <Badge tone={r.Status === 'active' ? 'danger' : 'warning'}>{t('adminClubs.dpaMissing')}</Badge>),
        },
        { key: 'plan', header: t('adminClubs.col.plan'), sortValue: (r) => Number(r.PlanID), csvValue: (r) => t(`plans.id${String(r.PlanID)}`), render: (r) => t(`plans.id${String(r.PlanID)}`) },
        { key: 'presidents', header: t('adminClubs.col.presidents'), sortValue: (r) => r.Presidents ?? '', render: (r) => r.Presidents || '—' },
    ];

    return (
        <div className="page" data-testid="admin-contracts">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {sending.length > 0 ? <Notice kind="warning">{t('contractsPlans.sendingWithout', { n: sending.length })}</Notice> : null}
            <div className="statgrid">
                <Stat label={t('contractsPlans.kpi.clubs')} value={String(open.length)} hint={t('contractsPlans.kpi.clubsHint')} />
                <Stat label={t('contractsPlans.kpi.signed')} value={String(open.length - missing.length)} />
                <Stat label={t('contractsPlans.kpi.missing')} value={String(missing.length)} />
                <Stat label={t('contractsPlans.kpi.uprava')} value={String(open.filter((r) => Number(r.PlanID) === 2).length)} hint={t('contractsPlans.kpi.upravaHint')} />
            </div>
            <Panel title={t('contractsPlans.title')} count={shown.length} hint={t('contractsPlans.hint')}>
                <div className="formrow">
                    <label><input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> {t('contractsPlans.onlyMissing')}</label>
                </div>
                <DataTable columns={columns} rows={shown} rowKey={(r) => r.ClubID} loading={loading} emptyMessage={t('adminClubs.none')} csvName="ugovori-i-paketi.csv" />
            </Panel>
        </div>
    );
};
