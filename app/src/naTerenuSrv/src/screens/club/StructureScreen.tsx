import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { needsGroups, useClubsService, type ClubRolePerson, type ClubSeason } from '@library/services/clubsService';
import {
    useMembersService,
    type GroupCoach, type GroupRow, type GroupsReturn, type NewSeasonInput, type NewSeasonResult,
} from '@library/services/membersService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { dayOf, useClubDetail } from './clubUi';
import { addYears, bornText, formatDay, fullName, nextSeasonName } from './membersUi';

/**
 * Grupe i sezone (PLAN §4.1 steps 1-2, §4.2; task 08), for the president and the secretary: the club's seasons (one
 * is current), the picked season's groups with their age limits, place, coaches and member counts, a group's coaches
 * (picked among the club's coach / team-manager roles; a new coach is invited on Uloge), and "NOVA SEZONA": a form ->
 * a PREVIEW (nothing is written) -> a confirmed apply, which copies the groups, moves the members and makes the new
 * season current.
 *
 * Who may what is the API's (the procs behind membersService): this screen only hides the buttons from a paused or
 * closed club and from read-only mode.
 */
type Note = { kind: 'success' | 'error'; text: string } | null;
type CoachKind = '' | 'main' | 'assistant';
interface SeasonForm { id: number; name: string; start: string; end: string }
interface GroupForm { id: number; name: string; sectionID: string; placeID: string; bornFrom: string; bornTo: string; takesNew: boolean; active: boolean }
interface NewSeasonForm { name: string; start: string; end: string; move: boolean }

// Spelled out, so the code scan sees every key.
const KIND_KEY: Record<'main' | 'assistant', string> = { main: 'groupsScreen.coach.main', assistant: 'groupsScreen.coach.assistant' };
const REASON_KEY: Record<string, string> = {
    noBirthDate: 'groupsScreen.newSeason.reason.noBirthDate', noAgeGroup: 'groupsScreen.newSeason.reason.noAgeGroup',
};

const seasonBad = (f: { name: string; start: string; end: string }): boolean => !f.name.trim() || !f.start || !f.end || f.end <= f.start;

