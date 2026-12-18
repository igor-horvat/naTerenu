import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    addDays, isoDay, maskToDays, meetTime, mondayOf, timeRange, useEventsService, type ClubEventRow, type ClubEventsAnswer, type EventDetail,
} from '@library/services/eventsService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, KV, Notice, Panel, Spinner, formatDate } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { dateLocale } from '@/i18n';

/**
 * KALENDAR (/club/calendar; PLAN §4.7 step 5 "in srv a month view per club and place"; task 16), the board: THE CLUB'S
 * MONTH -- every occurrence of every event (trainings, matches, tournaments, camps, meetings), filtered by GROUP and by
 * PLACE (a field's month: when it is taken); cancelled ones struck through with the reason, moved ones marked. A click
 * opens the occurrence beside the month: when, where, the series, and the answers so far (who is coming, who is not
 * and why, who has not answered). READ ONLY: events are made and changed in the app ("Klub" mode › Danas / Termini),
 * where the coaches are. The API decides who sees what (ClubEventsList, EventGet).
 */
const KIND_KEY: Record<string, string> = {
    training: 'srv:calendar.kind.training', match: 'srv:calendar.kind.match', tournament: 'srv:calendar.kind.tournament',
    camp: 'srv:calendar.kind.camp', meeting: 'srv:calendar.kind.meeting', other: 'srv:calendar.kind.other',
};
const WD_KEY = ['srv:calendar.wd.0', 'srv:calendar.wd.1', 'srv:calendar.wd.2', 'srv:calendar.wd.3', 'srv:calendar.wd.4', 'srv:calendar.wd.5', 'srv:calendar.wd.6'];
const PER_CELL = 4;

