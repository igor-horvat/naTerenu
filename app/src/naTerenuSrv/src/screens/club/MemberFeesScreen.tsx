import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    RULE_KINDS, RULE_REASONS, parseEurToCents, periodFromMonthInput, useFeesService, type ClubMemberFees, type FeeRuleInput, type FeeRuleKind,
    type FeeRuleReason,
} from '@library/services/feesService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { isReadOnly } from '@/utils/readOnly';
import { FeeChargeActions } from './FeeChargeActions';
import { MemberPaymentsPanel } from './MemberPaymentsPanel';
import { MemberDunningPanel } from './MemberDunningPanel';
import { MemberFamilyFeesPanel } from './MemberFamilyFeesPanel';
import {
    ChargeStatusBadge, FeeStateBadge, FeesNav, RULE_KIND_KEY, RULE_REASON_KEY, chargeTitle, fromTo, ledgerTitle, money, referenceText, ruleText,
} from './feesUi';
import { formatDay, fullName, today } from './membersUi';

/**
 * THE MEMBER CARD (kartica člana; /club/fees/members/:memberID; PLAN §4.3 steps 2, 4, 5 and 7; task 12), for the
 * treasurer and the president: the charges and the payments (task 14) in date order with the running balance;
 * every charge with what may be done to it; the member's DISCOUNTS, EXEMPTIONS and "another plan" (each with a reason,
 * ended and never edited); AN OPENING BALANCE by hand; and ONE CHARGE BY HAND (also the second half of "cancel and
 * issue again"); task 14: THE PAYMENTS with undo and the cash confirmation, the member's CREDIT, and CASH FOR A FEE
 * (MemberPaymentsPanel); task 77: instalments, cancel to credit, the credit paid back or moved to a sibling, cash for the whole family
 * (MemberFamilyFeesPanel). The API sends this card only to those two roles: anybody else sees what arrived ("owes / doesn't").
 */
