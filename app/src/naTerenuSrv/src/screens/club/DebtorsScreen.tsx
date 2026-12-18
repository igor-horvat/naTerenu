import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useDunningService, type DebtorsAnswer, type DunningState } from '@library/services/dunningService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useDunningFileService } from '@/services/dunningFileService';
import { FeeStateBadge, money } from './feesUi';
import { formatDay, fullName } from './membersUi';
import { DebtorsNav, PauseButtons, STEP_KEY, StopNotice } from './dunningUi';

/**
 * DUŽNICI I OPOMENE → DUŽNICI (/club/debtors; PLAN §4.6 step 4; task 15), the treasurer and the president: WHO OWES WHAT,
 * SINCE WHEN, THE LAST REMINDER, per group -- a member with something overdue -- with "owes long" (the club's opomena
 * step), the pause that holds (its end and reason; set or end it here) and the Excel. On top, THE STOP: when the last
 * statement is too old the reminders wait, and this says so (with the way to Izvadci i uplate). The API answers each
 * club role its own shape; this screen is the board's (the menu entry's roles), and shows what arrived.
 */
export const DebtorsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useDunningService();
    const files = useDunningFileService();
    const clubID = club?.ClubID ?? 0;
    const [groupID, setGroupID] = useState(0);
    const [data, setData] = useState<DebtorsAnswer | null>(null);
    const [state, setState] = useState<DunningState | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const [d, s] = await Promise.all([svc.debtors(clubID, groupID), svc.get(clubID)]);
        setLoading(false);
        if (d.success && d.data) { setData(d.data); setError(null); } else { setData(null); setError(d.error ?? t('common.error')); }
        setState(s.success && s.data ? s.data.state : null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, groupID]);
    useEffect(() => { void load(); }, [load]);

    const exportXlsx = async (): Promise<void> => {
        const r = await files.debtorsExport(clubID, groupID, 'Duznici.xlsx');
        if (r.success && r.data) { setInfo(t('dunning.debtors.exported', { name: r.data.FileName, n: r.data.Rows })); setError(null); } else setError(r.error ?? t('common.error'));
    };

    useHeaderTools(t('dunning.debtors.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
        { id: 'export', label: t('dunning.debtors.export'), icon: '⬇', onClick: () => { void exportXlsx(); }, disabled: !data || data.View !== 'full' },
    ], [loading, data, groupID, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const rows = data?.debtors ?? [];
    const full = data?.View === 'full';

    return (
        <div className="page" data-testid="debtors-screen">
            <DebtorsNav />
            <StopNotice state={state} />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {info ? <Notice kind="success">{info}</Notice> : null}
            {data?.totals ? (
                <div className="statgrid">
                    <Stat label={t('dunning.debtors.count')} value={<span data-testid="debtors-count">{data.totals.Debtors}</span>} />
                    <Stat label={t('dunning.debtors.overdue')} value={money(data.totals.OverdueCents)} hint={t('dunning.debtors.balance', { amount: money(data.totals.BalanceCents) })} />
                    <Stat label={t('dunning.debtors.owesLong')} value={data.totals.OwesLong} />
                    <Stat label={t('dunning.debtors.paused')} value={data.totals.Paused} />
                </div>
            ) : null}
            <Panel title={t('dunning.debtors.list')} count={data ? rows.length : undefined} hint={t('dunning.debtors.hint')}>
                <div className="formrow" style={{ marginBottom: 8 }}>
                    <select className="input input--select" value={groupID} aria-label={t('dunning.debtors.group')} data-testid="debtors-group"
                        onChange={(e) => setGroupID(Number(e.target.value))}>
                        <option value={0}>{t('dunning.debtors.allGroups')}</option>
                        {(data?.groups ?? []).map((g) => <option key={g.GroupID} value={g.GroupID}>{g.Name}</option>)}
                    </select>
                    <button type="button" className="btn btn--ghost" disabled={!full} data-testid="debtors-export" onClick={() => { void exportXlsx(); }}>{t('dunning.debtors.export')}</button>
                </div>
                {loading && !data ? <Spinner /> : null}
                {data && rows.length === 0 ? <EmptyState>{t('dunning.debtors.none')}</EmptyState> : null}
                {rows.length > 0 ? (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="table" data-testid="debtors-table">
                            <thead>
                                <tr>
                                    <th>{t('fees.col.no')}</th><th>{t('fees.col.member')}</th><th>{t('fees.col.groups')}</th>
                                    {full ? <><th>{t('dunning.col.overdue')}</th><th>{t('dunning.col.since')}</th><th>{t('dunning.col.last')}</th><th>{t('dunning.col.pause')}</th><th /></> : <th>{t('fees.col.state')}</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((d) => (
                                    <tr key={d.MemberID} data-testid={`debtors-row-${String(d.MemberID)}`} style={d.LeftDate ? { opacity: 0.7 } : undefined}>
                                        <td>{d.MemberNo ?? t('common.dash')}</td>
                                        <td>{full ? <Link to={`/club/fees/members/${String(d.MemberID)}`}>{fullName({ Name: d.Surname, Surname: d.Name })}</Link> : fullName({ Name: d.Surname, Surname: d.Name })}
                                            {d.LeftDate ? <div className="table__muted">{t('fees.cards.left')}</div> : null}</td>
                                        <td>{d.Groups || t('common.dash')}</td>
                                        {full ? (
                                            <>
                                                <td data-testid={`debtors-overdue-${String(d.MemberID)}`}><strong>{money(d.OverdueCents)}</strong>
                                                    {Number(d.BalanceCents) !== Number(d.OverdueCents) ? <div className="table__muted">{t('dunning.debtors.balance', { amount: money(d.BalanceCents) })}</div> : null}</td>
                                                <td>{formatDay(d.OldestOverdue)} <div className="table__muted">{t('dunning.debtors.days', { n: d.DaysOverdue ?? 0 })}</div>
                                                    {d.FeeState === 'bad' ? <FeeStateBadge state="bad" testid={`debtors-long-${String(d.MemberID)}`} /> : null}</td>
                                                <td data-testid={`debtors-last-${String(d.MemberID)}`}>{d.LastReminderDay
                                                    ? <>{formatDay(d.LastReminderDay)}<div className="table__muted">{d.LastReminderStep ? t(STEP_KEY[d.LastReminderStep]) : ''} · {t('dunning.debtors.reminders', { n: d.Reminders ?? 0 })}</div></>
                                                    : <span className="table__muted">{t('dunning.debtors.noReminder')}</span>}</td>
                                                <td data-testid={`debtors-pause-${String(d.MemberID)}`}>{d.PauseID
                                                    ? <><Badge tone="neutral">{t('dunning.debtors.pausedUntil', { day: formatDay(d.PauseUntil) })}</Badge><div className="table__muted">{d.PauseReason}</div></>
                                                    : t('common.dash')}</td>
                                                <td><PauseButtons memberID={d.MemberID} pauseID={d.PauseID} until={d.PauseUntil} onDone={() => { void load(); }} testid={`debtors-pause-btn-${String(d.MemberID)}`} /></td>
                                            </>
                                        ) : <td><FeeStateBadge state={d.FeeState ?? 'warn'} /></td>}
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
