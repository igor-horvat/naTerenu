import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCents, parseEurToCents, useFeesService, type Charge } from '@library/services/feesService';
import { ActionButton } from '@/components/ActionButton';
import { Field } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useSlipsFileService } from '@/services/slipsFileService';
import { MIN_REASON, chargeTitle, lang, money } from './feesUi';

/**
 * What the treasurer may do with one issued charge (PLAN §4.3 step 4, §5.12; task 12), on the charges list and on the
 * member card: CANCEL it or WRITE IT OFF -- each asks for a reason, and the API audits both -- and change the amount
 * or the due date WHILE NOTHING WAS PAID ON IT (a charge with a payment is never edited: cancel it and issue again).
 * The buttons offered follow the charge's state; the API decides again. Task 13: an open charge's SLIP as a PDF (for
 * paper; the API audits it as fees.slips-batch), and a changed amount sends the payers a new slip.
 */
export const FeeChargeActions: React.FC<{ charge: Charge; onChanged: () => void }> = ({ charge, onChanged }) => {
    const { t } = useTranslation('srv');
    const svc = useFeesService();
    const slipFiles = useSlipsFileService();
    const { club } = useClub();
    const [slipError, setSlipError] = useState<string | null>(null);
    const [reason, setReason] = useState('');
    const [amount, setAmount] = useState(formatCents(charge.AmountCents, lang()));
    const [due, setDue] = useState(String(charge.DueDate).slice(0, 10));
    const id = String(charge.ChargeID);
    const title = chargeTitle(t, charge);
    const unpaid = charge.Status === 'open' && Number(charge.PaidCents) === 0;
    const canWriteOff = (charge.Status === 'open' || charge.Status === 'partly') && charge.Kind !== 'opening_credit';
    const reasonBlocked = reason.trim().length < MIN_REASON ? t('fees.charge.reasonNeeded') : null;
    const cents = parseEurToCents(amount);
    const done = () => { setReason(''); onChanged(); };
    if (!unpaid && !canWriteOff) return null;

    const reasonField = (testid: string): React.ReactNode => (
        <Field label={t('fees.charge.reason')} htmlFor={`${testid}-${id}`}>
            <input id={`${testid}-${id}`} className="input" maxLength={300} value={reason} data-testid={`${testid}-${id}`} onChange={(e) => setReason(e.target.value)} />
        </Field>
    );

    const printable = (charge.Status === 'open' || charge.Status === 'partly') && charge.Kind !== 'opening_credit' && Boolean(charge.Reference);
    return (
        <span style={{ whiteSpace: 'nowrap' }}>
            {printable && club ? (
                <><button type="button" className="btn btn--ghost" data-testid={`fees-charge-slip-${id}`} title={slipError ?? t('fees.charge.slipHint')}
                    onClick={() => { setSlipError(null); void slipFiles.batch(club.ClubID, { ChargeID: charge.ChargeID, Lang: lang() }).then((r) => { if (!r.success) setSlipError(r.error ?? t('common.error')); }); }}>
                    {t('fees.charge.slip')}
                </button>{slipError ? <span className="table__muted" data-testid={`fees-charge-slip-error-${id}`}> {slipError}</span> : null} </>
            ) : null}
            {unpaid ? (
                <ActionButton label={t('fees.charge.edit')} look="ghost" testid={`fees-charge-edit-${id}`}
                    confirm={{
                        title: t('fees.charge.editTitle', { what: title }), okLabel: t('common.save'),
                        body: (
                            <div style={{ display: 'grid', gap: 8 }}>
                                <span>{t('fees.charge.editBody')}</span>
                                <Field label={t('fees.col.amount')} htmlFor={`ch-amount-${id}`}>
                                    <input id={`ch-amount-${id}`} className="input" inputMode="decimal" value={amount} data-testid={`fees-charge-amount-${id}`} onChange={(e) => setAmount(e.target.value)} />
                                </Field>
                                <Field label={t('fees.col.due')} htmlFor={`ch-due-${id}`}>
                                    <input id={`ch-due-${id}`} type="date" className="input" value={due} data-testid={`fees-charge-due-${id}`} onChange={(e) => setDue(e.target.value)} />
                                </Field>
                            </div>
                        ),
                    }}
                    confirmBlocked={cents === null || cents <= 0 ? t('fees.run.err.amount') : null}
                    run={() => svc.chargeEdit(charge.ChargeID, { AmountCents: cents ?? undefined, DueDate: due || undefined })} onDone={done} />
            ) : null}
            {unpaid ? (
                <> <ActionButton label={t('fees.charge.cancel')} tone="danger" look="ghost" testid={`fees-charge-cancel-${id}`}
                    confirm={{
                        title: t('fees.charge.cancelTitle', { what: title, amount: money(charge.AmountCents) }), okLabel: t('fees.charge.cancel'),
                        body: <div style={{ display: 'grid', gap: 8 }}><span>{t('fees.charge.cancelBody')}</span>{reasonField('fees-charge-cancel-reason')}</div>,
                    }}
                    confirmBlocked={reasonBlocked}
                    run={() => svc.chargeCancel(charge.ChargeID, reason.trim())} onDone={done} /></>
            ) : null}
            {canWriteOff ? (
                <> <ActionButton label={t('fees.charge.writeOff')} tone="danger" look="ghost" testid={`fees-charge-writeoff-${id}`}
                    confirm={{
                        title: t('fees.charge.writeOffTitle', { what: title, amount: money(Number(charge.AmountCents) - Number(charge.PaidCents)) }), okLabel: t('fees.charge.writeOff'),
                        body: <div style={{ display: 'grid', gap: 8 }}><span>{t('fees.charge.writeOffBody')}</span>{reasonField('fees-charge-writeoff-reason')}</div>,
                    }}
                    confirmBlocked={reasonBlocked}
                    run={() => svc.chargeWriteOff(charge.ChargeID, reason.trim())} onDone={done} /></>
            ) : null}
        </span>
    );
};
