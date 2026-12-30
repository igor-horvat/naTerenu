import React, { useCallback, useEffect, useState } from 'react';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';
import {
    useTeamMatchesService, type ClubTeamMatchRow, type ClubTeamMatchesAnswer, type TeamFixturesAnswer, type TeamStatsAnswer,
} from '@library/services/teamMatchesService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useTeamMatchesFileService } from '@/services/teamMatchesFileService';
import { isReadOnly } from '@/utils/readOnly';
import { today } from './membersUi';

/**
 * UTAKMICE (/club/matches; PLAN §4.24; task 79), the board: A TEAM SPORT CLUB'S MATCHES. The squad, the lineup and the live record are
 * the coach's, in the app ("Klub" › Utakmice, Termin › Utakmica); here:
 *   * the matches of a window (the last 180 days, the next 220) per team, with the state and the result, and **Upiši rezultat** for a
 *     match whose day came (a picker's: the API's TeamMatchWriteCheck) -- typed in the venue's order, sent in ours; Vrati na zapisnik;
 *   * **Uvoz rasporeda (CSV)**: a team, a file or pasted lines, Provjeri (what would happen, every wrong cell named) then Uvezi (made,
 *     audited); nothing is made while a line is wrong, a match already there is skipped;
 *   * **Sezona momčadi**: the record, every player (no goals per child under the age limit), the scorers from the limit up, the CSV;
 *   * **Dobna granica** (the president and the secretary): 12 by default, only stricter (12-18).
 * The API decides who may do what; names only (no contact). The feature `matches` must be on.
 */
const BACK_DAYS = 180;
const AHEAD_DAYS = 220;
const shift = (day: string, n: number): string => {
    const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + n));
    return d.toISOString().slice(0, 10);
};
const scoreOk = (s: string): boolean => /^\d{1,3}$/.test(s.trim());
const dayTime = (local: string): string => `${local.slice(8, 10)}.${local.slice(5, 7)}.${local.slice(0, 4)}. ${local.slice(11, 16)}`;
/** The score in the venue's order ("2:1"), '' without one. */
const scoreLine = (m: Pick<ClubTeamMatchRow, 'OurScore' | 'TheirScore' | 'Venue'>): string => {
    if (m.OurScore === null || m.TheirScore === null || m.OurScore === undefined || m.TheirScore === undefined) return '';
    return m.Venue === 'away' ? `${String(m.TheirScore)}:${String(m.OurScore)}` : `${String(m.OurScore)}:${String(m.TheirScore)}`;
};

