import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseEurToCents, type ClubMemberFees } from '@library/services/feesService';
import {
    CREDIT_AGREED_HOW, INSTALMENTS_MAX, INSTALMENTS_MIN, evenParts, familyAllocations, partsProblem, splittable, useFamilyFeesService,
    type CreditAgreedHow, type FamilyAnswer, type FamilyCashAnswer, type InstalmentPart, type RefundMethod, type RefundView,
} from '@library/services/familyFeesService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel } from '@/components/ui';
import { useStatementsFileService } from '@/services/statementsFileService';
import { isReadOnly } from '@/utils/readOnly';
import { MIN_REASON, chargeTitle, lang, money } from './feesUi';
import { formatDay, today } from './membersUi';
import { ibanSpaced } from './statementsUi';

/**
 * TASK 77 ON THE MEMBER CARD (PLAN §4.22), the treasurer's and the president's: what the card adds for families, instalments and
 * credits. Every rule is the API's (each proc checks again); this panel only prepares the call:
 *   * PLAĆANJE NA RATE: the payer's requests (approve = split with its number of parts; refuse with a note), and a split of an open
 *     plan charge or opening debt into 2-12 parts with their days -- even parts prefilled, the cents left over on the first, THE SUM
 *     THE CHARGE'S AMOUNT TO THE CENT (the library's `partsProblem`, the API's 118168 twin). Reminders and debts then follow the parts.
 *   * OTKAŽI U PRETPLATU: a paid (or partly paid) charge cancelled, its money becoming the member's credit (a split charge through its
 *     parts).
 *   * PRETPLATA: the member's credit; PAID BACK by bank (the data to copy into the club's banking and its barcode -- THE APP NEVER SENDS
 *     MONEY; paid when the statement's line comes) or in cash (the cash box's isplatnica at once); MOVED to a brother or sister only
 *     with a common payer's word (who, how, when: logged).
 *   * NAPLATA ZA OBITELJ: one cash entry for the member and the brothers and sisters by a common payer, one confirmation; the picked
 *     charges oldest due first (`familyAllocations`), the rest a credit of the member chosen.
 */