export const CalendarScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useEventsService();
    const clubID = club?.ClubID ?? 0;
    const today = isoDay(new Date());
    const [month, setMonth] = useState(today.slice(0, 7));
    const [groupID, setGroupID] = useState(0);
    const [placeID, setPlaceID] = useState(0);
    const [data, setData] = useState<ClubEventsAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [picked, setPicked] = useState<{ row: ClubEventRow; detail: EventDetail | null } | null>(null);

    // the grid: Monday of the week the month starts in, six weeks
    const first = `${month}-01`;
    const gridFrom = mondayOf(first);
    const gridTo = addDays(gridFrom, 41);
    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.clubList(clubID, gridFrom, gridTo, { GroupID: groupID, PlaceID: placeID });
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, gridFrom, gridTo, groupID, placeID]);
    useEffect(() => { void load(); }, [load]);

    const shift = (n: number) => {
        const [y, m] = month.split('-').map(Number);
        const d = new Date(y, m - 1 + n, 1);
        setMonth(`${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}`);
        setPicked(null);
    };
    const open = async (row: ClubEventRow) => {
        setPicked({ row, detail: null });
        const r = await svc.get(row.EventID, row.OccurDate);
        setPicked({ row, detail: r.success && r.data ? r.data : null });
    };
    const title = new Date(`${first}T12:00:00`).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
    useHeaderTools(t('calendar.title'), [
        { id: 'today', label: t('calendar.today'), icon: '◎', onClick: () => { setMonth(today.slice(0, 7)); setPicked(null); } },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [month, loading, groupID, placeID, t], club?.ShortName);

    const byDay = useMemo(() => {
        const m = new Map<string, ClubEventRow[]>();
        for (const e of data?.events ?? []) {
            const d = e.StartLocal.slice(0, 10);
            m.set(d, [...(m.get(d) ?? []), e]);
        }
        return m;
    }, [data]);
    const inMonth = (data?.events ?? []).filter((e) => e.StartLocal.slice(0, 7) === month);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const det = picked?.detail;
    return (
        <div className="page" data-testid="calendar-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={title} count={data ? inMonth.length : undefined} hint={t('calendar.hint')}
                actions={(
                    <div className="formrow">
                        <button type="button" className="btn btn--ghost" onClick={() => shift(-1)} title={t('calendar.prev')} data-testid="calendar-prev">‹</button>
                        <button type="button" className="btn btn--ghost" onClick={() => shift(1)} title={t('calendar.next')} data-testid="calendar-next">›</button>
                    </div>
                )}>
                <div className="formrow" style={{ marginBottom: 8 }}>
                    <select className="input input--select" value={groupID} aria-label={t('calendar.group')} data-testid="calendar-group" onChange={(e) => setGroupID(Number(e.target.value))}>
                        <option value={0}>{t('calendar.allGroups')}</option>
                        {(data?.groups ?? []).map((g) => <option key={g.GroupID} value={g.GroupID}>{g.Name}</option>)}
                    </select>
                    <select className="input input--select" value={placeID} aria-label={t('calendar.place')} data-testid="calendar-place" onChange={(e) => setPlaceID(Number(e.target.value))}>
                        <option value={0}>{t('calendar.allPlaces')}</option>
                        {(data?.places ?? []).map((p) => <option key={p.PlaceID} value={p.PlaceID}>{p.Name}</option>)}
                    </select>
                </div>
                {loading && !data ? <Spinner /> : null}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }} data-testid="calendar-grid">
                    {[0, 1, 2, 3, 4, 5, 6].map((d) => <div key={`h${String(d)}`} style={{ fontSize: 12, fontWeight: 700, color: 'var(--c-text-secondary)', padding: '2px 4px' }}>{t(WD_KEY[d])}</div>)}
                    {Array.from({ length: 42 }, (_, i) => addDays(gridFrom, i)).map((d) => {
                        const list = byDay.get(d) ?? [];
                        const other = d.slice(0, 7) !== month;
                        return (
                            <div key={d} data-testid={`calendar-day-${d}`} style={{
                                minHeight: 96, border: `1px solid ${d === today ? 'var(--c-primary-bright)' : 'var(--c-border)'}`, borderRadius: 6, padding: 4, opacity: other ? 0.45 : 1,
                                background: d === today ? 'var(--c-surface-muted)' : 'transparent',
                            }}>
                                <div style={{ fontSize: 12, fontWeight: d === today ? 700 : 400 }}>{Number(d.slice(8, 10))}.</div>
                                {list.slice(0, PER_CELL).map((e) => (
                                    <button key={`${String(e.EventID)}-${e.OccurDate}`} type="button" onClick={() => { void open(e); }}
                                        data-testid={`calendar-event-${String(e.EventID)}-${e.OccurDate}`}
                                        title={`${e.Title} · ${e.GroupNames}${e.Place ? ` · ${e.Place}` : ''}`}
                                        style={{
                                            display: 'block', width: '100%', textAlign: 'left', fontSize: 11, lineHeight: '15px', margin: '2px 0', padding: '1px 4px',
                                            border: 'none', borderRadius: 4, cursor: 'pointer', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                                            background: e.Cancelled ? 'var(--c-danger-surface)' : 'var(--c-primary-surface)',
                                            color: e.Cancelled ? 'var(--c-danger)' : 'var(--c-primary-bright)',
                                            textDecoration: e.Cancelled ? 'line-through' : 'none',
                                        }}>
                                        {e.StartLocal.slice(11, 16)} {e.Title}{e.Changed ? ' *' : ''}
                                    </button>
                                ))}
                                {list.length > PER_CELL ? <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>{t('calendar.more', { n: list.length - PER_CELL })}</div> : null}
                            </div>
                        );
                    })}
                </div>
                {data && inMonth.length === 0 ? <EmptyState>{t('calendar.none')}</EmptyState> : null}
                <div style={{ fontSize: 12, color: 'var(--c-text-muted)', marginTop: 8 }}>{t('calendar.legend')}</div>
            </Panel>
            {picked ? (
                <Panel title={picked.row.Title} hint={t(KIND_KEY[picked.row.Kind] ?? 'srv:calendar.kind.other')}
                    actions={<button type="button" className="btn btn--ghost" onClick={() => setPicked(null)}>{t('calendar.close')}</button>}>
                    <div data-testid="calendar-detail">
                        {picked.row.Cancelled ? <Notice kind="warning">{t('calendar.cancelled', { reason: picked.row.CancelReason || '—' })}</Notice> : null}
                        <div className="kv">
                        <KV label={t('calendar.when')}>
                            {new Date(`${picked.row.StartLocal.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' })}
                            {' · '}{timeRange(picked.row.StartLocal, picked.row.EndLocal)}
                            {picked.row.MeetMinutes ? ` · ${t('calendar.meet', { time: meetTime(picked.row.StartLocal, picked.row.MeetMinutes) })}` : ''}
                        </KV>
                        <KV label={t('calendar.where')}>{picked.row.Place || '—'}</KV>
                        <KV label={t('calendar.groups')}>{picked.row.GroupNames}</KV>
                        {picked.row.Opponent ? <KV label={t('calendar.opponent')}>{picked.row.Opponent}</KV> : null}
                        {det?.event.RepeatDays ? (
                            <KV label={t('calendar.series')}>{maskToDays(det.event.RepeatDays).map((d) => t(WD_KEY[d])).join(', ')} · {t('calendar.until', { day: formatDate(det.event.RepeatUntil) })}</KV>
                        ) : null}
                        {picked.row.Note ? <KV label={t('calendar.note')}>{picked.row.Note}</KV> : null}
                        </div>
                        {!picked.detail ? <Spinner /> : null}
                        {det?.counts ? (
                            <>
                                <div className="formrow" style={{ margin: '8px 0' }} data-testid="calendar-counts">
                                    <Badge tone="success">{t('calendar.yes', { n: det.counts.Yes })}</Badge>
                                    <Badge tone="danger">{t('calendar.no', { n: det.counts.No })}</Badge>
                                    <Badge tone="warning">{t('calendar.pending', { n: det.counts.Pending })}</Badge>
                                </div>
                                <table className="table">
                                    <thead><tr><th>{t('calendar.member')}</th><th>{t('calendar.group')}</th><th>{t('calendar.answer')}</th><th>{t('calendar.by')}</th></tr></thead>
                                    <tbody>
                                        {(det.replies ?? []).map((r) => (
                                            <tr key={r.MemberID}>
                                                <td>{`${r.Surname} ${r.Name}`.trim()}</td>
                                                <td>{r.GroupName}</td>
                                                <td>{r.Answer === 'yes' ? <Badge tone="success">{t('calendar.answerYes')}</Badge>
                                                    : r.Answer === 'no' ? <Badge tone="danger">{t('calendar.answerNo')}</Badge> : <Badge tone="neutral">{t('calendar.answerNone')}</Badge>}
                                                    {r.Reason ? ` ${r.Reason}` : ''}</td>
                                                <td>{r.ByName ?? ''}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </>
                        ) : det && !picked.row.RsvpOn ? <div className="panel__hint">{t('calendar.noRsvp')}</div> : null}
                        <div className="panel__hint" style={{ marginTop: 8 }}>{t('calendar.editInApp')}</div>
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
