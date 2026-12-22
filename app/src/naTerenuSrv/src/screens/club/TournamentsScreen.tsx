import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
    useTournamentsService, TOURNAMENT_EVENT_KINDS, TOURNAMENT_FORMATS, type ClubTournamentsAnswer, type TournamentDetail, type TournamentEntryRow,
    type TournamentEventDetail, type TournamentEventKind, type TournamentEventRow, type TournamentFormat, type TournamentJoinScope, type TournamentMatchRow,
    type TournamentScheduleRow, type TournamentStatus,
} from '@library/services/tournamentsService';
import type { BookingClash } from '@library/services/bookingsService';
import type { MatchResultKind } from '@library/services/ladderService';
import { formatEur } from '@library/services/feesService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, formatDate, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useTournamentsFileService } from '@/services/tournamentsFileService';
import { isReadOnly } from '@/utils/readOnly';
import { clashLine } from './bookingsUi';

/**
 * TURNIRI (/club/tournaments; PLAN §4.21; task 74), the board: THE WHOLE TOURNAMENT.
 *   * Turniri: each tournament with its sport, days, events, entries and disputes; Novi turnir / Uredi (the president and the
 *     secretary: TournamentSave, audited) -- the name, the racket section, the days, a match's length on the court, a note; Objavi
 *     (the members see it and enter), Završi, Otkaži turnir (every event still to play cancelled, the fees back, the courts freed);
 *   * a tournament: its events (Nova disciplina / Uredi: singles or doubles, who may enter -- every member or chosen groups, an age
 *     limit by the date of birth --, the largest field, the entry deadline, the fee as an `event_fee` charge or none, the format:
 *     knockout, round robin, groups then knockout), the order of play of every day, and its PDF;
 *   * an event: the entries (Dodaj prijavu -- a member or a GUEST BY NAME, a doubles pair --, Povuci with a reason until the draw), the
 *     seeds (by hand or from a ladder), Zatvori prijave, ŽDRIJEB (made by the API with a kept random seed; again until the first result),
 *     the knockout after the groups, the draw's PDF; every match with Raspored (a court and a time, or "ne prije": the match holds the
 *     court through task 70's blocks; a member's booking in the way is offered for cancelling, the rest is refused) and Rezultat (task
 *     73's form; the board's result holds at once, a player's waiting one is confirmed here); the groups' tables.
 * Members enter, see the draw and enter results in the app ("Moje" › Turniri); the court side in "Klub" › Turniri. THE API DECIDES
 * who may do what (my.CanEdit) and sends names only. The feature `tournaments` must be on.
 */
