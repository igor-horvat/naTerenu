import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useHeaderTools } from '@/components/AppShell';
import { euro } from '@/components/clubParts';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, Field, Notice, Panel, Stat, formatDate } from '@/components/ui';
import { dateLocale } from '@/i18n';
import { useSubscriptionsAdminService, type SubscriptionDueRow, type SubscriptionList, type SubscriptionRow, type SubscriptionState } from '@/services/subscriptionsAdminService';
import { SubscriptionBadge, SubscriptionsNav } from './subscriptionsUi';

const SHOWN: readonly SubscriptionState[] = ['late', 'soon', 'paid', 'free'];

/**
 * PRETPLATE (our admin; task 84, PLAN §4.29): who is free, paid, due soon, late, and the periods to invoice as CSV. A record kept by hand: the
 * invoices are made in another program and nothing is charged. A click opens the club's page.
 */
export const SubscriptionsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useSubscriptionsAdminService();
    const [data, setData] = useState<SubscriptionList | null>(null);
    const [due, setDue] = useState<SubscriptionDueRow[]>([]);
    const [days, setDays] = useState(30);
    const [state, setState] = useState<SubscriptionState | ''>('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const [a, b] = await Promise.all([svc.list(), svc.due(days)]);
        setLoading(false);
        setError(a.success && b.success ? null : a.error ?? b.error ?? t('common.error'));
        if (a.success && a.data) setData(a.data);
        setDue(b.success && b.data ? b.data.due : []);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [days]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('staffMenu.subscriptions'), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading }], [loading, load, t]);

    const rows = data?.subscriptions ?? [];
    const shown = state ? rows.filter((r) => r.State === state) : rows;
    const money = (c: number | null | undefined) => euro(c, dateLocale());
    const planOf = (r: { PlanID: number; Courts: number }) => `${t(`plans.id${String(r.PlanID)}`)}${Number(r.Courts) === 1 ? ` + ${t('subscriptionsAdmin.courts')}` : ''}`;
    const club = (r: { ClubID: number; ShortName: string }) => <Link to={`/admin/subscriptions/${String(r.ClubID)}`} className="table__link">{r.ShortName}</Link>;

    const columns: Array<Column<SubscriptionRow>> = [
        { key: 'club', header: t('adminClubs.col.club'), sortValue: (r) => r.ShortName.toLowerCase(), render: club },
        { key: 'state', header: t('common.status'), sortValue: (r) => r.State, csvValue: (r) => t(`subscriptionsAdmin.state.${r.State}`), render: (r) => <SubscriptionBadge state={r.State} /> },
        {
            key: 'plan', header: t('adminClubs.col.plan'), sortValue: planOf,
            render: (r) => <>{planOf(r)}{Number(r.Pilot) === 1 ? <> <Badge tone="indigo">{t('subscriptionsAdmin.pilot')}</Badge></> : null}</>,
        },
        { key: 'until', header: t('subscriptionsAdmin.col.until'), sortValue: (r) => r.CoveredUntil ?? '', render: (r) => formatDate(r.CoveredUntil) },
        { key: 'members', header: t('subscriptionsAdmin.col.members'), numeric: true, sortValue: (r) => Number(r.Members ?? 0), render: (r) => r.Members ?? '—' },
        { key: 'next', header: t('subscriptionsAdmin.col.next'), numeric: true, sortValue: (r) => Number(r.NextCents ?? 0), csvValue: (r) => (Number(r.Due) === 1 ? money(r.NextCents) : ''), render: (r) => (Number(r.Due) === 1 ? money(r.NextCents) : '—') },
        { key: 'note', header: t('subscriptionsAdmin.note'), sortValue: (r) => r.Note, render: (r) => r.Note || '—' },
    ];
    const dueColumns: Array<Column<SubscriptionDueRow>> = [
        { key: 'club', header: t('adminClubs.col.club'), sortValue: (r) => r.ShortName.toLowerCase(), render: club },
        { key: 'period', header: t('subscriptionsAdmin.period'), sortValue: (r) => r.PeriodFrom, render: (r) => <>{formatDate(r.PeriodFrom)} – {formatDate(r.PeriodUntil)}{Number(r.Late) === 1 ? <> <Badge tone="danger">{t('subscriptionsAdmin.state.late')}</Badge></> : null}</> },
        { key: 'plan', header: t('adminClubs.col.plan'), sortValue: planOf, render: planOf },
        { key: 'members', header: t('subscriptionsAdmin.col.members'), numeric: true, sortValue: (r) => Number(r.Members), render: (r) => <>{r.Members}{Number(r.Estimate) === 1 ? ` (${t('subscriptionsAdmin.today')})` : ''}</> },
        { key: 'amount', header: t('subscriptionsAdmin.amount'), numeric: true, sortValue: (r) => Number(r.AmountCents), render: (r) => money(r.AmountCents) },
    ];

    return (
        <div className="page" data-testid="admin-subscriptions">
            <SubscriptionsNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {data && Number(data.BetaAllFree) === 1 ? <Notice kind="info">{t('subscriptionsAdmin.betaOn', { day: formatDate(data.settings['subscription_starts_on']) })}</Notice> : null}
            <div className="statgrid">
                {SHOWN.map((s) => <Stat key={s} label={t(`subscriptionsAdmin.state.${s}`)} value={String(rows.filter((r) => r.State === s).length)} hint={t(`subscriptionsAdmin.stateHint.${s}`)} />)}
            </div>
            <Panel title={t('subscriptionsAdmin.listTitle')} count={shown.length} hint={t('subscriptionsAdmin.listHint')}>
                <Field label={t('common.status')} htmlFor="subs-state">
                    <select id="subs-state" className="input input--select" value={state} onChange={(e) => setState(e.target.value as SubscriptionState | '')}>
                        <option value="">{t('common.all')}</option>
                        {(['late', 'soon', 'paid', 'free', 'core', 'none'] as const).map((s) => <option key={s} value={s}>{t(`subscriptionsAdmin.state.${s}`)}</option>)}
                    </select>
                </Field>
                <DataTable columns={columns} rows={shown} rowKey={(r) => r.ClubID} loading={loading} emptyMessage={t('adminClubs.none')} csvName="pretplate.csv" />
            </Panel>
            <Panel title={t('subscriptionsAdmin.dueTitle')} count={due.length} hint={t('subscriptionsAdmin.dueHint')}
                actions={<button type="button" className="btn btn--ghost" data-testid="subs-due-csv" disabled={due.length === 0}
                    onClick={() => { void svc.dueCsv(days).then((r) => { if (!r.success) setError(r.error ?? t('common.error')); }); }}>{t('subscriptionsAdmin.dueCsv')}</button>}>
                <Field label={t('subscriptionsAdmin.dueDays')} htmlFor="subs-days">
                    <select id="subs-days" className="input input--select" value={String(days)} onChange={(e) => setDays(Number(e.target.value))}>
                        {[0, 30, 60, 90, 366].map((d) => <option key={d} value={d}>{t('subscriptionsAdmin.daysValue', { n: d })}</option>)}
                    </select>
                </Field>
                <DataTable columns={dueColumns} rows={due} rowKey={(r) => `${String(r.ClubID)}-${r.PeriodFrom}`} loading={loading} emptyMessage={t('subscriptionsAdmin.dueNone')} />
            </Panel>
        </div>
    );
};
