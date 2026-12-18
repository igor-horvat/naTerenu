import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
    OBLIGATION_FIX, OBLIGATION_NOTE_MAX, OBLIGATION_REASONS, obligationText, useObligationsService,
    type ObligationReason, type ObligationRow, type ObligationsFilter, type ObligationsList,
} from '@library/services/obligationsService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, Stat, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { formatDay } from './membersUi';
import { UpravaNav } from './medicalUi';

/**
 * UPRAVA › OBVEZE (/club/board/obligations; PLAN §4.16, §2.5 "Uprava (…, obligations)"; task 25) -- the president and the secretary
 * through Uprava's sub-navigation, the treasurer as its own menu item: WHAT THE LAW STILL WANTS FROM THE CLUB, one list with dates,
 * as the API answers MY ROLE (the president every kind; criminal-record lines the PRESIDENT ONLY; the secretary the members' and the
 * paperwork's; the treasurer the money's). From the data (certificates, the coach register, licences, criminal-record checks, the
 * three steps after a conviction, members' OIB / date of birth, the bank statement) and from the calendar of the law (the annual
 * financial report, the volunteers' report, the assembly's minutes, the two registers after a change, the AED duty) -- raised by the
 * daily step `obligations` and by "Osvježite". Each line links where it is put right; each can be marked done or dismissed (a reason
 * from the list and / or a note -- A MEDICAL OR CRIMINAL-RECORD LINE TAKES A REASON AND NO NOTE) or taken back.
 * READ WHEN SOMEBODY OPENS IT OR PRESSES "Osvježite" -- never on a socket event or a timer: the API logs every look at a medical or
 * criminal-record line (Evidencija uvida). Decisions are audited (obligation.decide).
 */
const FILTERS: ObligationsFilter[] = ['open', 'closed', 'all'];
const FILTER_KEY: Record<ObligationsFilter, string> = { open: 'srv:obligations.filter.open', closed: 'srv:obligations.filter.closed', all: 'srv:obligations.filter.all' };
export const OBLIGATION_REASON_KEY: Record<Exclude<ObligationReason, ''>, string> = {
    on_paper: 'srv:obligations.reason.on_paper', left_club: 'srv:obligations.reason.left_club', not_needed: 'srv:obligations.reason.not_needed', other: 'srv:obligations.reason.other',
};
const STATUS_KEY: Record<ObligationRow['Status'], string> = {
    open: 'srv:obligations.status.open', done: 'srv:obligations.status.done', dismissed: 'srv:obligations.status.dismissed', resolved: 'srv:obligations.status.resolved',
};
type T = (k: string, o?: Record<string, unknown>) => string;
/** One line's words (the library's obligationText + this console's dates). */
export const obligationLine = (t: T, o: ObligationRow): string => {
    const x = obligationText(o);
    const fields = x.fields.map((f) => t(`obligations.${f}`)).join(', ');
    return t(`obligations.${x.key}`, { ...x.vars, due: x.vars.due ? formatDay(x.vars.due) : '', day: x.vars.day ? formatDay(x.vars.day) : '', fields });
};

