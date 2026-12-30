import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { dayOf, euro, parseEuro } from '@/components/clubParts';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner, formatDate } from '@/components/ui';
import { dateLocale } from '@/i18n';
import { useSubscriptionsAdminService, type SubscriptionOne, type SubscriptionPeriod, type SubscriptionRow } from '@/services/subscriptionsAdminService';
import { SubscriptionBadge, SubscriptionsNav, zagrebDay } from './subscriptionsUi';

interface Form { plan: 1 | 2; courts: boolean; pilot: boolean; freeUntil: string; period: SubscriptionPeriod; agreed: string; note: string }
const formOf = (s: SubscriptionRow): Form => ({
    plan: Number(s.PlanID) === 2 ? 2 : 1, courts: Number(s.Courts) === 1, pilot: Number(s.Pilot) === 1, freeUntil: dayOf(s.FreeUntil), period: s.Period,
    agreed: s.AgreedCents === null ? '' : (Number(s.AgreedCents) / 100).toFixed(2).replace('.', ','), note: s.Note,
});

/** One club in Pretplate (our admin; task 84): what it agreed to, its next periods, the payments by hand (the last one can be cancelled with a reason). */
export const SubscriptionScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const clubID = Number(useParams().clubID ?? 0);
    const svc = useSubscriptionsAdminService();
    const [data, setData] = useState<SubscriptionOne | null>(null);
    const [form, setForm] = useState<Form | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [periods, setPeriods] = useState(1);
    const [paidOn, setPaidOn] = useState(zagrebDay());
    const [amount, setAmount] = useState<string | null>(null);
    const [invoiceNo, setInvoiceNo] = useState('');
    const [payNote, setPayNote] = useState('');
    const [reason, setReason] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        const r = await svc.one(clubID);
        setLoading(false);
        if (r.success && r.data) {
            setData(r.data); setForm(r.data.subscription ? formOf(r.data.subscription) : null); setError(null);
            setPeriods(1); setAmount(null); setInvoiceNo(''); setPayNote(''); setReason('');
        } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    const s = data?.subscription ?? null;
    useHeaderTools(s ? `${t('staffMenu.subscriptions')} › ${s.ShortName}` : t('staffMenu.subscriptions'),
        [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading }], [loading, load, s?.ShortName, t]);

    if (error) return <div className="page"><SubscriptionsNav /><Notice kind="error">{error}</Notice></div>;
    if (!data || !s || !form) return <Spinner />;
    const money = (c: number | null | undefined) => euro(c, dateLocale());
    const set = (p: Partial<Form>) => setForm({ ...form, ...p });
    const agreed = form.agreed.trim() === '' ? null : parseEuro(form.agreed);
    const problem = form.agreed.trim() !== '' && (agreed === null || agreed <= 0) ? t('subscriptionsAdmin.problem.amount')
        : form.pilot && !form.freeUntil ? t('subscriptionsAdmin.problem.pilot') : null;
    const planWord = (plan: number, courts: number | boolean) => `${t(`plans.id${String(plan)}`)}${Number(courts) === 1 ? ` + ${t('subscriptionsAdmin.courts')}` : ''}`;
    const expected = data.periods.slice(0, periods).reduce((sum, p) => sum + Number(p.AmountCents), 0);
    const cents = amount === null ? expected : parseEuro(amount);
    const from = data.periods[0]?.PeriodFrom ?? '';
    const until = data.periods[Math.min(periods, data.periods.length) - 1]?.PeriodUntil ?? '';

    return (
        <div className="page" data-testid="admin-subscription">
            <SubscriptionsNav />
            <Panel title={s.LegalName || s.ShortName} actions={<Link to={`/admin/clubs/${String(clubID)}`}>{t('subscriptionsAdmin.clubPage')}</Link>}>
                <div className="kv">
                    <KV label={t('common.status')}><span data-testid="subs-state"><SubscriptionBadge state={s.State} /></span>{Number(s.Pilot) === 1 ? <> <Badge tone="indigo">{t('subscriptionsAdmin.pilot')}</Badge></> : null}</KV>
                    <KV label={t('adminClubs.col.plan')}>{planWord(s.PlanID, s.Courts)}</KV>
                    <KV label={t('subscriptionsAdmin.freeUntil')}>{formatDate(s.FreeUntil)}</KV>
                    <KV label={t('subscriptionsAdmin.paidUntil')}>{formatDate(s.PaidUntil)}</KV>
                    {s.State === 'late' ? <KV label={t('subscriptionsAdmin.openUntil')}>{formatDate(s.OpenUntil)}</KV> : null}
                </div>
            </Panel>

            <Panel title={t('subscriptionsAdmin.agreement')} hint={t('subscriptionsAdmin.agreementHint')}>
                <div className="formgrid">
                    <Field label={t('adminClubs.col.plan')} htmlFor="sub-plan">
                        <select id="sub-plan" className="input input--select" value={String(form.plan)} onChange={(e) => set({ plan: e.target.value === '2' ? 2 : 1 })}>
                            {[1, 2].map((p) => <option key={p} value={p}>{t(`plans.id${String(p)}`)}</option>)}
                        </select>
                    </Field>
                    <Field label={t('subscriptionsAdmin.pays')} htmlFor="sub-period">
                        <select id="sub-period" className="input input--select" value={form.period} onChange={(e) => set({ period: e.target.value as SubscriptionPeriod })}>
                            {(['month', 'year'] as const).map((p) => <option key={p} value={p}>{t(`subscriptionsAdmin.per.${p}`)}</option>)}
                        </select>
                    </Field>
                    <Field label={t('subscriptionsAdmin.freeUntil')} htmlFor="sub-free">
                        <input id="sub-free" type="date" className="input" value={form.freeUntil} onChange={(e) => set({ freeUntil: e.target.value })} />
                    </Field>
                    <Field label={t('subscriptionsAdmin.agreed')} htmlFor="sub-agreed">
                        <input id="sub-agreed" className="input" inputMode="decimal" value={form.agreed} placeholder={t('subscriptionsAdmin.byList')} onChange={(e) => set({ agreed: e.target.value })} />
                    </Field>
                    <Field label={t('subscriptionsAdmin.note')} htmlFor="sub-note">
                        <input id="sub-note" className="input" maxLength={500} value={form.note} onChange={(e) => set({ note: e.target.value })} />
                    </Field>
                </div>
                <div className="formrow">
                    <label><input type="checkbox" checked={form.courts} onChange={(e) => set({ courts: e.target.checked })} data-testid="sub-courts" /> {t('subscriptionsAdmin.withCourts')}</label>
                    <label><input type="checkbox" checked={form.pilot} onChange={(e) => set({ pilot: e.target.checked })} data-testid="sub-pilot" /> {t('subscriptionsAdmin.isPilot')}</label>
                </div>
                {problem ? <Notice kind="warning">{problem}</Notice> : null}
                <div className="actionrow">
                    <ActionButton label={t('common.save')} look="btn" reauth disabled={problem !== null} disabledReason={problem ?? undefined} testid="sub-save"
                        confirm={{ title: t('subscriptionsAdmin.saveTitle', { club: s.ShortName }), body: t('subscriptionsAdmin.saveBody', { plan: planWord(form.plan, form.courts) }) }}
                        run={(_w, proof) => svc.save(clubID, {
                            PlanID: form.plan, Courts: form.courts ? 1 : 0, Pilot: form.pilot ? 1 : 0, FreeUntil: form.freeUntil || null, Period: form.period, AgreedCents: agreed, Note: form.note.trim(),
                        }, proof)}
                        onDone={() => { void load(); }} />
                </div>
            </Panel>

            <Panel title={t('subscriptionsAdmin.payTitle')} hint={t('subscriptionsAdmin.payHint')}>
                {data.periods.length === 0 ? <EmptyState>{t('subscriptionsAdmin.nothingToPay')}</EmptyState> : (
                    <>
                        <div className="formgrid">
                            <Field label={t('subscriptionsAdmin.howMany')} htmlFor="pay-n">
                                <select id="pay-n" className="input input--select" value={String(periods)} onChange={(e) => { setPeriods(Number(e.target.value)); setAmount(null); }}>
                                    {data.periods.slice(0, 36).map((_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                                </select>
                            </Field>
                            <Field label={t('subscriptionsAdmin.paidOn')} htmlFor="pay-on">
                                <input id="pay-on" type="date" className="input" max={zagrebDay()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
                            </Field>
                            <Field label={t('subscriptionsAdmin.amount')} htmlFor="pay-amount">
                                <input id="pay-amount" className="input" inputMode="decimal" value={amount ?? (expected / 100).toFixed(2).replace('.', ',')} onChange={(e) => setAmount(e.target.value)} />
                            </Field>
                            <Field label={t('subscriptionsAdmin.invoiceNo')} htmlFor="pay-invoice">
                                <input id="pay-invoice" className="input" maxLength={40} value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
                            </Field>
                            <Field label={t('subscriptionsAdmin.note')} htmlFor="pay-note">
                                <input id="pay-note" className="input" maxLength={300} value={payNote} onChange={(e) => setPayNote(e.target.value)} />
                            </Field>
                        </div>
                        <p className="panel__hint" data-testid="pay-covers">{t('subscriptionsAdmin.covers', { from: formatDate(from), until: formatDate(until), amount: money(expected) })}</p>
                        <div className="actionrow">
                            <ActionButton label={t('subscriptionsAdmin.record')} look="btn" reauth disabled={!cents || cents <= 0 || !paidOn} testid="pay-record"
                                confirm={{ title: t('subscriptionsAdmin.recordTitle', { amount: money(cents) }), body: t('subscriptionsAdmin.covers', { from: formatDate(from), until: formatDate(until), amount: money(expected) }) }}
                                run={(_w, proof) => svc.paymentAdd(clubID, { From: from, Periods: periods, PaidOn: paidOn, AmountCents: cents ?? 0, InvoiceNo: invoiceNo.trim(), Note: payNote.trim() }, proof)}
                                onDone={() => { void load(); }} />
                        </div>
                        <div className="tablewrap">
                            <table className="table" data-testid="sub-periods">
                                <thead><tr><th>{t('subscriptionsAdmin.period')}</th><th>{t('subscriptionsAdmin.col.members')}</th><th>{t('subscriptionsAdmin.col.courts')}</th><th>{t('subscriptionsAdmin.amount')}</th></tr></thead>
                                <tbody>
                                    {data.periods.map((p) => (
                                        <tr key={p.N}>
                                            <td>{formatDate(p.PeriodFrom)} – {formatDate(p.PeriodUntil)}{Number(p.Late) === 1 ? <> <Badge tone="danger">{t('subscriptionsAdmin.state.late')}</Badge></> : null}</td>
                                            <td>{p.Members}{Number(p.Estimate) === 1 ? ` (${t('subscriptionsAdmin.today')})` : ''}</td><td>{p.CourtCount}</td><td>{money(p.AmountCents)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </Panel>

            <Panel title={t('subscriptionsAdmin.payments')} count={data.payments.length} hint={t('subscriptionsAdmin.paymentsHint')}>
                {data.payments.length === 0 ? <EmptyState>{t('common.noData')}</EmptyState> : (
                    <div className="tablewrap">
                        <table className="table" data-testid="sub-payments">
                            <thead><tr><th>{t('subscriptionsAdmin.paidOn')}</th><th>{t('subscriptionsAdmin.amount')}</th><th>{t('subscriptionsAdmin.period')}</th><th>{t('subscriptionsAdmin.invoiceNo')}</th><th /></tr></thead>
                            <tbody>
                                {data.payments.map((p) => (
                                    <tr key={p.PaymentID}>
                                        <td>{formatDate(p.PaidOn)}</td>
                                        <td>{money(p.AmountCents)}{Number(p.AmountCents) !== Number(p.ExpectedCents) ? <div className="table__muted">{t('subscriptionsAdmin.expected', { amount: money(p.ExpectedCents) })}</div> : null}</td>
                                        <td>{formatDate(p.PeriodFrom)} – {formatDate(p.PeriodUntil)}<div className="table__muted">{planWord(p.PlanID, p.Courts)}</div></td>
                                        <td>{p.InvoiceNo || '—'}{p.Note ? <div className="table__muted">{p.Note}</div> : null}</td>
                                        <td>
                                            {p.CancelledAt ? <><Badge tone="neutral">{t('subscriptionsAdmin.cancelled')}</Badge><div className="table__muted">{p.CancelReason}</div></>
                                                : Number(p.IsLast) === 1 ? (
                                                    <ActionButton label={t('subscriptionsAdmin.cancelPayment')} tone="danger" reauth testid="pay-cancel"
                                                        confirmBlocked={reason.trim().length < 3 ? t('subscriptionsAdmin.reasonFirst') : null}
                                                        confirm={{
                                                            title: t('subscriptionsAdmin.cancelTitle'),
                                                            body: <Field label={t('subscriptionsAdmin.reason')} htmlFor="pay-reason"><input id="pay-reason" className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>,
                                                        }}
                                                        run={(_w, proof) => svc.paymentCancel(clubID, p.PaymentID, reason.trim(), proof)}
                                                        onDone={() => { void load(); }} />
                                                ) : null}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Panel>

            {data.notices.length > 0 ? (
                <Panel title={t('subscriptionsAdmin.notices')} count={data.notices.length}>
                    <div className="tablewrap">
                        <table className="table">
                            <tbody>
                                {data.notices.map((n) => (
                                    <tr key={`${n.Kind}-${n.AboutDay}`}>
                                        <td>{formatDate(n.ToldOn)}</td><td>{t(`subscriptionsAdmin.noticeKind.${n.Kind}`, { day: formatDate(n.AboutDay) })}</td>
                                        <td>{n.How === 'mail' ? t('subscriptionsAdmin.byMail', { n: n.Mails }) : t('subscriptionsAdmin.byOther')}{n.Note ? <div className="table__muted">{n.Note}</div> : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
