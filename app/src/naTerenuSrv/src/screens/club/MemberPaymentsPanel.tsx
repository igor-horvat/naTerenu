import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { parseEurToCents, type Charge, type MemberPayment } from '@library/services/feesService';
import { confirmationNumber, useStatementsService, type CashAnswer } from '@library/services/statementsService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel } from '@/components/ui';
import { useStatementsFileService } from '@/services/statementsFileService';
import { isReadOnly } from '@/utils/readOnly';
import { MIN_REASON, chargeTitle, lang, money } from './feesUi';
import { formatDay, today } from './membersUi';
import { METHOD_KEY } from './statementsUi';

/**
 * A payment's buttons (task 14): a cash payment's CONFIRMATION (PDF), and UNDO with a reason -- the payment and what it
 * paid are reversed (a bank line goes back to the statement, unmatched); the API audits it. Used on Uplate and the card.
 */
export const PaymentActions: React.FC<{
    payment: Pick<MemberPayment, 'PaymentID' | 'Method' | 'Status' | 'AmountCents' | 'ConfirmationNo' | 'ConfirmationYear'>; lang: 'hr' | 'en'; onChanged: () => void;
}> = ({ payment: p, lang: l, onChanged }) => {
    const { t } = useTranslation('srv');
    const svc = useStatementsService();
    const files = useStatementsFileService();
    const [reason, setReason] = useState('');
    const [error, setError] = useState<string | null>(null);
    const id = String(p.PaymentID);
    return (
        <span style={{ whiteSpace: 'nowrap' }}>
            {p.Method === 'cash' ? (
                <button type="button" className="btn btn--ghost" data-testid={`payment-pdf-${id}`}
                    onClick={() => { setError(null); void files.confirmation(p.PaymentID, l).then((r) => { if (!r.success) setError(r.error ?? t('common.error')); }); }}>
                    {t('statements.payments.pdf', { no: confirmationNumber(p) })}
                </button>
            ) : null}
            {p.Status === 'active' ? (
                <> <ActionButton label={t('statements.action.undo')} tone="danger" look="ghost" testid={`payment-undo-${id}`}
                    confirm={{
                        title: t('statements.action.undoPaymentTitle', { amount: money(p.AmountCents) }), okLabel: t('statements.action.undo'),
                        body: (
                            <div style={{ display: 'grid', gap: 8 }}>
                                <span>{p.Method === 'cash' ? t('statements.action.undoCashBody') : t('statements.action.undoBody')}</span>
                                <Field label={t('fees.charge.reason')} htmlFor={`pu-${id}`}>
                                    <input id={`pu-${id}`} className="input" maxLength={300} value={reason} data-testid={`payment-undo-reason-${id}`} onChange={(e) => setReason(e.target.value)} />
                                </Field>
                            </div>
                        ),
                    }}
                    confirmBlocked={reason.trim().length < MIN_REASON ? t('fees.charge.reasonNeeded') : null}
                    run={() => svc.undo(p.PaymentID, reason.trim())} onDone={() => { setReason(''); onChanged(); }} /></>
            ) : null}
            {error ? <span className="table__muted"> {error}</span> : null}
        </span>
    );
};

/**
 * THE PAYMENTS ON THE MEMBER CARD AND CASH FOR A FEE (PLAN §4.5 step 5, §9 question 13: only the treasurer and the
 * president record cash; task 14): the member's payments (bank and cash) with their buttons, the CREDIT (what was paid and
 * is not on a charge yet: it pays the next charge by itself), and the cash form -- the amount, who handed it over, the
 * day, and optionally which open charges it pays (none = the oldest first, the rest a credit). The answer carries the
 * confirmation's number (no gaps, the API's counter) and how many payers got it by mail (none while the club is in setup).
 */
