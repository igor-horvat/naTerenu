import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { chargeName, periodLabel } from '@library/services/feesService';
import { useDunningService, type DunningAnswer } from '@library/services/dunningService';
import { useHeaderTools } from '@/components/AppShell';
import { EmptyState, Field, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { money } from './feesUi';
import { formatDay, fullName } from './membersUi';
import { CandidateBadge, DebtorsNav, STEP_KEY, StopNotice } from './dunningUi';

/**
 * DUŽNICI I OPOMENE → DANAS (/club/debtors/today; PLAN §4.6 steps 2 and 6; task 15): WHAT THE DAILY STEP WOULD SEND TODAY
 * (09:00) -- the very rule it sends by (the API's DunningCandidatesFill): each charge at a step, to whom, by which
 * channel, and why the others do not go (sent already, the statement too old, paused, paid today, nobody to send to).
 * In the code profile another day can be previewed (the jobs' "as of"). Nothing is sent from here.
 */
export const DunningTodayScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useDunningService();
    const clubID = club?.ClubID ?? 0;
    const [day, setDay] = useState('');
    const [data, setData] = useState<DunningAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [onlyDue, setOnlyDue] = useState(false);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.get(clubID, day);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, day]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('dunning.today.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const rows = (data?.preview ?? []).filter((p) => !onlyDue || p.Status === 'due');
    const c = data?.counts;

    return (
        <div className="page" data-testid="dunning-today-screen">
            <DebtorsNav />
            <StopNotice state={data?.state} />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {c ? (
                <div className="statgrid">
                    <Stat label={t('dunning.today.due')} value={<span data-testid="dunning-today-due">{c.Due}</span>} hint={t('dunning.today.messages', { n: c.Messages })} />
                    <Stat label={t('dunning.status.sent')} value={c.Sent} />
                    <Stat label={t('dunning.status.paused')} value={c.Paused} />
                    <Stat label={t('dunning.status.noPayer')} value={c.NoPayer} hint={t('dunning.today.noPayerHint')} />
                </div>
            ) : null}
            <Panel title={t('dunning.today.list', { day: formatDay(data?.state.Day ?? '') })} count={data ? rows.length : undefined} hint={t('dunning.today.hint')}>
                <div className="formrow" style={{ marginBottom: 8 }}>
                    {data?.notes.DayAllowed ? (
                        <Field label={t('dunning.today.day')} htmlFor="dunning-day">
                            <input id="dunning-day" type="date" className="input" value={day || data.state.Day} data-testid="dunning-today-day" onChange={(e) => setDay(e.target.value)} />
                        </Field>
                    ) : null}
                    <label className="checkline"><input type="checkbox" checked={onlyDue} data-testid="dunning-today-only-due" onChange={(e) => setOnlyDue(e.target.checked)} /> {t('dunning.today.onlyDue')}</label>
                </div>
                {loading && !data ? <Spinner /> : null}
                {data && rows.length === 0 ? <EmptyState>{t('dunning.today.none')}</EmptyState> : null}
                {rows.length > 0 ? (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="table" data-testid="dunning-today-table">
                            <thead>
                                <tr>
                                    <th>{t('fees.col.member')}</th><th>{t('dunning.col.charge')}</th><th>{t('dunning.col.due')}</th><th>{t('dunning.col.step')}</th>
                                    <th>{t('dunning.col.to')}</th><th>{t('dunning.col.status')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((p) => (
                                    <tr key={p.ChargeID} data-testid={`dunning-today-row-${String(p.ChargeID)}`}>
                                        <td><Link to={`/club/fees/members/${String(p.MemberID)}`}>{fullName({ Name: p.Surname, Surname: p.Name })}</Link></td>
                                        <td>{p.Kind === 'opening' ? `${t('fees.kind.opening')} ${periodLabel(p.Period)}` : chargeName(p.PlanName, p.Period)}<div className="table__muted">{money(p.OpenCents)}</div></td>
                                        <td>{formatDay(p.DueDate)}<div className="table__muted">{p.Days < 0 ? t('dunning.today.inDays', { n: -p.Days }) : t('dunning.today.daysAgo', { n: p.Days })}</div></td>
                                        <td>{t(STEP_KEY[p.StepKey])}{p.Round > 1 ? ` (${String(p.Round)}.)` : ''}
                                            <div className="table__muted">{[p.Push ? t('dunning.channel.push') : '', p.Email ? t('dunning.channel.email') : ''].filter(Boolean).join(' + ')}</div></td>
                                        <td>{p.Payers ?? <span className="table__muted">{t('dunning.today.nobody')}</span>}</td>
                                        <td><CandidateBadge status={p.Status} testid={`dunning-today-status-${String(p.ChargeID)}`} />
                                            {p.PauseUntil ? <div className="table__muted">{t('dunning.debtors.pausedUntil', { day: formatDay(p.PauseUntil) })}</div> : null}</td>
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
