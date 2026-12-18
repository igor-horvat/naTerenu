import React, { useCallback, useEffect, useState } from 'react';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';
import {
    ATTENDANCE_STATUSES, tapNow, useAttendanceService, type AttendanceSheet, type AttendanceStats, type AttendanceStatus, type AttendanceCountsRow,
} from '@library/services/attendanceService';
import { useClubsService } from '@library/services/clubsService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useAttendanceFileService } from '@/services/attendanceFileService';
import { formatDay } from './membersUi';

/** Status and kind words, spelled out so the i18n scan sees them. */
const STATUS_KEY: Record<AttendanceStatus, string> = {
    present: 'srv:attendance.status.present', late: 'srv:attendance.status.late', excused: 'srv:attendance.status.excused', absent: 'srv:attendance.status.absent',
};
const KIND_KEY: Record<string, string> = {
    training: 'srv:attendance.kind.training', match: 'srv:attendance.kind.match', tournament: 'srv:attendance.kind.tournament', camp: 'srv:attendance.kind.camp',
    meeting: 'srv:attendance.kind.meeting', other: 'srv:attendance.kind.other',
};
const WRITE_KEY: Record<number, string> = {
    117722: 'srv:attendance.why.cancelled', 117723: 'srv:attendance.why.notYet', 117003: 'srv:attendance.why.closed', 117004: 'srv:attendance.why.paused',
};

