import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { confirmationNumber, useStatementsService, type PaymentRow, type PaymentsQuery } from '@library/services/statementsService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { lang, money } from './feesUi';
import { formatDay } from './membersUi';
import { METHOD_KEY, StatementsNav } from './statementsUi';
import { PaymentActions } from './MemberPaymentsPanel';

/**
 * IZVADCI I UPLATE → UPLATE (/club/statements/payments; PLAN §4.5; task 14), for the treasurer and the president: every
 * payment -- bank (a matched statement line) and cash (with its confirmation's number) -- newest first, what each paid,
 * who undid one and why; the cash confirmation's PDF; UNDO with a reason. Cash is recorded on a member's card
 * (Članarine → Kartice članova → the member), where the open charges are.
 */
export const PaymentsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useStatementsService();
    const clubID = club?.ClubID ?? 0;
    const [query, setQuery] = useState<PaymentsQuery>({ Method: '', Status: '' });
    const [search, setSearch] = useState('');
    const [rows, setRows] = useState<PaymentRow[]>([]);
    const [totals, setTotals] = useState<{ Payments: number; AmountCents: number; BankCents: number; CashCents: number } | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.payments(clubID, { ...query, Search: search.trim() || undefined });
        setLoading(false);
        if (r.success && r.data) { setRows(r.data.payments); setTotals(r.data.totals); setError(null); } else { setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, query.Method, query.Status, search]);
    useEffect(() => { const h = window.setTimeout(() => { void load(); }, 250); return () => window.clearTimeout(h); }, [load]);

    useHeaderTools(t('statements.payments.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t]);

    return (
        <div className="page" data-testid="payments-screen">
            <StatementsNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {totals ? (
                <div className="statgrid">
                    <Stat label={t('statements.payments.total')} value={money(totals.AmountCents)} hint={t('statements.payments.count', { n: totals.Payments })} />
                    <Stat label={t('statements.method.bank')} value={money(totals.BankCents)} />
                    <Stat label={t('statements.method.cash')} value={<span data-testid="payments-cash-total">{money(totals.CashCents)}</span>} />
                </div>
            ) : null}
            <Panel title={t('statements.payments.list')} count={rows.length} hint={t('statements.payments.hint')}>
                <div className="formrow" style={{ marginBottom: 8 }}>
                    <select className="input input--select" value={query.Method ?? ''} aria-label={t('statements.payments.method')} data-testid="payments-method"
                        onChange={(e) => setQuery({ ...query, Method: e.target.value as PaymentsQuery['Method'] })}>
                        <option value="">{t('statements.payments.anyMethod')}</option>
                        <option value="bank">{t('statements.method.bank')}</option>
                        <option value="cash">{t('statements.method.cash')}</option>
                    </select>
                    <select className="input input--select" value={query.Status ?? ''} aria-label={t('statements.payments.status')} data-testid="payments-status"
                        onChange={(e) => setQuery({ ...query, Status: e.target.value as PaymentsQuery['Status'] })}>
                        <option value="">{t('statements.payments.anyStatus')}</option>
                        <option value="active">{t('statements.payments.active')}</option>
                        <option value="undone">{t('statements.payments.undoneOnes')}</option>
                    </select>
                    <input className="input" value={search} placeholder={t('statements.payments.search')} data-testid="payments-search" onChange={(e) => setSearch(e.target.value)} />
                </div>
                {loading && rows.length === 0 ? <Spinner /> : rows.length === 0 ? <EmptyState>{t('statements.payments.none')}</EmptyState> : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="table" data-testid="payments-table">
                            <thead>
                                <tr>
                                    <th>{t('statements.col.day')}</th><th>{t('statements.payments.member')}</th><th>{t('statements.col.amount')}</th>
                                    <th>{t('statements.payments.method')}</th><th>{t('statements.payments.paid')}</th><th />
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((p) => (
                                    <tr key={p.PaymentID} data-testid={`payments-row-${String(p.PaymentID)}`} style={p.Status === 'undone' ? { opacity: 0.6 } : undefined}>
                                        <td>{formatDay(p.PaidOn)}</td>
                                        <td>{p.MemberID ? <Link to={`/club/fees/members/${String(p.MemberID)}`}>{p.Name} {p.Surname}</Link> : t('common.dash')}
                                            {p.PayerName ? <div className="table__muted">{p.PayerName}</div> : null}</td>
                                        <td>{p.Status === 'undone' ? <s>{money(p.AmountCents)}</s> : <strong>{money(p.AmountCents)}</strong>}
                                            {p.Status === 'active' && p.AmountCents > p.AllocatedCents ? <div className="table__muted">{t('statements.payments.creditLeft', { amount: money(p.AmountCents - p.AllocatedCents) })}</div> : null}</td>
                                        <td>{t(METHOD_KEY[p.Method])}
                                            {p.Method === 'cash' ? <div className="table__muted">{t('statements.payments.confirmation', { no: confirmationNumber(p) })}{p.TakenByName ? ` · ${p.TakenByName}` : ''}</div> : null}
                                            {p.StatementID ? <div className="table__muted"><Link to={`/club/statements/${String(p.StatementID)}`}>{t('statements.payments.statement')}</Link></div> : null}</td>
                                        <td className="table__muted" style={{ maxWidth: 280 }}>{p.Paid.replace(/#opening/g, t('fees.kind.opening'))}
                                            {p.Status === 'undone' ? <div><Badge tone="neutral">{t('statements.payments.undone', { on: formatDay(p.UndoneAt) })}</Badge> {p.UndoReason}</div> : null}</td>
                                        <td><PaymentActions payment={{ ...p }} lang={lang()} onChanged={() => { void load(); }} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Panel>
        </div>
    );
};
