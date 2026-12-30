import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useVolunteersService, type VolunteerOptions, type VolunteersOverview } from '@library/services/volunteersService';
import { Badge, EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { formatDay } from './membersUi';
import { ACTION_STATUS_TONE, VolunteersNav, actionDays, hoursText, nameOf, todayZagreb, word } from './volunteersUi';

type AddMode = 'member' | 'account' | 'outside';
const FIRST_YEAR = 2021;

/**
 * VOLONTERI (/club/volunteers; PLAN §4.28; task 83): THE ACTIONS -- what, when, where, how many people (accepted / needed), sign-ups
 * waiting for a decision, accepted volunteers whose written contract the law wants (čl. 26(3)) and is not in yet --, **Nova akcija**;
 * THE VOLUNTEERS of the club with their confirmed hours in the year picked (?Year) and the hours still waiting; **Dodaj volontera** (a
 * member of the club, an account the club knows, or a person from outside: name, surname, birth date); THE REQUESTS for a confirmation of
 * volunteering (čl. 34). The president and the secretary write (ClubVolunteersGet's my.Board); the treasurer reads, for the costs.
 */
export const VolunteersScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useVolunteersService();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;
    const thisYear = Number(todayZagreb().slice(0, 4));
    const year = Math.min(thisYear, Math.max(FIRST_YEAR, Number(params.get('Year')) || thisYear));

    const [data, setData] = useState<VolunteersOverview | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [mode, setMode] = useState<AddMode>('member');
    const [search, setSearch] = useState('');
    const [options, setOptions] = useState<VolunteerOptions | null>(null);
    const [pick, setPick] = useState(0);
    const [outside, setOutside] = useState({ Name: '', Surname: '', BirthDate: '', Sex: '' as '' | 'm' | 'f', ForeignCitizen: 0 as 0 | 1 });
    const [busy, setBusy] = useState(false);
    const [addError, setAddError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.overview(clubID, year);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, year]);
    useEffect(() => { void load(); }, [load]);

    const board = !readOnly && Number(data?.my.Board ?? 0) === 1;
    const loadOptions = useCallback(async (s: string) => {
        if (!clubID) return;
        const r = await svc.options(clubID, s);
        if (r.success && r.data) setOptions(r.data);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => {
        if (!board) return;
        const h = window.setTimeout(() => { void loadOptions(mode === 'member' ? search : ''); }, 250);
        return () => window.clearTimeout(h);
    }, [board, mode, search, loadOptions]);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const add = async () => {
        setBusy(true); setAddError(null);
        const r = mode === 'outside'
            ? await svc.volunteerAdd(clubID, { Name: outside.Name.trim(), Surname: outside.Surname.trim(), BirthDate: outside.BirthDate, Sex: outside.Sex, ForeignCitizen: outside.ForeignCitizen })
            : await svc.volunteerAdd(clubID, mode === 'member' ? { MemberID: pick } : { UserID: pick });
        setBusy(false);
        if (!r.success || !r.data) { setAddError(r.error ?? t('common.error')); return; }
        navigate(`/club/volunteers/people/${String(r.data.volunteer.VolunteerID)}`);
    };
    const addWhy = (): string | null => {
        if (mode === 'outside') {
            if (!outside.Name.trim() || !outside.Surname.trim() || !outside.BirthDate) return t('volunteers.add.outsideMissing');
            return null;
        }
        return pick ? null : t('volunteers.add.pickFirst');
    };
    const why = addWhy();
    const years: number[] = [];
    for (let y = thisYear; y >= FIRST_YEAR; y -= 1) years.push(y);
    const actions = data?.actions ?? [];
    const people = data?.volunteers ?? [];
    const requests = data?.requests ?? [];

    return (
        <div className="page" data-testid="volunteers-screen">
            <VolunteersNav />
            <Notice kind="info">{t('volunteers.lead')}</Notice>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            <div className="actionrow">
                <Field label={t('volunteers.year')} htmlFor="volunteers-year">
                    <select id="volunteers-year" className="input input--select" value={String(year)} data-testid="volunteers-year"
                        onChange={(e) => setParams({ Year: e.target.value })}>
                        {years.map((y) => <option key={y} value={String(y)}>{String(y)}</option>)}
                    </select>
                </Field>
                {board ? <Link className="btn" to="/club/volunteers/actions/new" data-testid="volunteers-action-new">{t('volunteers.actionNew')}</Link> : null}
                <Link className="btn btn--ghost" to={`/club/volunteers/report?Year=${String(thisYear - 1)}`} data-testid="volunteers-to-report">{t('volunteers.toReport')}</Link>
            </div>

            {data ? (
                <Panel title={t('volunteers.actions')} count={actions.length} hint={t('volunteers.actionsHint')}>
                    {actions.length === 0 ? <EmptyState>{t('volunteers.noActions')}</EmptyState> : (
                        <div className="tablewrap"><table className="table" data-testid="volunteers-actions">
                            <thead><tr>
                                <th>{t('volunteers.col.action')}</th><th>{t('volunteers.col.when')}</th><th>{t('volunteers.col.leader')}</th>
                                <th>{t('volunteers.col.people')}</th><th>{t('volunteers.col.waiting')}</th><th>{t('volunteers.col.status')}</th>
                            </tr></thead>
                            <tbody>
                                {actions.map((a) => (
                                    <tr key={a.ActionID} data-testid={`volunteers-action-${String(a.ActionID)}`}>
                                        <td><Link to={`/club/volunteers/actions/${String(a.ActionID)}`} data-testid={`volunteers-action-open-${String(a.ActionID)}`}><strong>{a.Title}</strong></Link>
                                            <div className="table__muted">{a.Place || '—'} · {word('service', a.Service)}</div>
                                            {Number(a.WithChildren) === 1 ? <Badge tone="indigo">{t('volunteers.f.withChildren')}</Badge> : null}
                                            {Number(a.LongTerm) === 1 ? <Badge tone="neutral">{t('volunteers.f.longTerm')}</Badge> : null}
                                            {Number(a.Abroad) === 1 ? <Badge tone="neutral">{t('volunteers.f.abroad')}</Badge> : null}
                                            {Number(a.HigherRisk) === 1 ? <Badge tone="warning">{t('volunteers.f.higherRisk')}</Badge> : null}
                                            {Number(a.Educational) === 1 ? <Badge tone="primary">{t('volunteers.f.educational')}</Badge> : null}</td>
                                        <td>{actionDays(a)}</td>
                                        <td>{a.LeaderName || '—'}</td>
                                        <td>{Number(a.Needed) > 0 ? t('volunteers.ofNeeded', { n: Number(a.Accepted), needed: Number(a.Needed) }) : String(a.Accepted)}
                                            {Number(a.ContractsMissing) > 0 ? <div><Badge tone="warning">{t('volunteers.contractsMissing', { n: Number(a.ContractsMissing) })}</Badge></div> : null}</td>
                                        <td>{Number(a.Signed) > 0 ? <Badge tone="warning">{String(a.Signed)}</Badge> : '—'}</td>
                                        <td><Badge tone={ACTION_STATUS_TONE[a.Status] ?? 'neutral'}>{word('actionStatus', a.Status)}</Badge>
                                            {Number(a.Ended) === 1 && a.Status === 'open' ? <div className="table__muted">{t('volunteers.ended')}</div> : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table></div>
                    )}
                </Panel>
            ) : null}

            {data && requests.length ? (
                <Panel title={t('volunteers.requests')} count={requests.length} hint={t('volunteers.requestsHint')}>
                    <div className="tablewrap"><table className="table" data-testid="volunteers-requests">
                        <thead><tr><th>{t('volunteers.col.volunteer')}</th><th>{t('volunteers.col.period')}</th><th>{t('volunteers.col.askedBy')}</th></tr></thead>
                        <tbody>
                            {requests.map((q) => (
                                <tr key={q.ConfirmationID} data-testid={`volunteers-request-${String(q.ConfirmationID)}`}>
                                    <td><Link to={`/club/volunteers/people/${String(q.VolunteerID)}`}>{nameOf(q)}</Link></td>
                                    <td>{q.FromDay && q.ToDay ? `${formatDay(q.FromDay)} – ${formatDay(q.ToDay)}` : t('volunteers.allSoFar')}</td>
                                    <td>{q.AskedByName || '—'}<div className="table__muted">{formatDay(q.AskedAt)}</div></td>
                                </tr>
                            ))}
                        </tbody>
                    </table></div>
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('volunteers.people')} count={people.length} hint={t('volunteers.peopleHint', { year })}>
                    {people.length === 0 ? <EmptyState>{t('volunteers.noPeople')}</EmptyState> : (
                        <div className="tablewrap"><table className="table" data-testid="volunteers-people">
                            <thead><tr>
                                <th>{t('volunteers.col.volunteer')}</th><th>{t('volunteers.col.kind')}</th><th>{t('volunteers.col.age')}</th>
                                <th>{t('volunteers.col.actions')}</th><th>{t('volunteers.col.hoursYear', { year })}</th><th>{t('volunteers.col.hoursWaiting')}</th>
                            </tr></thead>
                            <tbody>
                                {people.map((p) => (
                                    <tr key={p.VolunteerID} data-testid={`volunteers-person-${String(p.VolunteerID)}`}>
                                        <td><Link to={`/club/volunteers/people/${String(p.VolunteerID)}`} data-testid={`volunteers-person-open-${String(p.VolunteerID)}`}>{nameOf(p)}</Link>
                                            {Number(p.HasAccount) !== 1 ? <div className="table__muted">{t('volunteers.noAccount')}</div> : null}</td>
                                        <td>{word('kind', p.Kind)}</td>
                                        <td>{p.Age === null || p.Age === undefined ? '—' : String(p.Age)}</td>
                                        <td>{String(p.Actions)}</td>
                                        <td>{hoursText(p.MinutesYear)}</td>
                                        <td>{Number(p.MinutesWaiting) > 0 ? <Badge tone="warning">{hoursText(p.MinutesWaiting)}</Badge> : '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table></div>
                    )}
                </Panel>
            ) : null}

            {data && board ? (
                <Panel title={t('volunteers.add.title')} hint={t('volunteers.add.hint')}>
                    <div className="formstack" data-testid="volunteers-add">
                        <div className="chips" role="radiogroup" aria-label={t('volunteers.add.title')}>
                            {(['member', 'account', 'outside'] as const).map((m) => (
                                <button key={m} type="button" className={`chip${mode === m ? ' chip--on' : ''}`} aria-pressed={mode === m} data-testid={`volunteers-add-mode-${m}`}
                                    onClick={() => { setMode(m); setPick(0); setAddError(null); }}>{t(`volunteers.add.mode.${m}`)}</button>
                            ))}
                        </div>
                        {mode === 'member' ? (
                            <div className="formgrid">
                                <Field label={t('volunteers.add.search')} htmlFor="volunteers-add-search">
                                    <input id="volunteers-add-search" className="input" value={search} placeholder={t('volunteers.add.searchPh')} data-testid="volunteers-add-search"
                                        onChange={(e) => { setSearch(e.target.value); setPick(0); }} />
                                </Field>
                                <Field label={t('volunteers.add.member')} htmlFor="volunteers-add-member">
                                    <select id="volunteers-add-member" className="input" value={String(pick)} data-testid="volunteers-add-member" onChange={(e) => setPick(Number(e.target.value))}>
                                        <option value="0">{search.trim().length < 2 ? t('volunteers.add.typeTwo') : t('volunteers.add.choose')}</option>
                                        {(options?.members ?? []).map((m) => (
                                            <option key={m.MemberID} value={String(m.MemberID)} disabled={Number(m.VolunteerID) > 0}>
                                                {`${nameOf(m)} · ${String(m.MemberNo)}${m.Age !== null && m.Age !== undefined ? ` · ${String(m.Age)}` : ''}${Number(m.VolunteerID) > 0 ? ` · ${t('volunteers.add.already')}` : ''}`}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                            </div>
                        ) : null}
                        {mode === 'account' ? (
                            <Field label={t('volunteers.add.account')} htmlFor="volunteers-add-account">
                                <select id="volunteers-add-account" className="input" value={String(pick)} data-testid="volunteers-add-account" onChange={(e) => setPick(Number(e.target.value))}>
                                    <option value="0">{t('volunteers.add.choose')}</option>
                                    {(options?.people ?? []).map((p) => (
                                        <option key={p.UserID} value={String(p.UserID)} disabled={Number(p.VolunteerID) > 0}>
                                            {`${nameOf(p)}${p.Roles ? ` · ${p.Roles}` : ''}${Number(p.VolunteerID) > 0 ? ` · ${t('volunteers.add.already')}` : ''}`}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        ) : null}
                        {mode === 'outside' ? (
                            <div className="formgrid">
                                <Field label={t('volunteers.f.name')} htmlFor="volunteers-add-name">
                                    <input id="volunteers-add-name" className="input" maxLength={50} value={outside.Name} data-testid="volunteers-add-name" onChange={(e) => setOutside((o) => ({ ...o, Name: e.target.value }))} />
                                </Field>
                                <Field label={t('volunteers.f.surname')} htmlFor="volunteers-add-surname">
                                    <input id="volunteers-add-surname" className="input" maxLength={50} value={outside.Surname} data-testid="volunteers-add-surname" onChange={(e) => setOutside((o) => ({ ...o, Surname: e.target.value }))} />
                                </Field>
                                <Field label={t('volunteers.f.birthDate')} htmlFor="volunteers-add-birth">
                                    <input id="volunteers-add-birth" className="input" type="date" max={todayZagreb()} value={outside.BirthDate} data-testid="volunteers-add-birth" onChange={(e) => setOutside((o) => ({ ...o, BirthDate: e.target.value }))} />
                                </Field>
                                <Field label={t('volunteers.f.sex')} htmlFor="volunteers-add-sex">
                                    <select id="volunteers-add-sex" className="input input--select" value={outside.Sex} data-testid="volunteers-add-sex" onChange={(e) => setOutside((o) => ({ ...o, Sex: e.target.value as '' | 'm' | 'f' }))}>
                                        <option value="">{t('volunteers.sex.unknown')}</option>
                                        <option value="f">{t('volunteers.sex.f')}</option>
                                        <option value="m">{t('volunteers.sex.m')}</option>
                                    </select>
                                </Field>
                                <label className="checkline">
                                    <input type="checkbox" checked={outside.ForeignCitizen === 1} data-testid="volunteers-add-foreign"
                                        onChange={(e) => setOutside((o) => ({ ...o, ForeignCitizen: e.target.checked ? 1 : 0 }))} /> {t('volunteers.f.foreign')}
                                </label>
                            </div>
                        ) : null}
                        {addError ? <Notice kind="error">{addError}</Notice> : null}
                        <div className="actionrow">
                            <button type="button" className="btn" disabled={busy || !!why} title={why ?? undefined} data-testid="volunteers-add-save" onClick={() => { void add(); }}>
                                {t('volunteers.add.save')}
                            </button>
                            {why ? <span className="panel__hint">{why}</span> : null}
                        </div>
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
