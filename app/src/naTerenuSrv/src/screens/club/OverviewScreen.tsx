import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useHomeService, type TodayAnswer } from '@library/services/homeService';
import type { ClubEventRow } from '@library/services/eventsService';
import { Badge, EmptyState, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { formatDay } from './membersUi';

/**
 * PREGLED (/club/overview; PLAN §2.5 "Pregled (today, what is waiting)", §4.16; task 25): the board's first screen, ONE CALL
 * (GET /clubs/:id/today?Events=1) whose parts follow my roles -- a part a role does not get is ABSENT from the answer:
 *   * TODAY: the club's occurrences of today (time, groups, place, cancelled);
 *   * WHAT IS WAITING (the president, the secretary): sign-up requests, the parents' requests, the coaches' proposals;
 *   * THE DEBTORS (the board; the secretary the count only) and THE MONEY (the president, the treasurer): the last statement and
 *     how old it is, statement lines and suggested expenses waiting, THE LAST CHARGE RUN;
 *   * THE OBLIGATIONS (the board, the kinds of my roles): counts per kind -- never a name -- with the link to Obveze.
 * Read when opened (and when the club picked in the header changes).
 */
const fmtCents = (c: number | null | undefined): string => (c === null || c === undefined ? '—' : (c / 100).toLocaleString('hr-HR', { style: 'currency', currency: 'EUR' }));

export const OverviewScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useHomeService();
    const clubID = club?.ClubID ?? 0;
    const [data, setData] = useState<TodayAnswer | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.today(clubID, true);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('overview.failed')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);

    const events = (data?.events ?? []) as unknown as ClubEventRow[];
    const ob = data?.obligations ?? [];
    const sum = (k: 'Open' | 'Overdue' | 'DueSoon'): number => ob.reduce((n, o) => n + Number(o[k]), 0);
    const waiting = data?.signups || data?.requests || data?.proposals;

    return (
        <div className="page" data-testid="overview-screen">
            {error ? <div data-testid="overview-error"><Notice kind="error">{error}</Notice></div> : null}
            {!data && !error ? <Spinner /> : null}
            {data && data.my.ClubStatus !== 'active' ? (
                <Notice kind="warning">{t('overview.notActive')} <Link to="/club/onboarding">{t('overview.onboarding')} ›</Link></Notice>
            ) : null}
            {data ? (
                <div className="statgrid" data-testid="overview-stats">
                    <Stat label={t('overview.today')} value={<span data-testid="overview-count-events">{events.filter((e) => e.Cancelled !== 1).length}</span>} />
                    {waiting ? <Stat label={t('overview.signups')} value={<span data-testid="overview-count-signups">{data.signups?.Open ?? 0}</span>} /> : null}
                    {data.debtors ? <Stat label={t('overview.debtors')} value={<span data-testid="overview-count-debtors">{data.debtors.Count}</span>}
                        hint={data.debtors.OverdueCents !== null ? fmtCents(data.debtors.OverdueCents) : undefined} /> : null}
                    {data.obligations ? <Stat label={t('overview.obligations')} value={<span data-testid="overview-count-obligations">{sum('Open')}</span>}
                        hint={t('overview.obligationsHint', { late: sum('Overdue'), soon: sum('DueSoon') })} /> : null}
                </div>
            ) : null}

            {data ? (
                <Panel title={t('overview.todayTitle')} count={events.length}>
                    {events.length === 0 ? <EmptyState>{t('overview.noEvents')}</EmptyState> : (
                        <table className="table" data-testid="overview-events">
                            <thead><tr><th>{t('overview.col.time')}</th><th>{t('overview.col.event')}</th><th>{t('overview.col.groups')}</th><th>{t('overview.col.place')}</th></tr></thead>
                            <tbody>{events.map((e) => (
                                <tr key={`${String(e.EventID)}-${e.OccurDate}`} data-testid={`overview-event-${String(e.EventID)}`}>
                                    <td style={{ whiteSpace: 'nowrap' }}>{e.StartLocal.slice(11, 16)}–{e.EndLocal.slice(11, 16)}</td>
                                    <td>{e.Cancelled === 1 ? <><s>{e.Title}</s> <Badge tone="danger">{t('overview.cancelled')}</Badge></> : e.Title}</td>
                                    <td>{e.GroupNames || '—'}</td>
                                    <td>{e.Place || '—'}</td>
                                </tr>
                            ))}</tbody>
                        </table>
                    )}
                    <Link to="/club/calendar">{t('overview.calendar')} ›</Link>
                </Panel>
            ) : null}

            {waiting ? (
                <Panel title={t('overview.waitingTitle')}>
                    <ul className="plainlist" data-testid="overview-waiting">
                        <li><Link to="/club/signups" data-testid="overview-signups">{t('overview.waitSignups', { n: data?.signups?.Open ?? 0 })}</Link></li>
                        <li><Link to="/club/members/requests" data-testid="overview-requests">{t('overview.waitRequests', { n: data?.requests?.Open ?? 0 })}</Link></li>
                        <li><Link to="/club/board/coaches" data-testid="overview-proposals">{t('overview.waitProposals', { n: data?.proposals?.Open ?? 0 })}</Link></li>
                    </ul>
                </Panel>
            ) : null}

            {data?.debtors || data?.money ? (
                <Panel title={t('overview.moneyTitle')}>
                    <ul className="plainlist" data-testid="overview-money">
                        {data.debtors ? (
                            <li data-testid="overview-debtors">{data.debtors.OverdueCents === null
                                ? t('overview.debtorsCount', { n: data.debtors.Count })
                                : <Link to="/club/debtors">{t('overview.debtorsLine', { n: data.debtors.Count, amount: fmtCents(data.debtors.OverdueCents), long: data.debtors.OwesLong ?? 0 })}</Link>}</li>
                        ) : null}
                        {data.money ? (
                            <>
                                <li data-testid="overview-statement">
                                    {data.money.Accounts === 0 ? <Link to="/club/settings">{t('overview.noAccount')}</Link>
                                        : !data.money.LastImport ? <Link to="/club/statements">{t('overview.noStatement')}</Link>
                                            : <Link to="/club/statements">{t('overview.lastStatement', { date: formatDay(data.money.LastImport), n: data.money.LastImportDays ?? 0 })}</Link>}
                                    {(data.money.LastImportDays ?? 0) > 10 ? <> <Badge tone="danger">{t('overview.statementOld')}</Badge></> : null}
                                </li>
                                {data.money.LinesWaiting > 0 ? <li><Link to="/club/statements">{t('overview.linesWaiting', { n: data.money.LinesWaiting })}</Link></li> : null}
                                {data.money.EntriesSuggested > 0 ? <li><Link to="/club/treasury">{t('overview.entriesSuggested', { n: data.money.EntriesSuggested })}</Link></li> : null}
                                <li data-testid="overview-last-run">{data.lastRun
                                    ? <Link to={`/club/fees/runs/${String(data.lastRun.RunID)}`}>{t('overview.lastRun', { period: data.lastRun.Period, status: t(data.lastRun.Status === 'issued' ? 'overview.runIssued' : 'overview.runDraft'), n: data.lastRun.Lines })}</Link>
                                    : <Link to="/club/fees/runs">{t('overview.noRun')}</Link>}</li>
                            </>
                        ) : null}
                    </ul>
                </Panel>
            ) : null}

            {data?.obligations ? (
                <Panel title={t('overview.obligationsTitle')} count={sum('Open')} actions={<Link to="/club/board/obligations" data-testid="overview-obligations-open">{t('overview.allObligations')} ›</Link>}>
                    {ob.length === 0 ? <EmptyState>{t('obligations.none')}</EmptyState> : (
                        <table className="table" data-testid="overview-obligations">
                            <thead><tr><th>{t('overview.col.kind')}</th><th>{t('overview.col.open')}</th><th>{t('overview.col.overdue')}</th><th>{t('overview.col.next')}</th></tr></thead>
                            <tbody>{ob.map((o) => (
                                <tr key={o.Kind} data-testid={`overview-obligation-${o.Kind}`}>
                                    <td>{t(`obligations.kind.${o.Kind}`)}</td>
                                    <td>{o.Open}</td>
                                    <td>{Number(o.Overdue) > 0 ? <Badge tone="danger">{o.Overdue}</Badge> : '—'}</td>
                                    <td>{o.NextDue ? formatDay(o.NextDue) : t('obligations.noDue')}</td>
                                </tr>
                            ))}</tbody>
                        </table>
                    )}
                </Panel>
            ) : null}
        </div>
    );
};
