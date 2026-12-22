import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBookingsService, type BookingClash } from '@library/services/bookingsService';
import { Notice, Panel } from '@/components/ui';
import { isReadOnly } from '@/utils/readOnly';

/**
 * The console's booking parts (task 70; PLAN §4.18): the clash card -- the bookings under a new block (Tereni) -- with
 * "Otkaži rezervacije": a typed reason (3-200 characters, BookingsCancelDto), then one call for all of them (the bookers get an
 * alert and a push, ClubsNotifyService); what could not be cancelled is said. The app's components/BookingClashes is its twin.
 */
export const clashLine = (c: Pick<BookingClash, 'Court' | 'StartLocal' | 'EndLocal' | 'ForName'>): string =>
    `${c.Court} · ${c.StartLocal.slice(8, 10)}.${c.StartLocal.slice(5, 7)}. ${c.StartLocal.slice(11, 16)}–${c.EndLocal.slice(11, 16)}${c.ForName ? ` · ${c.ForName}` : ''}`;

export const BookingClashCard: React.FC<{ clubID: number; clashes: BookingClash[]; onDone: () => void; testid: string }> = ({ clubID, clashes, onDone, testid }) => {
    const { t } = useTranslation('srv');
    const svc = useBookingsService();
    const [asking, setAsking] = useState(false);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [outcome, setOutcome] = useState<string | null>(null);
    const ok = reason.trim().length >= 3 && reason.trim().length <= 200;
    const cancel = async () => {
        setBusy(true);
        const r = await svc.cancelMany(clubID, clashes.map((c) => c.BookingID), reason.trim());
        setBusy(false);
        if (r.success && r.data) {
            setOutcome(r.data.refused.length > 0
                ? t('bookings.clash.cancelledSome', { n: r.data.cancelled.length, m: r.data.refused.length })
                : t('bookings.clash.cancelled', { n: r.data.cancelled.length }));
            setAsking(false);
        } else setError(r.error ?? t('common.error'));
    };
    return (
        <Panel title={t('bookings.clash.title')} count={clashes.length} hint={t('bookings.clash.hint')}>
            <div data-testid={testid}>
                <ul style={{ margin: '4px 0 8px 18px' }}>
                    {clashes.map((c) => <li key={c.BookingID} data-testid={`${testid}-${String(c.BookingID)}`}>{clashLine(c)}</li>)}
                </ul>
                {outcome ? (
                    <>
                        <Notice kind="success">{outcome}</Notice>
                        <div className="actionrow"><button type="button" className="btn" onClick={onDone} data-testid={`${testid}-close`}>{t('common.close')}</button></div>
                    </>
                ) : asking ? (
                    <div className="formstack">
                        <label className="field__label" htmlFor={`${testid}-reason`}>{t('bookings.clash.reason')}</label>
                        <input id={`${testid}-reason`} className="input" maxLength={200} value={reason} placeholder={t('bookings.clash.reasonPlaceholder')}
                            data-testid={`${testid}-reason`} onChange={(e) => setReason(e.target.value)} />
                        {!ok ? <div className="panel__hint">{t('bookings.clash.reasonShort')}</div> : null}
                        {error ? <Notice kind="error">{error}</Notice> : null}
                        <div className="actionrow">
                            <button type="button" className="btn btn--ghost" onClick={() => setAsking(false)} data-testid={`${testid}-no`}>{t('common.cancel')}</button>
                            <button type="button" className="btn btn--danger" disabled={!ok || busy} onClick={() => { void cancel(); }} data-testid={`${testid}-ok`}>
                                {t('bookings.clash.cancelAll', { n: clashes.length })}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="actionrow">
                        <button type="button" className="btn btn--ghost" onClick={onDone} data-testid={`${testid}-keep`}>{t('bookings.clash.keep')}</button>
                        {isReadOnly() ? null : <button type="button" className="btn btn--danger" onClick={() => setAsking(true)} data-testid={`${testid}-cancel`}>{t('bookings.clash.cancel')}</button>}
                    </div>
                )}
            </div>
        </Panel>
    );
};
