import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useFamilyFeesService, type ClubCredits, type ClubInstalmentRequest, type InstalmentRequestStatus } from '@library/services/familyFeesService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { FeesNav, chargeTitle, money } from './feesUi';
import { formatDay } from './membersUi';

/**
 * ČLANARINE › ZAHTJEVI ZA RATE (/club/fees/instalments; task 77, PLAN §4.22 step 3): the payers' requests to pay a charge in
 * instalments, the open ones first; each opens the member's card, where the treasurer splits the charge (approving the request) or
 * refuses it with a note. The treasurer's and the president's (the API refuses the rest).
 */
export const FeeInstalmentRequestsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useFamilyFeesService();
    const { club } = useClub();
    const clubID = club?.ClubID ?? 0;
    const [status, setStatus] = useState<InstalmentRequestStatus | ''>('open');
    const [rows, setRows] = useState<ClubInstalmentRequest[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.requests(clubID, status);
        setLoading(false);
        if (r.success && r.data) { setRows(r.data.requests); setError(null); } else { setRows(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, status]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('fees.family.requests.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t]);
    const FILTERS: Array<InstalmentRequestStatus | ''> = ['open', 'approved', 'refused', 'withdrawn', ''];
    return (
        <div className="page" data-testid="fees-instalment-requests-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('fees.family.requests.title')} count={rows?.length} hint={t('fees.family.requests.hint')}>
                <nav className="chips" style={{ marginBottom: 8 }}>
                    {FILTERS.map((f) => (
                        <button key={f || 'all'} type="button" className={`chip${status === f ? ' chip--on' : ''}`} data-testid={`fees-requests-filter-${f || 'all'}`} onClick={() => setStatus(f)}>
                            {f ? t(`fees.family.instalments.state.${f}`) : t('fees.family.requests.all')}
                        </button>
                    ))}
                </nav>
                {loading && !rows ? <Spinner /> : null}
                {rows && rows.length === 0 ? <EmptyState>{t('fees.family.requests.none')}</EmptyState> : null}
                {rows && rows.length > 0 ? (
                    <table className="table" data-testid="fees-requests">
                        <thead><tr><th>{t('fees.col.date')}</th><th>{t('fees.card.member')}</th><th>{t('fees.col.what')}</th><th>{t('fees.family.instalments.count')}</th><th>{t('fees.col.status')}</th></tr></thead>
                        <tbody>
                            {rows.map((r) => (
                                <tr key={r.RequestID} data-testid={`fees-request-${String(r.RequestID)}`}>
                                    <td>{formatDay(r.CreatedAt)}</td>
                                    <td><Link to={`/club/fees/members/${String(r.MemberID)}`}>{r.Name} {r.Surname}</Link> <span className="table__muted">({r.MemberNo})</span>
                                        <div className="table__muted">{r.AskedByName}</div></td>
                                    <td>{chargeTitle(t, { Kind: r.Kind as 'fee', PlanName: r.PlanName, Period: r.Period })} · {money(r.AmountCents)}
                                        {r.Note ? <div className="table__muted">{r.Note}</div> : null}</td>
                                    <td>{r.Parts}</td>
                                    <td><Badge tone={r.Status === 'open' ? 'warning' : r.Status === 'approved' ? 'success' : 'neutral'}>{t(`fees.family.instalments.state.${r.Status}`)}</Badge>
                                        {r.DecidedByName ? <div className="table__muted">{r.DecidedByName}, {formatDay(r.DecidedAt)}</div> : null}
                                        {r.DecisionNote ? <div className="table__muted">{r.DecisionNote}</div> : null}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : null}
            </Panel>
        </div>
    );
};

/**
 * ČLANARINE › PRETPLATE (/club/fees/credits; task 77, PLAN §4.22 steps 4-5): every member's credit (overpaid or written back), the
 * refunds (prepared by bank, paid, cancelled) and the transfers to a brother or sister with whose word. A row opens the card, where a
 * credit is paid back or moved. A member who left with a credit is here until it is paid back.
 */
export const FeeCreditsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useFamilyFeesService();
    const { club } = useClub();
    const clubID = club?.ClubID ?? 0;
    const [data, setData] = useState<ClubCredits | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.credits(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('fees.family.credits.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t]);
    const total = (data?.credits ?? []).reduce((s, c) => s + Number(c.CreditCents), 0);
    return (
        <div className="page" data-testid="fees-credits-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            {data ? (
                <>
                    <Panel title={t('fees.family.credits.title')} count={data.credits.length} hint={t('fees.family.credits.hint', { total: money(total) })}>
                        {data.credits.length === 0 ? <EmptyState>{t('fees.family.credits.none')}</EmptyState> : (
                            <table className="table" data-testid="fees-credits">
                                <thead><tr><th>{t('fees.card.member')}</th><th>{t('fees.col.amount')}</th><th>{t('fees.family.credits.lastPayer')}</th></tr></thead>
                                <tbody>
                                    {data.credits.map((c) => (
                                        <tr key={c.MemberID} data-testid={`fees-credit-${String(c.MemberID)}`}>
                                            <td><Link to={`/club/fees/members/${String(c.MemberID)}`}>{c.Name} {c.Surname}</Link> <span className="table__muted">({c.MemberNo})</span>
                                                {c.LeftDate ? <div><Badge tone="neutral">{t('fees.family.credits.left', { on: formatDay(c.LeftDate) })}</Badge></div> : null}</td>
                                            <td><strong>{money(c.CreditCents)}</strong></td>
                                            <td>{c.LastPayerName ?? t('common.dash')}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </Panel>
                    <Panel title={t('fees.family.credits.refunds')} count={data.refunds.length}>
                        {data.refunds.length === 0 ? <EmptyState>{t('fees.family.credits.noRefunds')}</EmptyState> : (
                            <table className="table" data-testid="fees-credit-refunds">
                                <tbody>
                                    {data.refunds.map((r) => (
                                        <tr key={r.RefundID} data-testid={`fees-credit-refund-${String(r.RefundID)}`}>
                                            <td>{formatDay(r.PaidOn ?? r.CreatedAt)}</td>
                                            <td><Link to={`/club/fees/members/${String(r.MemberID)}`}>{r.Name} {r.Surname}</Link></td>
                                            <td>{money(r.AmountCents)} · {t(`fees.family.credit.method.${r.Method}`)} · {r.PayeeName}</td>
                                            <td><Badge tone={r.Status === 'paid' ? 'success' : r.Status === 'prepared' ? 'warning' : 'neutral'}>{t(`fees.family.credit.state.${r.Status}`)}</Badge></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </Panel>
                    <Panel title={t('fees.family.credits.transfers')} count={data.transfers.length}>
                        {data.transfers.length === 0 ? <EmptyState>{t('fees.family.credits.noTransfers')}</EmptyState> : (
                            <table className="table" data-testid="fees-credit-transfers">
                                <tbody>
                                    {data.transfers.map((x) => (
                                        <tr key={x.TransferID}>
                                            <td>{formatDay(x.CreatedAt)}</td>
                                            <td>{x.FromName} {x.FromSurname} → {x.ToName} {x.ToSurname}</td>
                                            <td>{money(x.AmountCents)}</td>
                                            <td className="table__muted">{t('fees.family.transfer.agreed', { name: x.AgreedByName, how: t(`fees.family.transfer.how.${x.AgreedHow}`), on: formatDay(x.AgreedOn) })}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </Panel>
                </>
            ) : null}
        </div>
    );
};
