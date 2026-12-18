import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMedicalService, type ClubSensitiveLog } from '@library/services/medicalService';
import { EmptyState, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { formatDay } from './membersUi';
import { ACTION_KEY, APP_KEY, BG_ACTION_KEY, BG_CONTEXT_KEY, CONTEXT_KEY, ROLE_KEY, UpravaNav } from './medicalUi';

const pad = (n: number): string => String(n).padStart(2, '0');
const isoDay = (d: Date): string => `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * UPRAVA › EVIDENCIJA UVIDA (/club/board/sensitive-log; PLAN §5.8 "who reads the log: the president (the whole club)", §2.2;
 * task 20), THE PRESIDENT ONLY (the API answers 117878 to anybody else): every look at and change of health data (task 21:
 * criminal-record data) by the club's people -- who, as which role, when, what (a roster's icons, a list, a member's page, an
 * exam recorded, an export), whose (the first names of a list), from which app; per person the looks and the changes; a
 * filter by member (a click on a name). The parents read "who looked at mine" in the app. Reading the log is not logged.
 */
export const SensitiveLogScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useMedicalService();
    const clubID = club?.ClubID ?? 0;
    const now = new Date();
    const [from, setFrom] = useState(isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30)));
    const [to, setTo] = useState(isoDay(now));
    const [member, setMember] = useState<{ id: number; name: string } | null>(null);
    const [data, setData] = useState<ClubSensitiveLog | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.clubLog(clubID, { From: from, To: to, MemberID: member?.id });
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('sensitiveLog.failed')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, from, to, member]);
    useEffect(() => { void load(); }, [load]);

    const what = (r: ClubSensitiveLog['rows'][number]): string => (r.Kind === 'background'
        // task 21: criminal-record data -- the list, one person's record, a check, a ban
        ? [t(BG_ACTION_KEY[r.Action] ?? 'srv:sensitiveLog.bgAction.view'), t(BG_CONTEXT_KEY[r.Context] ?? 'srv:sensitiveLog.bgContext.person')]
        : [t(ACTION_KEY[r.Action] ?? 'srv:sensitiveLog.action.view'),
            t(CONTEXT_KEY[r.Context] ?? 'srv:sensitiveLog.context.member', { group: r.GroupName ?? '', event: `${r.EventTitle ?? ''}${r.OccurDate ? ` ${formatDay(r.OccurDate)}` : ''}` })]
    ).join(' · ');

    return (
        <div className="page" data-testid="sensitive-log-screen">
            <UpravaNav />
            {error ? <div data-testid="sensitive-log-error"><Notice kind="error">{error}</Notice></div> : null}
            <Panel title={t('sensitiveLog.title')} hint={t('sensitiveLog.hint')}>
                <div className="formrow" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <label>{t('sensitiveLog.from')} <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="sensitive-log-from" /></label>
                    <label>{t('sensitiveLog.to')} <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="sensitive-log-to" /></label>
                    {member ? (
                        <button type="button" className="btn btn--ghost" onClick={() => setMember(null)} data-testid="sensitive-log-member-clear">
                            {t('sensitiveLog.onlyMember', { name: member.name })} ✕
                        </button>
                    ) : null}
                </div>
            </Panel>
            {loading && !data ? <Spinner /> : null}
            {data ? (
                <>
                    <Panel title={t('sensitiveLog.people')} count={data.people.length} hint={t('sensitiveLog.peopleHint')}>
                        {data.people.length === 0 ? <EmptyState>{t('sensitiveLog.none')}</EmptyState> : (
                            <table className="table" data-testid="sensitive-log-people">
                                <thead><tr><th>{t('sensitiveLog.col.who')}</th><th>{t('sensitiveLog.col.role')}</th><th>{t('sensitiveLog.col.looks')}</th><th>{t('sensitiveLog.col.changes')}</th><th>{t('sensitiveLog.col.last')}</th></tr></thead>
                                <tbody>{data.people.map((p) => (
                                    <tr key={`${String(p.ByUserID)}-${p.ByRole}`}><td>{p.ByName || t('sensitiveLog.erased')}</td><td>{t(ROLE_KEY[p.ByRole] ?? 'srv:roles.role.coach')}</td>
                                        <td>{p.Looks}</td><td>{p.Changes}</td><td>{formatDateTime(p.LastAt)}</td></tr>
                                ))}</tbody>
                            </table>
                        )}
                    </Panel>
                    <Panel title={t('sensitiveLog.rows')} count={data.counts.Rows} hint={data.counts.Truncated ? t('sensitiveLog.truncated') : undefined}>
                        {data.rows.length === 0 ? <EmptyState>{t('sensitiveLog.none')}</EmptyState> : (
                            <div style={{ overflowX: 'auto' }}>
                                <table className="table" data-testid="sensitive-log-rows">
                                    <thead><tr><th>{t('sensitiveLog.col.when')}</th><th>{t('sensitiveLog.col.who')}</th><th>{t('sensitiveLog.col.role')}</th><th>{t('sensitiveLog.col.what')}</th>
                                        <th>{t('sensitiveLog.col.whose')}</th><th>{t('sensitiveLog.col.app')}</th></tr></thead>
                                    <tbody>{data.rows.map((r) => (
                                        <tr key={r.LogID} data-testid={`sensitive-log-row-${String(r.LogID)}`}>
                                            <td>{formatDateTime(r.At)}</td><td>{r.ByName || t('sensitiveLog.erased')}</td><td>{t(ROLE_KEY[r.ByRole] ?? 'srv:roles.role.coach')}</td>
                                            <td>{what(r)}</td>
                                            <td>
                                                {r.Names.map((n, i) => (
                                                    <React.Fragment key={`${String(n.MemberID ?? 'p')}-${String(n.PersonID ?? 'm')}`}>
                                                        {i > 0 ? ', ' : ''}
                                                        {n.MemberID ? (
                                                            <button type="button" className="linkbtn" onClick={() => setMember({ id: Number(n.MemberID), name: `${n.Name} ${n.Surname}` })}
                                                                data-testid={`sensitive-log-name-${String(r.LogID)}-${String(n.MemberID)}`}>{`${n.Name} ${n.Surname}`}</button>
                                                        ) : <span data-testid={`sensitive-log-person-${String(r.LogID)}-${String(n.PersonID ?? 0)}`}>{`${n.Name} ${n.Surname}`}</span>}
                                                    </React.Fragment>
                                                ))}
                                                {r.Subjects > r.Names.length ? <span className="table__muted"> {t('sensitiveLog.andMore', { n: r.Subjects - r.Names.length })}</span> : null}
                                            </td>
                                            <td>{r.App ? t(APP_KEY[r.App] ?? 'srv:sensitiveLog.app.web') : '—'}</td>
                                        </tr>
                                    ))}</tbody>
                                </table>
                            </div>
                        )}
                    </Panel>
                </>
            ) : null}
        </div>
    );
};
