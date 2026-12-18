import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useDunningService, type DunningMessageRow, type MessageState } from '@library/services/dunningService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { money } from './feesUi';
import { formatDay, fullName } from './membersUi';
import { DROP_KEY, DebtorsNav, STATE_KEY, STEP_KEY } from './dunningUi';

/**
 * DUŽNICI I OPOMENE → POSLANO (/club/debtors/sent; PLAN §4.6 step 6; task 15): WHAT WENT OUT, one row per message (a payer,
 * a member, a day): the step, how many charges and how much, the channels, and what became of it -- pushed, mailed, no
 * address (the alert instead), failed, or dropped before it went (paid, paused, ...). The last 60 days by default.
 */
export const DunningSentScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useDunningService();
    const clubID = club?.ClubID ?? 0;
    const [rows, setRows] = useState<DunningMessageRow[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.sent(clubID);
        setLoading(false);
        if (r.success && r.data) { setRows(r.data.messages); setError(null); } else { setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('dunning.sent.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const tone = (s: string): 'success' | 'warning' | 'danger' | 'neutral' => (s === 'sent' || s === 'alerted' ? 'success' : s === 'noEmail' ? 'warning' : s === 'failed' ? 'danger' : 'neutral');

    return (
        <div className="page" data-testid="dunning-sent-screen">
            <DebtorsNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('dunning.sent.title')} count={rows ? rows.length : undefined} hint={t('dunning.sent.hint')}>
                {loading && !rows ? <Spinner /> : null}
                {rows && rows.length === 0 ? <EmptyState>{t('dunning.sent.none')}</EmptyState> : null}
                {rows && rows.length > 0 ? (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="table" data-testid="dunning-sent-table">
                            <thead>
                                <tr>
                                    <th>{t('dunning.col.day')}</th><th>{t('fees.col.member')}</th><th>{t('dunning.col.to')}</th><th>{t('dunning.col.step')}</th>
                                    <th>{t('dunning.col.amount')}</th><th>{t('dunning.col.status')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((m) => (
                                    <tr key={`${m.RunDay}-${String(m.MemberID)}-${String(m.PayerUserID)}`} data-testid={`dunning-sent-row-${String(m.MemberID)}`}>
                                        <td>{formatDay(m.RunDay)}</td>
                                        <td><Link to={`/club/fees/members/${String(m.MemberID)}`}>{fullName({ Name: m.Surname, Surname: m.Name })}</Link></td>
                                        <td>{m.PayerName || <span className="table__muted">{t('dunning.sent.erased')}</span>}</td>
                                        <td>{t(STEP_KEY[m.StepKey])}<div className="table__muted">{[m.Push ? t('dunning.channel.push') : '', m.Email ? t('dunning.channel.email') : ''].filter(Boolean).join(' + ')}</div></td>
                                        <td>{money(m.OpenCents)}<div className="table__muted">{t('dunning.sent.charges', { n: m.Charges })}</div></td>
                                        <td>{m.States.split(',').filter(Boolean).map((s) => (
                                            <span key={s} style={{ marginRight: 4 }}><Badge tone={tone(s)}>{t(STATE_KEY[s as MessageState] ?? 'dunning.state.queued')}</Badge></span>
                                        ))}
                                            {m.DropReasons ? <div className="table__muted">{m.DropReasons.split(',').map((r) => t(DROP_KEY[r] ?? 'dunning.drop.paid')).join(', ')}</div> : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : null}
            </Panel>
        </div>
    );
};
