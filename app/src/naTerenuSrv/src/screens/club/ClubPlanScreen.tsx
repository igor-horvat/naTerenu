import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { slipViewBox } from '@library/services/slipsService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, KV, Notice, Panel, Spinner, formatDate, type BadgeTone } from '@/components/ui';
import { dateLocale } from '@/i18n';
import { useClub } from '@/providers/ClubProvider';
import { useClubSubscriptionService, type ClubSubscription, type ClubSubscriptionPage } from '@/services/clubSubscriptionService';
import { euro } from './clubUi';

const TONE: Record<ClubSubscription['State'], BadgeTone> = { none: 'neutral', free: 'success', paid: 'success', soon: 'warning', late: 'danger', core: 'neutral' };
const NEEDS = ['free', 'uprava', 'tereni'] as const;

/**
 * PAKET KLUBA (/club/plan; task 84, PLAN §4.29): the president and the treasurer see what the club has and until when, what the next period
 * costs, the slip to our account once it is set, and which features take nothing new now. Nothing is bought here: a change is asked for
 * in writing. An amount only for a club that has something to pay (Due).
 */
export const ClubPlanScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { club } = useClub();
    const svc = useClubSubscriptionService();
    const clubID = club?.ClubID ?? 0;
    const [data, setData] = useState<ClubSubscriptionPage | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.get(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('menu.plan'), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading }], [loading, t]);

    if (!clubID) return <EmptyState>{t('clubCommon.noClub')}</EmptyState>;
    if (error) return <Notice kind="error">{error}</Notice>;
    if (!data) return <Spinner />;
    const s = data.subscription;
    const money = (cents: number | null) => euro(cents, dateLocale());
    const span = (a: string | null, b: string | null) => `${formatDate(a)} – ${formatDate(b)}`;
    const slip = data.slip;

    return (
        <div className="page" data-testid="club-plan">
            <Panel title={t('clubPlan.title')} hint={t('clubPlan.hint')}>
                {!s ? <EmptyState>{t('common.noData')}</EmptyState> : (
                    <>
                        <div className="kv">
                            <KV label={t('clubPlan.plan')}>
                                <strong data-testid="club-plan-name">{t(`plans.id${String(s.PlanID)}`)}{Number(s.Courts) === 1 ? ` + ${t('clubPlan.need.tereni')}` : ''}</strong>
                                {Number(s.Pilot) === 1 ? <> <Badge tone="primary">{t('clubPlan.pilot')}</Badge></> : null}
                            </KV>
                            <KV label={t('common.status')}><span data-testid="club-plan-state"><Badge tone={TONE[s.State]}>{t(`clubPlan.state.${s.State}`)}</Badge></span></KV>
                            {s.CoveredUntil ? <KV label={t(s.Covered === 'paid' ? 'clubPlan.paidUntil' : 'clubPlan.freeUntil')}>{formatDate(s.CoveredUntil)}</KV> : null}
                            {s.State === 'late' && s.OpenUntil ? <KV label={t('clubPlan.openUntil')}>{formatDate(s.OpenUntil)}</KV> : null}
                            {Number(s.Due) === 1 && s.NextFrom ? (
                                <>
                                    <KV label={t('clubPlan.next')}>{span(s.NextFrom, s.NextUntil)}</KV>
                                    <KV label={t('clubPlan.amount')}>
                                        <strong data-testid="club-plan-amount">{money(s.NextCents)}</strong> {t(`clubPlan.per.${s.Period}`)}
                                        <div className="table__muted" style={{ whiteSpace: 'normal' }}>
                                            {t(Number(s.Agreed) === 1 ? 'clubPlan.agreed' : 'clubPlan.counted', { members: s.Members ?? 0, courts: s.CourtCount ?? 0 })}
                                            {Number(s.Estimate) === 1 && Number(s.Agreed) !== 1 ? ` ${t('clubPlan.estimate')}` : ''}
                                        </div>
                                    </KV>
                                </>
                            ) : null}
                        </div>
                        {Number(s.Beta) === 1 ? <Notice kind="info">{t('clubPlan.beta')}</Notice> : null}
                        {Number(s.UpravaReadOnly) === 1 || Number(s.TereniReadOnly) === 1 ? <Notice kind="warning">{t('clubPlan.readOnlyNote')}</Notice> : null}
                    </>
                )}
            </Panel>

            {s && Number(s.Due) === 1 ? (
                <Panel title={t('clubPlan.slip.title')} hint={t('clubPlan.slip.hint')}>
                    {!slip ? <EmptyState>{t('clubPlan.slip.none')}</EmptyState> : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: 16, alignItems: 'start' }} data-testid="club-plan-slip">
                            <div style={{ background: '#fff', border: '1px solid var(--c-border)', borderRadius: 8, padding: 12 }}>
                                <svg viewBox={slipViewBox(slip.barcode)} style={{ width: '100%', height: 'auto', display: 'block' }} shapeRendering="crispEdges" role="img" aria-label={t('clubPlan.slip.barcode')}>
                                    <rect x={-50} y={-50} width={slip.barcode.Cols + 100} height={slip.barcode.Rows * slip.barcode.RowModules + 100} fill="#fff" />
                                    <path d={slip.barcode.Path} fill="#000" />
                                </svg>
                            </div>
                            <div className="kv">
                                <KV label={t('clubPlan.next')}>{span(slip.PeriodFrom, slip.PeriodUntil)}</KV>
                                <KV label={t('clubPlan.amount')}><strong>{money(slip.AmountCents)}</strong></KV>
                                <KV label={t('clubPlan.slip.to')}>{slip.copy.Recipient}</KV>
                                <KV label="IBAN"><span className="mono">{slip.copy.Iban}</span></KV>
                                <KV label={t('fees.col.reference')}><span className="mono">{slip.copy.ModelReference}</span></KV>
                                <button type="button" className="btn btn--ghost" data-testid="club-plan-slip-pdf" onClick={() => {
                                    void svc.slipPdf(clubID, i18n.language === 'en' ? 'en' : 'hr').then((r) => { if (!r.success) setError(r.error ?? t('common.error')); });
                                }}>{t('clubPlan.slip.pdf')}</button>
                            </div>
                        </div>
                    )}
                </Panel>
            ) : null}

            <Panel title={t('clubPlan.features')} hint={t('clubPlan.featuresHint')}>
                <div className="tablewrap">
                    <table className="table" data-testid="club-plan-features">
                        <tbody>
                            {NEEDS.map((need) => {
                                const rows = data.features.filter((f) => f.Need === need);
                                const ro = rows.some((f) => Number(f.IsReadOnly) === 1);
                                return (
                                    <tr key={need}>
                                        <td><strong>{t(`clubPlan.need.${need}`)}</strong></td>
                                        <td style={{ whiteSpace: 'normal' }}>{rows.map((f) => t(`clubPlan.feature.${f.Feature}`)).join(', ')}</td>
                                        <td><Badge tone={ro ? 'warning' : 'success'}>{t(ro ? 'clubPlan.readOnly' : 'clubPlan.works')}</Badge></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </Panel>

            {data.payments.length > 0 ? (
                <Panel title={t('clubPlan.payments')} count={data.payments.length}>
                    <div className="tablewrap">
                        <table className="table">
                            <thead><tr><th>{t('clubPlan.paidOn')}</th><th>{t('clubPlan.amount')}</th><th>{t('clubPlan.next')}</th><th>{t('clubPlan.invoiceNo')}</th></tr></thead>
                            <tbody>
                                {data.payments.map((p) => (
                                    <tr key={p.PeriodFrom}><td>{formatDate(p.PaidOn)}</td><td>{money(p.AmountCents)}</td><td>{span(p.PeriodFrom, p.PeriodUntil)}</td><td>{p.InvoiceNo || '—'}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