export const ObligationsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club, access } = useClub();
    const svc = useObligationsService();
    const clubID = club?.ClubID ?? 0;
    const [filter, setFilter] = useState<ObligationsFilter>('open');
    const [data, setData] = useState<ObligationsList | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [form, setForm] = useState<Record<number, { reason: ObligationReason; note: string }>>({});

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.list(clubID, filter);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('obligations.failed')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, filter]);
    // once per opening and per filter: each read of a medical / criminal-record line is a logged look
    useEffect(() => { void load(); }, [load]);

    const f = (id: number) => form[id] ?? { reason: '' as ObligationReason, note: '' };
    const setF = (id: number, v: Partial<{ reason: ObligationReason; note: string }>) => setForm((p) => ({ ...p, [id]: { ...f(id), ...v } }));
    const decideBody = (o: ObligationRow) => {
        const sensitive = o.Sensitive !== '';
        const v = f(o.ObligationID);
        return (
            <div className="formstack">
                <div>{obligationLine(t, o)}</div>
                <Field label={t('obligations.reasonLabel')} htmlFor={`obligation-reason-${String(o.ObligationID)}`}>
                    <select id={`obligation-reason-${String(o.ObligationID)}`} value={v.reason} onChange={(e) => setF(o.ObligationID, { reason: e.target.value as ObligationReason })}
                        data-testid={`obligation-reason-${String(o.ObligationID)}`}>
                        <option value="">—</option>
                        {OBLIGATION_REASONS.map((r) => <option key={r} value={r}>{t(OBLIGATION_REASON_KEY[r])}</option>)}
                    </select>
                </Field>
                {sensitive ? <Notice kind="info">{t('obligations.sensitiveNote')}</Notice> : (
                    <Field label={t('obligations.noteLabel')} htmlFor={`obligation-note-${String(o.ObligationID)}`}>
                        <textarea id={`obligation-note-${String(o.ObligationID)}`} rows={3} maxLength={OBLIGATION_NOTE_MAX} value={v.note}
                            onChange={(e) => setF(o.ObligationID, { note: e.target.value })} data-testid={`obligation-note-${String(o.ObligationID)}`} />
                    </Field>
                )}
            </div>
        );
    };
    const fixLink = (o: ObligationRow) => {
        const to = OBLIGATION_FIX[o.Kind].srv(o);
        return to ? <Link to={to} data-testid={`obligation-fix-${String(o.ObligationID)}`}>{t('obligations.fixConsole')} ›</Link> : <span className="table__muted">{t('obligations.outside')}</span>;
    };
    const rows = data?.obligations ?? [];
    const c = data?.counts;

    return (
        <div className="page" data-testid="obligations-screen">
            {access.president || access.secretary ? <UpravaNav /> : null}
            <Notice kind="info">{t('obligations.intro')}</Notice>
            <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, margin: '12px 0' }}>
                {FILTERS.map((x) => (
                    <button key={x} type="button" className={filter === x ? 'btn' : 'btn btn--ghost'} onClick={() => setFilter(x)} data-testid={`obligations-filter-${x}`}>{t(FILTER_KEY[x])}</button>
                ))}
                <ActionButton look="ghost" label={`↻ ${t('obligations.refresh')}`} testid="obligations-refresh" disabled={!clubID}
                    run={async () => {
                        const r = await svc.refresh(clubID);
                        if (r.success && r.data) setNotice(t('obligations.refreshed', { opened: r.data.result.Opened, resolved: r.data.result.Resolved }));
                        return r;
                    }}
                    onDone={() => { void load(); }} />
            </div>
            {notice ? <div data-testid="obligations-notice"><Notice kind="success">{notice}</Notice></div> : null}
            {error ? <div data-testid="obligations-error"><Notice kind="error">{error}</Notice></div> : null}
            {!data && !error ? <Spinner /> : null}
            {c ? (
                <div className="statgrid" data-testid="obligations-counts">
                    <Stat label={t('obligations.count.open')} value={<span data-testid="obligations-count-open">{c.Open}</span>} />
                    <Stat label={t('obligations.count.overdue')} value={<span data-testid="obligations-count-overdue">{c.Overdue}</span>} />
                    <Stat label={t('obligations.count.soon')} value={c.DueSoon} />
                    <Stat label={t('obligations.count.closed')} value={c.Done + c.Dismissed + c.Resolved} />
                </div>
            ) : null}
            {data && rows.length === 0 ? <EmptyState>{t('obligations.none')}</EmptyState> : null}
            {(data?.kinds ?? []).map((k) => {
                const mine = rows.filter((o) => o.Kind === k.Code);
                if (mine.length === 0) return null;
                const hint = `${t(k.Source === 'data' ? 'obligations.source.data' : 'obligations.source.calendar')}${k.Confirmed === 0 ? ` · ${t('obligations.estimate')}` : ''}${k.Note ? ` · ${k.Note}` : ''}`;
                return (
                    <Panel key={k.Code} title={t(`obligations.kind.${k.Code}`)} count={mine.length} hint={hint}
                        actions={k.RegulationUrl ? <a href={k.RegulationUrl} target="_blank" rel="noreferrer">{t('obligations.regulation')}: {k.Regulation}</a>
                            : k.Regulation ? <span className="table__muted">{t('obligations.regulation')}: {k.Regulation}</span> : undefined}>
                        <table className="table" data-testid={`obligations-kind-${k.Code}`}>
                            <thead><tr><th>{t('obligations.col.what')}</th><th>{t('obligations.col.due')}</th><th>{t('obligations.col.status')}</th><th>{t('obligations.col.fix')}</th><th /></tr></thead>
                            <tbody>{mine.map((o) => {
                                const id = o.ObligationID;
                                const v = f(id);
                                const sensitive = o.Sensitive !== '';
                                return (
                                    <tr key={id} data-testid={`obligation-${String(id)}`}>
                                        <td>{obligationLine(t, o)}{o.Note ? <div className="table__muted">{o.Note}</div> : null}</td>
                                        <td style={{ whiteSpace: 'nowrap' }}>{o.DueDate ? formatDay(o.DueDate) : t('obligations.noDue')}
                                            {o.Overdue === 1 ? <div><Badge tone="danger">{t('obligations.overdue')}</Badge></div> : null}</td>
                                        <td>{t(STATUS_KEY[o.Status])}
                                            {o.Reason ? <div className="table__muted">{t(OBLIGATION_REASON_KEY[o.Reason as Exclude<ObligationReason, ''>])}</div> : null}
                                            {o.DecidedByName ? <div className="table__muted">{o.DecidedByName}{o.DecidedAt ? `, ${formatDateTime(o.DecidedAt)}` : ''}</div> : null}
                                            {o.Status === 'resolved' && o.ResolvedOn ? <div className="table__muted">{formatDay(o.ResolvedOn)}</div> : null}</td>
                                        <td>{fixLink(o)}</td>
                                        <td style={{ whiteSpace: 'nowrap' }}>
                                            {o.Status === 'open' ? (
                                                <>
                                                    <ActionButton look="btn" label={t('obligations.done')} testid={`obligation-done-${String(id)}`}
                                                        confirm={{ title: t('obligations.doneTitle'), body: decideBody(o), okLabel: t('obligations.done') }}
                                                        confirmBlocked={sensitive && !v.reason ? t('obligations.needReason') : null}
                                                        run={() => svc.decide(id, 'done', v.reason, sensitive ? '' : v.note)} onDone={() => { void load(); }} />
                                                    <ActionButton look="ghost" label={t('obligations.dismiss')} testid={`obligation-dismiss-${String(id)}`}
                                                        confirm={{ title: t('obligations.dismissTitle'), body: decideBody(o), okLabel: t('obligations.dismiss') }}
                                                        confirmBlocked={!v.reason && (sensitive || !v.note.trim()) ? t('obligations.needWhy') : null}
                                                        run={() => svc.decide(id, 'dismissed', v.reason, sensitive ? '' : v.note)} onDone={() => { void load(); }} />
                                                </>
                                            ) : o.Status === 'done' || o.Status === 'dismissed' ? (
                                                <ActionButton look="ghost" label={t('obligations.reopen')} testid={`obligation-reopen-${String(id)}`}
                                                    confirm={{ title: t('obligations.reopenTitle'), body: obligationLine(t, o) }}
                                                    run={() => svc.decide(id, 'open')} onDone={() => { void load(); }} />
                                            ) : null}
                                        </td>
                                    </tr>
                                );
                            })}</tbody>
                        </table>
                    </Panel>
                );
            })}
            <p className="table__muted">{t('obligations.logged')}</p>
        </div>
    );
};