export const MatchesScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useTeamMatchesService();
    const files = useTeamMatchesFileService();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;
    const lang: 'hr' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<ClubTeamMatchesAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [groupID, setGroupID] = useState(0);
    const [home, setHome] = useState('');
    const [away, setAway] = useState('');
    const [sets, setSets] = useState('');
    const [importGroup, setImportGroup] = useState(0);
    const [csv, setCsv] = useState('');
    const [checked, setChecked] = useState<TeamFixturesAnswer | null>(null);
    const [busy, setBusy] = useState(false);
    const [seasonGroup, setSeasonGroup] = useState(0);
    const [season, setSeason] = useState<TeamStatsAnswer | null>(null);
    const [ageLimit, setAgeLimit] = useState('');

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const day = today();
        const r = await svc.club(clubID, shift(day, -BACK_DAYS), shift(day, AHEAD_DAYS), groupID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); setAgeLimit(String(r.data.my.StatsMinAge)); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, groupID]);
    const loadSeason = useCallback(async (id: number) => {
        if (!id || !clubID) { setSeason(null); return; }
        const r = await svc.stats(clubID, id);
        if (r.success && r.data) setSeason(r.data); else { setSeason(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => { void loadSeason(seasonGroup); }, [seasonGroup, loadSeason]);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const groups = data?.groups ?? [];
    const board = !readOnly && Number(data?.my.Board) === 1;
    const day = today();

    const stateOf = (m: ClubTeamMatchRow): React.ReactNode => {
        if (Number(m.Cancelled) === 1) return <Badge tone="danger">{t('matches.status.cancelled')}</Badge>;
        if (m.Status === 'live') return <Badge tone="warning">{t('matches.status.live')}</Badge>;
        if (m.Status === 'finished') return <Badge tone="neutral">{t('matches.status.finished')}</Badge>;
        return <>{t('matches.status.planned')}{Number(m.Called) === 1 ? <div className="table__muted">{t('matches.called', { n: Number(m.Squad) })}</div> : null}</>;
    };
    const resultWhy = (): string | null => (!scoreOk(home) || !scoreOk(away) || !/^[0-9: ]*$/.test(sets) || sets.length > 60 ? t('matches.resultBad') : null);
    const sidesOf = (m: ClubTeamMatchRow) => (m.Venue === 'away' ? [m.Opponent || '—', m.Groups] : [m.Groups, m.Opponent || '—']);

    const check = async (apply: boolean) => {
        setBusy(true);
        const r = await svc.importFixtures(clubID, importGroup, csv, apply);
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('common.error')); return; }
        setError(null);
        if (apply && Number(r.data.made.Applied) === 1) {
            setNote(t('matches.import.made', { n: Number(r.data.made.New), dups: Number(r.data.made.Duplicates) }));
            setChecked(null); setCsv(''); void load();
        } else setChecked(r.data);
    };
    const readFile = async (f: File | undefined) => { if (f) { setCsv(await f.text()); setChecked(null); } };
    const ready = checked && checked.errors.length === 0 && Number(checked.made.Refused) === 0 ? Number(checked.made.New) : 0;

    return (
        <div className="page" data-testid="matches-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            {data && readOnly ? <Notice kind="info">{t('matches.readOnlyConsole')}</Notice> : null}

            {data ? (
                <Panel title={t('matches.title')} count={data.matches.length} hint={t('matches.hint')}
                    actions={(
                        <select className="input input--select" value={groupID} aria-label={t('matches.group')} data-testid="matches-group" onChange={(e) => setGroupID(Number(e.target.value))}>
                            <option value={0}>{t('matches.allGroups')}</option>
                            {groups.map((g) => <option key={g.GroupID} value={g.GroupID}>{g.Name}</option>)}
                        </select>
                    )}>
                    {groups.length === 0 ? <Notice kind="info">{t('matches.noTeam')}</Notice> : null}
                    {data.matches.length === 0 ? <EmptyState>{t('matches.none')}</EmptyState> : (
                        <table className="table" data-testid="matches-list">
                            <thead><tr>
                                <th>{t('matches.day')}</th><th>{t('matches.team')}</th><th>{t('matches.opponent')}</th><th>{t('matches.venue')}</th>
                                <th>{t('matches.competition')}</th><th>{t('matches.state')}</th><th>{t('matches.result')}</th><th />
                            </tr></thead>
                            <tbody>
                                {data.matches.map((m) => {
                                    const id = `${String(m.EventID)}-${m.OccurDate.slice(0, 10)}`;
                                    const [h, a] = sidesOf(m);
                                    const dayCame = m.OccurDate.slice(0, 10) <= day;
                                    return (
                                        <tr key={id} data-testid={`matches-row-${id}`}>
                                            <td>{dayTime(m.StartLocal)}{m.Source === 'csv' ? <div className="table__muted">{t('matches.fromCsv')}</div> : null}</td>
                                            <td>{m.Groups}</td>
                                            <td>{m.Opponent || m.Title}</td>
                                            <td>{t(`matches.venueWord.${m.Venue || 'home'}`)}</td>
                                            <td>{m.Competition}</td>
                                            <td>{stateOf(m)}</td>
                                            <td>{scoreLine(m)}{m.ScoreText ? <div className="table__muted">{m.ScoreText}</div> : null}
                                                {m.ScoreSource === 'hand' ? <div className="table__muted">{t('matches.byHand')}</div> : null}</td>
                                            <td>{!readOnly && Number(m.Picker) === 1 && dayCame && Number(m.Cancelled) !== 1 ? (
                                                <div className="actionrow">
                                                    <ActionButton label={t('matches.resultEnter')} look="ghost" testid={`matches-result-${id}`}
                                                        confirm={{
                                                            title: t('matches.resultTitle', { home: h, away: a }),
                                                            body: (
                                                                <div className="formstack">
                                                                    <div className="formgrid">
                                                                        <Field label={h} htmlFor={`mr-h-${id}`}>
                                                                            <input id={`mr-h-${id}`} className="input" inputMode="numeric" value={home} data-testid={`matches-result-${id}-home`} onChange={(e) => setHome(e.target.value)} />
                                                                        </Field>
                                                                        <Field label={a} htmlFor={`mr-a-${id}`}>
                                                                            <input id={`mr-a-${id}`} className="input" inputMode="numeric" value={away} data-testid={`matches-result-${id}-away`} onChange={(e) => setAway(e.target.value)} />
                                                                        </Field>
                                                                    </div>
                                                                    <input className="input" maxLength={60} value={sets} placeholder="25:21 18:25 15:9" aria-label={t('matches.resultSets')}
                                                                        data-testid={`matches-result-${id}-sets`} onChange={(e) => setSets(e.target.value)} />
                                                                    <div className="panel__hint">{t('matches.resultSets')}</div>
                                                                    <div className="panel__hint">{t('matches.resultHint')}</div>
                                                                </div>
                                                            ),
                                                            okLabel: t('matches.resultSave'),
                                                        }}
                                                        confirmBlocked={resultWhy()}
                                                        run={async () => {
                                                            const hh = Number(home); const aa = Number(away);
                                                            const r = await svc.result(m.EventID, { Date: m.OccurDate.slice(0, 10), Our: m.Venue === 'away' ? aa : hh, Their: m.Venue === 'away' ? hh : aa, Text: sets.trim() });
                                                            if (r.success) setNote(t('matches.resultSaved', { score: `${String(hh)}:${String(aa)}` }));
                                                            return r;
                                                        }}
                                                        onDone={() => { setHome(''); setAway(''); setSets(''); void load(); }} />
                                                    {m.ScoreSource === 'hand' ? (
                                                        <ActionButton label={t('matches.resultClear')} look="ghost" testid={`matches-clear-${id}`}
                                                            confirm={{ title: t('matches.resultClearTitle'), body: t('matches.resultClearBody') }}
                                                            run={async () => {
                                                                const r = await svc.result(m.EventID, { Date: m.OccurDate.slice(0, 10), Clear: 1 });
                                                                if (r.success) setNote(t('matches.resultCleared'));
                                                                return r;
                                                            }}
                                                            onDone={() => { void load(); }} />
                                                    ) : null}
                                                </div>
                                            ) : null}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </Panel>
            ) : null}

            {data && groups.length > 0 && !readOnly ? (
                <Panel title={t('matches.import.title')} hint={t('matches.import.hint')}>
                    <div className="formstack" data-testid="matches-import">
                        <div className="formgrid">
                            <Field label={t('matches.group')} htmlFor="mi-group">
                                <select id="mi-group" className="input input--select" value={importGroup} data-testid="matches-import-group"
                                    onChange={(e) => { setImportGroup(Number(e.target.value)); setChecked(null); }}>
                                    <option value={0}>—</option>
                                    {groups.map((g) => <option key={g.GroupID} value={g.GroupID}>{g.Name}</option>)}
                                </select>
                            </Field>
                            <Field label={t('matches.import.file')} htmlFor="mi-file">
                                <input id="mi-file" type="file" accept=".csv,text/csv,text/plain" className="input" data-testid="matches-import-file"
                                    onChange={(e) => { void readFile(e.target.files?.[0]); }} />
                            </Field>
                        </div>
                        <textarea className="input" rows={6} value={csv} placeholder={'Datum;Vrijeme;Protivnik;Domaćin;Mjesto;Natjecanje;Okupljanje\n14.3.2027.;10:00;NK Gost;D;Igralište Proba;Liga U11;45'}
                            aria-label={t('matches.import.paste')} data-testid="matches-import-text" onChange={(e) => { setCsv(e.target.value); setChecked(null); }} />
                        {!importGroup ? <div className="panel__hint">{t('matches.import.pickGroup')}</div> : csv.trim() === '' ? <div className="panel__hint">{t('matches.import.empty')}</div> : null}
                        {checked && checked.errors.length > 0 ? (
                            <Notice kind="error">
                                <ul data-testid="matches-import-errors">
                                    {checked.errors.map((x) => <li key={`${String(x.line)}-${x.field}`}>{t('matches.import.errorLine', { line: x.line, field: t(`matches.import.field.${x.field}`) })}</li>)}
                                </ul>
                            </Notice>
                        ) : null}
                        {checked && checked.errors.length === 0 ? (
                            <>
                                <div className="panel__hint" data-testid="matches-import-checked">{t('matches.import.checked', { n: Number(checked.made.New), dups: Number(checked.made.Duplicates), refused: Number(checked.made.Refused) })}</div>
                                <table className="table" data-testid="matches-import-rows">
                                    <thead><tr><th>{t('matches.import.line')}</th><th>{t('matches.day')}</th><th>{t('matches.opponent')}</th><th>{t('matches.state')}</th></tr></thead>
                                    <tbody>
                                        {checked.rows.map((x) => (
                                            <tr key={x.Line}>
                                                <td>{x.Line}</td>
                                                <td>{x.StartLocal ? dayTime(x.StartLocal) : ''}</td>
                                                <td>{x.Opponent}</td>
                                                <td>{x.Result === 'refused' ? <Badge tone="danger">{t('matches.import.result.refused')}</Badge> : x.Result === 'duplicate' ? <Badge tone="neutral">{t('matches.import.result.duplicate')}</Badge> : <Badge tone="success">{t('matches.import.result.new')}</Badge>}
                                                    {x.Result === 'refused' && x.Code ? <div className="table__muted">{i18n.exists(`errorcode.${String(x.Code)}`) ? i18n.t(`errorcode.${String(x.Code)}`) : String(x.Code)}</div> : null}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </>
                        ) : null}
                        <div className="actionrow">
                            <button type="button" className="btn btn--ghost" disabled={busy || !importGroup || csv.trim() === ''} onClick={() => { void check(false); }} data-testid="matches-import-check">{t('matches.import.check')}</button>
                            <button type="button" className="btn" disabled={busy || ready === 0} title={ready === 0 ? t('matches.import.checkFirst') : undefined}
                                onClick={() => { void check(true); }} data-testid="matches-import-apply">{t('matches.import.apply', { n: ready })}</button>
                        </div>
                    </div>
                </Panel>
            ) : null}

            {data && groups.length > 0 ? (
                <Panel title={t('matches.season.title')} hint={season ? `${season.group.Name} · ${season.group.SeasonName}` : t('matches.season.pick')}
                    actions={(
                        <>
                            <select className="input input--select" value={seasonGroup} aria-label={t('matches.group')} data-testid="matches-season-group" onChange={(e) => setSeasonGroup(Number(e.target.value))}>
                                <option value={0}>—</option>
                                {groups.map((g) => <option key={g.GroupID} value={g.GroupID}>{g.Name}</option>)}
                            </select>
                            {season ? (
                                <ActionButton label={t('matches.season.csv')} look="btn" allowedInReadOnly testid="matches-season-csv"
                                    run={async () => {
                                        const r = await files.statsCsv(clubID, seasonGroup, lang, 'sezona.csv');
                                        if (r.success && r.data) setNote(t('matches.season.exported', { name: r.data.FileName, n: r.data.Rows }));
                                        return r;
                                    }} />
                            ) : null}
                        </>
                    )}>
                    {season ? (
                        <>
                            <div className="panel__hint" data-testid="matches-season-record">{t('matches.season.record', { ...season.record })}</div>
                            {season.players.length === 0 ? <EmptyState>{t('matches.season.noPlayers')}</EmptyState> : (
                                <table className="table" data-testid="matches-season-players">
                                    <thead><tr>
                                        <th>{t('matches.season.player')}</th><th>{t('matches.season.apps')}</th><th>{t('matches.season.starts')}</th><th>{t('matches.season.minutes')}</th>
                                        <th>{season.group.SportCode === 'kosarka' ? t('matches.season.points') : t('matches.season.goals')}</th><th>{t('matches.season.cards')}</th>
                                    </tr></thead>
                                    <tbody>
                                        {season.players.map((p) => (
                                            <tr key={p.MemberID}>
                                                <td>{p.Surname} {p.Name}</td>
                                                <td>{Number(p.apps)}</td>
                                                <td>{Number(p.starts)}</td>
                                                <td>{p.minutes === null || p.minutes === undefined ? '—' : Number(p.minutes)}</td>
                                                <td>{Number(p.Young) === 1 ? <span className="table__muted">{t('matches.season.young')}</span> : season.group.SportCode === 'kosarka' ? Number(p.points) : Number(p.goals)}</td>
                                                <td>{(['yellow', 'red', 'suspensions', 'fouls'] as const).filter((k) => Number(p[k]) > 0).map((k) => t(`matches.season.${k}N`, { n: Number(p[k]) })).join(' · ')}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                            <h3 className="panel__subtitle">{t('matches.season.scorers', { n: Number(season.group.StatsMinAge) })}</h3>
                            {season.scorers.length === 0 ? <EmptyState>{t('matches.season.noScorers')}</EmptyState> : (
                                <ol data-testid="matches-season-scorers">
                                    {season.scorers.map((p) => <li key={p.MemberID}>{p.Name} {p.Surname} · {season.group.SportCode === 'kosarka' ? Number(p.points) : Number(p.goals)}</li>)}
                                </ol>
                            )}
                        </>
                    ) : null}
                </Panel>
            ) : null}

            {data && Number(data.my.Board) === 1 ? (
                <Panel title={t('matches.age.title')} hint={t('matches.age.hint')}>
                    <div className="formstack" data-testid="matches-age">
                        <Field label={t('matches.age.label')} htmlFor="ma-age">
                            <input id="ma-age" className="input" inputMode="numeric" value={ageLimit} disabled={!board} data-testid="matches-age-value" onChange={(e) => setAgeLimit(e.target.value)} />
                        </Field>
                        {board ? (
                            <div className="actionrow">
                                <ActionButton label={t('matches.age.save')} look="btn" testid="matches-age-save"
                                    disabled={!/^\d{2}$/.test(ageLimit) || Number(ageLimit) < 12 || Number(ageLimit) > 18 || Number(ageLimit) === Number(data.my.StatsMinAge)}
                                    disabledReason={t('matches.age.bad')}
                                    run={async () => {
                                        const r = await svc.settings(clubID, Number(ageLimit));
                                        if (r.success) setNote(t('matches.age.saved', { n: Number(ageLimit) }));
                                        return r;
                                    }}
                                    onDone={() => { void load(); void loadSeason(seasonGroup); }} />
                            </div>
                        ) : null}
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