export const StructureScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useMembersService();
    const clubsSvc = useClubsService();
    const clubID = club?.ClubID ?? 0;
    const detail = useClubDetail(clubID || null);

    const [picked, setPicked] = useState<number | null>(null);
    const [data, setData] = useState<GroupsReturn | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<Note>(null);
    const [busy, setBusy] = useState(false);
    const [people, setPeople] = useState<ClubRolePerson[]>([]);

    const [seasonForm, setSeasonForm] = useState<SeasonForm | null>(null);
    const [groupForm, setGroupForm] = useState<GroupForm | null>(null);
    const [coachForm, setCoachForm] = useState<{ groupID: number; picks: Record<number, CoachKind> } | null>(null);
    const [newSeason, setNewSeason] = useState<NewSeasonForm | null>(null);
    const [preview, setPreview] = useState<NewSeasonResult | null>(null);

    const seasons: ClubSeason[] = useMemo(() => detail.data?.seasons ?? [], [detail.data]);
    const current = seasons.find((s) => Number(s.IsCurrent) === 1) ?? null;
    const season = seasons.find((s) => s.SeasonID === picked) ?? current ?? seasons[0] ?? null;
    const seasonID = season?.SeasonID ?? 0;
    const sections = detail.data?.sections ?? [];
    const places = detail.data?.places ?? [];

    const frozen = club?.Status === 'closed' || club?.Status === 'paused';
    const off = frozen || isReadOnly() || (data?.my != null && Number(data.my.CanEdit) !== 1);

    const reload = useCallback(async () => {
        if (!clubID || !seasonID) { setData(null); return; }
        setLoading(true);
        const r = await svc.groups(clubID, seasonID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? null); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, seasonID]);
    useEffect(() => { void reload(); }, [reload]);

    // The club's coaches and team managers, for a group's coaches editor.
    const reloadPeople = useCallback(async () => {
        if (!clubID) return;
        const r = await clubsSvc.roles(clubID);
        setPeople(r.success && r.data ? r.data.roles.filter((p) => needsGroups(p.Role)) : []);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void reloadPeople(); }, [reloadPeople]);

    const reloadAll = () => { void detail.reload(); void reload(); void reloadPeople(); };

    useHeaderTools(t('menu.groups'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: reloadAll, disabled: loading },
    ], [loading, t], club?.ShortName);

    const closeForms = () => { setSeasonForm(null); setGroupForm(null); setCoachForm(null); setNewSeason(null); setPreview(null); };

    // ---- seasons
    const saveSeason = async () => {
        if (!seasonForm || seasonBad(seasonForm) || busy || off) return;
        setBusy(true);
        const body = { Name: seasonForm.name.trim(), StartDate: seasonForm.start, EndDate: seasonForm.end };
        const r = seasonForm.id ? await svc.seasonUpdate(clubID, seasonForm.id, body) : await svc.seasonAdd(clubID, body);
        setBusy(false);
        if (r.success) {
            setNote({ kind: 'success', text: t('common.saved') });
            if (!seasonForm.id && r.data?.SeasonID) setPicked(r.data.SeasonID);
            setSeasonForm(null);
            void detail.reload();
            void reload();
        } else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };

    const openNewSeason = () => {
        if (!current) return;
        closeForms();
        setNote(null);
        setNewSeason({ name: nextSeasonName(current.Name), start: addYears(current.StartDate, 1), end: addYears(current.EndDate, 1), move: true });
    };
    const newSeasonInput = (f: NewSeasonForm): NewSeasonInput => ({ Name: f.name.trim(), StartDate: f.start, EndDate: f.end, MoveByAge: f.move ? 1 : 0 });
    const setNs = (patch: Partial<NewSeasonForm>) => { setPreview(null); setNewSeason((f) => (f ? { ...f, ...patch } : f)); };
    const runPreview = async () => {
        if (!newSeason || seasonBad(newSeason) || busy) return;
        setBusy(true);
        setNote(null);
        const r = await svc.seasonNewPreview(clubID, newSeasonInput(newSeason));
        setBusy(false);
        if (r.success && r.data) setPreview(r.data); else { setPreview(null); setNote({ kind: 'error', text: r.error ?? t('common.error') }); }
    };

    // ---- groups
    const openGroup = (g: GroupRow | null) => {
        closeForms();
        setNote(null);
        setGroupForm(g ? {
            id: g.GroupID, name: g.Name, sectionID: String(g.SectionID), placeID: String(g.PlaceID ?? 0), bornFrom: dayOf(g.BornFrom),
            bornTo: dayOf(g.BornTo), takesNew: Number(g.TakesNewMembers) === 1, active: Number(g.Active) === 1,
        } : {
            id: 0, name: '', sectionID: String(sections.find((s) => Number(s.Active) === 1)?.SectionID ?? ''), placeID: '0',
            bornFrom: '', bornTo: '', takesNew: true, active: true,
        });
    };
    const groupBad = !groupForm ? null
        : !groupForm.name.trim() || !Number(groupForm.sectionID) ? t('groupsScreen.group.bad')
            : groupForm.bornFrom && groupForm.bornTo && groupForm.bornFrom > groupForm.bornTo ? t('groupsScreen.group.badBorn') : null;
    const saveGroup = async () => {
        if (!groupForm || groupBad || busy || off) return;
        setBusy(true);
        const body = {
            Name: groupForm.name.trim(), SectionID: Number(groupForm.sectionID), SeasonID: seasonID, BornFrom: groupForm.bornFrom || null,
            BornTo: groupForm.bornTo || null, PlaceID: Number(groupForm.placeID) || 0,
            TakesNewMembers: (groupForm.takesNew ? 1 : 0) as 0 | 1, Active: (groupForm.active ? 1 : 0) as 0 | 1,
        };
        const r = groupForm.id ? await svc.groupUpdate(clubID, groupForm.id, body) : await svc.groupAdd(clubID, body);
        setBusy(false);
        if (r.success) {
            setNote({ kind: 'success', text: t('common.saved') });
            setGroupForm(null);
            void reload();
            void detail.reload();
        } else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };

    // ---- a group's coaches
    const coachesOf = (groupID: number): GroupCoach[] => (data?.coaches ?? []).filter((c) => c.GroupID === groupID);
    const openCoaches = (g: GroupRow) => {
        closeForms();
        setNote(null);
        const picks: Record<number, CoachKind> = {};
        for (const c of coachesOf(g.GroupID)) picks[c.ClubRoleID] = c.Kind;
        setCoachForm({ groupID: g.GroupID, picks });
    };
    const saveCoaches = async () => {
        if (!coachForm || busy || off) return;
        setBusy(true);
        const list = Object.entries(coachForm.picks).filter(([, k]) => k === 'main' || k === 'assistant')
            .map(([id, k]) => ({ ClubRoleID: Number(id), Kind: k as 'main' | 'assistant' }));
        const r = await svc.groupCoachesSet(clubID, coachForm.groupID, list);
        setBusy(false);
        if (r.success) {
            setNote({ kind: 'success', text: t('common.saved') });
            setCoachForm(null);
            void reload();
            void reloadPeople();
        } else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (detail.loading && !detail.data) return <Spinner />;

    const groups = data?.groups ?? [];
    const coachGroup = coachForm ? groups.find((g) => g.GroupID === coachForm.groupID) ?? null : null;
    const coachNames = (g: GroupRow, kind: 'main' | 'assistant'): string => coachesOf(g.GroupID).filter((c) => c.Kind === kind).map(fullName).join(', ');

    const columns: Array<Column<GroupRow>> = [
        {
            key: 'name', header: t('groupsScreen.col.name'), sortValue: (g) => g.Name,
            render: (g) => <strong data-testid={`group-${String(g.GroupID)}`}>{g.Name}</strong>,
        },
        { key: 'sport', header: t('groupsScreen.col.sport'), sortValue: (g) => g.Sport, render: (g) => g.Sport || '—' },
        {
            key: 'born', header: t('groupsScreen.col.born'), sortValue: (g) => dayOf(g.BornFrom) || dayOf(g.BornTo),
            csvValue: (g) => bornText(g.BornFrom, g.BornTo),
            render: (g) => <span title={`${formatDay(g.BornFrom)} – ${formatDay(g.BornTo)}`}>{bornText(g.BornFrom, g.BornTo)}</span>,
        },
        { key: 'place', header: t('groupsScreen.col.place'), sortValue: (g) => g.PlaceName ?? '', render: (g) => g.PlaceName || '—' },
        {
            key: 'takesNew', header: t('groupsScreen.col.takesNew'), sortValue: (g) => Number(g.TakesNewMembers),
            csvValue: (g) => (Number(g.TakesNewMembers) === 1 ? t('common.yes') : t('common.no')),
            render: (g) => (Number(g.TakesNewMembers) === 1 ? <Badge tone="success">{t('common.yes')}</Badge> : <Badge tone="neutral">{t('common.no')}</Badge>),
        },
        {
            key: 'coaches', header: t('groupsScreen.col.coaches'),
            csvValue: (g) => coachesOf(g.GroupID).map((c) => `${fullName(c)} (${t(KIND_KEY[c.Kind])})`).join(', '),
            render: (g) => {
                const main = coachNames(g, 'main');
                const assistant = coachNames(g, 'assistant');
                if (!main && !assistant) return <span className="table__muted">{t('groupsScreen.coach.none')}</span>;
                return (
                    <>
                        {main ? <div>{main} <span className="table__muted">({t('groupsScreen.coach.main')})</span></div> : null}
                        {assistant ? <div>{assistant} <span className="table__muted">({t('groupsScreen.coach.assistant')})</span></div> : null}
                    </>
                );
            },
        },
        { key: 'members', header: t('groupsScreen.col.members'), numeric: true, sortValue: (g) => Number(g.MemberCount), render: (g) => String(g.MemberCount) },
        {
            key: 'active', header: t('groupsScreen.col.active'), sortValue: (g) => Number(g.Active),
            csvValue: (g) => (Number(g.Active) === 1 ? t('common.yes') : t('common.no')),
            render: (g) => (Number(g.Active) === 1 ? <Badge tone="success">{t('groupsScreen.group.isActive')}</Badge> : <Badge tone="neutral">{t('groupsScreen.group.isInactive')}</Badge>),
        },
        {
            key: 'actions', header: '',
            render: (g) => (off ? null : (
                <div className="actionrow actionrow--tight">
                    <button type="button" className="btn btn--ghost" data-testid={`group-edit-${String(g.GroupID)}`} onClick={() => openGroup(g)}>{t('common.edit')}</button>
                    <button type="button" className="btn btn--ghost" data-testid={`group-coaches-${String(g.GroupID)}`} onClick={() => openCoaches(g)}>{t('groupsScreen.coach.button')}</button>
                </div>
            )),
        },
    ];

    const seasonFields = (f: { name: string; start: string; end: string }, set: (p: { name?: string; start?: string; end?: string }) => void, idp: string) => (
        <div className="formgrid">
            <Field label={t('groupsScreen.season.name')} htmlFor={`${idp}-name`}>
                <input id={`${idp}-name`} className="input" maxLength={20} placeholder="2026/27" value={f.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label={t('groupsScreen.season.start')} htmlFor={`${idp}-start`}>
                <input id={`${idp}-start`} className="input" type="date" value={f.start} onChange={(e) => set({ start: e.target.value })} />
            </Field>
            <Field label={t('groupsScreen.season.end')} htmlFor={`${idp}-end`}>
                <input id={`${idp}-end`} className="input" type="date" value={f.end} onChange={(e) => set({ end: e.target.value })} />
            </Field>
        </div>
    );

    const ups = preview ? preview.moves.filter((m) => m.Kind === 'up').length : 0;

    return (
        <div className="page" data-testid="structure-screen">
            {detail.error ? <Notice kind="error">{detail.error}</Notice> : null}
            {error ? <Notice kind="error">{error}</Notice> : null}
            {club.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {club.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}

            <Panel title={t('groupsScreen.season.title')} count={seasons.length} hint={t('groupsScreen.season.hint')}>
                {seasons.length === 0 ? (
                    <div data-testid="season-first">
                        <EmptyState>{t('groupsScreen.season.none')}</EmptyState>
                    </div>
                ) : (
                    <>
                        <div className="chips" role="group" aria-label={t('groupsScreen.season.title')} data-testid="season-picker">
                            {seasons.map((s) => (
                                <button
                                    key={s.SeasonID} type="button" className={`chip${s.SeasonID === seasonID ? ' chip--on' : ''}`}
                                    aria-pressed={s.SeasonID === seasonID} data-testid={`season-${String(s.SeasonID)}`}
                                    onClick={() => { closeForms(); setNote(null); setPicked(s.SeasonID); }}
                                >
                                    {s.Name}{Number(s.IsCurrent) === 1 ? ` · ${t('groupsScreen.season.current')}` : ''}
                                </button>
                            ))}
                        </div>
                        {season ? (
                            <p className="panel__hint" data-testid="season-dates">
                                {t('groupsScreen.season.dates', { name: season.Name, from: formatDay(season.StartDate), to: formatDay(season.EndDate) })}
                                {' '}
                                {Number(season.IsCurrent) === 1 ? <Badge tone="success">{t('groupsScreen.season.current')}</Badge> : <Badge tone="neutral">{t('groupsScreen.season.notCurrent')}</Badge>}
                            </p>
                        ) : null}
                    </>
                )}

                {!off && !seasonForm && !newSeason ? (
                    <div className="actionrow">
                        {current ? (
                            <button type="button" className="btn" data-testid="season-new" onClick={openNewSeason}>{t('groupsScreen.newSeason.button')}</button>
                        ) : null}
                        {season ? (
                            <button type="button" className="btn btn--ghost" data-testid="season-edit"
                                onClick={() => { closeForms(); setNote(null); setSeasonForm({ id: season.SeasonID, name: season.Name, start: dayOf(season.StartDate), end: dayOf(season.EndDate) }); }}>
                                {t('groupsScreen.season.edit')}
                            </button>
                        ) : null}
                        <button type="button" className={seasons.length === 0 ? 'btn' : 'btn btn--ghost'} data-testid="season-add"
                            onClick={() => { closeForms(); setNote(null); setSeasonForm({ id: 0, name: '', start: '', end: '' }); }}>
                            {seasons.length === 0 ? t('groupsScreen.season.addFirst') : t('groupsScreen.season.add')}
                        </button>
                        {season && Number(season.IsCurrent) !== 1 ? (
                            <ActionButton
                                label={t('groupsScreen.season.makeCurrent')}
                                look="ghost"
                                testid="season-make-current"
                                confirm={{
                                    title: t('groupsScreen.season.makeCurrentTitle', { name: season.Name }),
                                    body: t('groupsScreen.season.makeCurrentBody'),
                                    okLabel: t('groupsScreen.season.makeCurrent'),
                                }}
                                run={() => svc.seasonUpdate(clubID, season.SeasonID, { Name: season.Name, StartDate: dayOf(season.StartDate), EndDate: dayOf(season.EndDate), IsCurrent: 1 })}
                                onDone={() => { void detail.reload(); void reload(); }}
                            />
                        ) : null}
                    </div>
                ) : null}

                {seasonForm ? (
                    <div className="formstack" data-testid="season-form">
                        <h3 className="panel__subtitle">{seasonForm.id ? t('groupsScreen.season.edit') : seasons.length === 0 ? t('groupsScreen.season.addFirst') : t('groupsScreen.season.add')}</h3>
                        {seasonFields(seasonForm, (p) => setSeasonForm({ ...seasonForm, ...p }), 'sf')}
                        <p className="panel__hint">{seasonForm.id ? t('groupsScreen.season.editHint') : t('groupsScreen.season.addHint')}</p>
                        {seasonBad(seasonForm) ? <p className="panel__hint">{t('groupsScreen.season.bad')}</p> : null}
                        <div className="actionrow">
                            <button type="button" className="btn" data-testid="season-save" disabled={seasonBad(seasonForm) || busy} onClick={() => { void saveSeason(); }}>
                                {busy ? t('common.loading') : t('common.save')}
                            </button>
                            <button type="button" className="btn btn--ghost" onClick={() => setSeasonForm(null)}>{t('common.cancel')}</button>
                        </div>
                    </div>
                ) : null}
            </Panel>

            {newSeason && current ? (
                <Panel title={t('groupsScreen.newSeason.title')} hint={t('groupsScreen.newSeason.hint', { from: current.Name })}>
                    <div className="formstack" data-testid="season-new-form">
                        {seasonFields(newSeason, setNs, 'ns')}
                        <div className="formrow">
                            <label>
                                <input type="checkbox" checked={newSeason.move} data-testid="season-new-move" onChange={(e) => setNs({ move: e.target.checked })} />
                                {' '}{t('groupsScreen.newSeason.moveByAge')}
                            </label>
                        </div>
                        <p className="panel__hint">{t('groupsScreen.newSeason.moveByAgeHint')}</p>
                        {seasonBad(newSeason) ? <p className="panel__hint">{t('groupsScreen.season.bad')}</p> : null}
                        <div className="actionrow">
                            <button type="button" className="btn" data-testid="season-new-preview-button" disabled={seasonBad(newSeason) || busy} onClick={() => { void runPreview(); }}>
                                {busy ? t('common.loading') : t('groupsScreen.newSeason.preview')}
                            </button>
                            <button type="button" className="btn btn--ghost" onClick={() => { setNewSeason(null); setPreview(null); }}>{t('common.cancel')}</button>
                        </div>
                    </div>

                    {preview ? (
                        <div className="formstack" data-testid="season-new-preview" style={{ marginTop: 16 }}>
                            <Notice kind="info">{t('groupsScreen.newSeason.nothingYet')}</Notice>
                            <h3 className="panel__subtitle">
                                {t('groupsScreen.newSeason.previewTitle', { from: preview.season?.FromName ?? current.Name, to: preview.season?.Name ?? newSeason.name })}
                            </h3>
                            <p className="panel__hint">
                                {t('groupsScreen.newSeason.previewDates', { from: formatDay(preview.season?.StartDate ?? newSeason.start), to: formatDay(preview.season?.EndDate ?? newSeason.end) })}
                                <br />
                                {Number(preview.season?.MoveByAge ?? 0) === 1
                                    ? t('groupsScreen.newSeason.shift', { n: preview.season?.YearsShift ?? 1 })
                                    : t('groupsScreen.newSeason.noShift', { n: preview.season?.YearsShift ?? 1 })}
                            </p>

                            <h3 className="panel__subtitle">{t('groupsScreen.newSeason.groupsTitle', { n: preview.groups.length })}</h3>
                            {preview.groups.length === 0 ? <EmptyState>{t('groupsScreen.newSeason.noGroups')}</EmptyState> : (
                                <div className="tablewrap">
                                    <table className="table" data-testid="season-new-groups">
                                        <thead>
                                            <tr>
                                                <th>{t('groupsScreen.col.name')}</th><th>{t('groupsScreen.col.sport')}</th>
                                                <th>{t('groupsScreen.newSeason.col.born')}</th><th className="table__num">{t('groupsScreen.newSeason.col.members')}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {preview.groups.map((g) => (
                                                <tr key={g.OldGroupID}>
                                                    <td><strong>{g.Name}</strong></td>
                                                    <td>{g.Sport || '—'}</td>
                                                    <td title={`${formatDay(g.BornFrom)} – ${formatDay(g.BornTo)}`}>{bornText(g.BornFrom, g.BornTo)}</td>
                                                    <td className="table__num">{g.Members}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            <h3 className="panel__subtitle">{t('groupsScreen.newSeason.movesTitle', { n: preview.moves.length })}</h3>
                            {preview.moves.length === 0 ? <EmptyState>{t('groupsScreen.newSeason.noMoves')}</EmptyState> : (
                                <>
                                    <p className="panel__hint">{t('groupsScreen.newSeason.movesSummary', { up: ups, stay: preview.moves.length - ups })}</p>
                                    <div className="tablewrap">
                                        <table className="table" data-testid="season-new-moves">
                                            <thead>
                                                <tr>
                                                    <th className="table__num">{t('groupsScreen.newSeason.col.no')}</th><th>{t('groupsScreen.newSeason.col.member')}</th>
                                                    <th>{t('groupsScreen.newSeason.col.birth')}</th><th>{t('groupsScreen.newSeason.col.fromGroup')}</th>
                                                    <th /><th>{t('groupsScreen.newSeason.col.toGroup')}</th><th>{t('groupsScreen.newSeason.col.what')}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {preview.moves.map((m, i) => (
                                                    <tr key={`${String(m.MemberID)}-${String(i)}`} data-kind={m.Kind}>
                                                        <td className="table__num">{m.MemberNo}</td>
                                                        <td>{fullName(m)}</td>
                                                        <td>{formatDay(m.BirthDate)}</td>
                                                        <td>{m.FromGroup || '—'}</td>
                                                        <td aria-hidden="true">→</td>
                                                        <td>{m.Kind === 'up' ? <strong>{m.ToGroup || '—'}</strong> : (m.ToGroup || '—')}</td>
                                                        <td>
                                                            {m.Kind === 'up' ? <Badge tone="primary">{t('groupsScreen.newSeason.up')}</Badge> : <Badge tone={m.Reason ? 'warning' : 'neutral'}>{t('groupsScreen.newSeason.stay')}</Badge>}
                                                            {m.Reason ? <span className="table__muted"> {REASON_KEY[m.Reason] ? t(REASON_KEY[m.Reason]) : m.Reason}</span> : null}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}

                            <div className="actionrow">
                                <ActionButton
                                    label={t('groupsScreen.newSeason.apply')}
                                    look="btn"
                                    testid="season-new-apply"
                                    confirm={{
                                        title: t('groupsScreen.newSeason.applyTitle', { name: newSeason.name.trim() }),
                                        body: t('groupsScreen.newSeason.applyBody', { groups: preview.groups.length, members: preview.moves.length }),
                                        okLabel: t('groupsScreen.newSeason.apply'),
                                    }}
                                    run={() => svc.seasonNew(clubID, newSeasonInput(newSeason))}
                                    onDone={() => {
                                        setNote({ kind: 'success', text: t('groupsScreen.newSeason.applied', { name: newSeason.name.trim() }) });
                                        setNewSeason(null); setPreview(null); setPicked(null);
                                        void detail.reload();
                                    }}
                                />
                            </div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {season ? (
                <Panel title={t('groupsScreen.group.title', { season: season.Name })} count={groups.length} hint={t('groupsScreen.group.hint')}>
                    <div data-testid="groups-table">
                        <DataTable
                            columns={columns}
                            rows={groups}
                            rowKey={(g) => g.GroupID}
                            loading={loading}
                            emptyMessage={t('groupsScreen.group.none')}
                            csvName={`grupe-${club.Slug}-${season.Name.replace(/[^0-9A-Za-z]+/g, '-')}.csv`}
                        />
                    </div>

                    {!off && !groupForm && !coachForm ? (
                        <div className="actionrow">
                            <button type="button" className="btn" data-testid="group-add" onClick={() => openGroup(null)}>{t('groupsScreen.group.add')}</button>
                        </div>
                    ) : null}

                    {groupForm ? (
                        <div className="formstack" data-testid="group-form">
                            <h3 className="panel__subtitle">{groupForm.id ? t('groupsScreen.group.editTitle', { group: groupForm.name }) : t('groupsScreen.group.add')}</h3>
                            {sections.length === 0 ? <Notice kind="warning">{t('groupsScreen.group.noSections')}</Notice> : null}
                            <div className="formgrid">
                                <Field label={t('groupsScreen.col.name')} htmlFor="gf-name">
                                    <input id="gf-name" className="input" maxLength={60} placeholder="U11" value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} />
                                </Field>
                                <Field label={t('groupsScreen.col.sport')} htmlFor="gf-section">
                                    <select id="gf-section" className="input input--select" value={groupForm.sectionID} onChange={(e) => setGroupForm({ ...groupForm, sectionID: e.target.value })}>
                                        {!Number(groupForm.sectionID) ? <option value="">—</option> : null}
                                        {sections.filter((s) => Number(s.Active) === 1 || String(s.SectionID) === groupForm.sectionID)
                                            .map((s) => <option key={s.SectionID} value={s.SectionID}>{s.Sport}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('groupsScreen.col.place')} htmlFor="gf-place">
                                    <select id="gf-place" className="input input--select" value={groupForm.placeID} onChange={(e) => setGroupForm({ ...groupForm, placeID: e.target.value })}>
                                        <option value="0">{t('groupsScreen.group.noPlace')}</option>
                                        {places.filter((p) => Number(p.Active) === 1 || String(p.PlaceID) === groupForm.placeID)
                                            .map((p) => <option key={p.PlaceID} value={p.PlaceID}>{p.Name}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('groupsScreen.group.bornFrom')} htmlFor="gf-from">
                                    <input id="gf-from" className="input" type="date" value={groupForm.bornFrom} onChange={(e) => setGroupForm({ ...groupForm, bornFrom: e.target.value })} />
                                </Field>
                                <Field label={t('groupsScreen.group.bornTo')} htmlFor="gf-to">
                                    <input id="gf-to" className="input" type="date" value={groupForm.bornTo} onChange={(e) => setGroupForm({ ...groupForm, bornTo: e.target.value })} />
                                </Field>
                            </div>
                            <div className="formrow">
                                <label><input type="checkbox" id="gf-takes" checked={groupForm.takesNew} onChange={(e) => setGroupForm({ ...groupForm, takesNew: e.target.checked })} /> {t('groupsScreen.group.takesNew')}</label>
                                {groupForm.id ? (
                                    <label><input type="checkbox" id="gf-active" checked={groupForm.active} onChange={(e) => setGroupForm({ ...groupForm, active: e.target.checked })} /> {t('groupsScreen.group.active')}</label>
                                ) : null}
                            </div>
                            <p className="panel__hint">{t('groupsScreen.group.bornHint')}</p>
                            {groupBad ? <p className="panel__hint">{groupBad}</p> : null}
                            <div className="actionrow">
                                <button type="button" className="btn" data-testid="group-save" disabled={Boolean(groupBad) || busy} onClick={() => { void saveGroup(); }}>
                                    {busy ? t('common.loading') : t('common.save')}
                                </button>
                                <button type="button" className="btn btn--ghost" onClick={() => setGroupForm(null)}>{t('common.cancel')}</button>
                            </div>
                        </div>
                    ) : null}

                    {coachForm && coachGroup ? (
                        <div className="formstack" data-testid="group-coaches">
                            <h3 className="panel__subtitle">{t('groupsScreen.coach.title', { group: coachGroup.Name })}</h3>
                            {people.length === 0 ? <Notice kind="warning">{t('groupsScreen.coach.noPeople')}</Notice> : (
                                <table className="table">
                                    <thead><tr><th>{t('groupsScreen.coach.person')}</th><th>{t('common.role')}</th><th>{t('groupsScreen.coach.inGroup')}</th></tr></thead>
                                    <tbody>
                                        {people.map((p) => (
                                            <tr key={p.ClubRoleID}>
                                                <td>{fullName(p) || p.Email}</td>
                                                <td>{t(`roles.role.${p.Role}`)}</td>
                                                <td>
                                                    <select
                                                        className="input input--select" style={{ width: 'auto' }} value={coachForm.picks[p.ClubRoleID] ?? ''}
                                                        aria-label={t('groupsScreen.coach.inGroup')} data-testid={`coach-kind-${String(p.ClubRoleID)}`}
                                                        onChange={(e) => setCoachForm({ ...coachForm, picks: { ...coachForm.picks, [p.ClubRoleID]: e.target.value as CoachKind } })}
                                                    >
                                                        <option value="">{t('groupsScreen.coach.notInGroup')}</option>
                                                        <option value="main">{t('groupsScreen.coach.main')}</option>
                                                        <option value="assistant">{t('groupsScreen.coach.assistant')}</option>
                                                    </select>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                            <p className="panel__hint">
                                {t('groupsScreen.coach.hint')} <Link to="/club/roles">{t('menu.roles')}</Link>
                            </p>
                            <div className="actionrow">
                                <button type="button" className="btn" data-testid="group-coaches-save" disabled={busy || people.length === 0} onClick={() => { void saveCoaches(); }}>
                                    {busy ? t('common.loading') : t('common.save')}
                                </button>
                                <button type="button" className="btn btn--ghost" onClick={() => setCoachForm(null)}>{t('common.cancel')}</button>
                            </div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}
        </div>
    );
};