const pad = (n: number): string => String(n).padStart(2, '0');
const isoDay = (d: Date): string => `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthStart = (d: Date): string => `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-01`;
const pct = (p: number | null | undefined): string => (p === null || p === undefined ? '—' : `${String(p)} %`);
const hours = (minutes: number): string => (Math.round(minutes / 6) / 10).toLocaleString('hr-HR');

/**
 * EVIDENCIJA DOLAZAKA (/club/attendance; PLAN §4.8 step 4, §2.2 "srv for staff"; task 17), the president and the secretary:
 * the numbers for a period -- per group, per event kind, per player (percent = present and late of all but the excused; a
 * guest apart), the coaches present (sessions, hours) -- the sheets of the period with their corrections, ONE SHEET opened
 * with its change log and, for the board, a CORRECTION per row (after the coach's 7 days the secretary corrects: every
 * change is logged), and THE EXCEL per group and period (audited). Sheets are taken in the app ("Klub" mode › Danas); this
 * screen reads what the API answers for the board.
 */
export const AttendanceScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useAttendanceService();
    const clubs = useClubsService();
    const files = useAttendanceFileService();
    const clubID = club?.ClubID ?? 0;
    const now = new Date();
    const [from, setFrom] = useState(monthStart(now));
    const [to, setTo] = useState(isoDay(now));
    const [groupID, setGroupID] = useState(0);
    const [season, setSeason] = useState<{ From: string; Name: string } | null>(null);
    const [data, setData] = useState<AttendanceStats | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [open, setOpen] = useState<{ eventID: number; date: string } | null>(null);
    const [sheet, setSheet] = useState<AttendanceSheet | null>(null);
    const [edits, setEdits] = useState<Record<number, { Status: AttendanceStatus; Reason: string }>>({});

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.clubStats(clubID, from, to, groupID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, from, to, groupID]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => {
        if (!clubID) return;
        void clubs.get(clubID).then((r) => {
            const s = r.success ? r.data?.seasons?.find((x) => x.IsCurrent === 1) : undefined;
            setSeason(s ? { From: String(s.StartDate).slice(0, 10), Name: s.Name } : null);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);

    const loadSheet = useCallback(async (eventID: number, date: string) => {
        const r = await svc.sheet(eventID, date);
        if (r.success && r.data) { setSheet(r.data); setEdits({}); } else { setSheet(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { if (open) void loadSheet(open.eventID, open.date); else setSheet(null); }, [open, loadSheet]);

    const saveRow = async (memberID: number): Promise<void> => {
        if (!open) return;
        const e = edits[memberID];
        if (!e) return;
        const r = await svc.save(open.eventID, { Date: open.date, Marks: [{ MemberID: memberID, Status: e.Status, Reason: e.Reason, TappedAt: tapNow() }] });
        if (r.success && r.data) {
            const res = r.data.results[0];
            if (res?.Result === 'refused') setError(String(i18n.t(`errorcode.${String(res.Code)}`)));
            else { setInfo(res?.Result === 'same' ? t('attendance.saveSame') : t('attendance.saved')); setError(null); }
            setSheet(r.data.sheet);
            setEdits((x) => { const n = { ...x }; delete n[memberID]; return n; });
            void load();
        } else setError(r.error ?? t('common.error'));
    };

    const exportXlsx = async (): Promise<void> => {
        const r = await files.attendanceExport(clubID, groupID, from, to, 'Evidencija.xlsx');
        if (r.success && r.data) { setInfo(t('attendance.exported', { name: r.data.FileName, n: r.data.Rows, s: r.data.Sheets })); setError(null); } else setError(r.error ?? t('common.error'));
    };

    useHeaderTools(t('attendance.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
        { id: 'export', label: t('attendance.export'), icon: '⬇', onClick: () => { void exportXlsx(); }, disabled: !groupID },
    ], [loading, groupID, from, to, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const counts = (r: AttendanceCountsRow) => (
        <>
            <td>{r.Present}</td><td>{r.Late}</td><td>{r.Excused}</td><td>{r.Absent}</td><td>{r.Guest}</td><td><strong>{pct(r.Percent)}</strong></td>
        </>
    );
    const countHead = (
        <>
            <th>{t('attendance.col.present')}</th><th>{t('attendance.col.late')}</th><th>{t('attendance.col.excused')}</th><th>{t('attendance.col.absent')}</th>
            <th>{t('attendance.col.guest')}</th><th>{t('attendance.col.percent')}</th>
        </>
    );
    const preset = (f: string, tt: string) => { setFrom(f); setTo(tt); };
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);

    return (
        <div className="page" data-testid="attendance-screen">
            {error ? <div data-testid="attendance-error"><Notice kind="error">{error}</Notice></div> : null}
            {info ? <div data-testid="attendance-info"><Notice kind="success">{info}</Notice></div> : null}
            <Panel title={t('attendance.filters')} hint={t('attendance.hint')}>
                <div className="formrow" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <label>{t('attendance.from')} <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="attendance-from" /></label>
                    <label>{t('attendance.to')} <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="attendance-to" /></label>
                    <button type="button" className="btn btn--ghost" onClick={() => preset(monthStart(now), isoDay(now))} data-testid="attendance-preset-month">{t('attendance.thisMonth')}</button>
                    <button type="button" className="btn btn--ghost" onClick={() => preset(monthStart(lastMonthEnd), isoDay(lastMonthEnd))} data-testid="attendance-preset-last">{t('attendance.lastMonth')}</button>
                    {season ? <button type="button" className="btn btn--ghost" onClick={() => preset(season.From, isoDay(now))} data-testid="attendance-preset-season">{t('attendance.seasonPreset', { name: season.Name })}</button> : null}
                    <select className="input input--select" value={groupID} aria-label={t('attendance.group')} data-testid="attendance-group" onChange={(e) => setGroupID(Number(e.target.value))}>
                        <option value={0}>{t('attendance.allGroups')}</option>
                        {(data?.groups ?? []).map((g) => <option key={g.GroupID} value={g.GroupID}>{g.Name}</option>)}
                    </select>
                    <button type="button" className="btn" disabled={!groupID} title={groupID ? undefined : t('attendance.exportNeedsGroup')} data-testid="attendance-export" onClick={() => { void exportXlsx(); }}>
                        {t('attendance.export')}
                    </button>
                </div>
            </Panel>
            {loading && !data ? <Spinner /> : null}
            {data ? (
                <div className="statgrid">
                    <Stat label={t('attendance.sessions')} value={<span data-testid="attendance-total-sheets">{data.totals.Sheets}</span>} />
                    <Stat label={t('attendance.percent')} value={<span data-testid="attendance-total-percent">{pct(data.totals.Percent)}</span>} hint={t('attendance.percentHint')} />
                    <Stat label={t('attendance.col.excused')} value={data.totals.Excused} />
                    <Stat label={t('attendance.col.guest')} value={data.totals.Guest} />
                </div>
            ) : null}
            {data ? (
                <>
                    <Panel title={t('attendance.byGroup')} count={data.groups.length}>
                        <table className="table" data-testid="attendance-groups-table">
                            <thead><tr><th>{t('attendance.col.group')}</th><th>{t('attendance.sessions')}</th>{countHead}</tr></thead>
                            <tbody>{data.groups.map((g) => <tr key={g.GroupID} data-testid={`attendance-group-${String(g.GroupID)}`}><td>{g.Name}</td><td>{g.Sheets}</td>{counts(g)}</tr>)}</tbody>
                        </table>
                    </Panel>
                    <Panel title={t('attendance.byKind')} count={data.kinds.length}>
                        {data.kinds.length === 0 ? <EmptyState>{t('attendance.none')}</EmptyState> : (
                            <table className="table" data-testid="attendance-kinds-table">
                                <thead><tr><th>{t('attendance.col.kind')}</th><th>{t('attendance.sessions')}</th>{countHead}</tr></thead>
                                <tbody>{data.kinds.map((k) => <tr key={k.Kind}><td>{t(KIND_KEY[k.Kind] ?? 'srv:attendance.kind.other')}</td><td>{k.Sheets}</td>{counts(k)}</tr>)}</tbody>
                            </table>
                        )}
                    </Panel>
                    <Panel title={t('attendance.byPlayer')} count={data.players.length}>
                        {data.players.length === 0 ? <EmptyState>{t('attendance.none')}</EmptyState> : (
                            <div style={{ overflowX: 'auto' }}>
                                <table className="table" data-testid="attendance-players-table">
                                    <thead><tr><th>{t('attendance.col.no')}</th><th>{t('attendance.col.member')}</th><th>{t('attendance.col.group')}</th>{countHead}</tr></thead>
                                    <tbody>{data.players.map((p) => (
                                        <tr key={p.MemberID} data-testid={`attendance-player-${String(p.MemberID)}`}>
                                            <td>{p.MemberNo}</td><td>{`${p.Surname} ${p.Name}`}</td><td>{p.GroupName ?? '—'}</td>{counts(p)}
                                        </tr>
                                    ))}</tbody>
                                </table>
                            </div>
                        )}
                    </Panel>
                    <Panel title={t('attendance.byCoach')} count={data.coaches.length} hint={t('attendance.coachHint')}>
                        {data.coaches.length === 0 ? <EmptyState>{t('attendance.noCoaches')}</EmptyState> : (
                            <table className="table" data-testid="attendance-coaches-table">
                                <thead><tr><th>{t('attendance.col.coach')}</th><th>{t('attendance.sessions')}</th><th>{t('attendance.col.hours')}</th></tr></thead>
                                <tbody>{data.coaches.map((c) => <tr key={`${String(c.CoachUserID)}-${c.CoachName}`}><td>{c.CoachName}</td><td>{c.Sessions}</td><td>{hours(c.Minutes)}</td></tr>)}</tbody>
                            </table>
                        )}
                    </Panel>
                    <Panel title={t('attendance.sheets')} count={data.sheets.length} hint={t('attendance.sheetsHint')}>
                        {data.sheets.length === 0 ? <EmptyState>{t('attendance.none')}</EmptyState> : (
                            <table className="table" data-testid="attendance-sheets-table">
                                <thead><tr><th>{t('attendance.col.when')}</th><th>{t('attendance.col.event')}</th><th>{t('attendance.col.group')}</th>
                                    <th>{t('attendance.col.present')}</th><th>{t('attendance.col.excused')}</th><th>{t('attendance.col.absent')}</th><th>{t('attendance.col.coaches')}</th>
                                    <th>{t('attendance.col.changes')}</th><th>{t('attendance.col.takenBy')}</th></tr></thead>
                                <tbody>{data.sheets.map((s) => (
                                    <tr key={`${String(s.EventID)}-${s.OccurDate}`} className="table__row--click" onClick={() => setOpen({ eventID: s.EventID, date: s.OccurDate })}
                                        data-testid={`attendance-sheet-${String(s.EventID)}-${s.OccurDate}`}>
                                        <td>{formatDay(s.StartLocal.slice(0, 10))} {s.StartLocal.slice(11, 16)}</td><td>{s.Title}</td><td>{s.GroupNames}</td>
                                        <td>{s.Present + s.Late}</td><td>{s.Excused}</td><td>{s.Absent}</td><td>{s.Coaches}</td>
                                        <td>{s.Changes ? <Badge tone="neutral">{s.Changes}</Badge> : '—'}</td><td>{s.TakenBy ?? '—'}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        )}
                    </Panel>
                </>
            ) : null}
            {open && sheet?.occurrence ? (
                <Panel title={`${sheet.occurrence.Title} · ${formatDay(sheet.occurrence.StartLocal.slice(0, 10))} ${sheet.occurrence.StartLocal.slice(11, 16)}`} hint={sheet.occurrence.GroupNames}
                    actions={<button type="button" className="btn btn--ghost" onClick={() => setOpen(null)}>{t('common.close')}</button>}>
                    <div data-testid="attendance-detail">
                        {sheet.my.CanWrite !== 1 ? <Notice kind="info">{t(WRITE_KEY[sheet.my.WriteCode] ?? 'srv:attendance.why.other')}</Notice> : <Notice kind="info">{t('attendance.correctHint')}</Notice>}
                        <table className="table">
                            <thead><tr><th>{t('attendance.col.member')}</th><th>{t('attendance.col.group')}</th><th>{t('attendance.col.rsvp')}</th><th>{t('attendance.col.status')}</th><th>{t('attendance.col.reason')}</th><th /></tr></thead>
                            <tbody>{sheet.players.map((p) => {
                                const e = edits[p.MemberID];
                                return (
                                    <tr key={p.MemberID} data-testid={`attendance-detail-player-${String(p.MemberID)}`}>
                                        <td>{`${p.Surname} ${p.Name}`}{p.Guest ? <div className="table__muted">{t('attendance.guest')}</div> : null}</td>
                                        <td>{p.GroupName ?? '—'}</td>
                                        <td>{p.Rsvp === 'yes' ? t('attendance.rsvpYes') : p.Rsvp === 'no' ? t('attendance.rsvpNo', { reason: p.RsvpReason || '—' }) : '—'}</td>
                                        <td>{sheet.my.CanWrite === 1 ? (
                                            <select className="input input--select" value={e?.Status ?? p.Status ?? ''} data-testid={`attendance-detail-player-${String(p.MemberID)}-status`}
                                                onChange={(ev) => setEdits((x) => ({ ...x, [p.MemberID]: { Status: ev.target.value as AttendanceStatus, Reason: e?.Reason ?? p.Reason ?? '' } }))}>
                                                {!p.Status ? <option value="">{t('attendance.unmarked')}</option> : null}
                                                {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{t(STATUS_KEY[s])}</option>)}
                                            </select>
                                        ) : (p.Status ? t(STATUS_KEY[p.Status]) : t('attendance.unmarked'))}</td>
                                        <td>{sheet.my.CanWrite === 1 && (e?.Status ?? p.Status) === 'excused' ? (
                                            <input className="input" value={e?.Reason ?? p.Reason ?? ''} maxLength={300} data-testid={`attendance-detail-player-${String(p.MemberID)}-reason`}
                                                onChange={(ev) => setEdits((x) => ({ ...x, [p.MemberID]: { Status: e?.Status ?? (p.Status as AttendanceStatus) ?? 'excused', Reason: ev.target.value } }))} />
                                        ) : (p.Reason || '')}</td>
                                        <td>{e ? <button type="button" className="btn" onClick={() => { void saveRow(p.MemberID); }} data-testid={`attendance-detail-player-${String(p.MemberID)}-save`}>{t('common.save')}</button> : null}</td>
                                    </tr>
                                );
                            })}</tbody>
                        </table>
                        <h3 className="panel__subtitle">{t('attendance.coachesPresent')}</h3>
                        <p>{sheet.coaches.filter((c) => c.Status === 'present').map((c) => c.Name).join(', ') || '—'}</p>
                        <h3 className="panel__subtitle">{t('attendance.changes')}</h3>
                        {sheet.changes.length === 0 ? <EmptyState>{t('attendance.noChanges')}</EmptyState> : (
                            <table className="table" data-testid="attendance-detail-changes">
                                <thead><tr><th>{t('attendance.col.member')}</th><th>{t('attendance.col.change')}</th><th>{t('attendance.col.by')}</th><th>{t('attendance.col.at')}</th></tr></thead>
                                <tbody>{sheet.changes.map((c) => (
                                    <tr key={c.ChangeID}>
                                        <td>{c.Who}</td>
                                        <td>{t(STATUS_KEY[c.OldStatus])}{c.OldReason ? ` (${c.OldReason})` : ''} → {t(STATUS_KEY[c.NewStatus])}{c.NewReason ? ` (${c.NewReason})` : ''}
                                            {c.AfterDays > 7 ? <div className="table__muted">{t('attendance.correction')}</div> : null}</td>
                                        <td>{c.ByName || '—'}</td>
                                        <td>{formatDay(c.ChangedAt.slice(0, 10))} {c.ChangedAt.slice(11, 16)}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        )}
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