interface TournamentDraft { TournamentID: number; SectionID: number; Name: string; StartDate: string; EndDate: string; MatchMinutes: string; Note: string; Status: TournamentStatus }
interface EventDraft {
    TournamentEventID: number; Name: string; Kind: TournamentEventKind; JoinScope: TournamentJoinScope; GroupIDs: number[]; BornFrom: string; BornTo: string;
    MaxEntries: string; EntryDeadline: string; Fee: string; Format: TournamentFormat; GroupCount: string; Advance: string;
}
type ClubTournament = ClubTournamentsAnswer['tournaments'][number];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const intOf = (s: string): number => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);
const within = (n: number, lo: number, hi: number): boolean => Number.isInteger(n) && n >= lo && n <= hi;
/** "12,50" / "12.5" / "12" -> 1250 cents; '' -> 0; anything else NaN */
const centsOf = (s: string): number => {
    const v = s.trim().replace(/\s|€/g, '').replace(',', '.');
    if (v === '') return 0;
    return /^\d{1,4}(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : NaN;
};
/** "6:4 6:3" -> [[6,4],[6,3]] (the API checks it again: MatchScoreCheck); `min` sets at least ('retired' may have one). */
const setsOf = (text: string, min = 2): number[][] | null => {
    const parts = text.trim().split(/[\s,;]+/).filter(Boolean);
    if (parts.length < min || parts.length > 3) return null;
    const out: number[][] = [];
    for (const p of parts) { const m = /^(\d{1,2})\s*[:\-/]\s*(\d{1,2})$/.exec(p); if (!m) return null; out.push([Number(m[1]), Number(m[2])]); }
    return out;
};
/** The tournament's days, 'YYYY-MM-DD' each (at most 31). */
const daysOf = (start: string, end: string): string[] => {
    if (!DAY_RE.test(start) || !DAY_RE.test(end) || end < start) return [];
    const out: string[] = [];
    let d = Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)));
    for (let i = 0; i < 31; i++) {
        const day = new Date(d).toISOString().slice(0, 10);
        out.push(day);
        if (day >= end) break;
        d += 86400000;
    }
    return out;
};
/** The 15-minute grid of a day's order of play, 07:00-22:45. */
const TIMES: string[] = Array.from({ length: 64 }, (_, i) => `${String(7 + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);
const dayWords = (day: string): string => (DAY_RE.test(day) ? `${String(Number(day.slice(8, 10)))}.${String(Number(day.slice(5, 7)))}.${day.slice(0, 4)}.` : day);

/** A knockout round's name as the PDF writes it (tournamentRules.ts roundNameHr) in the reader's words. */
const roundTitle = (m: Pick<TournamentMatchRow, 'Stage' | 'GroupNo' | 'Round'>, rounds: number, t: TFunction): string => {
    if (m.Stage === 'group') return t('tournaments.round.group', { g: String.fromCharCode(64 + Number(m.GroupNo)), r: Number(m.Round) });
    const left = rounds - Number(m.Round);
    if (left === 0) return t('tournaments.round.final');
    if (left === 1) return t('tournaments.round.semi');
    if (left === 2) return t('tournaments.round.quarter');
    return t('tournaments.round.n', { n: Number(m.Round) });
};
/** A side as the draw's PDF writes it: the name with the seed, "slobodan prolaz", the place while not known "A1 (čeka)". */
const sideOf = (m: Pick<TournamentMatchRow, 'Name1' | 'Name2' | 'Seed1' | 'Seed2' | 'Label1' | 'Label2' | 'Status'>, side: 1 | 2, t: TFunction): string => {
    const name = side === 1 ? m.Name1 : m.Name2;
    const seed = Number(side === 1 ? m.Seed1 : m.Seed2) || 0;
    if (name) return seed > 0 ? `${name} (${String(seed)})` : name;
    if (m.Status === 'bye') return t('tournaments.bye');
    const label = side === 1 ? m.Label1 : m.Label2;
    return label ? t('tournaments.waitingFor', { label }) : t('tournaments.waiting');
};
const entryName = (e: Pick<TournamentEntryRow, 'Name' | 'PartnerName'>): string => (e.PartnerName ? `${e.Name} / ${e.PartnerName}` : e.Name);

export const TournamentsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useTournamentsService();
    const files = useTournamentsFileService();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;

    const [data, setData] = useState<ClubTournamentsAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [tDraft, setTDraft] = useState<TournamentDraft | null>(null);
    const [eDraft, setEDraft] = useState<EventDraft | null>(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [openT, setOpenT] = useState(0);
    const [detail, setDetail] = useState<TournamentDetail | null>(null);
    const [openE, setOpenE] = useState(0);
    const [ev, setEv] = useState<TournamentEventDetail | null>(null);
    const [pdfDay, setPdfDay] = useState('');
    const [reason, setReason] = useState('');
    const [waive, setWaive] = useState(false);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.club(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    const loadT = useCallback(async (id: number) => {
        if (!id) { setDetail(null); return; }
        const r = await svc.get(id);
        setDetail(r.success && r.data ? r.data : null);
        if (!r.success) setError(r.error ?? t('common.error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const loadE = useCallback(async (id: number) => {
        if (!id) { setEv(null); return; }
        const r = await svc.event(id);
        setEv(r.success && r.data ? r.data : null);
        if (!r.success) setError(r.error ?? t('common.error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => { setOpenE(0); setPdfDay(''); void loadT(openT); }, [openT, loadT]);
    useEffect(() => { void loadE(openE); }, [openE, loadE]);
    const reloadAll = () => { void load(); void loadT(openT); void loadE(openE); };

    const canEdit = !readOnly && Number(data?.my.CanEdit) === 1;
    const referee = !readOnly && Number(data?.my.Referee) === 1;

    // ---- a tournament's form (TournamentSave; tournamentRules.ts tournamentRefusal, said where it belongs; the API checks again: 118126)
    const openTForm = (x: ClubTournament | null) => {
        setFormError(null);
        setTDraft(x ? {
            TournamentID: x.TournamentID, SectionID: Number(x.SectionID), Name: x.Name, StartDate: x.StartDate, EndDate: x.EndDate,
            MatchMinutes: String(x.MatchMinutes), Note: x.Note ?? '', Status: x.Status,
        } : {
            TournamentID: 0, SectionID: data?.sections.length === 1 ? Number(data.sections[0].SectionID) : 0, Name: '', StartDate: '', EndDate: '',
            MatchMinutes: '90', Note: '', Status: 'draft',
        });
    };
    const tWhy = (d: TournamentDraft): string | null => {
        if (d.Name.trim().length < 2 || d.Name.trim().length > 80) return t('tournaments.form.nameShort');
        if (!d.SectionID) return t('tournaments.form.pickSport');
        if (!DAY_RE.test(d.StartDate) || !DAY_RE.test(d.EndDate) || d.EndDate < d.StartDate || daysOf(d.StartDate, d.EndDate).slice(-1)[0] !== d.EndDate) return t('tournaments.form.daysBad');
        const mm = intOf(d.MatchMinutes);
        if (!within(mm, 30, 240) || mm % 15 !== 0) return t('tournaments.form.minutesBad');
        if (d.Note.trim().length > 300) return t('tournaments.form.noteLong');
        return null;
    };
    const tBody = (d: { SectionID: number; Name: string; StartDate: string; EndDate: string; MatchMinutes: number | string; Note: string; Status: TournamentStatus }) => ({
        SectionID: Number(d.SectionID), Name: d.Name.trim(), StartDate: d.StartDate, EndDate: d.EndDate, MatchMinutes: Number(d.MatchMinutes), Note: (d.Note ?? '').trim(), Status: d.Status,
    });
    const saveT = async (d: TournamentDraft) => {
        setSaving(true);
        const r = await svc.save(clubID, tBody(d), d.TournamentID);
        setSaving(false);
        if (r.success && r.data) {
            setTDraft(null); setFormError(null); setNote(t('tournaments.form.saved', { name: d.Name.trim() }));
            if (!d.TournamentID) setOpenT(Number(r.data.TournamentID));
            reloadAll();
        } else setFormError(r.error ?? t('common.error'));
    };

    // ---- an event's form (TournamentEventSave; eventRefusal; the API checks again: 118129)
    const openEForm = (x: TournamentEventRow | null) => {
        setFormError(null);
        setEDraft(x ? {
            TournamentEventID: x.TournamentEventID, Name: x.Name, Kind: x.Kind, JoinScope: x.JoinScope,
            GroupIDs: String(x.GroupIDs ?? '').split(',').map(Number).filter((n) => n > 0), BornFrom: x.BornFrom ?? '', BornTo: x.BornTo ?? '',
            MaxEntries: String(x.MaxEntries), EntryDeadline: x.EntryDeadline, Fee: Number(x.FeeCents) > 0 ? (Number(x.FeeCents) / 100).toFixed(2).replace('.', ',') : '',
            Format: x.Format, GroupCount: String(x.GroupCount || 2), Advance: String(x.Advance || 2),
        } : {
            TournamentEventID: 0, Name: '', Kind: 'singles', JoinScope: 'all', GroupIDs: [], BornFrom: '', BornTo: '', MaxEntries: '16',
            EntryDeadline: detail?.tournament.StartDate ?? '', Fee: '', Format: 'knockout', GroupCount: '2', Advance: '2',
        });
    };
    const eWhy = (d: EventDraft): string | null => {
        const n = intOf(d.MaxEntries); const gc = intOf(d.GroupCount); const adv = intOf(d.Advance);
        if (d.Name.trim().length < 2 || d.Name.trim().length > 60) return t('tournaments.event.nameShort');
        if (d.JoinScope === 'groups' && (d.GroupIDs.length === 0 || d.GroupIDs.length > 20)) return t('tournaments.event.pickGroups');
        if ((d.BornFrom && !DAY_RE.test(d.BornFrom)) || (d.BornTo && !DAY_RE.test(d.BornTo)) || (d.BornFrom && d.BornTo && d.BornTo < d.BornFrom)) return t('tournaments.event.bornBad');
        if (!within(n, 2, 64)) return t('tournaments.event.fieldBad');
        if (!DAY_RE.test(d.EntryDeadline) || (detail && d.EntryDeadline > detail.tournament.EndDate)) return t('tournaments.event.deadlineBad');
        const fee = centsOf(d.Fee);
        if (!Number.isInteger(fee) || fee < 0 || fee > 100000) return t('tournaments.event.feeBad');
        if (d.Format === 'roundrobin' && !within(n, 3, 8)) return t('tournaments.event.roundRobinBad');
        if (d.Format === 'groups_knockout' && (!within(gc, 2, 8) || !within(adv, 1, 2) || n < gc * 3 || n > gc * 8)) return t('tournaments.event.groupsBad');
        return null;
    };
    const saveE = async (d: EventDraft) => {
        if (!detail) return;
        setSaving(true);
        const r = await svc.eventSave(detail.tournament.TournamentID, {
            Name: d.Name.trim(), Kind: d.Kind, JoinScope: d.JoinScope, GroupIDs: d.JoinScope === 'groups' ? d.GroupIDs : [], BornFrom: d.BornFrom || null, BornTo: d.BornTo || null,
            MaxEntries: intOf(d.MaxEntries), EntryDeadline: d.EntryDeadline, FeeCents: centsOf(d.Fee), Format: d.Format,
            ...(d.Format === 'groups_knockout' ? { GroupCount: intOf(d.GroupCount), Advance: intOf(d.Advance) } : {}),
        }, d.TournamentEventID);
        setSaving(false);
        if (r.success && r.data) {
            setEDraft(null); setFormError(null); setNote(t('tournaments.event.saved', { name: d.Name.trim() }));
            if (!d.TournamentEventID) setOpenE(Number(r.data.TournamentEventID));
            reloadAll();
        } else setFormError(r.error ?? t('common.error'));
    };

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const statusBadge = (s: TournamentStatus) => (
        <Badge tone={s === 'published' ? 'success' : s === 'cancelled' ? 'danger' : 'neutral'}>{t(`tournaments.status.${s}`)}</Badge>
    );
    const openTournament = data?.tournaments.find((x) => x.TournamentID === openT) ?? null;
    const groupsOf = (sectionID: number) => (data?.groups ?? []).filter((g) => !g.SectionID || Number(g.SectionID) === sectionID);

    return (
        <div className="page" data-testid="tournaments-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            {data && readOnly ? <Notice kind="info">{t('tournaments.readOnlyConsole')}</Notice> : null}

            {data ? (
                <Panel title={t('tournaments.title')} count={data.tournaments.length} hint={t('tournaments.hint')}>
                    {data.sections.length === 0 ? <Notice kind="info">{t('tournaments.noSection')}</Notice> : null}
                    {data.tournaments.length === 0 ? <EmptyState>{t('tournaments.none')}</EmptyState> : (
                        <table className="table" data-testid="tournaments-list">
                            <thead><tr>
                                <th>{t('tournaments.name')}</th><th>{t('tournaments.sport')}</th><th>{t('tournaments.days')}</th><th>{t('tournaments.events')}</th>
                                <th>{t('tournaments.entries')}</th><th>{t('tournaments.statusLabel')}</th><th />
                            </tr></thead>
                            <tbody>
                                {data.tournaments.map((x) => (
                                    <tr key={x.TournamentID} data-testid={`tournaments-row-${String(x.TournamentID)}`}>
                                        <td><button type="button" className="linkbtn" onClick={() => setOpenT(openT === x.TournamentID ? 0 : x.TournamentID)}
                                            data-testid={`tournaments-open-${String(x.TournamentID)}`}>{x.Name}</button>
                                            {Number(x.Today) > 0 ? <div className="table__muted">{t('tournaments.todayN', { n: Number(x.Today) })}</div> : null}</td>
                                        <td>{x.Sport}</td>
                                        <td>{x.StartDate === x.EndDate ? formatDate(x.StartDate) : `${formatDate(x.StartDate)} – ${formatDate(x.EndDate)}`}</td>
                                        <td>{Number(x.Events)}</td>
                                        <td>{Number(x.Entries)}{Number(x.Disputes) > 0 ? <> <Badge tone="danger">{t('tournaments.disputesN', { n: Number(x.Disputes) })}</Badge></> : null}</td>
                                        <td>{statusBadge(x.Status)}</td>
                                        <td>{canEdit && x.Status !== 'cancelled' ? <button type="button" className="btn btn--ghost" onClick={() => openTForm(x)} data-testid={`tournaments-edit-${String(x.TournamentID)}`}>{t('tournaments.edit')}</button> : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {canEdit && !tDraft && data.sections.length > 0 ? <div className="actionrow"><button type="button" className="btn" onClick={() => openTForm(null)} data-testid="tournaments-add">{t('tournaments.add')}</button></div> : null}
                    {tDraft ? (
                        <div className="formstack" data-testid="tournaments-form">
                            <h3 className="panel__subtitle">{tDraft.TournamentID ? t('tournaments.form.editTitle', { name: tDraft.Name }) : t('tournaments.add')}</h3>
                            <div className="formgrid">
                                <Field label={t('tournaments.name')} htmlFor="tn-name">
                                    <input id="tn-name" className="input" maxLength={80} placeholder={t('tournaments.form.namePlaceholder')} value={tDraft.Name} data-testid="tournaments-form-name"
                                        onChange={(e) => setTDraft({ ...tDraft, Name: e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.sport')} htmlFor="tn-sport">
                                    <select id="tn-sport" className="input input--select" value={tDraft.SectionID} data-testid="tournaments-form-sport"
                                        onChange={(e) => setTDraft({ ...tDraft, SectionID: Number(e.target.value) })}>
                                        <option value={0}>—</option>
                                        {data.sections.map((s) => <option key={s.SectionID} value={s.SectionID}>{s.Sport}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('tournaments.form.start')} htmlFor="tn-start">
                                    <input id="tn-start" type="date" className="input" value={tDraft.StartDate} data-testid="tournaments-form-start"
                                        onChange={(e) => setTDraft({ ...tDraft, StartDate: e.target.value, EndDate: tDraft.EndDate && tDraft.EndDate >= e.target.value ? tDraft.EndDate : e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.form.end')} htmlFor="tn-end">
                                    <input id="tn-end" type="date" className="input" value={tDraft.EndDate} data-testid="tournaments-form-end"
                                        onChange={(e) => setTDraft({ ...tDraft, EndDate: e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.form.minutes')} htmlFor="tn-minutes">
                                    <input id="tn-minutes" className="input" inputMode="numeric" value={tDraft.MatchMinutes} data-testid="tournaments-form-minutes"
                                        onChange={(e) => setTDraft({ ...tDraft, MatchMinutes: e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.form.note')} htmlFor="tn-note">
                                    <input id="tn-note" className="input" maxLength={300} value={tDraft.Note} data-testid="tournaments-form-note"
                                        onChange={(e) => setTDraft({ ...tDraft, Note: e.target.value })} />
                                </Field>
                            </div>
                            <div className="panel__hint">{t('tournaments.form.hint')}</div>
                            {formError ? <Notice kind="error">{formError}</Notice> : null}
                            {tWhy(tDraft) ? <div className="panel__hint" data-testid="tournaments-form-why">{tWhy(tDraft)}</div> : null}
                            <div className="actionrow">
                                <button type="button" className="btn" disabled={saving || !!tWhy(tDraft)} onClick={() => { void saveT(tDraft); }} data-testid="tournaments-form-save">{t('tournaments.form.save')}</button>
                                <button type="button" className="btn btn--ghost" onClick={() => setTDraft(null)}>{t('common.cancel')}</button>
                            </div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {detail && openT && data ? (
                <Panel title={detail.tournament.Name} hint={`${detail.tournament.Sport} · ${detail.tournament.StartDate === detail.tournament.EndDate ? formatDate(detail.tournament.StartDate)
                    : `${formatDate(detail.tournament.StartDate)} – ${formatDate(detail.tournament.EndDate)}`} · ${t('tournaments.minutesLine', { n: Number(detail.tournament.MatchMinutes) })}`}
                    actions={statusBadge(detail.tournament.Status)}>
                    {detail.tournament.Note ? <div className="panel__hint">«{detail.tournament.Note}»</div> : null}
                    {canEdit && openTournament ? (
                        <div className="actionrow" data-testid="tournament-actions">
                            {detail.tournament.Status === 'draft' ? (
                                <ActionButton label={t('tournaments.publish')} look="btn" testid="tournament-publish"
                                    confirm={{ title: t('tournaments.publishTitle', { name: detail.tournament.Name }), body: t('tournaments.publishBody'), okLabel: t('tournaments.publish') }}
                                    run={async () => {
                                        const r = await svc.save(clubID, tBody({ ...openTournament, Status: 'published' }), openT);
                                        if (r.success) setNote(t('tournaments.published', { name: detail.tournament.Name }));
                                        return r;
                                    }}
                                    onDone={reloadAll} />
                            ) : null}
                            {detail.tournament.Status === 'published' ? (
                                <ActionButton label={t('tournaments.finish')} look="ghost" testid="tournament-finish"
                                    confirm={{ title: t('tournaments.finishTitle', { name: detail.tournament.Name }), body: t('tournaments.finishBody'), okLabel: t('tournaments.finish') }}
                                    run={async () => svc.save(clubID, tBody({ ...openTournament, Status: 'finished' }), openT)}
                                    onDone={reloadAll} />
                            ) : null}
                            {detail.tournament.Status === 'draft' || detail.tournament.Status === 'published' ? (
                                <ActionButton label={t('tournaments.cancel')} look="ghost" tone="danger" testid="tournament-cancel"
                                    confirm={{ title: t('tournaments.cancelTitle', { name: detail.tournament.Name }), body: t('tournaments.cancelBody'), okLabel: t('tournaments.cancel') }}
                                    run={async () => svc.save(clubID, tBody({ ...openTournament, Status: 'cancelled' }), openT)}
                                    onDone={reloadAll} />
                            ) : null}
                        </div>
                    ) : null}

                    <h3 className="panel__subtitle">{t('tournaments.event.title')}</h3>
                    {detail.events.length === 0 ? <EmptyState>{t('tournaments.event.none')}</EmptyState> : (
                        <table className="table" data-testid="tournament-events">
                            <thead><tr>
                                <th>{t('tournaments.event.name')}</th><th>{t('tournaments.event.kindLabel')}</th><th>{t('tournaments.event.formatLabel')}</th>
                                <th>{t('tournaments.event.field')}</th><th>{t('tournaments.event.deadline')}</th><th>{t('tournaments.event.fee')}</th><th>{t('tournaments.statusLabel')}</th><th />
                            </tr></thead>
                            <tbody>
                                {detail.events.map((x) => (
                                    <tr key={x.TournamentEventID} data-testid={`tournament-event-${String(x.TournamentEventID)}`}>
                                        <td><button type="button" className="linkbtn" onClick={() => setOpenE(openE === x.TournamentEventID ? 0 : x.TournamentEventID)}
                                            data-testid={`tournament-event-open-${String(x.TournamentEventID)}`}>{x.Name}</button>
                                            {x.WinnerName ? <div className="table__muted">{t('tournaments.event.winner', { name: x.WinnerName })}</div> : null}</td>
                                        <td>{t(`tournaments.kind.${x.Kind}`)}</td>
                                        <td>{t(`tournaments.format.${x.Format}`)}</td>
                                        <td>{t('tournaments.event.fieldLine', { n: Number(x.Entries), max: Number(x.MaxEntries) })}{Number(x.Waiting) > 0 ? <div className="table__muted">{t('tournaments.event.waitingN', { n: Number(x.Waiting) })}</div> : null}</td>
                                        <td>{formatDate(x.EntryDeadline)}</td>
                                        <td>{Number(x.FeeCents) > 0 ? formatEur(Number(x.FeeCents)) : t('tournaments.event.noFee')}</td>
                                        <td><Badge tone={x.Status === 'open' ? 'success' : x.Status === 'cancelled' ? 'danger' : 'neutral'}>{t(`tournaments.eventStatus.${x.Status}`)}</Badge></td>
                                        <td>{canEdit && x.Status !== 'cancelled' && x.Status !== 'finished' ? <button type="button" className="btn btn--ghost" onClick={() => openEForm(x)} data-testid={`tournament-event-edit-${String(x.TournamentEventID)}`}>{t('tournaments.edit')}</button> : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {canEdit && !eDraft && detail.tournament.Status !== 'cancelled' && detail.tournament.Status !== 'finished' ? (
                        <div className="actionrow"><button type="button" className="btn" onClick={() => openEForm(null)} data-testid="tournament-event-add">{t('tournaments.event.add')}</button></div>
                    ) : null}
                    {eDraft ? (
                        <div className="formstack" data-testid="tournament-event-form">
                            <h3 className="panel__subtitle">{eDraft.TournamentEventID ? t('tournaments.form.editTitle', { name: eDraft.Name }) : t('tournaments.event.add')}</h3>
                            <div className="formgrid">
                                <Field label={t('tournaments.event.name')} htmlFor="te-name">
                                    <input id="te-name" className="input" maxLength={60} placeholder={t('tournaments.event.namePlaceholder')} value={eDraft.Name} data-testid="tournament-event-form-name"
                                        onChange={(e) => setEDraft({ ...eDraft, Name: e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.event.kindLabel')} htmlFor="te-kind">
                                    <select id="te-kind" className="input input--select" value={eDraft.Kind} data-testid="tournament-event-form-kind"
                                        onChange={(e) => setEDraft({ ...eDraft, Kind: e.target.value as TournamentEventKind })}>
                                        {TOURNAMENT_EVENT_KINDS.map((k) => <option key={k} value={k}>{t(`tournaments.kind.${k}`)}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('tournaments.event.scope')} htmlFor="te-scope">
                                    <select id="te-scope" className="input input--select" value={eDraft.JoinScope} data-testid="tournament-event-form-scope"
                                        onChange={(e) => setEDraft({ ...eDraft, JoinScope: e.target.value as TournamentJoinScope })}>
                                        <option value="all">{t('tournaments.event.scope_all')}</option>
                                        <option value="groups">{t('tournaments.event.scope_groups')}</option>
                                    </select>
                                </Field>
                                <Field label={t('tournaments.event.bornFrom')} htmlFor="te-from">
                                    <input id="te-from" type="date" className="input" value={eDraft.BornFrom} data-testid="tournament-event-form-born-from"
                                        onChange={(e) => setEDraft({ ...eDraft, BornFrom: e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.event.bornTo')} htmlFor="te-to">
                                    <input id="te-to" type="date" className="input" value={eDraft.BornTo} data-testid="tournament-event-form-born-to"
                                        onChange={(e) => setEDraft({ ...eDraft, BornTo: e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.event.fieldMax')} htmlFor="te-max">
                                    <input id="te-max" className="input" inputMode="numeric" value={eDraft.MaxEntries} data-testid="tournament-event-form-max"
                                        onChange={(e) => setEDraft({ ...eDraft, MaxEntries: e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.event.deadline')} htmlFor="te-deadline">
                                    <input id="te-deadline" type="date" className="input" value={eDraft.EntryDeadline} data-testid="tournament-event-form-deadline"
                                        onChange={(e) => setEDraft({ ...eDraft, EntryDeadline: e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.event.feeEur')} htmlFor="te-fee">
                                    <input id="te-fee" className="input" inputMode="decimal" placeholder="0,00" value={eDraft.Fee} data-testid="tournament-event-form-fee"
                                        onChange={(e) => setEDraft({ ...eDraft, Fee: e.target.value })} />
                                </Field>
                                <Field label={t('tournaments.event.formatLabel')} htmlFor="te-format">
                                    <select id="te-format" className="input input--select" value={eDraft.Format} data-testid="tournament-event-form-format"
                                        onChange={(e) => setEDraft({ ...eDraft, Format: e.target.value as TournamentFormat })}>
                                        {TOURNAMENT_FORMATS.map((k) => <option key={k} value={k}>{t(`tournaments.format.${k}`)}</option>)}
                                    </select>
                                </Field>
                                {eDraft.Format === 'groups_knockout' ? (
                                    <>
                                        <Field label={t('tournaments.event.groupCount')} htmlFor="te-gc">
                                            <input id="te-gc" className="input" inputMode="numeric" value={eDraft.GroupCount} data-testid="tournament-event-form-groups"
                                                onChange={(e) => setEDraft({ ...eDraft, GroupCount: e.target.value })} />
                                        </Field>
                                        <Field label={t('tournaments.event.advance')} htmlFor="te-adv">
                                            <select id="te-adv" className="input input--select" value={eDraft.Advance} data-testid="tournament-event-form-advance"
                                                onChange={(e) => setEDraft({ ...eDraft, Advance: e.target.value })}>
                                                <option value="1">1</option><option value="2">2</option>
                                            </select>
                                        </Field>
                                    </>
                                ) : null}
                            </div>
                            {eDraft.JoinScope === 'groups' ? (
                                <div className="field">
                                    <span className="field__label">{t('tournaments.event.groups')}</span>
                                    {groupsOf(Number(detail.tournament.SectionID)).length === 0 ? <div className="panel__hint">{t('tournaments.event.noGroups')}</div> : null}
                                    {groupsOf(Number(detail.tournament.SectionID)).map((g) => (
                                        <label key={g.GroupID}><input type="checkbox" checked={eDraft.GroupIDs.includes(Number(g.GroupID))} data-testid={`tournament-event-form-group-${String(g.GroupID)}`}
                                            onChange={(e) => setEDraft({ ...eDraft, GroupIDs: e.target.checked ? [...eDraft.GroupIDs, Number(g.GroupID)] : eDraft.GroupIDs.filter((x) => x !== Number(g.GroupID)) })} /> {g.Name}</label>
                                    ))}
                                </div>
                            ) : null}
                            <div className="panel__hint">{t('tournaments.event.hint')}</div>
                            {formError ? <Notice kind="error">{formError}</Notice> : null}
                            {eWhy(eDraft) ? <div className="panel__hint" data-testid="tournament-event-form-why">{eWhy(eDraft)}</div> : null}
                            <div className="actionrow">
                                <button type="button" className="btn" disabled={saving || !!eWhy(eDraft)} onClick={() => { void saveE(eDraft); }} data-testid="tournament-event-form-save">{t('tournaments.form.save')}</button>
                                <button type="button" className="btn btn--ghost" onClick={() => setEDraft(null)}>{t('common.cancel')}</button>
                            </div>
                        </div>
                    ) : null}

                    <h3 className="panel__subtitle">{t('tournaments.order.title')}</h3>
                    <div className="actionrow">
                        <select className="input input--select" value={pdfDay} aria-label={t('tournaments.order.day')} data-testid="tournament-order-day" onChange={(e) => setPdfDay(e.target.value)}>
                            <option value="">{t('tournaments.order.allDays')}</option>
                            {daysOf(detail.tournament.StartDate, detail.tournament.EndDate).map((d) => <option key={d} value={d}>{dayWords(d)}</option>)}
                        </select>
                        <ActionButton label={t('tournaments.order.pdf')} look="ghost" testid="tournament-order-pdf" allowedInReadOnly
                            run={async () => files.orderPdf(openT, pdfDay || undefined)} />
                    </div>
                    <OrderOfPlay rows={detail.schedule.filter((s) => !pdfDay || s.Day === pdfDay)} t={t} onOpen={(id) => setOpenE(id)} />
                </Panel>
            ) : null}

            {ev && openE && data ? (
                <EventPanel ev={ev} data={data} canEdit={canEdit} referee={referee} t={t} reason={reason} setReason={setReason} waive={waive} setWaive={setWaive}
                    onNote={setNote} onChanged={reloadAll} onDrawPdf={() => files.drawPdf(openE)} />
            ) : null}
        </div>
    );
};

/** Raspored mečeva: every match with a time, by day, then time and court (TournamentGet's schedule). */
const OrderOfPlay: React.FC<{ rows: TournamentScheduleRow[]; t: TFunction; onOpen: (eventID: number) => void }> = ({ rows, t, onOpen }) => {
    if (rows.length === 0) return <EmptyState>{t('tournaments.order.none')}</EmptyState>;
    return (
        <table className="table" data-testid="tournament-order">
            <thead><tr><th>{t('tournaments.order.day')}</th><th>{t('tournaments.order.time')}</th><th>{t('tournaments.order.court')}</th><th>{t('tournaments.event.name')}</th><th>{t('tournaments.match.sides')}</th><th>{t('tournaments.match.result')}</th></tr></thead>
            <tbody>
                {rows.map((s) => (
                    <tr key={s.MatchID} data-testid={`tournament-order-${String(s.MatchID)}`}>
                        <td>{dayWords(s.Day)}</td>
                        <td>{Number(s.NotBefore) === 1 ? t('tournaments.match.notBefore', { time: s.StartLocal.slice(11, 16) }) : s.StartLocal.slice(11, 16)}</td>
                        <td>{s.Court || '—'}</td>
                        <td><button type="button" className="linkbtn" onClick={() => onOpen(s.TournamentEventID)}>{s.EventName}</button></td>
                        <td>{sideOf(s, 1, t)} – {sideOf(s, 2, t)}</td>
                        <td>{s.ScoreText || '—'}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};

interface EventPanelProps {
    ev: TournamentEventDetail; data: ClubTournamentsAnswer; canEdit: boolean; referee: boolean; t: TFunction;
    reason: string; setReason: (s: string) => void; waive: boolean; setWaive: (b: boolean) => void;
    onNote: (s: string) => void; onChanged: () => void; onDrawPdf: () => ReturnType<ReturnType<typeof useTournamentsFileService>['drawPdf']>;
}
/** One event: its entries and seeds, the draw, its matches with Raspored and Rezultat, the groups' tables. */
const EventPanel: React.FC<EventPanelProps> = ({ ev, data, canEdit, referee, t, reason, setReason, waive, setWaive, onNote, onChanged, onDrawPdf }) => {
    const svc = useTournamentsService();
    const e = ev.event;
    const eventID = e.TournamentEventID;
    const [member, setMember] = useState(0);
    const [partner, setPartner] = useState(0);
    const [guest, setGuest] = useState('');
    const [partnerGuest, setPartnerGuest] = useState('');
    const [addError, setAddError] = useState<string | null>(null);
    const [seedEdits, setSeedEdits] = useState<Record<number, string>>({});
    const [ladderID, setLadderID] = useState(0);
    const [ladderCount, setLadderCount] = useState('2');
    const [openMatch, setOpenMatch] = useState<{ id: number; what: 'schedule' | 'result' } | null>(null);
    useEffect(() => { setSeedEdits({}); setOpenMatch(null); setMember(0); setPartner(0); setGuest(''); setPartnerGuest(''); setAddError(null); }, [eventID]);

    const doubles = e.Kind === 'doubles';
    const beforeDraw = e.Status === 'open' || e.Status === 'closed';
    const played = ev.matches.some((m) => m.Status === 'played' && Number(m.ResultID) > 0);
    const hasKnockout = ev.matches.some((m) => m.Stage === 'knockout');
    const groupsDone = ev.matches.filter((m) => m.Stage === 'group').every((m) => m.Status === 'played' || m.Status === 'void');
    const entered = ev.entries.filter((x) => x.Status === 'entered');
    const free = ev.eligible.filter((x) => Number(x.Entered) === 0);
    const sectionID = data.tournaments.find((x) => x.TournamentID === e.TournamentID)?.SectionID ?? 0;
    const ladders = data.ladders.filter((l) => Number(l.SectionID) === Number(sectionID));

    const addWhy = (): string | null => {
        if (!member && guest.trim().length < 2) return t('tournaments.entry.pickPlayer');
        if (doubles && !partner && partnerGuest.trim().length < 2) return t('tournaments.entry.pickPartner');
        if (doubles && member && partner && member === partner) return t('tournaments.entry.samePlayer');
        return null;
    };
    const add = async () => {
        const r = await svc.enter(eventID, {
            ...(member ? { MemberID: member } : { GuestName: guest.trim() }),
            ...(doubles ? (partner ? { PartnerMemberID: partner } : { PartnerGuestName: partnerGuest.trim() }) : {}),
        });
        if (r.success) { setMember(0); setPartner(0); setGuest(''); setPartnerGuest(''); setAddError(null); onNote(t('tournaments.entry.added')); onChanged(); } else setAddError(r.error ?? t('common.error'));
    };
    const seedsOf = (): Array<{ EntryID: number; Seed: number }> => entered
        .map((x) => ({ EntryID: x.EntryID, Seed: intOf(seedEdits[x.EntryID] ?? (x.Seed ? String(x.Seed) : '')) }))
        .filter((x) => Number.isInteger(x.Seed) && x.Seed > 0);
    const seedsWhy = (): string | null => {
        const s = seedsOf().map((x) => x.Seed).sort((a, b) => a - b);
        if (s.length > Math.floor(entered.length / 2)) return t('tournaments.seeds.tooMany', { n: Math.floor(entered.length / 2) });
        if (s.some((v, i) => v !== i + 1)) return t('tournaments.seeds.inOrder');
        return null;
    };

    return (
        <Panel title={`${e.Name} · ${e.TournamentName}`} count={entered.length}
            hint={`${t(`tournaments.kind.${e.Kind}`)} · ${t(`tournaments.format.${e.Format}`)}${e.Format === 'groups_knockout' ? ` (${t('tournaments.event.groupsLine', { g: Number(e.GroupCount), a: Number(e.Advance) })})` : ''} · ${t('tournaments.event.fieldLine', { n: entered.length, max: Number(e.MaxEntries) })} · ${t('tournaments.event.deadlineLine', { day: formatDate(e.EntryDeadline) })} · ${Number(e.FeeCents) > 0 ? formatEur(Number(e.FeeCents)) : t('tournaments.event.noFee')}${e.BornFrom || e.BornTo ? ` · ${t('tournaments.event.bornLine', { from: e.BornFrom ? formatDate(e.BornFrom) : '…', to: e.BornTo ? formatDate(e.BornTo) : '…' })}` : ''}`}
            actions={<Badge tone={e.Status === 'open' ? 'success' : e.Status === 'cancelled' ? 'danger' : 'neutral'}>{t(`tournaments.eventStatus.${e.Status}`)}</Badge>}>
            <div className="actionrow" data-testid="tournament-event-actions">
                {canEdit && e.Status === 'open' ? (
                    <ActionButton label={t('tournaments.event.close')} look="btn" testid="tournament-event-close"
                        confirm={{ title: t('tournaments.event.closeTitle', { name: e.Name }), body: t('tournaments.event.closeBody'), okLabel: t('tournaments.event.close') }}
                        run={async () => svc.eventStatus(eventID, 'closed')} onDone={onChanged} />
                ) : null}
                {canEdit && e.Status === 'closed' ? (
                    <ActionButton label={t('tournaments.event.reopen')} look="ghost" testid="tournament-event-reopen" run={async () => svc.eventStatus(eventID, 'open')} onDone={onChanged} />
                ) : null}
                {canEdit && (e.Status === 'closed' || (e.Status === 'drawn' && !played)) ? (
                    <ActionButton label={ev.draw ? t('tournaments.draw.again') : t('tournaments.draw.make')} look="btn" testid="tournament-draw"
                        confirm={{
                            title: ev.draw ? t('tournaments.draw.againTitle', { name: e.Name }) : t('tournaments.draw.makeTitle', { name: e.Name }),
                            body: ev.draw ? t('tournaments.draw.againBody', { v: Number(ev.draw.Version) }) : t('tournaments.draw.makeBody', { n: entered.length }),
                            okLabel: ev.draw ? t('tournaments.draw.again') : t('tournaments.draw.make'),
                        }}
                        run={async () => {
                            const r = await svc.draw(eventID);
                            if (r.success && r.data) onNote(t('tournaments.draw.made', { v: Number(r.data.Version), seed: Number(r.data.RandomSeed) }));
                            return r;
                        }}
                        onDone={onChanged} />
                ) : null}
                {canEdit && e.Format === 'groups_knockout' && e.Status === 'drawn' && !hasKnockout && ev.matches.length > 0 ? (
                    <ActionButton label={t('tournaments.draw.knockout')} look="btn" testid="tournament-knockout"
                        confirm={{ title: t('tournaments.draw.knockoutTitle', { name: e.Name }), body: groupsDone ? t('tournaments.draw.knockoutBody') : t('tournaments.draw.groupsNotDone'), okLabel: t('tournaments.draw.knockout') }}
                        confirmBlocked={groupsDone ? null : t('tournaments.draw.groupsNotDone')}
                        run={async () => svc.knockout(eventID)} onDone={onChanged} />
                ) : null}
                {ev.draw ? <ActionButton label={t('tournaments.draw.pdf')} look="ghost" testid="tournament-draw-pdf" allowedInReadOnly run={onDrawPdf} /> : null}
                {canEdit && e.Status !== 'finished' && e.Status !== 'cancelled' ? (
                    <ActionButton label={t('tournaments.event.cancel')} look="ghost" tone="danger" testid="tournament-event-cancel"
                        confirm={{ title: t('tournaments.event.cancelTitle', { name: e.Name }), body: t('tournaments.event.cancelBody'), okLabel: t('tournaments.event.cancel') }}
                        run={async () => svc.eventStatus(eventID, 'cancelled')} onDone={onChanged} />
                ) : null}
            </div>
            {ev.draw ? (
                <div className="panel__hint" data-testid="tournament-draw-made">
                    {t('tournaments.draw.line', { v: Number(ev.draw.Version), day: formatDateTime(ev.draw.MadeAt), name: ev.draw.MadeByName || '—', seed: Number(ev.draw.RandomSeed), size: Number(ev.draw.Size) })}
                </div>
            ) : null}

            <h3 className="panel__subtitle">{t('tournaments.entry.title')}</h3>
            {ev.entries.length === 0 ? <EmptyState>{t('tournaments.entry.none')}</EmptyState> : (
                <table className="table" data-testid="tournament-entries">
                    <thead><tr>
                        <th>{t('tournaments.entry.player')}</th><th>{t('tournaments.statusLabel')}</th><th>{t('tournaments.seeds.seed')}</th>
                        <th>{t('tournaments.event.fee')}</th><th>{t('tournaments.entry.by')}</th><th />
                    </tr></thead>
                    <tbody>
                        {ev.entries.map((x) => (
                            <tr key={x.EntryID} data-testid={`tournament-entry-${String(x.EntryID)}`}>
                                <td>{entryName(x)}{Number(x.Guest) === 1 || Number(x.PartnerGuest) === 1 ? <div className="table__muted">{t('tournaments.entry.guest')}</div> : null}</td>
                                <td><Badge tone={x.Status === 'entered' ? 'success' : x.Status === 'partner' ? 'warning' : 'neutral'}>{t(`tournaments.entryStatus.${x.Status}`)}</Badge>
                                    {x.WithdrawnReason ? <div className="table__muted">«{x.WithdrawnReason}» · {x.WithdrawnByName ?? ''}</div> : null}</td>
                                <td>{canEdit && beforeDraw && x.Status === 'entered' ? (
                                    <input className="input input--narrow" inputMode="numeric" style={{ width: 56 }} aria-label={t('tournaments.seeds.seed')}
                                        value={seedEdits[x.EntryID] ?? (x.Seed ? String(x.Seed) : '')} data-testid={`tournament-seed-${String(x.EntryID)}`}
                                        onChange={(ch) => setSeedEdits({ ...seedEdits, [x.EntryID]: ch.target.value })} />
                                ) : (x.Seed ? String(x.Seed) : '')}</td>
                                <td>{Number(x.FeeCents) > 0 ? formatEur(Number(x.FeeCents)) : '—'}</td>
                                <td className="table__muted">{x.EnteredByName ?? ''}{x.EnteredAt ? ` · ${formatDateTime(x.EnteredAt)}` : ''}</td>
                                <td>{canEdit && beforeDraw && (x.Status === 'entered' || x.Status === 'partner') ? (
                                    <ActionButton label={t('tournaments.entry.withdraw')} look="ghost" tone="danger" testid={`tournament-withdraw-${String(x.EntryID)}`}
                                        confirm={{
                                            title: t('tournaments.entry.withdrawTitle', { name: entryName(x) }),
                                            body: (
                                                <div className="formstack">
                                                    <input className="input" maxLength={200} value={reason} placeholder={t('tournaments.entry.reasonPlaceholder')} aria-label={t('tournaments.entry.reason')}
                                                        data-testid={`tournament-withdraw-${String(x.EntryID)}-reason`} onChange={(ch) => setReason(ch.target.value)} />
                                                    {e.Status === 'closed' && Number(x.FeeCents) > 0 ? (
                                                        <label><input type="checkbox" checked={waive} data-testid={`tournament-withdraw-${String(x.EntryID)}-waive`} onChange={(ch) => setWaive(ch.target.checked)} /> {t('tournaments.entry.waive')}</label>
                                                    ) : null}
                                                    <div className="panel__hint">{e.Status === 'open' ? t('tournaments.entry.withdrawOpen') : t('tournaments.entry.withdrawClosed')}</div>
                                                </div>
                                            ),
                                            okLabel: t('tournaments.entry.withdraw'),
                                        }}
                                        confirmBlocked={reason.trim().length < 3 ? t('tournaments.reasonShort') : null}
                                        run={async () => {
                                            const r = await svc.withdraw(x.EntryID, reason.trim(), waive ? 1 : 0);
                                            if (r.success) onNote(t('tournaments.entry.withdrawn', { name: entryName(x) }));
                                            return r;
                                        }}
                                        onDone={() => { setReason(''); setWaive(false); onChanged(); }} />
                                ) : null}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {canEdit && beforeDraw && entered.length > 1 ? (
                <div className="actionrow" data-testid="tournament-seeds">
                    {seedsWhy() ? <span className="panel__hint" data-testid="tournament-seeds-why">{seedsWhy()}</span> : null}
                    <ActionButton label={t('tournaments.seeds.save')} look="btn" testid="tournament-seeds-save" disabled={!!seedsWhy()}
                        run={async () => {
                            const r = await svc.seeds(eventID, { Seeds: seedsOf() });
                            if (r.success) onNote(t('tournaments.seeds.saved', { n: seedsOf().length }));
                            return r;
                        }}
                        onDone={() => { setSeedEdits({}); onChanged(); }} />
                    {!doubles && ladders.length > 0 ? (
                        <>
                            <select className="input input--select" value={ladderID} aria-label={t('tournaments.seeds.ladder')} data-testid="tournament-seeds-ladder" onChange={(ch) => setLadderID(Number(ch.target.value))}>
                                <option value={0}>{t('tournaments.seeds.ladderPick')}</option>
                                {ladders.map((l) => <option key={l.LadderID} value={l.LadderID}>{l.Name}</option>)}
                            </select>
                            <input className="input" inputMode="numeric" style={{ width: 56 }} value={ladderCount} aria-label={t('tournaments.seeds.count')} data-testid="tournament-seeds-count"
                                onChange={(ch) => setLadderCount(ch.target.value)} />
                            <ActionButton label={t('tournaments.seeds.fromLadder')} look="ghost" testid="tournament-seeds-from-ladder"
                                disabled={!ladderID || !within(intOf(ladderCount), 1, Math.max(1, Math.floor(entered.length / 2)))}
                                run={async () => {
                                    const r = await svc.seeds(eventID, { LadderID: ladderID, Count: intOf(ladderCount) });
                                    if (r.success && r.data) onNote(t('tournaments.seeds.saved', { n: r.data.seeds.length }));
                                    return r;
                                }}
                                onDone={() => { setSeedEdits({}); onChanged(); }} />
                        </>
                    ) : null}
                </div>
            ) : null}
            {canEdit && beforeDraw ? (
                <div className="formstack" data-testid="tournament-add-entry">
                    <h3 className="panel__subtitle">{t('tournaments.entry.add')}</h3>
                    <div className="formgrid">
                        <Field label={t('tournaments.entry.member')} htmlFor="tx-member">
                            <select id="tx-member" className="input input--select" value={member} data-testid="tournament-add-member" onChange={(ch) => { setMember(Number(ch.target.value)); setGuest(''); }}>
                                <option value={0}>{t('tournaments.entry.memberPick')}</option>
                                {free.map((x) => <option key={x.MemberID} value={x.MemberID}>{x.Name}</option>)}
                            </select>
                        </Field>
                        {!member ? (
                            <Field label={t('tournaments.entry.guestName')} htmlFor="tx-guest">
                                <input id="tx-guest" className="input" maxLength={101} value={guest} placeholder={t('tournaments.entry.guestPlaceholder')} data-testid="tournament-add-guest"
                                    onChange={(ch) => setGuest(ch.target.value)} />
                            </Field>
                        ) : null}
                        {doubles ? (
                            <Field label={t('tournaments.entry.partner')} htmlFor="tx-partner">
                                <select id="tx-partner" className="input input--select" value={partner} data-testid="tournament-add-partner" onChange={(ch) => { setPartner(Number(ch.target.value)); setPartnerGuest(''); }}>
                                    <option value={0}>{t('tournaments.entry.memberPick')}</option>
                                    {free.filter((x) => x.MemberID !== member).map((x) => <option key={x.MemberID} value={x.MemberID}>{x.Name}</option>)}
                                </select>
                            </Field>
                        ) : null}
                        {doubles && !partner ? (
                            <Field label={t('tournaments.entry.partnerGuest')} htmlFor="tx-pguest">
                                <input id="tx-pguest" className="input" maxLength={101} value={partnerGuest} placeholder={t('tournaments.entry.guestPlaceholder')} data-testid="tournament-add-partner-guest"
                                    onChange={(ch) => setPartnerGuest(ch.target.value)} />
                            </Field>
                        ) : null}
                    </div>
                    <div className="panel__hint">{t('tournaments.entry.addHint')}</div>
                    {addError ? <Notice kind="error">{addError}</Notice> : null}
                    {addWhy() ? <div className="panel__hint" data-testid="tournament-add-why">{addWhy()}</div> : null}
                    <div className="actionrow">
                        <button type="button" className="btn" disabled={!!addWhy()} onClick={() => { void add(); }} data-testid="tournament-add-save">{t('tournaments.entry.addSave')}</button>
                    </div>
                </div>
            ) : null}

            {ev.tables.map((g) => (
                <div key={g.GroupNo} data-testid={`tournament-table-${String(g.GroupNo)}`}>
                    <h3 className="panel__subtitle">{t('tournaments.table.title', { g: String.fromCharCode(64 + Number(g.GroupNo)) })}</h3>
                    <table className="table">
                        <thead><tr><th>#</th><th>{t('tournaments.entry.player')}</th><th>{t('tournaments.table.wins')}</th><th>{t('tournaments.table.sets')}</th><th>{t('tournaments.table.games')}</th></tr></thead>
                        <tbody>
                            {g.rows.map((r) => (
                                <tr key={r.entryId}><td>{r.place}</td><td>{r.Name}</td><td>{r.wins} / {r.played}</td><td>{r.setsWon}:{r.setsLost}</td><td>{r.gamesWon}:{r.gamesLost}</td></tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ))}

            {ev.matches.length > 0 ? (
                <>
                    <h3 className="panel__subtitle">{t('tournaments.match.title')}</h3>
                    <table className="table" data-testid="tournament-matches">
                        <thead><tr><th>{t('tournaments.match.round')}</th><th>{t('tournaments.match.sides')}</th><th>{t('tournaments.match.when')}</th><th>{t('tournaments.match.result')}</th><th /></tr></thead>
                        <tbody>
                            {ev.matches.map((m) => (
                                <React.Fragment key={m.MatchID}>
                                    <tr data-testid={`tournament-match-${String(m.MatchID)}`}>
                                        <td>{roundTitle(m, Number(ev.rounds), t)}</td>
                                        <td>{m.Status === 'bye' ? `${sideOf(m, m.Entry1ID ? 1 : 2, t)} · ${t('tournaments.byeLine')}` : `${sideOf(m, 1, t)} – ${sideOf(m, 2, t)}`}</td>
                                        <td>{m.StartLocal ? `${dayWords(m.StartLocal.slice(0, 10))} ${Number(m.NotBefore) === 1 ? t('tournaments.match.notBefore', { time: m.StartLocal.slice(11, 16) }) : m.StartLocal.slice(11, 16)}${m.Court ? ` · ${m.Court}` : ''}` : '—'}</td>
                                        <td>{m.ScoreText || ''}
                                            {m.ResultStatus === 'pending' ? <> <Badge tone="warning">{t('tournaments.match.pending')}</Badge></> : null}
                                            {m.ResultStatus === 'disputed' ? <> <Badge tone="danger">{t('tournaments.match.disputed')}</Badge></> : null}
                                            {m.Status === 'void' ? <Badge tone="neutral">{t('tournaments.match.void')}</Badge> : null}</td>
                                        <td>
                                            {canEdit && (m.Status === 'waiting' || m.Status === 'ready') ? (
                                                <button type="button" className="btn btn--ghost" data-testid={`tournament-match-${String(m.MatchID)}-schedule`}
                                                    onClick={() => setOpenMatch(openMatch?.id === m.MatchID && openMatch.what === 'schedule' ? null : { id: m.MatchID, what: 'schedule' })}>{t('tournaments.match.schedule')}</button>
                                            ) : null}
                                            {referee && m.Status === 'ready' && m.ResultStatus !== 'pending' && m.ResultStatus !== 'disputed' ? (
                                                <button type="button" className="btn btn--ghost" data-testid={`tournament-match-${String(m.MatchID)}-result`}
                                                    onClick={() => setOpenMatch(openMatch?.id === m.MatchID && openMatch.what === 'result' ? null : { id: m.MatchID, what: 'result' })}>{t('tournaments.match.enter')}</button>
                                            ) : null}
                                            {canEdit && m.Status === 'ready' && (m.ResultStatus === 'pending' || m.ResultStatus === 'disputed') ? (
                                                <>
                                                    <ActionButton label={t('tournaments.match.confirm')} look="ghost" testid={`tournament-match-${String(m.MatchID)}-confirm`}
                                                        confirm={{ title: t('tournaments.match.confirmTitle', { score: m.ScoreText }), body: m.ResultStatus === 'disputed' ? t('tournaments.match.confirmDisputed') : t('tournaments.match.confirmBody'), okLabel: t('tournaments.match.confirm') }}
                                                        run={async () => svc.confirm(m.MatchID)} onDone={onChanged} />
                                                    <button type="button" className="btn btn--ghost" data-testid={`tournament-match-${String(m.MatchID)}-replace`}
                                                        onClick={() => setOpenMatch({ id: m.MatchID, what: 'result' })}>{t('tournaments.match.replace')}</button>
                                                </>
                                            ) : null}
                                        </td>
                                    </tr>
                                    {openMatch?.id === m.MatchID ? (
                                        <tr><td colSpan={5}>
                                            {openMatch.what === 'schedule'
                                                ? <ScheduleForm m={m} ev={ev} courts={data.courts} t={t} onDone={() => { setOpenMatch(null); onChanged(); }} onNote={onNote} />
                                                : <ResultForm m={m} t={t} onDone={() => { setOpenMatch(null); onChanged(); }} onNote={onNote} />}
                                        </td></tr>
                                    ) : null}
                                </React.Fragment>
                            ))}
                        </tbody>
                    </table>
                </>
            ) : null}
        </Panel>
    );
};

/**
 * Raspored for one match: a court and a time on the 15-minute grid within the tournament's days, or "ne prije" (after the court's
 * earlier match); Bez termina takes it off. A member's booking in the way comes back as `bookingClashes`: they are shown and
 * "Otkaži rezervacije i stavi meč" calls again with CancelBookings (the bookers told, the fee waived); anything else is the API's code.
 */
const ScheduleForm: React.FC<{ m: TournamentMatchRow; ev: TournamentEventDetail; courts: ClubTournamentsAnswer['courts']; t: TFunction; onDone: () => void; onNote: (s: string) => void }> = ({ m, ev, courts, t, onDone, onNote }) => {
    const svc = useTournamentsService();
    const days = daysOf(ev.event.StartDate, ev.event.EndDate);
    const [place, setPlace] = useState(Number(m.PlaceID) || (courts.length === 1 ? Number(courts[0].PlaceID) : 0));
    const [day, setDay] = useState(m.StartLocal ? m.StartLocal.slice(0, 10) : (days[0] ?? ''));
    const [time, setTime] = useState(m.StartLocal ? m.StartLocal.slice(11, 16) : '09:00');
    const [notBefore, setNotBefore] = useState(Number(m.NotBefore) === 1);
    const [clashes, setClashes] = useState<BookingClash[]>([]);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const send = async (start: string | null, cancelBookings: boolean) => {
        setBusy(true); setErr(null);
        const r = await svc.schedule(m.MatchID, { PlaceID: start ? place : 0, StartLocal: start, NotBefore: start && notBefore ? 1 : 0, ...(cancelBookings ? { CancelBookings: 1 } : {}) });
        setBusy(false);
        if (!r.success || !r.data) { setErr(r.error ?? t('common.error')); return; }
        if (Number(r.data.Scheduled) === 0 && r.data.bookingClashes.length > 0) { setClashes(r.data.bookingClashes); return; }
        onNote(start ? t('tournaments.match.scheduled', { when: `${dayWords(day)} ${time}` }) : t('tournaments.match.unscheduled'));
        onDone();
    };
    const start = day && time ? `${day} ${time}` : null;
    return (
        <div className="formstack" data-testid={`tournament-schedule-${String(m.MatchID)}`}>
            <div className="formgrid">
                <Field label={t('tournaments.order.court')} htmlFor={`ts-court-${String(m.MatchID)}`}>
                    <select id={`ts-court-${String(m.MatchID)}`} className="input input--select" value={place} data-testid={`tournament-schedule-${String(m.MatchID)}-court`} onChange={(e) => { setPlace(Number(e.target.value)); setClashes([]); }}>
                        <option value={0}>{t('tournaments.order.noCourt')}</option>
                        {courts.map((c) => <option key={c.PlaceID} value={c.PlaceID}>{c.Name}</option>)}
                    </select>
                </Field>
                <Field label={t('tournaments.order.day')} htmlFor={`ts-day-${String(m.MatchID)}`}>
                    <select id={`ts-day-${String(m.MatchID)}`} className="input input--select" value={day} data-testid={`tournament-schedule-${String(m.MatchID)}-day`} onChange={(e) => { setDay(e.target.value); setClashes([]); }}>
                        {days.map((d) => <option key={d} value={d}>{dayWords(d)}</option>)}
                    </select>
                </Field>
                <Field label={t('tournaments.order.time')} htmlFor={`ts-time-${String(m.MatchID)}`}>
                    <select id={`ts-time-${String(m.MatchID)}`} className="input input--select" value={time} data-testid={`tournament-schedule-${String(m.MatchID)}-time`} onChange={(e) => { setTime(e.target.value); setClashes([]); }}>
                        {TIMES.map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                </Field>
            </div>
            <label><input type="checkbox" checked={notBefore} data-testid={`tournament-schedule-${String(m.MatchID)}-not-before`} onChange={(e) => setNotBefore(e.target.checked)} /> {t('tournaments.order.notBefore', { time })}</label>
            <div className="panel__hint">{t('tournaments.order.hint', { n: Number(ev.event.MatchMinutes) })}</div>
            {err ? <Notice kind="error">{err}</Notice> : null}
            {clashes.length > 0 ? (
                <div data-testid={`tournament-schedule-${String(m.MatchID)}-clashes`}>
                    <Notice kind="warning">{t('tournaments.order.clashes', { n: clashes.length })}</Notice>
                    <ul style={{ margin: '4px 0 8px 18px' }}>{clashes.map((c) => <li key={c.BookingID}>{clashLine(c)}{c.BookedByName ? ` · ${c.BookedByName}` : ''}</li>)}</ul>
                    <div className="actionrow">
                        <button type="button" className="btn btn--danger" disabled={busy} onClick={() => { void send(start, true); }} data-testid={`tournament-schedule-${String(m.MatchID)}-cancel-bookings`}>
                            {t('tournaments.order.cancelBookings', { n: clashes.length })}
                        </button>
                        <button type="button" className="btn btn--ghost" onClick={() => setClashes([])}>{t('common.cancel')}</button>
                    </div>
                </div>
            ) : (
                <div className="actionrow">
                    <button type="button" className="btn" disabled={busy || !start} onClick={() => { void send(start, false); }} data-testid={`tournament-schedule-${String(m.MatchID)}-save`}>{t('tournaments.order.save')}</button>
                    {m.StartLocal ? <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => { void send(null, false); }} data-testid={`tournament-schedule-${String(m.MatchID)}-clear`}>{t('tournaments.order.clear')}</button> : null}
                </div>
            )}
        </div>
    );
};

/** The board's result (task 73's form: sets from the first side's view, a walkover's winner, who retired): it holds at once. */
const ResultForm: React.FC<{ m: TournamentMatchRow; t: TFunction; onDone: () => void; onNote: (s: string) => void }> = ({ m, t, onDone, onNote }) => {
    const svc = useTournamentsService();
    const [kind, setKind] = useState<MatchResultKind>('sets');
    const [sets, setSets] = useState('');
    const [side, setSide] = useState(1);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const parsed = kind === 'walkover' ? [] : setsOf(sets, kind === 'retired' ? 1 : 2);
    const why = kind !== 'walkover' && !parsed ? t('tournaments.result.setsBad') : null;
    const n1 = sideOf(m, 1, t); const n2 = sideOf(m, 2, t);
    const save = async () => {
        setBusy(true); setErr(null);
        const r = await svc.result(m.MatchID, kind === 'sets' ? { Kind: 'sets', Sets: parsed ?? [] }
            : kind === 'walkover' ? { Kind: 'walkover', WinnerSide: side } : { Kind: 'retired', Sets: parsed ?? [], RetiredSide: side });
        setBusy(false);
        if (r.success && r.data) { onNote(t('tournaments.result.saved', { score: r.data.ScoreText })); onDone(); } else setErr(r.error ?? t('common.error'));
    };
    return (
        <div className="formstack" data-testid={`tournament-result-${String(m.MatchID)}`}>
            <div className="formgrid">
                <Field label={t('tournaments.result.kind')} htmlFor={`tr-kind-${String(m.MatchID)}`}>
                    <select id={`tr-kind-${String(m.MatchID)}`} className="input input--select" value={kind} data-testid={`tournament-result-${String(m.MatchID)}-kind`} onChange={(e) => setKind(e.target.value as MatchResultKind)}>
                        {(['sets', 'walkover', 'retired'] as const).map((k) => <option key={k} value={k}>{t(`tournaments.result.kind_${k}`)}</option>)}
                    </select>
                </Field>
                {kind !== 'walkover' ? (
                    <Field label={t('tournaments.result.sets', { first: n1 })} htmlFor={`tr-sets-${String(m.MatchID)}`}>
                        <input id={`tr-sets-${String(m.MatchID)}`} className="input" placeholder="6:4 6:3" value={sets} data-testid={`tournament-result-${String(m.MatchID)}-sets`} onChange={(e) => setSets(e.target.value)} />
                    </Field>
                ) : null}
                {kind !== 'sets' ? (
                    <Field label={kind === 'walkover' ? t('tournaments.result.winner') : t('tournaments.result.retired')} htmlFor={`tr-side-${String(m.MatchID)}`}>
                        <select id={`tr-side-${String(m.MatchID)}`} className="input input--select" value={side} data-testid={`tournament-result-${String(m.MatchID)}-side`} onChange={(e) => setSide(Number(e.target.value))}>
                            <option value={1}>{n1}</option><option value={2}>{n2}</option>
                        </select>
                    </Field>
                ) : null}
            </div>
            <div className="panel__hint">{t('tournaments.result.hint', { first: n1 })}</div>
            {err ? <Notice kind="error">{err}</Notice> : null}
            {why ? <div className="panel__hint">{why}</div> : null}
            <div className="actionrow">
                <button type="button" className="btn" disabled={busy || !!why} onClick={() => { void save(); }} data-testid={`tournament-result-${String(m.MatchID)}-save`}>{t('tournaments.result.save')}</button>
            </div>
        </div>
    );
};