export const MemberPaymentsPanel: React.FC<{
    memberID: number; payments: MemberPayment[]; charges: Charge[]; creditCents: number; onChanged: () => void;
}> = ({ memberID, payments, charges, creditCents, onChanged }) => {
    const { t } = useTranslation('srv');
    const svc = useStatementsService();
    const files = useStatementsFileService();
    const open = charges.filter((c) => (c.Status === 'open' || c.Status === 'partly') && c.Kind !== 'opening_credit');
    const [amount, setAmount] = useState('');
    const [payer, setPayer] = useState('');
    const [day, setDay] = useState(today());
    const [picked, setPicked] = useState<Record<number, boolean>>({});
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<CashAnswer | null>(null);
    const [busy, setBusy] = useState(false);
    const pickedSum = open.filter((c) => picked[c.ChargeID]).reduce((s, c) => s + Number(c.AmountCents) - Number(c.PaidCents), 0);

    const record = async () => {
        const cents = amount.trim() === '' ? (pickedSum > 0 ? pickedSum : null) : parseEurToCents(amount);
        if (cents === null || cents <= 0) { setError(t('fees.run.err.amount')); return; }
        // the charges picked, in their order, as far as the money goes
        let left2 = cents;
        const allocations: Array<{ ChargeID: number; AmountCents: number }> = [];
        for (const c of open.filter((x) => picked[x.ChargeID])) {
            const part = Math.min(left2, Number(c.AmountCents) - Number(c.PaidCents));
            if (part > 0) { allocations.push({ ChargeID: c.ChargeID, AmountCents: part }); left2 -= part; }
        }
        setBusy(true); setError(null);
        const r = await svc.cash(memberID, { AmountCents: cents, Allocations: allocations, PayerName: payer.trim(), PaidOn: day || undefined });
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('common.error')); return; }
        setDone(r.data); setAmount(''); setPayer(''); setPicked({});
        onChanged();
    };

    return (
        <Panel title={t('statements.card.title')} count={payments.length} hint={t('statements.card.hint')}>
            {creditCents > 0 ? <Notice kind="info"><span data-testid="fees-card-credit">{t('statements.card.credit', { amount: money(creditCents) })}</span></Notice> : null}
            {payments.length === 0 ? <EmptyState>{t('statements.card.none')}</EmptyState> : (
                <table className="table" data-testid="fees-card-payments">
                    <thead><tr><th>{t('statements.col.day')}</th><th>{t('statements.col.amount')}</th><th>{t('statements.payments.method')}</th><th /></tr></thead>
                    <tbody>
                        {payments.map((p) => (
                            <tr key={p.PaymentID} data-testid={`fees-card-payment-${String(p.PaymentID)}`} style={p.Status === 'undone' ? { opacity: 0.6 } : undefined}>
                                <td>{formatDay(p.PaidOn)}</td>
                                <td>{p.Status === 'undone' ? <s>{money(p.AmountCents)}</s> : <strong>{money(p.AmountCents)}</strong>}
                                    {p.Status === 'active' && p.AmountCents > p.AllocatedCents ? <div className="table__muted">{t('statements.payments.creditLeft', { amount: money(p.AmountCents - p.AllocatedCents) })}</div> : null}</td>
                                <td>{t(METHOD_KEY[p.Method])}{p.PayerName ? ` · ${p.PayerName}` : ''}
                                    {p.Method === 'cash' ? <div className="table__muted">{t('statements.payments.confirmation', { no: confirmationNumber(p) })}{p.TakenByName ? ` · ${p.TakenByName}` : ''}</div> : null}
                                    {p.StatementID ? <div className="table__muted"><Link to={`/club/statements/${String(p.StatementID)}`}>{t('statements.payments.statement')}</Link></div> : null}
                                    {p.Status === 'undone' ? <div><Badge tone="neutral">{t('statements.payments.undone', { on: formatDay(p.UndoneAt) })}</Badge> {p.UndoReason}</div> : null}</td>
                                <td><PaymentActions payment={p} lang={lang()} onChanged={onChanged} /></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}

            <div className="formstack" style={{ marginTop: 12 }} data-testid="fees-card-cash">
                <div className="field__label">{t('statements.cash.title')}</div>
                {error ? <Notice kind="error"><span data-testid="fees-card-cash-error">{error}</span></Notice> : null}
                {done ? (
                    <Notice kind="success">
                        <span data-testid="fees-card-cash-done">{t('statements.cash.done', { no: `${String(done.ConfirmationNo)}/${String(done.ConfirmationYear)}`, amount: money(done.AmountCents) })}
                            {' '}{done.Mailed > 0 ? t('statements.cash.mailed', { n: done.Mailed }) : t('statements.cash.notMailed')}</span>{' '}
                        <button type="button" className="btn btn--ghost" data-testid="fees-card-cash-pdf" onClick={() => { void files.confirmation(done.PaymentID, lang()); }}>
                            {t('statements.payments.pdf', { no: `${String(done.ConfirmationNo)}/${String(done.ConfirmationYear)}` })}
                        </button>
                    </Notice>
                ) : null}
                {open.length > 0 ? (
                    <div>
                        {open.map((c) => (
                            <label key={c.ChargeID} style={{ display: 'block' }}>
                                <input type="checkbox" checked={Boolean(picked[c.ChargeID])} data-testid={`fees-card-cash-charge-${String(c.ChargeID)}`}
                                    onChange={(e) => setPicked({ ...picked, [c.ChargeID]: e.target.checked })} />{' '}
                                {chargeTitle(t, c)} · {money(Number(c.AmountCents) - Number(c.PaidCents))} <span className="table__muted">{formatDay(c.DueDate)}</span>
                            </label>
                        ))}
                    </div>
                ) : <p className="panel__hint">{t('statements.cash.nothingOpen')}</p>}
                <div className="formrow">
                    <input className="input input--num" inputMode="decimal" value={amount} placeholder={pickedSum > 0 ? money(pickedSum) : '0,00'} aria-label={t('statements.col.amount')}
                        data-testid="fees-card-cash-amount" onChange={(e) => setAmount(e.target.value)} />
                    <input className="input" maxLength={140} value={payer} placeholder={t('statements.cash.payer')} aria-label={t('statements.cash.payer')}
                        data-testid="fees-card-cash-payer" onChange={(e) => setPayer(e.target.value)} />
                    <input type="date" className="input" value={day} max={today()} aria-label={t('statements.col.day')} data-testid="fees-card-cash-day" onChange={(e) => setDay(e.target.value)} />
                    <button type="button" className="btn" disabled={busy || isReadOnly()} data-testid="fees-card-cash-send" onClick={() => { void record(); }}>{t('statements.cash.send')}</button>
                </div>
                <p className="panel__hint">{t('statements.cash.hint')}</p>
            </div>
        </Panel>
    );
};
