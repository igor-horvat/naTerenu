import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    CHARGE_FILTERS, periodFromMonthInput, periodLabel, useFeesService, type ChargeFilter, type ChargesAnswer,
} from '@library/services/feesService';
import { useHeaderTools } from '@/components/AppShell';
import { EmptyState, Field, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { FeeChargeActions } from './FeeChargeActions';
import { ChargeStatusBadge, FILTER_KEY, FeesNav, chargeTitle, money, referenceText } from './feesUi';
import { formatDay, fullName } from './membersUi';

/**
 * Članarine → Terećenja (/club/fees/charges; PLAN §4.3 step 4; task 12), for the treasurer and the president: EVERY
 * ISSUED CHARGE -- the member, the plan and the period, the amount, the due date, the model and reference (what the
 * bank statement will be matched on) and the status: open, partly paid, paid, cancelled, written off. Filters: the
 * period, the status, a name, a member number or a reference as typed. Cancelling and writing off ask for a reason.
 */
type Filter = ChargeFilter | 'all';
const FILTERS: readonly Filter[] = ['all', ...CHARGE_FILTERS];

export const FeeChargesScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useFeesService();
    const clubID = club?.ClubID ?? 0;

    const [month, setMonth] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [search, setSearch] = useState('');
    const [applied, setApplied] = useState('');
    const [data, setData] = useState<ChargesAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.charges(clubID, { Period: periodFromMonthInput(month), Status: filter === 'all' ? '' : filter, Search: applied });
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, month, filter, applied]);
    useEffect(() => { void load(); }, [load]);
    // the search applies a moment after the typing stops
    useEffect(() => {
        const id = window.setTimeout(() => setApplied(search.trim()), 350);
        return () => window.clearTimeout(id);
    }, [search]);

    useHeaderTools(t('fees.charges.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    return (
        <div className="page" data-testid="fees-charges-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {data ? (
                <div className="statgrid">
                    <Stat label={t('fees.charges.total')} value={<span data-testid="fees-charges-total">{money(data.totals.AmountCents)}</span>} hint={t('fees.charges.count', { n: data.totals.Charges })} />
                    <Stat label={t('fees.charges.paid')} value={money(data.totals.PaidCents)} />
                    <Stat label={t('fees.charges.open')} value={<span data-testid="fees-charges-open">{money(data.totals.OpenCents)}</span>} />
                    <Stat label={t('fees.charges.overdue')} value={<span data-testid="fees-charges-overdue">{money(data.totals.OverdueCents)}</span>} />
                </div>
            ) : null}
            <Panel title={t('fees.charges.title')} count={data?.charges.length} hint={t('fees.charges.hint')}>
                <div className="formstack">
                    <div className="formrow">
                        <Field label={t('fees.runs.period')} htmlFor="charges-period">
                            <input id="charges-period" type="month" className="input" value={month} data-testid="fees-charges-period" onChange={(e) => setMonth(e.target.value)} />
                        </Field>
                        <Field label={t('fees.charges.search')} htmlFor="charges-search">
                            <input id="charges-search" className="input" value={search} placeholder={t('fees.charges.searchHint')} data-testid="fees-charges-search" onChange={(e) => setSearch(e.target.value)} />
                        </Field>
                    </div>
                    <div className="chips" role="group">
                        {FILTERS.map((f) => (
                            <button key={f} type="button" className={`chip${filter === f ? ' chip--on' : ''}`} aria-pressed={filter === f} data-testid={`fees-charges-filter-${f}`} onClick={() => setFilter(f)}>{t(FILTER_KEY[f])}</button>
                        ))}
                    </div>
                    {loading && !data ? <Spinner /> : null}
                    {data && data.charges.length === 0 ? <EmptyState>{t('fees.charges.none')}</EmptyState> : null}
                    {data && data.charges.length > 0 ? (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="table" data-testid="fees-charges-table">
                                <thead>
                                    <tr>
                                        <th>{t('fees.col.member')}</th><th>{t('fees.col.what')}</th><th>{t('fees.col.amount')}</th><th>{t('fees.col.paid')}</th><th>{t('fees.col.due')}</th>
                                        <th>{t('fees.col.reference')}</th><th>{t('fees.col.status')}</th><th />
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.charges.map((c) => (
                                        <tr key={c.ChargeID} data-testid={`fees-charge-row-${String(c.ChargeID)}`} style={c.Status === 'cancelled' ? { opacity: 0.6 } : undefined}>
                                            <td><Link to={`/club/fees/members/${String(c.MemberID)}`}>{fullName({ Name: c.Surname, Surname: c.Name })}</Link> <span className="table__muted">{c.MemberNo}</span></td>
                                            <td>{chargeTitle(t, c)}{c.Kind === 'fee' ? null : <> <span className="table__muted">{periodLabel(c.Period)}</span></>}</td>
                                            <td>{c.Status === 'cancelled' ? <s>{money(c.AmountCents)}</s> : <strong>{money(c.AmountCents)}</strong>}{c.DiscountCents > 0 ? <> <span className="table__muted">{t('fees.charges.discounted', { off: money(c.DiscountCents) })}</span></> : null}</td>
                                            <td>{Number(c.PaidCents) > 0 ? money(c.PaidCents) : t('common.dash')}</td>
                                            <td>{formatDay(c.DueDate)}</td>
                                            <td className="mono">{referenceText(c) || t('common.dash')}</td>
                                            <td title={c.Reason ? `${c.Reason} (${c.StatusByName ?? ''})` : undefined}>
                                                <ChargeStatusBadge status={c.Status} overdue={c.Overdue} testid={`fees-charge-status-${String(c.ChargeID)}`} />
                                                {c.Reason ? <div className="table__muted">{c.Reason}</div> : null}
                                            </td>
                                            <td><FeeChargeActions charge={c} onChanged={() => { void load(); }} /></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : null}
                </div>
            </Panel>
        </div>
    );
};