export const MemberFamilyFeesPanel: React.FC<{ memberID: number; data: ClubMemberFees; onChanged: (note: string) => void }> = ({ memberID, data, onChanged }) => {
    const svc = useFamilyFeesService();
    const [family, setFamily] = useState<FamilyAnswer | null>(null);
    useEffect(() => {
        let live = true;
        void svc.family(memberID).then((r) => { if (live) setFamily(r.success && r.data ? r.data : null); });
        return () => { live = false; };
        // svc is a fresh object every render; the call never changes. data: read again after every change of the card.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID, data]);
    const left = Boolean(data.member.LeftDate);
    return (
        <>
            {!left ? <InstalmentsBlock data={data} onChanged={onChanged} /> : null}
            <CancelToCreditBlock data={data} onChanged={onChanged} />
            <CreditBlock memberID={memberID} data={data} family={family} onChanged={onChanged} />
            {!left && family && family.members.some((m) => Number(m.IsAnchor) !== 1) ? (
                <FamilyCashBlock memberID={memberID} family={family} onChanged={onChanged} />
            ) : null}
        </>
    );
};

const InstalmentsBlock: React.FC<{ data: ClubMemberFees; onChanged: (note: string) => void }> = ({ data, onChanged }) => {
    const { t } = useTranslation('srv');
    const svc = useFamilyFeesService();
    const charges = (data.charges ?? []).filter((c) => splittable(c));
    const requests = data.instalmentRequests ?? [];
    const [chargeID, setChargeID] = useState(0);
    const [requestID, setRequestID] = useState(0);
    const [count, setCount] = useState(3);
    const [first, setFirst] = useState(today());
    const [parts, setParts] = useState<InstalmentPart[]>([]);
    const [refuseNote, setRefuseNote] = useState('');
    const charge = charges.find((c) => c.ChargeID === chargeID) ?? null;
    const prefill = (id: number, n: number, day: string) => {
        const c = charges.find((x) => x.ChargeID === id);
        setParts(c ? evenParts(Number(c.AmountCents), n, day < today() ? today() : day) : []);
    };
    const pick = (id: number, n = count, reqID = 0) => {
        const c = charges.find((x) => x.ChargeID === id);
        const day = c && c.DueDate > today() ? c.DueDate.slice(0, 10) : today();
        setChargeID(id); setCount(n); setFirst(day); setRequestID(reqID);
        prefill(id, n, day);
    };
    const sum = parts.reduce((s, p) => s + p.AmountCents, 0);
    const problem = charge ? partsProblem(parts, Number(charge.AmountCents), today()) : 'count';
    const setPart = (i: number, patch: Partial<InstalmentPart>) => setParts((x) => x.map((p, k) => (k === i ? { ...p, ...patch } : p)));
    return (
        <Panel title={t('fees.family.instalments.title')} count={requests.filter((r) => r.Status === 'open').length} hint={t('fees.family.instalments.hint')}>
            {requests.length > 0 ? (
                <table className="table" data-testid="fees-card-instalment-requests">
                    <tbody>
                        {requests.map((r) => {
                            const c = (data.charges ?? []).find((x) => x.ChargeID === r.ChargeID);
                            const id = String(r.RequestID);
                            return (
                                <tr key={r.RequestID} data-testid={`fees-card-instalment-request-${id}`}>
                                    <td>{c ? chargeTitle(t, c) : t('common.dash')}<div className="table__muted">{t('fees.family.instalments.asked', { parts: r.Parts, name: r.AskedByName, on: formatDay(r.CreatedAt) })}</div>
                                        {r.Note ? <div className="table__muted">{r.Note}</div> : null}</td>
                                    <td><Badge tone={r.Status === 'open' ? 'warning' : r.Status === 'approved' ? 'success' : 'neutral'}>{t(`fees.family.instalments.state.${r.Status}`)}</Badge>
                                        {r.DecisionNote ? <div className="table__muted">{r.DecisionNote}</div> : null}</td>
                                    <td style={{ whiteSpace: 'nowrap' }}>
                                        {r.Status === 'open' && c && splittable(c) ? (
                                            <button type="button" className="btn btn--ghost" data-testid={`fees-card-instalment-approve-${id}`} disabled={isReadOnly()}
                                                onClick={() => pick(r.ChargeID, Math.max(INSTALMENTS_MIN, Math.min(INSTALMENTS_MAX, r.Parts)), r.RequestID)}>{t('fees.family.instalments.approve')}</button>
                                        ) : null}
                                        {r.Status === 'open' ? (
                                            <> <ActionButton label={t('fees.family.instalments.refuse')} look="ghost" tone="danger" testid={`fees-card-instalment-refuse-${id}`}
                                                confirm={{
                                                    title: t('fees.family.instalments.refuseTitle'), okLabel: t('fees.family.instalments.refuse'),
                                                    body: (
                                                        <Field label={t('fees.family.instalments.refuseNote')} htmlFor={`ir-${id}`}>
                                                            <input id={`ir-${id}`} className="input" maxLength={300} value={refuseNote} data-testid={`fees-card-instalment-refuse-note-${id}`}
                                                                onChange={(e) => setRefuseNote(e.target.value)} />
                                                        </Field>
                                                    ),
                                                }}
                                                run={() => svc.requestRefuse(r.RequestID, refuseNote.trim())} onDone={() => { setRefuseNote(''); onChanged(t('fees.family.instalments.refused')); }} /></>
                                        ) : null}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            ) : null}
            {charges.length === 0 ? <EmptyState>{t('fees.family.instalments.none')}</EmptyState> : (
                <div className="formstack" style={{ marginTop: 12 }} data-testid="fees-card-instalments-form">
                    <div className="formrow">
                        <select className="input input--select" value={chargeID} aria-label={t('fees.family.instalments.charge')} data-testid="fees-card-instalments-charge"
                            onChange={(e) => pick(Number(e.target.value))}>
                            <option value={0}>{t('fees.family.instalments.pick')}</option>
                            {charges.map((c) => <option key={c.ChargeID} value={c.ChargeID}>{chargeTitle(t, c)} · {money(c.AmountCents)}</option>)}
                        </select>
                        <Field label={t('fees.family.instalments.count')} htmlFor="inst-n">
                            <input id="inst-n" type="number" min={INSTALMENTS_MIN} max={INSTALMENTS_MAX} className="input input--num" value={count} data-testid="fees-card-instalments-count"
                                onChange={(e) => { const n = Math.max(INSTALMENTS_MIN, Math.min(INSTALMENTS_MAX, Number(e.target.value) || INSTALMENTS_MIN)); setCount(n); prefill(chargeID, n, first); }} />
                        </Field>
                        <Field label={t('fees.family.instalments.first')} htmlFor="inst-first">
                            <input id="inst-first" type="date" className="input" min={today()} value={first} data-testid="fees-card-instalments-first"
                                onChange={(e) => { setFirst(e.target.value); prefill(chargeID, count, e.target.value); }} />
                        </Field>
                    </div>
                    {charge ? (
                        <>
                            {requestID ? <Notice kind="info">{t('fees.family.instalments.answering')}</Notice> : null}
                            <table className="table" data-testid="fees-card-instalments-parts">
                                <thead><tr><th>#</th><th>{t('fees.col.due')}</th><th>{t('fees.col.amount')}</th></tr></thead>
                                <tbody>
                                    {parts.map((p, i) => (
                                        <tr key={`part-${String(i)}`}>
                                            <td>{i + 1}/{parts.length}</td>
                                            <td><input type="date" className="input" value={p.DueDate} aria-label={t('fees.col.due')} data-testid={`fees-card-instalments-day-${String(i)}`}
                                                onChange={(e) => setPart(i, { DueDate: e.target.value })} /></td>
                                            <td><input className="input input--num" inputMode="decimal" defaultValue={(p.AmountCents / 100).toFixed(2).replace('.', ',')} key={`${String(i)}-${String(p.AmountCents)}-${p.DueDate}-${String(parts.length)}`}
                                                aria-label={t('fees.col.amount')} data-testid={`fees-card-instalments-amount-${String(i)}`}
                                                onBlur={(e) => { const cents = parseEurToCents(e.target.value); if (cents !== null) setPart(i, { AmountCents: cents }); }} /></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <p className="panel__hint" data-testid="fees-card-instalments-sum">
                                {t('fees.family.instalments.sum', { sum: money(sum), amount: money(charge.AmountCents) })}
                                {Number(charge.PaidCents) > 0 ? ` ${t('fees.family.instalments.paidNote', { paid: money(charge.PaidCents) })}` : ''}
                            </p>
                            <ActionButton label={t('fees.family.instalments.split')} look="btn" testid="fees-card-instalments-split"
                                disabled={problem !== null} disabledReason={problem ? t(`fees.family.instalments.problem.${problem}`) : undefined}
                                confirm={{ title: t('fees.family.instalments.splitTitle', { n: parts.length }), body: t('fees.family.instalments.splitBody'), okLabel: t('fees.family.instalments.split') }}
                                run={() => svc.instalments(charge.ChargeID, parts, requestID || undefined)}
                                onDone={() => { setChargeID(0); setRequestID(0); setParts([]); onChanged(t('fees.family.instalments.done')); }} />
                        </>
                    ) : null}
                </div>
            )}
        </Panel>
    );
};

const CancelToCreditBlock: React.FC<{ data: ClubMemberFees; onChanged: (note: string) => void }> = ({ data, onChanged }) => {
    const { t } = useTranslation('srv');
    const svc = useFamilyFeesService();
    const [reason, setReason] = useState('');
    // a live charge with money on it, or a split one (its parts are cancelled with it)
    const paid = (data.charges ?? []).filter((c) => (c.Kind === 'fee' || c.Kind === 'opening') && c.Status !== 'cancelled' && c.Status !== 'written_off'
        && (Number(c.PaidCents) > 0 || Number(c.InstalmentNo ?? 0) > 0));
    if (paid.length === 0) return null;
    return (
        <Panel title={t('fees.family.cancel.title')} hint={t('fees.family.cancel.hint')}>
            <table className="table" data-testid="fees-card-cancel-credit">
                <tbody>
                    {paid.map((c) => {
                        const id = String(c.ChargeID);
                        return (
                            <tr key={c.ChargeID}>
                                <td>{chargeTitle(t, c)}<div className="table__muted">{t('fees.family.cancel.paid', { paid: money(c.PaidCents), amount: money(c.AmountCents) })}</div></td>
                                <td>
                                    <ActionButton label={t('fees.family.cancel.action')} look="ghost" tone="danger" testid={`fees-card-cancel-credit-${id}`}
                                        confirm={{
                                            title: t('fees.family.cancel.confirmTitle'), okLabel: t('fees.family.cancel.action'),
                                            body: (
                                                <div style={{ display: 'grid', gap: 8 }}>
                                                    <span>{t('fees.family.cancel.confirmBody', { paid: money(c.PaidCents) })}</span>
                                                    <Field label={t('fees.charge.reason')} htmlFor={`cc-${id}`}>
                                                        <input id={`cc-${id}`} className="input" maxLength={300} value={reason} data-testid={`fees-card-cancel-credit-reason-${id}`} onChange={(e) => setReason(e.target.value)} />
                                                    </Field>
                                                </div>
                                            ),
                                        }}
                                        confirmBlocked={reason.trim().length < MIN_REASON ? t('fees.charge.reasonNeeded') : null}
                                        run={() => svc.cancelToCredit(c.ChargeID, reason.trim())} onDone={() => { setReason(''); onChanged(t('fees.family.cancel.done')); }} />
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </Panel>
    );
};

const CreditBlock: React.FC<{ memberID: number; data: ClubMemberFees; family: FamilyAnswer | null; onChanged: (note: string) => void }> = ({ memberID, data, family, onChanged }) => {
    const { t } = useTranslation('srv');
    const svc = useFamilyFeesService();
    const files = useStatementsFileService();
    const credit = Number(data.state.CreditCents ?? 0);
    const refunds = data.refunds ?? [];
    const transfers = data.transfers ?? [];
    // a refund
    const [method, setMethod] = useState<RefundMethod>('bank');
    const [amount, setAmount] = useState('');
    const [payee, setPayee] = useState('');
    const [iban, setIban] = useState('');
    const [paidOn, setPaidOn] = useState(today());
    const [made, setMade] = useState<RefundView | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    // a transfer
    const siblings = (family?.members ?? []).filter((m) => Number(m.IsAnchor) !== 1 && !m.LeftDate);
    const payers = family?.payers ?? [];
    const [toMember, setToMember] = useState(0);
    const [tAmount, setTAmount] = useState('');
    const [agreedBy, setAgreedBy] = useState(0);
    const [how, setHow] = useState<CreditAgreedHow>('in_person');
    const [agreedOn, setAgreedOn] = useState(today());
    const [tNote, setTNote] = useState('');

    const refund = async () => {
        const cents = amount.trim() === '' ? credit : parseEurToCents(amount);
        if (cents === null || cents <= 0 || cents > credit) { setError(t('fees.family.credit.amountWrong', { credit: money(credit) })); return; }
        if (payee.trim().length < 2 || (method === 'bank' && iban.replace(/\s+/g, '').length < 15)) { setError(t('fees.family.credit.payeeWrong')); return; }
        setBusy(true); setError(null);
        const r = await svc.refund(memberID, {
            Method: method, AmountCents: cents, PayeeName: payee.trim(), PayeeIban: method === 'bank' ? iban.replace(/\s+/g, '').toUpperCase() : undefined,
            PaidOn: method === 'cash' ? paidOn || undefined : undefined,
        });
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('common.error')); return; }
        setMade(r.data); setAmount('');
        onChanged(method === 'bank' ? t('fees.family.credit.bankPrepared') : t('fees.family.credit.cashPaid'));
    };
    const transfer = () => {
        const cents = parseEurToCents(tAmount);
        return svc.transfer(memberID, { ToMemberID: toMember, AmountCents: cents ?? 0, AgreedByUserID: agreedBy, AgreedHow: how, AgreedOn: agreedOn, Note: tNote.trim() || undefined });
    };
    const transferBlocked = !toMember ? t('fees.family.transfer.pickMember') : !agreedBy ? t('fees.family.transfer.pickPayer')
        : (() => { const c = parseEurToCents(tAmount); return c === null || c <= 0 || c > credit ? t('fees.family.credit.amountWrong', { credit: money(credit) }) : null; })();

    if (credit <= 0 && refunds.length === 0 && transfers.length === 0) return null;
    return (
        <Panel title={t('fees.family.credit.title')} hint={t('fees.family.credit.hint')}>
            <p data-testid="fees-card-credit-amount"><strong>{t('fees.family.credit.now', { amount: money(credit) })}</strong></p>
            {error ? <Notice kind="error"><span data-testid="fees-card-refund-error">{error}</span></Notice> : null}
            {made ? (
                <Notice kind="success">
                    <div data-testid="fees-card-refund-made">
                        {made.refund.Method === 'bank' ? t('fees.family.credit.bankPrepared') : t('fees.family.credit.cashDoc', { no: `${String(made.refund.CashDocNo ?? '')}/${String(made.refund.CashDocYear ?? '')}` })}
                    </div>
                    {made.order ? (
                        <table className="table" data-testid="fees-card-refund-order">
                            <tbody>
                                <tr><td>{t('fees.family.credit.order.from')}</td><td className="mono">{ibanSpaced(made.order.FromIban)}</td></tr>
                                <tr><td>{t('fees.family.credit.order.to')}</td><td className="mono">{ibanSpaced(made.order.ToIban)}</td></tr>
                                <tr><td>{t('fees.family.credit.order.recipient')}</td><td>{made.order.Recipient}</td></tr>
                                <tr><td>{t('fees.family.credit.order.amount')}</td><td>{made.order.Amount}</td></tr>
                                <tr><td>{t('fees.family.credit.order.model')}</td><td className="mono">{made.order.Model} {made.order.Reference}</td></tr>
                                <tr><td>{t('fees.family.credit.order.description')}</td><td>{made.order.Description}</td></tr>
                            </tbody>
                        </table>
                    ) : null}
                    {made.barcode ? (
                        <button type="button" className="btn btn--ghost" data-testid="fees-card-refund-png" onClick={() => { void files.refundPng(made.refund.RefundID); }}>{t('fees.family.credit.png')}</button>
                    ) : null}
                    <p className="panel__hint">{t('fees.family.credit.neverSends')}</p>
                </Notice>
            ) : null}

            {refunds.length > 0 ? (
                <table className="table" data-testid="fees-card-refunds">
                    <thead><tr><th>{t('fees.col.date')}</th><th>{t('fees.col.amount')}</th><th>{t('fees.family.credit.payee')}</th><th>{t('fees.col.status')}</th><th /></tr></thead>
                    <tbody>
                        {refunds.map((r) => {
                            const id = String(r.RefundID);
                            return (
                                <tr key={r.RefundID} data-testid={`fees-card-refund-${id}`} style={r.Status === 'cancelled' ? { opacity: 0.6 } : undefined}>
                                    <td>{formatDay(r.PaidOn ?? r.CreatedAt)}</td>
                                    <td>{money(r.AmountCents)}</td>
                                    <td>{t(`fees.family.credit.method.${r.Method}`)} · {r.PayeeName}{r.PayeeIban ? <div className="table__muted mono">{ibanSpaced(r.PayeeIban)}</div> : null}</td>
                                    <td><Badge tone={r.Status === 'paid' ? 'success' : r.Status === 'prepared' ? 'warning' : 'neutral'}>{t(`fees.family.credit.state.${r.Status}`)}</Badge>
                                        {r.CancelReason ? <div className="table__muted">{r.CancelReason}</div> : null}</td>
                                    <td style={{ whiteSpace: 'nowrap' }}>
                                        {r.Method === 'bank' && r.Status === 'prepared' ? (
                                            <button type="button" className="btn btn--ghost" data-testid={`fees-card-refund-open-${id}`}
                                                onClick={() => { void svc.refundGet(r.RefundID).then((x) => { if (x.success && x.data) setMade(x.data); else setError(x.error ?? t('common.error')); }); }}>
                                                {t('fees.family.credit.showOrder')}
                                            </button>
                                        ) : null}
                                        {r.Status !== 'cancelled' && !(r.Method === 'bank' && r.Status === 'paid') ? (
                                            <> <ActionButton label={t('fees.family.credit.cancel')} look="ghost" tone="danger" testid={`fees-card-refund-cancel-${id}`}
                                                confirm={{
                                                    title: t('fees.family.credit.cancelTitle'), okLabel: t('fees.family.credit.cancel'),
                                                    body: (
                                                        <div style={{ display: 'grid', gap: 8 }}>
                                                            <span>{r.Method === 'cash' ? t('fees.family.credit.cancelCashBody') : t('fees.family.credit.cancelBody')}</span>
                                                            <Field label={t('fees.charge.reason')} htmlFor={`rc-${id}`}>
                                                                <input id={`rc-${id}`} className="input" maxLength={300} value={cancelReason} data-testid={`fees-card-refund-cancel-reason-${id}`} onChange={(e) => setCancelReason(e.target.value)} />
                                                            </Field>
                                                        </div>
                                                    ),
                                                }}
                                                confirmBlocked={cancelReason.trim().length < MIN_REASON ? t('fees.charge.reasonNeeded') : null}
                                                run={() => svc.refundCancel(r.RefundID, cancelReason.trim())} onDone={() => { setCancelReason(''); setMade(null); onChanged(t('fees.family.credit.cancelled')); }} /></>
                                        ) : null}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            ) : null}

            {credit > 0 ? (
                <div className="formstack" style={{ marginTop: 12 }} data-testid="fees-card-refund-form">
                    <div className="field__label">{t('fees.family.credit.refundTitle')}</div>
                    <div className="formrow">
                        <select className="input input--select" value={method} aria-label={t('fees.family.credit.methodLabel')} data-testid="fees-card-refund-method" onChange={(e) => setMethod(e.target.value as RefundMethod)}>
                            <option value="bank">{t('fees.family.credit.method.bank')}</option>
                            <option value="cash">{t('fees.family.credit.method.cash')}</option>
                        </select>
                        <input className="input input--num" inputMode="decimal" value={amount} placeholder={money(credit)} aria-label={t('fees.col.amount')} data-testid="fees-card-refund-amount" onChange={(e) => setAmount(e.target.value)} />
                        <input className="input" maxLength={70} value={payee} placeholder={t('fees.family.credit.payee')} aria-label={t('fees.family.credit.payee')} data-testid="fees-card-refund-payee" onChange={(e) => setPayee(e.target.value)} />
                        {method === 'bank' ? (
                            <input className="input mono" maxLength={40} value={iban} placeholder="HR12 3456 …" aria-label={t('fees.family.credit.iban')} data-testid="fees-card-refund-iban" onChange={(e) => setIban(e.target.value)} />
                        ) : (
                            <input type="date" className="input" value={paidOn} max={today()} aria-label={t('fees.col.date')} data-testid="fees-card-refund-day" onChange={(e) => setPaidOn(e.target.value)} />
                        )}
                        <button type="button" className="btn" disabled={busy || isReadOnly()} data-testid="fees-card-refund-send" onClick={() => { void refund(); }}>
                            {method === 'bank' ? t('fees.family.credit.prepare') : t('fees.family.credit.payCash')}
                        </button>
                    </div>
                    <p className="panel__hint">{t('fees.family.credit.refundHint')}</p>
                </div>
            ) : null}

            {transfers.length > 0 ? (
                <table className="table" data-testid="fees-card-transfers">
                    <tbody>
                        {transfers.map((x) => (
                            <tr key={x.TransferID} data-testid={`fees-card-transfer-${String(x.TransferID)}`}>
                                <td>{formatDay(x.CreatedAt)}</td>
                                <td>{money(x.AmountCents)}</td>
                                <td>{x.FromMemberID === memberID ? t('fees.family.transfer.to', { name: `${x.ToName} ${x.ToSurname}` }) : t('fees.family.transfer.from', { name: `${x.FromName} ${x.FromSurname}` })}
                                    <div className="table__muted">{t('fees.family.transfer.agreed', { name: x.AgreedByName, how: t(`fees.family.transfer.how.${x.AgreedHow}`), on: formatDay(x.AgreedOn) })}</div></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            ) : null}

            {credit > 0 && siblings.length > 0 && !data.member.LeftDate ? (
                <div className="formstack" style={{ marginTop: 12 }} data-testid="fees-card-transfer-form">
                    <div className="field__label">{t('fees.family.transfer.title')}</div>
                    <div className="formrow">
                        <select className="input input--select" value={toMember} aria-label={t('fees.family.transfer.toLabel')} data-testid="fees-card-transfer-to" onChange={(e) => setToMember(Number(e.target.value))}>
                            <option value={0}>{t('fees.family.transfer.pickMember')}</option>
                            {siblings.map((m) => <option key={m.MemberID} value={m.MemberID}>{m.Name} {m.Surname} ({m.MemberNo})</option>)}
                        </select>
                        <input className="input input--num" inputMode="decimal" value={tAmount} placeholder={money(credit)} aria-label={t('fees.col.amount')} data-testid="fees-card-transfer-amount" onChange={(e) => setTAmount(e.target.value)} />
                    </div>
                    <div className="formrow">
                        <select className="input input--select" value={agreedBy} aria-label={t('fees.family.transfer.payerLabel')} data-testid="fees-card-transfer-payer" onChange={(e) => setAgreedBy(Number(e.target.value))}>
                            <option value={0}>{t('fees.family.transfer.pickPayer')}</option>
                            {[...new Map(payers.map((p) => [p.UserID, p])).values()].map((p) => <option key={p.UserID} value={p.UserID}>{p.Name}</option>)}
                        </select>
                        <select className="input input--select" value={how} aria-label={t('fees.family.transfer.howLabel')} data-testid="fees-card-transfer-how" onChange={(e) => setHow(e.target.value as CreditAgreedHow)}>
                            {CREDIT_AGREED_HOW.map((h) => <option key={h} value={h}>{t(`fees.family.transfer.how.${h}`)}</option>)}
                        </select>
                        <input type="date" className="input" value={agreedOn} max={today()} aria-label={t('fees.family.transfer.onLabel')} data-testid="fees-card-transfer-on" onChange={(e) => setAgreedOn(e.target.value)} />
                        <input className="input" maxLength={300} value={tNote} placeholder={t('fees.family.transfer.note')} aria-label={t('fees.family.transfer.note')} data-testid="fees-card-transfer-note" onChange={(e) => setTNote(e.target.value)} />
                        <ActionButton label={t('fees.family.transfer.action')} look="btn" testid="fees-card-transfer-send" disabled={transferBlocked !== null} disabledReason={transferBlocked ?? undefined}
                            confirm={{ title: t('fees.family.transfer.confirmTitle'), body: t('fees.family.transfer.confirmBody'), okLabel: t('fees.family.transfer.action') }}
                            run={transfer} onDone={() => { setTAmount(''); setTNote(''); setToMember(0); onChanged(t('fees.family.transfer.done')); }} />
                    </div>
                    <p className="panel__hint">{t('fees.family.transfer.hint')}</p>
                </div>
            ) : null}
        </Panel>
    );
};

const FamilyCashBlock: React.FC<{ memberID: number; family: FamilyAnswer; onChanged: (note: string) => void }> = ({ memberID, family, onChanged }) => {
    const { t } = useTranslation('srv');
    const svc = useFamilyFeesService();
    const files = useStatementsFileService();
    const [picked, setPicked] = useState<Record<number, boolean>>({});
    const [amount, setAmount] = useState('');
    const [payer, setPayer] = useState('');
    const [day, setDay] = useState(today());
    const [creditMember, setCreditMember] = useState(memberID);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<FamilyCashAnswer | null>(null);
    const charges = family.charges.filter((c) => Number(c.OpenCents) > 0);
    const pickedSum = charges.filter((c) => picked[c.ChargeID]).reduce((s, c) => s + Number(c.OpenCents), 0);
    const cents = amount.trim() === '' ? (pickedSum > 0 ? pickedSum : null) : parseEurToCents(amount);
    const split = cents !== null && cents > 0 ? familyAllocations(charges, picked, cents) : null;
    const record = async () => {
        if (pickedSum === 0) { setError(t('fees.family.cash.pickOne')); return; }
        if (!split || cents === null) { setError(t('fees.run.err.amount')); return; }
        setBusy(true); setError(null);
        const r = await svc.cashFamily(memberID, {
            AmountCents: cents, Allocations: split.allocations, CreditMemberID: split.creditCents > 0 ? creditMember : undefined, PayerName: payer.trim(), PaidOn: day || undefined,
        });
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('common.error')); return; }
        setDone(r.data); setPicked({}); setAmount(''); setPayer('');
        onChanged(t('fees.family.cash.done', { no: `${String(r.data.ConfirmationNo)}/${String(r.data.ConfirmationYear)}`, amount: money(r.data.AmountCents) }));
    };
    return (
        <Panel title={t('fees.family.cash.title')} hint={t('fees.family.cash.hint')}>
            {error ? <Notice kind="error"><span data-testid="fees-card-family-cash-error">{error}</span></Notice> : null}
            {done ? (
                <Notice kind="success">
                    <span data-testid="fees-card-family-cash-done">{t('fees.family.cash.done', { no: `${String(done.ConfirmationNo)}/${String(done.ConfirmationYear)}`, amount: money(done.AmountCents) })}
                        {' '}{done.Mailed > 0 ? t('statements.cash.mailed', { n: done.Mailed }) : t('statements.cash.notMailed')}</span>{' '}
                    <button type="button" className="btn btn--ghost" data-testid="fees-card-family-cash-pdf" onClick={() => { void files.groupConfirmation(done.GroupID, lang()); }}>
                        {t('statements.payments.pdf', { no: `${String(done.ConfirmationNo)}/${String(done.ConfirmationYear)}` })}
                    </button>
                </Notice>
            ) : null}
            {family.members.map((m) => {
                const own = charges.filter((c) => c.MemberID === m.MemberID);
                if (own.length === 0 && Number(m.IsAnchor) !== 1) return null;
                return (
                    <div key={m.MemberID} style={{ marginBottom: 8 }} data-testid={`fees-card-family-member-${String(m.MemberID)}`}>
                        <div className="field__label">{m.Name} {m.Surname} <span className="table__muted">({m.MemberNo})</span></div>
                        {own.length === 0 ? <p className="panel__hint">{t('statements.cash.nothingOpen')}</p> : own.map((c) => (
                            <label key={c.ChargeID} style={{ display: 'block' }}>
                                <input type="checkbox" checked={Boolean(picked[c.ChargeID])} data-testid={`fees-card-family-charge-${String(c.ChargeID)}`}
                                    onChange={(e) => setPicked({ ...picked, [c.ChargeID]: e.target.checked })} />{' '}
                                {chargeTitle(t, c)} · {money(c.OpenCents)} <span className="table__muted">{formatDay(c.DueDate)}</span>
                            </label>
                        ))}
                    </div>
                );
            })}
            {split ? (
                <p className="panel__hint" data-testid="fees-card-family-split">
                    {t('fees.family.cash.split', { n: split.allocations.length })}{split.creditCents > 0 ? ` ${t('fees.family.cash.credit', { amount: money(split.creditCents) })}` : ''}
                </p>
            ) : null}
            <div className="formrow">
                <input className="input input--num" inputMode="decimal" value={amount} placeholder={pickedSum > 0 ? money(pickedSum) : '0,00'} aria-label={t('statements.col.amount')}
                    data-testid="fees-card-family-amount" onChange={(e) => setAmount(e.target.value)} />
                <input className="input" maxLength={140} value={payer} placeholder={t('statements.cash.payer')} aria-label={t('statements.cash.payer')}
                    data-testid="fees-card-family-payer" onChange={(e) => setPayer(e.target.value)} />
                <input type="date" className="input" value={day} max={today()} aria-label={t('statements.col.day')} data-testid="fees-card-family-day" onChange={(e) => setDay(e.target.value)} />
                {split && split.creditCents > 0 ? (
                    <select className="input input--select" value={creditMember} aria-label={t('fees.family.cash.creditTo')} data-testid="fees-card-family-credit-to" onChange={(e) => setCreditMember(Number(e.target.value))}>
                        {family.members.map((m) => <option key={m.MemberID} value={m.MemberID}>{t('fees.family.cash.creditTo')}: {m.Name} {m.Surname}</option>)}
                    </select>
                ) : null}
                <button type="button" className="btn" disabled={busy || isReadOnly()} data-testid="fees-card-family-send" onClick={() => { void record(); }}>{t('statements.cash.send')}</button>
            </div>
        </Panel>
    );
};