export const MemberFeesScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useFeesService();
    const navigate = useNavigate();
    const memberID = Number(useParams().memberID ?? 0);

    const [data, setData] = useState<ClubMemberFees | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    // a rule
    const [kind, setKind] = useState<FeeRuleKind>('discount');
    const [rulePlan, setRulePlan] = useState(0);
    const [percent, setPercent] = useState('');
    const [off, setOff] = useState('');
    const [reason, setReason] = useState<FeeRuleReason>('sibling');
    const [reasonText, setReasonText] = useState('');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [otherPlan, setOtherPlan] = useState(0);
    // a charge by hand
    const [chargePlan, setChargePlan] = useState(0);
    const [chargeMonth, setChargeMonth] = useState(today().slice(0, 7));
    const [chargeAmount, setChargeAmount] = useState('');
    // an opening balance
    const [openKind, setOpenKind] = useState<'debt' | 'credit'>('debt');
    const [openAmount, setOpenAmount] = useState('');
    const [openDate, setOpenDate] = useState(today());

    const load = useCallback(async () => {
        if (!memberID) return;
        setLoading(true);
        const r = await svc.memberFees(memberID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);
    useEffect(() => { void load(); }, [load]);

    const m = data?.member;
    useHeaderTools(m ? t('fees.card.title', { name: fullName(m) }) : t('fees.cards.title'), [
        { id: 'back', label: t('fees.card.back'), icon: '‹', onClick: () => navigate(-1) },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, m?.Name, m?.Surname, t]);

    const frozen = isReadOnly() || busy;
    const done = (text: string) => { setNote(text); setError(null); void load(); };
    const act = async (call: () => Promise<{ success: boolean; error?: string }>, text: string) => {
        setBusy(true);
        const r = await call();
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('common.error')); return false; }
        done(text);
        return true;
    };
    const addRule = async () => {
        const cents = off.trim() === '' ? 0 : parseEurToCents(off);
        const pct = percent.trim() === '' ? 0 : Number(percent);
        if (kind === 'discount' && (cents === null || !Number.isInteger(pct) || pct < 0 || pct > 100 || (pct === 0 && cents === 0))) { setError(t('fees.card.err.discount')); return; }
        if (kind === 'other_plan' && !otherPlan) { setError(t('fees.card.err.otherPlan')); return; }
        if (reason === 'other' && reasonText.trim() === '') { setError(t('fees.card.err.reasonText')); return; }
        const input: FeeRuleInput = {
            Kind: kind, FeePlanID: rulePlan || undefined, Percent: kind === 'discount' ? pct : undefined, AmountCents: kind === 'discount' ? cents ?? 0 : undefined,
            Reason: reason, ReasonText: reasonText.trim(), FromDate: from || undefined, ToDate: to || undefined, OtherPlanID: kind === 'other_plan' ? otherPlan : undefined,
        };
        if (await act(() => svc.ruleAdd(memberID, input), t('fees.card.ruleAdded'))) { setPercent(''); setOff(''); setReasonText(''); setFrom(''); setTo(''); }
    };
    const issueOne = async () => {
        const cents = chargeAmount.trim() === '' ? undefined : parseEurToCents(chargeAmount) ?? -1;
        if (!chargePlan) { setError(t('fees.card.err.plan')); return; }
        if (cents !== undefined && cents <= 0) { setError(t('fees.run.err.amount')); return; }
        if (await act(() => svc.chargeIssue(memberID, { FeePlanID: chargePlan, Period: periodFromMonthInput(chargeMonth), AmountCents: cents }), t('fees.card.chargeIssued'))) setChargeAmount('');
    };
    const setOpening = async () => {
        const cents = parseEurToCents(openAmount);
        if (cents === null || cents <= 0) { setError(t('fees.run.err.amount')); return; }
        if (await act(() => svc.openingSet(memberID, { Kind: openKind, AmountCents: cents, OnDate: openDate || undefined }), t('fees.card.openingSaved'))) setOpenAmount('');
    };

    const plans = data?.plans ?? [];
    const hasOpening = (data?.charges ?? []).some((c) => (c.Kind === 'opening' || c.Kind === 'opening_credit') && c.Status !== 'cancelled');
    const left = Boolean(m?.LeftDate);

    return (
        <div className="page" data-testid="fees-card-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success"><span data-testid="fees-card-note">{note}</span></Notice> : null}
            {loading && !data ? <Spinner /> : null}

            {data && data.View !== 'card' ? (
                <Panel title={m ? fullName(m) : ''}>
                    <p data-testid="fees-card-narrow">
                        {data.View === 'owes' ? (Number(data.state.Owes) === 1 ? t('fees.card.owesYes') : t('fees.card.owesNo')) : <FeeStateBadge state={data.state.FeeState} />}
                    </p>
                    <p className="panel__hint">{t('fees.card.narrowHint')}</p>
                </Panel>
            ) : null}

            {data && data.View === 'card' && m ? (
                <>
                    <div className="statgrid">
                        <Stat label={t('fees.card.balance')} value={<span data-testid="fees-card-balance">{money(data.state.BalanceCents)}</span>} hint={Number(data.state.BalanceCents) < 0 ? t('fees.card.inCredit') : undefined} />
                        <Stat label={t('fees.card.overdue')} value={<span data-testid="fees-card-overdue">{money(data.state.OverdueCents)}</span>} />
                        <Stat label={t('fees.card.state')} value={<FeeStateBadge state={data.state.FeeState} testid="fees-card-state" />} hint={t('fees.card.stateHint', { days: data.OwesLongDays ?? 30 })} />
                        <Stat label={t('fees.card.member')} value={m.MemberNo} hint={[m.Groups, left ? t('fees.cards.left') : ''].filter(Boolean).join(' · ') || undefined} />
                    </div>

                    <Panel title={t('fees.card.ledger')} count={data.ledger?.length} hint={t('fees.card.ledgerHint')}>
                        {(data.ledger ?? []).length === 0 ? <EmptyState>{t('fees.card.noLedger')}</EmptyState> : (
                            <table className="table" data-testid="fees-card-ledger">
                                <thead><tr><th>{t('fees.col.date')}</th><th>{t('fees.col.what')}</th><th>{t('fees.col.debit')}</th><th>{t('fees.col.credit')}</th><th>{t('fees.col.balance')}</th></tr></thead>
                                <tbody>
                                    {(data.ledger ?? []).map((l) => (
                                        <tr key={`${l.EntryKind}-${String(l.RefID)}`} style={l.Status === 'cancelled' || l.Status === 'undone' ? { opacity: 0.6 } : undefined}>
                                            <td>{formatDay(l.EntryDate)}</td>
                                            <td>{l.Status === 'cancelled' || l.Status === 'undone' ? <s>{ledgerTitle(t, l)}</s> : ledgerTitle(t, l)}{l.Status === 'cancelled' || l.Status === 'written_off' ? <> <ChargeStatusBadge status={l.Status} /></> : null}</td>
                                            <td>{l.DebitCents ? money(l.DebitCents) : t('common.dash')}</td>
                                            <td>{l.CreditCents ? money(l.CreditCents) : t('common.dash')}</td>
                                            <td><strong>{money(l.BalanceCents)}</strong></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </Panel>

                    <Panel title={t('fees.card.charges')} count={data.charges?.length}>
                        {(data.charges ?? []).length === 0 ? <EmptyState>{t('fees.card.noCharges')}</EmptyState> : (
                            <div style={{ overflowX: 'auto' }}>
                                <table className="table" data-testid="fees-card-charges">
                                    <thead><tr><th>{t('fees.col.what')}</th><th>{t('fees.col.amount')}</th><th>{t('fees.col.paid')}</th><th>{t('fees.col.due')}</th><th>{t('fees.col.reference')}</th><th>{t('fees.col.status')}</th><th /></tr></thead>
                                    <tbody>
                                        {(data.charges ?? []).map((c) => (
                                            <tr key={c.ChargeID} data-testid={`fees-card-charge-${String(c.ChargeID)}`} style={c.Status === 'cancelled' ? { opacity: 0.6 } : undefined}>
                                                <td>{chargeTitle(t, c)}</td>
                                                <td>{c.Status === 'cancelled' ? <s>{money(c.AmountCents)}</s> : <strong>{money(c.AmountCents)}</strong>}{c.DiscountCents > 0 ? <> <span className="table__muted">{t('fees.charges.discounted', { off: money(c.DiscountCents) })}</span></> : null}</td>
                                                <td>{Number(c.PaidCents) > 0 ? money(c.PaidCents) : t('common.dash')}</td>
                                                <td>{formatDay(c.DueDate)}</td>
                                                <td className="mono">{referenceText(c) || t('common.dash')}</td>
                                                <td><ChargeStatusBadge status={c.Status} overdue={c.Overdue} />{c.Reason ? <div className="table__muted">{c.Reason}{c.StatusByName ? ` (${c.StatusByName})` : ''}</div> : null}</td>
                                                <td><FeeChargeActions charge={c} onChanged={() => { void load(); }} /></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        {!left ? (
                            <div className="formstack" style={{ marginTop: 12 }}>
                                <div className="field__label">{t('fees.card.newCharge')}</div>
                                <div className="formrow">
                                    <select className="input input--select" value={chargePlan} aria-label={t('fees.col.plan')} data-testid="fees-card-charge-plan" onChange={(e) => setChargePlan(Number(e.target.value))}>
                                        <option value={0}>{t('fees.card.pickPlan')}</option>
                                        {plans.map((p) => <option key={p.FeePlanID} value={p.FeePlanID}>{p.PlanNo}. {p.Name} ({money(p.AmountCents)})</option>)}
                                    </select>
                                    <input type="month" className="input" value={chargeMonth} aria-label={t('fees.runs.period')} data-testid="fees-card-charge-period" onChange={(e) => setChargeMonth(e.target.value)} />
                                    <input className="input input--num" inputMode="decimal" value={chargeAmount} placeholder={t('fees.card.amountAuto')} aria-label={t('fees.col.amount')} data-testid="fees-card-charge-amount" onChange={(e) => setChargeAmount(e.target.value)} />
                                    <button type="button" className="btn" disabled={frozen} data-testid="fees-card-charge-issue" onClick={() => { void issueOne(); }}>{t('fees.card.issue')}</button>
                                </div>
                                <p className="panel__hint">{t('fees.card.newChargeHint')}</p>
                            </div>
                        ) : <p className="panel__hint">{t('fees.card.leftHint')}</p>}
                    </Panel>

                    <MemberPaymentsPanel memberID={memberID} payments={data.payments ?? []} charges={data.charges ?? []} creditCents={Number(data.state.CreditCents ?? 0)}
                        onChanged={() => { void load(); }} />

                    <MemberFamilyFeesPanel memberID={memberID} data={data} onChanged={(text) => done(text)} />

                    <MemberDunningPanel memberID={memberID} data={data} onChanged={() => { void load(); }} />

                    <Panel title={t('fees.card.rules')} count={(data.rules ?? []).filter((r) => !r.EndedAt).length} hint={t('fees.card.rulesHint')}>
                        {(data.rules ?? []).length > 0 ? (
                            <table className="table" data-testid="fees-card-rules">
                                <tbody>
                                    {(data.rules ?? []).map((r) => (
                                        <tr key={r.RuleID} data-testid={`fees-card-rule-${String(r.RuleID)}`} style={r.EndedAt ? { opacity: 0.6 } : undefined}>
                                            <td>{ruleText(t, r)}{r.ReasonText ? <div className="table__muted">{r.ReasonText}</div> : null}</td>
                                            <td>{r.PlanName ?? t('fees.rule.everyPlan')}</td>
                                            <td>{fromTo(t, r.FromDate, r.ToDate)}</td>
                                            <td className="table__muted">{r.ByName}, {formatDay(r.CreatedAt)}</td>
                                            <td>
                                                {r.EndedAt ? <Badge tone="neutral">{t('fees.rule.ended', { on: formatDay(r.EndedAt) })}</Badge> : (
                                                    <ActionButton label={t('fees.rule.end')} tone="danger" look="ghost" testid={`fees-card-rule-end-${String(r.RuleID)}`}
                                                        confirm={{ title: t('fees.rule.endTitle'), body: t('fees.rule.endBody'), okLabel: t('fees.rule.end') }}
                                                        run={() => svc.ruleEnd(r.RuleID)} onDone={() => done(t('fees.card.ruleEnded'))} />
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : <EmptyState>{t('fees.card.noRules')}</EmptyState>}
                        <div className="formstack" style={{ marginTop: 12 }} data-testid="fees-card-rule-form">
                            <div className="field__label">{t('fees.card.newRule')}</div>
                            <div className="formrow">
                                <select className="input input--select" value={kind} aria-label={t('fees.card.ruleKind')} data-testid="fees-card-rule-kind" onChange={(e) => setKind(e.target.value as FeeRuleKind)}>
                                    {RULE_KINDS.map((k) => <option key={k} value={k}>{t(RULE_KIND_KEY[k])}</option>)}
                                </select>
                                <select className="input input--select" value={rulePlan} aria-label={t('fees.col.plan')} data-testid="fees-card-rule-plan" onChange={(e) => setRulePlan(Number(e.target.value))}>
                                    <option value={0}>{t('fees.rule.everyPlan')}</option>
                                    {plans.map((p) => <option key={p.FeePlanID} value={p.FeePlanID}>{p.PlanNo}. {p.Name}</option>)}
                                </select>
                                {kind === 'discount' ? (
                                    <>
                                        <input className="input input--num" inputMode="numeric" value={percent} placeholder={t('fees.card.percent')} aria-label={t('fees.card.percent')} data-testid="fees-card-rule-percent" onChange={(e) => setPercent(e.target.value)} />
                                        <input className="input input--num" inputMode="decimal" value={off} placeholder={t('fees.card.amountOff')} aria-label={t('fees.card.amountOff')} data-testid="fees-card-rule-amount" onChange={(e) => setOff(e.target.value)} />
                                    </>
                                ) : null}
                                {kind === 'other_plan' ? (
                                    <select className="input input--select" value={otherPlan} aria-label={t('fees.card.otherPlan')} data-testid="fees-card-rule-other" onChange={(e) => setOtherPlan(Number(e.target.value))}>
                                        <option value={0}>{t('fees.card.pickOtherPlan')}</option>
                                        {plans.filter((p) => p.FeePlanID !== rulePlan).map((p) => <option key={p.FeePlanID} value={p.FeePlanID}>{p.PlanNo}. {p.Name}</option>)}
                                    </select>
                                ) : null}
                            </div>
                            <div className="formrow">
                                <select className="input input--select" value={reason} aria-label={t('fees.card.reason')} data-testid="fees-card-rule-reason" onChange={(e) => setReason(e.target.value as FeeRuleReason)}>
                                    {RULE_REASONS.map((x) => <option key={x} value={x}>{t(RULE_REASON_KEY[x])}</option>)}
                                </select>
                                <input className="input" maxLength={200} value={reasonText} placeholder={t('fees.card.reasonText')} aria-label={t('fees.card.reasonText')} data-testid="fees-card-rule-text" onChange={(e) => setReasonText(e.target.value)} />
                                <Field label={t('fees.card.from')} htmlFor="rule-from"><input id="rule-from" type="date" className="input" value={from} data-testid="fees-card-rule-from" onChange={(e) => setFrom(e.target.value)} /></Field>
                                <Field label={t('fees.card.to')} htmlFor="rule-to"><input id="rule-to" type="date" className="input" value={to} data-testid="fees-card-rule-to" onChange={(e) => setTo(e.target.value)} /></Field>
                                <button type="button" className="btn" disabled={frozen} data-testid="fees-card-rule-add" onClick={() => { void addRule(); }}>{t('fees.card.addRule')}</button>
                            </div>
                        </div>
                    </Panel>

                    <Panel title={t('fees.card.opening')} hint={t('fees.card.openingHint')}>
                        {hasOpening ? <p data-testid="fees-card-has-opening">{t('fees.card.hasOpening')}</p> : left ? <p className="panel__hint">{t('fees.card.leftHint')}</p> : (
                            <div className="formrow" data-testid="fees-card-opening-form">
                                <select className="input input--select" value={openKind} aria-label={t('fees.card.opening')} data-testid="fees-card-opening-kind" onChange={(e) => setOpenKind(e.target.value as 'debt' | 'credit')}>
                                    <option value="debt">{t('fees.card.openingDebt')}</option>
                                    <option value="credit">{t('fees.card.openingCredit')}</option>
                                </select>
                                <input className="input input--num" inputMode="decimal" value={openAmount} placeholder="0,00" aria-label={t('fees.col.amount')} data-testid="fees-card-opening-amount" onChange={(e) => setOpenAmount(e.target.value)} />
                                <input type="date" className="input" value={openDate} max={today()} aria-label={t('fees.col.date')} data-testid="fees-card-opening-date" onChange={(e) => setOpenDate(e.target.value)} />
                                <button type="button" className="btn" disabled={frozen} data-testid="fees-card-opening-save" onClick={() => { void setOpening(); }}>{t('common.save')}</button>
                            </div>
                        )}
                    </Panel>
                </>
            ) : null}
        </div>
    );
};
