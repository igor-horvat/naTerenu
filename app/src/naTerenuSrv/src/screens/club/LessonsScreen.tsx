import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    useLessonsService, type ClubLessonListPlayer, type ClubLessonListRow, type ClubLessonsAnswer, type LessonBillAt, type LessonHoursRow, type LessonLateCancel,
    type LessonSettings, type LessonTypeRow,
} from '@library/services/lessonsService';
import { parseEurToCents } from '@library/services/feesService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, formatDate, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { dateLocale } from '@/i18n';
import { useLessonsFileService } from '@/services/lessonsFileService';
import { isReadOnly } from '@/utils/readOnly';
import { money } from './feesUi';

/**
 * PRIVATNI SATI (/club/lessons; PLAN §4.19 step 8; task 72), the board: A COACH AND 1-4 PLAYERS ON A COURT.
 *   * Treneri: every coach of the club; "Daje privatne sate" (the president and the secretary switch it: ClubLessonCoachSet), and
 *     for them whether the coach may take minors NOW (Da / Ne only: the why is on the coach's own profile in the app);
 *   * Vrste sati i paketi: a type (a name, the length, 1-4 players, the price per player or 0) with up to five packs (N lessons, a
 *     price, valid N weeks): a coach's own, or the club's for every coach who gives lessons (LessonTypeSave; audited);
 *   * Naplata: a single lesson's charge at booking or after it took place, the days to pay, the cancel window, a late cancel's
 *     rule and the no-show fee (the president and the treasurer: ClubLessonSettingsSave; audited);
 *   * Satovi: the lessons of a period, every coach's or one's, with the players, the mark and the cancels (the CSV is the rows shown);
 *   * Sati trenera: per coach and month -- held lessons and minutes, no-shows, unmarked, cancelled -- and the CSV (ClubLessonHours);
 *   * Kupljeni paketi: the packs members bought; the president and the treasurer cancel one while none of its lessons was used.
 * Coaches open their free times and book nothing here: that is the app (Klub › Privatni sati; members: Moje › Privatni sati). The
 * API sends the board names only, never a member's contact. The feature `lessons` must be on.
 */
type PackDraft = { OfferID: number; Lessons: string; Price: string; Weeks: string };
interface TypeDraft { TypeID: number; CoachUserID: number; Name: string; Minutes: number; MaxPlayers: number; Price: string; Active: boolean; packs: PackDraft[] }
interface SettingsDraft { BillAt: LessonBillAt; DueDays: string; CancelHours: string; LateCancel: LessonLateCancel; NoShow: string }

const MINUTES = Array.from({ length: 16 }, (_, i) => (i + 1) * 15);
const zagrebToday = (): string => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const plusDays = (day: string, n: number): string => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};
const clock = (local: string): string => local.slice(11, 16);
const eur = (cents: number): string => (Number(cents) / 100).toFixed(2).replace('.', ',');
const intOf = (s: string): number => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

export const LessonsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useLessonsService();
    const files = useLessonsFileService();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;

    const [data, setData] = useState<ClubLessonsAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [type, setType] = useState<TypeDraft | null>(null);
    const [settings, setSettings] = useState<SettingsDraft | null>(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [from, setFrom] = useState(plusDays(zagrebToday(), -7));
    const [to, setTo] = useState(plusDays(zagrebToday(), 30));
    const [coach, setCoach] = useState(0);
    const [list, setList] = useState<{ lessons: ClubLessonListRow[]; players: ClubLessonListPlayer[] } | null>(null);
    const [month, setMonth] = useState(zagrebToday().slice(0, 7));
    const [hours, setHours] = useState<LessonHoursRow[] | null>(null);
    const [reason, setReason] = useState('');

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.club(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    const loadList = useCallback(async () => {
        if (!clubID || !from || !to || to < from) return;
        const r = await svc.list(clubID, from, to, coach);
        if (r.success && r.data) setList(r.data); else setList(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, from, to, coach]);
    const loadHours = useCallback(async () => {
        if (!clubID || !/^\d{4}-\d{2}$/.test(month)) return;
        const r = await svc.hours(clubID, month.replace('-', ''), coach);
        if (r.success && r.data) setHours(r.data.hours); else setHours(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, month, coach]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => { void loadList(); }, [loadList]);
    useEffect(() => { void loadHours(); }, [loadHours]);
    const reloadAll = () => { void load(); void loadList(); void loadHours(); };
    useHeaderTools(t('lessons.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: reloadAll, disabled: loading },
    ], [loading, t], club?.ShortName);

    const canCoaches = !readOnly && Number(data?.my.CanCoaches) === 1;
    const canTypes = !readOnly && Number(data?.my.CanTypes) === 1;
    const canSettings = !readOnly && Number(data?.my.CanSettings) === 1;
    const seesMinors = Number(data?.my.SeesMinors) === 1;
    const coaches = data?.coaches ?? [];
    const offersOf = useCallback((typeID: number) => (data?.offers ?? []).filter((o) => Number(o.TypeID) === typeID && Number(o.Active ?? 1) === 1), [data]);
    const whoseType = (ty: LessonTypeRow): string => (ty.CoachUserID ? ty.CoachName || coaches.find((c) => c.CoachUserID === Number(ty.CoachUserID))?.Name || '—' : t('lessons.type.club'));

    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>, ok: string, close: () => void) => {
        setSaving(true);
        const r = await call();
        setSaving(false);
        if (r.success) { close(); setNote(ok); setFormError(null); reloadAll(); } else setFormError(r.error ?? t('common.error'));
    };

    // ---- a type and its packs
    const openType = (ty: LessonTypeRow | null) => {
        setFormError(null); setSettings(null);
        setType(ty ? {
            TypeID: ty.TypeID, CoachUserID: Number(ty.CoachUserID ?? 0), Name: ty.Name, Minutes: Number(ty.Minutes), MaxPlayers: Number(ty.MaxPlayers), Price: eur(ty.PriceCents),
            Active: Number(ty.Active ?? 1) === 1,
            packs: offersOf(ty.TypeID).map((o) => ({ OfferID: o.OfferID, Lessons: String(o.Lessons), Price: eur(o.PriceCents), Weeks: String(o.ValidWeeks) })),
        } : { TypeID: 0, CoachUserID: 0, Name: '', Minutes: 60, MaxPlayers: 1, Price: '', Active: true, packs: [] });
    };
    const typeWhy = (d: TypeDraft): string | null => {
        if (d.Name.trim().length < 2) return t('lessons.type.nameShort');
        const price = d.Price.trim() === '' ? 0 : parseEurToCents(d.Price);
        if (price === null || price > 100_000) return t('lessons.type.priceBad');
        for (const p of d.packs) {
            const n = intOf(p.Lessons); const w = intOf(p.Weeks); const c = parseEurToCents(p.Price);
            if (!(n >= 2 && n <= 50) || !(w >= 1 && w <= 104) || c === null || c > 1_000_000) return t('lessons.type.packBad');
        }
        return null;
    };
    const saveType = (d: TypeDraft) => run(() => svc.typeSave(clubID, d.TypeID, {
        CoachUserID: d.CoachUserID, Name: d.Name.trim(), Minutes: d.Minutes, MaxPlayers: d.MaxPlayers, PriceCents: d.Price.trim() === '' ? 0 : parseEurToCents(d.Price) ?? 0,
        Active: d.Active ? 1 : 0,
        Offers: d.packs.map((p) => ({ ...(p.OfferID ? { OfferID: p.OfferID } : {}), Lessons: intOf(p.Lessons), PriceCents: parseEurToCents(p.Price) ?? 0, ValidWeeks: intOf(p.Weeks) })),
    }), t('lessons.type.saved', { name: d.Name.trim() }), () => setType(null));

    // ---- the billing settings
    const openSettings = (s: LessonSettings) => {
        setFormError(null); setType(null);
        setSettings({ BillAt: s.BillAt, DueDays: String(s.DueDays), CancelHours: String(s.CancelHours), LateCancel: s.LateCancel, NoShow: eur(s.NoShowCents) });
    };
    const settingsWhy = (d: SettingsDraft): string | null => {
        const due = intOf(d.DueDays); const h = intOf(d.CancelHours); const fee = d.NoShow.trim() === '' ? 0 : parseEurToCents(d.NoShow);
        if (!(due >= 0 && due <= 90)) return t('lessons.settings.dueBad');
        if (!(h >= 0 && h <= 168)) return t('lessons.settings.hoursBad');
        if (fee === null || fee > 100_000) return t('lessons.settings.feeBad');
        return null;
    };
    const saveSettings = (d: SettingsDraft) => run(() => svc.settingsSave(clubID, {
        BillAt: d.BillAt, DueDays: intOf(d.DueDays), CancelHours: intOf(d.CancelHours), LateCancel: d.LateCancel, NoShowCents: d.NoShow.trim() === '' ? 0 : parseEurToCents(d.NoShow) ?? 0,
    }), t('lessons.settings.saved'), () => setSettings(null));

    // ---- the lessons' list
    const playersOf = useMemo(() => {
        const m = new Map<number, ClubLessonListPlayer[]>();
        for (const p of list?.players ?? []) m.set(Number(p.LessonID), [...(m.get(Number(p.LessonID)) ?? []), p]);
        return m;
    }, [list]);
    const playerWords = (p: ClubLessonListPlayer): string => [
        p.ForName,
        p.Status === 'cancelled' ? `${t('lessons.list.cancelled')}${Number(p.CancelLate) === 1 ? ` (${t('lessons.list.late')})` : ''}`
            : p.Outcome === 'held' ? t('lessons.list.held') : p.Outcome === 'no_show' ? t('lessons.list.noShow') : '',
        p.PackID ? t('lessons.list.fromPack') : Number(p.BillCents) > 0 ? money(Number(p.BillCents)) : '',
    ].filter(Boolean).join(' · ');
    const dayOf = (local: string) => new Date(`${local.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'numeric' });
    const lessonColumns: Array<Column<ClubLessonListRow>> = [
        { key: 'day', header: t('lessons.list.day'), sortValue: (l) => l.StartLocal, csvValue: (l) => l.StartLocal.slice(0, 10), render: (l) => dayOf(l.StartLocal) },
        { key: 'time', header: t('lessons.list.time'), csvValue: (l) => `${clock(l.StartLocal)}-${clock(l.EndLocal)}`, render: (l) => `${clock(l.StartLocal)}–${clock(l.EndLocal)}` },
        { key: 'coach', header: t('lessons.list.coach'), sortValue: (l) => l.CoachName, render: (l) => l.CoachName || '—' },
        { key: 'type', header: t('lessons.list.type'), sortValue: (l) => l.TypeName, render: (l) => l.TypeName },
        { key: 'court', header: t('lessons.list.court'), sortValue: (l) => l.PlaceName, csvValue: (l) => l.PlaceName || t('lessons.noCourt'), render: (l) => l.PlaceName || <span className="table__muted">{t('lessons.noCourt')}</span> },
        { key: 'players', header: t('lessons.list.players'), csvValue: (l) => (playersOf.get(Number(l.LessonID)) ?? []).map(playerWords).join('; '),
            render: (l) => <div data-testid={`lessons-list-players-${String(l.LessonID)}`}>{(playersOf.get(Number(l.LessonID)) ?? []).map((p) => <div key={p.LessonPlayerID}>{playerWords(p)}</div>)}</div> },
        { key: 'status', header: t('lessons.list.status'), sortValue: (l) => l.Status,
            csvValue: (l) => (l.Status === 'booked' ? t('lessons.list.booked') : `${t('lessons.list.cancelled')}${l.CancelReason ? `: ${l.CancelReason}` : ''}`),
            render: (l) => (l.Status === 'booked' ? <Badge tone="success">{t('lessons.list.booked')}</Badge>
                : <span title={l.CancelReason || undefined}><Badge tone="danger">{t('lessons.list.cancelled')}</Badge>{l.CancelReason ? <span className="table__muted"> {l.CancelReason}</span> : null}</span>) },
    ];

    // ---- the packs bought
    type PackRow = ClubLessonsAnswer['packs'][number];
    const packState = (p: PackRow): { word: string; tone: 'success' | 'danger' | 'neutral' } => (p.Status === 'cancelled' ? { word: t('lessons.pack.cancelled'), tone: 'danger' }
        : Number(p.Used) >= Number(p.Lessons) ? { word: t('lessons.pack.usedUp'), tone: 'neutral' }
            : Number(p.Expired) === 1 ? { word: t('lessons.pack.expired'), tone: 'neutral' } : { word: t('lessons.pack.active'), tone: 'success' });
    const packColumns: Array<Column<PackRow>> = [
        { key: 'for', header: t('lessons.pack.for'), sortValue: (p) => p.ForName, render: (p) => p.ForName },
        { key: 'name', header: t('lessons.pack.name'), sortValue: (p) => p.Name, render: (p) => p.Name },
        { key: 'used', header: t('lessons.pack.used'), csvValue: (p) => `${String(p.Used)}/${String(p.Lessons)}`, render: (p) => t('lessons.pack.usedOf', { used: Number(p.Used), n: Number(p.Lessons) }) },
        { key: 'price', header: t('lessons.pack.price'), sortValue: (p) => Number(p.PriceCents), csvValue: (p) => money(Number(p.PriceCents)), render: (p) => money(Number(p.PriceCents)) },
        { key: 'until', header: t('lessons.pack.until'), sortValue: (p) => p.ValidUntil, csvValue: (p) => p.ValidUntil.slice(0, 10), render: (p) => formatDate(p.ValidUntil) },
        { key: 'bought', header: t('lessons.pack.bought'), sortValue: (p) => p.BoughtAt, csvValue: (p) => `${p.BoughtAt} ${p.BoughtByName}`,
            render: (p) => <>{formatDateTime(p.BoughtAt)}<div className="table__muted">{p.BoughtByName}</div></> },
        { key: 'state', header: t('lessons.pack.state'), sortValue: (p) => packState(p).word, csvValue: (p) => packState(p).word, render: (p) => <Badge tone={packState(p).tone}>{packState(p).word}</Badge> },
        { key: 'actions', header: '', csvValue: () => '', render: (p) => (canSettings && p.Status === 'active' && Number(p.Used) === 0 ? (
            <ActionButton label={t('lessons.pack.cancel')} look="ghost" tone="danger" testid={`lessons-pack-cancel-${String(p.PackID)}`}
                confirm={{
                    title: t('lessons.pack.cancelTitle', { name: p.Name, who: p.ForName }),
                    body: (
                        <div className="formstack">
                            <div>{t('lessons.pack.cancelBody', { amount: money(Number(p.PriceCents)) })}</div>
                            <input className="input" maxLength={200} value={reason} placeholder={t('lessons.pack.reasonPlaceholder')} aria-label={t('lessons.pack.reason')}
                                data-testid={`lessons-pack-cancel-${String(p.PackID)}-reason`} onChange={(e) => setReason(e.target.value)} />
                        </div>
                    ),
                    okLabel: t('lessons.pack.cancel'),
                }}
                confirmBlocked={reason.trim().length < 3 ? t('lessons.pack.reasonShort') : null}
                run={async () => {
                    const r = await svc.packCancel(p.PackID, reason.trim());
                    if (r.success) setNote(t('lessons.pack.cancelledNote', { name: p.Name, who: p.ForName }));
                    return r;
                }}
                onDone={() => { setReason(''); void load(); }} />
        ) : null) },
    ];

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const billWord = (b: LessonBillAt) => t(`lessons.settings.billAt.${b}`);
    const lateWord = (l: LessonLateCancel) => t(`lessons.settings.late.${l}`);
    return (
        <div className="page" data-testid="lessons-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            {data && readOnly ? <Notice kind="info">{t('lessons.readOnlyConsole')}</Notice> : null}

            {data ? (
                <Panel title={t('lessons.coaches.title')} count={coaches.filter((c) => Number(c.GivesLessons) === 1).length} hint={t('lessons.coaches.hint')}>
                    {coaches.length === 0 ? <EmptyState>{t('lessons.coaches.none')}</EmptyState> : (
                        <table className="table" data-testid="lessons-coaches">
                            <thead><tr>
                                <th>{t('lessons.coaches.name')}</th><th>{t('lessons.coaches.gives')}</th>{seesMinors ? <th>{t('lessons.coaches.minors')}</th> : null}
                                <th>{t('lessons.coaches.free')}</th><th>{t('lessons.coaches.upcoming')}</th><th />
                            </tr></thead>
                            <tbody>
                                {coaches.map((c) => {
                                    const gives = Number(c.GivesLessons) === 1;
                                    return (
                                        <tr key={c.CoachUserID} data-testid={`lessons-coach-row-${String(c.CoachUserID)}`}>
                                            <td>{c.Name}</td>
                                            <td>{gives ? <Badge tone="success">{t('lessons.coaches.yes')}</Badge> : <Badge tone="neutral">{t('lessons.coaches.no')}</Badge>}</td>
                                            {seesMinors ? (
                                                <td data-testid={`lessons-coach-minors-${String(c.CoachUserID)}`}>{c.MinorsOk === null || c.MinorsOk === undefined ? '—'
                                                    : Number(c.MinorsOk) === 1 ? <Badge tone="success">{t('lessons.coaches.minorsOk')}</Badge>
                                                        : <Badge tone="warning" title={t('lessons.coaches.minorsWhy')}>{t('lessons.coaches.minorsNo')}</Badge>}</td>
                                            ) : null}
                                            <td>{Number(c.FreeSlots)}</td>
                                            <td>{Number(c.Upcoming)}</td>
                                            <td>{canCoaches ? (
                                                <ActionButton label={gives ? t('lessons.coaches.stop') : t('lessons.coaches.start')} look="ghost" tone={gives ? 'danger' : 'default'}
                                                    testid={`lessons-coach-${String(c.CoachUserID)}`}
                                                    run={async () => {
                                                        const r = await svc.coachSet(clubID, c.CoachUserID, !gives);
                                                        if (r.success) setNote(gives ? t('lessons.coaches.stopped', { name: c.Name }) : t('lessons.coaches.started', { name: c.Name }));
                                                        return r;
                                                    }}
                                                    onDone={() => { void load(); }} />
                                            ) : null}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('lessons.type.title')} count={data.types.length} hint={t('lessons.type.hint')}>
                    {data.types.length === 0 ? <EmptyState>{t('lessons.type.none')}</EmptyState> : (
                        <table className="table" data-testid="lessons-types">
                            <thead><tr>
                                <th>{t('lessons.type.name')}</th><th>{t('lessons.type.whose')}</th><th>{t('lessons.type.length')}</th><th>{t('lessons.type.players')}</th>
                                <th>{t('lessons.type.price')}</th><th>{t('lessons.type.packs')}</th><th />
                            </tr></thead>
                            <tbody>
                                {data.types.map((ty) => (
                                    <tr key={ty.TypeID} data-testid={`lessons-type-row-${String(ty.TypeID)}`}>
                                        <td>{ty.Name}{Number(ty.Active ?? 1) === 1 ? null : <> <Badge tone="neutral">{t('lessons.type.inactive')}</Badge></>}</td>
                                        <td>{whoseType(ty)}</td>
                                        <td>{t('lessons.type.minutes', { n: Number(ty.Minutes) })}</td>
                                        <td>{Number(ty.MaxPlayers)}</td>
                                        <td>{Number(ty.PriceCents) === 0 ? t('lessons.type.free') : `${money(Number(ty.PriceCents))} ${t('lessons.type.perPlayer')}`}</td>
                                        <td>{offersOf(ty.TypeID).length === 0 ? <span className="table__muted">—</span> : offersOf(ty.TypeID).map((o) => (
                                            <div key={o.OfferID}>{t('lessons.type.packLine', { n: Number(o.Lessons), amount: money(Number(o.PriceCents)), weeks: Number(o.ValidWeeks) })}</div>
                                        ))}</td>
                                        <td>{canTypes ? <button type="button" className="btn btn--ghost" onClick={() => openType(ty)} data-testid={`lessons-type-edit-${String(ty.TypeID)}`}>{t('lessons.edit')}</button> : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {canTypes && !type ? <div className="actionrow"><button type="button" className="btn" onClick={() => openType(null)} data-testid="lessons-type-add">{t('lessons.type.add')}</button></div> : null}
                    {type ? (
                        <div className="formstack" data-testid="lessons-type-form">
                            <h3 className="panel__subtitle">{type.TypeID ? t('lessons.type.editTitle', { name: type.Name }) : t('lessons.type.add')}</h3>
                            <div className="formgrid">
                                <Field label={t('lessons.type.name')} htmlFor="lt-name">
                                    <input id="lt-name" className="input" maxLength={60} placeholder={t('lessons.type.namePlaceholder')} value={type.Name} data-testid="lessons-type-name"
                                        onChange={(e) => setType({ ...type, Name: e.target.value })} />
                                </Field>
                                <Field label={t('lessons.type.whose')} htmlFor="lt-coach">
                                    <select id="lt-coach" className="input input--select" value={type.CoachUserID} data-testid="lessons-type-coach" onChange={(e) => setType({ ...type, CoachUserID: Number(e.target.value) })}>
                                        <option value={0}>{t('lessons.type.club')}</option>
                                        {coaches.map((c) => <option key={c.CoachUserID} value={c.CoachUserID}>{c.Name}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('lessons.type.length')} htmlFor="lt-minutes">
                                    <select id="lt-minutes" className="input input--select" value={type.Minutes} data-testid="lessons-type-minutes" onChange={(e) => setType({ ...type, Minutes: Number(e.target.value) })}>
                                        {MINUTES.map((m) => <option key={m} value={m}>{t('lessons.type.minutes', { n: m })}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('lessons.type.players')} htmlFor="lt-players">
                                    <select id="lt-players" className="input input--select" value={type.MaxPlayers} data-testid="lessons-type-players" onChange={(e) => setType({ ...type, MaxPlayers: Number(e.target.value) })}>
                                        {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('lessons.type.priceLong')} htmlFor="lt-price">
                                    <input id="lt-price" className="input" inputMode="decimal" placeholder="25,00" value={type.Price} data-testid="lessons-type-price"
                                        onChange={(e) => setType({ ...type, Price: e.target.value })} />
                                </Field>
                            </div>
                            <label><input type="checkbox" checked={type.Active} onChange={(e) => setType({ ...type, Active: e.target.checked })} /> {t('lessons.type.active')}</label>
                            <div className="field">
                                <span className="field__label">{t('lessons.type.packs')}</span>
                                <div className="panel__hint">{t('lessons.type.packsHint')}</div>
                                {type.packs.map((p, i) => {
                                    const setPack = (x: Partial<PackDraft>) => setType({ ...type, packs: type.packs.map((q, j) => (j === i ? { ...q, ...x } : q)) });
                                    return (
                                        <div key={`${String(p.OfferID)}-${String(i)}`} className="formrow" style={{ flexWrap: 'wrap', alignItems: 'center' }} data-testid={`lessons-type-pack-${String(i)}`}>
                                            <input className="input" style={{ width: 80 }} inputMode="numeric" aria-label={t('lessons.type.packLessons')} value={p.Lessons}
                                                data-testid={`lessons-type-pack-${String(i)}-lessons`} onChange={(e) => setPack({ Lessons: e.target.value })} />
                                            <span>{t('lessons.type.packLessonsFor')}</span>
                                            <input className="input" style={{ width: 110 }} inputMode="decimal" aria-label={t('lessons.type.packPrice')} value={p.Price} placeholder="110,00"
                                                data-testid={`lessons-type-pack-${String(i)}-price`} onChange={(e) => setPack({ Price: e.target.value })} />
                                            <span>{t('lessons.type.packValid')}</span>
                                            <input className="input" style={{ width: 80 }} inputMode="numeric" aria-label={t('lessons.type.packWeeks')} value={p.Weeks}
                                                data-testid={`lessons-type-pack-${String(i)}-weeks`} onChange={(e) => setPack({ Weeks: e.target.value })} />
                                            <span>{t('lessons.type.packWeeksWord')}</span>
                                            <button type="button" className="btn btn--ghost" onClick={() => setType({ ...type, packs: type.packs.filter((_, j) => j !== i) })}>{t('lessons.type.packRemove')}</button>
                                        </div>
                                    );
                                })}
                                {type.packs.length < 5 ? (
                                    <div><button type="button" className="btn btn--ghost" data-testid="lessons-type-pack-add"
                                        onClick={() => setType({ ...type, packs: [...type.packs, { OfferID: 0, Lessons: '5', Price: '', Weeks: '10' }] })}>{t('lessons.type.packAdd')}</button></div>
                                ) : null}
                            </div>
                            {formError ? <Notice kind="error">{formError}</Notice> : null}
                            <div className="actionrow">
                                <button type="button" className="btn btn--ghost" onClick={() => setType(null)}>{t('common.cancel')}</button>
                                <button type="button" className="btn" disabled={saving || typeWhy(type) !== null} title={typeWhy(type) ?? undefined}
                                    onClick={() => { void saveType(type); }} data-testid="lessons-type-save">{t('common.save')}</button>
                            </div>
                            {typeWhy(type) ? <div className="panel__hint">{typeWhy(type)}</div> : null}
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('lessons.settings.title')} hint={t('lessons.settings.hint')}>
                    {!settings ? (
                        <>
                            <div className="kv" data-testid="lessons-settings">
                                <span className="kv__k">{t('lessons.settings.billAtLabel')}</span><span className="kv__v">{billWord(data.settings.BillAt)}</span>
                                <span className="kv__k">{t('lessons.settings.dueDays')}</span><span className="kv__v">{t('lessons.settings.days', { n: Number(data.settings.DueDays) })}</span>
                                <span className="kv__k">{t('lessons.settings.cancelHours')}</span><span className="kv__v">{t('lessons.settings.hours', { n: Number(data.settings.CancelHours) })}</span>
                                <span className="kv__k">{t('lessons.settings.lateLabel')}</span><span className="kv__v">{lateWord(data.settings.LateCancel)}</span>
                                <span className="kv__k">{t('lessons.settings.noShow')}</span><span className="kv__v">{Number(data.settings.NoShowCents) === 0 ? t('lessons.settings.noFee') : money(Number(data.settings.NoShowCents))}</span>
                            </div>
                            {canSettings ? <div className="actionrow"><button type="button" className="btn btn--ghost" onClick={() => openSettings(data.settings)} data-testid="lessons-settings-edit">{t('lessons.edit')}</button></div> : null}
                        </>
                    ) : (
                        <div className="formstack" data-testid="lessons-settings-form">
                            <div className="formgrid">
                                <Field label={t('lessons.settings.billAtLabel')} htmlFor="ls-bill">
                                    <select id="ls-bill" className="input input--select" value={settings.BillAt} data-testid="lessons-settings-bill" onChange={(e) => setSettings({ ...settings, BillAt: e.target.value as LessonBillAt })}>
                                        {(['booking', 'held'] as const).map((b) => <option key={b} value={b}>{billWord(b)}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('lessons.settings.dueDays')} htmlFor="ls-due">
                                    <input id="ls-due" className="input" inputMode="numeric" value={settings.DueDays} onChange={(e) => setSettings({ ...settings, DueDays: e.target.value })} />
                                </Field>
                                <Field label={t('lessons.settings.cancelHours')} htmlFor="ls-hours">
                                    <input id="ls-hours" className="input" inputMode="numeric" value={settings.CancelHours} data-testid="lessons-settings-hours" onChange={(e) => setSettings({ ...settings, CancelHours: e.target.value })} />
                                </Field>
                                <Field label={t('lessons.settings.lateLabel')} htmlFor="ls-late">
                                    <select id="ls-late" className="input input--select" value={settings.LateCancel} onChange={(e) => setSettings({ ...settings, LateCancel: e.target.value as LessonLateCancel })}>
                                        {(['none', 'half', 'all'] as const).map((l) => <option key={l} value={l}>{lateWord(l)}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('lessons.settings.noShow')} htmlFor="ls-noshow">
                                    <input id="ls-noshow" className="input" inputMode="decimal" placeholder="0,00" value={settings.NoShow} onChange={(e) => setSettings({ ...settings, NoShow: e.target.value })} />
                                </Field>
                            </div>
                            {formError ? <Notice kind="error">{formError}</Notice> : null}
                            <div className="actionrow">
                                <button type="button" className="btn btn--ghost" onClick={() => setSettings(null)}>{t('common.cancel')}</button>
                                <button type="button" className="btn" disabled={saving || settingsWhy(settings) !== null} title={settingsWhy(settings) ?? undefined}
                                    onClick={() => { void saveSettings(settings); }} data-testid="lessons-settings-save">{t('common.save')}</button>
                            </div>
                            {settingsWhy(settings) ? <div className="panel__hint">{settingsWhy(settings)}</div> : null}
                        </div>
                    )}
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('lessons.list.title')} count={list ? list.lessons.filter((l) => l.Status === 'booked').length : undefined} hint={t('lessons.list.hint')}>
                    <div className="formrow" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
                        <input type="date" className="input" value={from} aria-label={t('lessons.list.from')} data-testid="lessons-list-from" onChange={(e) => { if (e.target.value) setFrom(e.target.value); }} />
                        <input type="date" className="input" value={to} aria-label={t('lessons.list.to')} data-testid="lessons-list-to" onChange={(e) => { if (e.target.value) setTo(e.target.value); }} />
                        <select className="input input--select" value={coach} aria-label={t('lessons.list.coach')} data-testid="lessons-coach-filter" onChange={(e) => setCoach(Number(e.target.value))}>
                            <option value={0}>{t('lessons.list.allCoaches')}</option>
                            {coaches.map((c) => <option key={c.CoachUserID} value={c.CoachUserID}>{c.Name}</option>)}
                        </select>
                    </div>
                    {to < from ? <Notice kind="info">{t('lessons.list.toBeforeFrom')}</Notice> : null}
                    <div data-testid="lessons-list">
                        <DataTable columns={lessonColumns} rows={list?.lessons ?? []} rowKey={(l) => l.LessonID} loading={!list} emptyMessage={t('lessons.list.none')}
                            csvName={`privatni-sati-${club.Slug}-${from}-${to}.csv`} />
                    </div>
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('lessons.hours.title')} hint={t('lessons.hours.hint')}
                    actions={(
                        <ActionButton label={t('lessons.hours.csv')} look="btn" allowedInReadOnly testid="lessons-hours-csv"
                            run={() => files.hoursCsv(clubID, month.replace('-', ''), coach)} />
                    )}>
                    <div className="formrow" style={{ marginBottom: 8 }}>
                        <input type="month" className="input" value={month} aria-label={t('lessons.hours.month')} data-testid="lessons-hours-month" onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} />
                    </div>
                    {!hours ? <Spinner /> : hours.length === 0 ? <EmptyState>{t('lessons.hours.none')}</EmptyState> : (
                        <table className="table" data-testid="lessons-hours">
                            <thead><tr>
                                <th>{t('lessons.hours.coach')}</th><th>{t('lessons.hours.held')}</th><th>{t('lessons.hours.hoursCol')}</th><th>{t('lessons.hours.players')}</th>
                                <th>{t('lessons.hours.noShow')}</th><th>{t('lessons.hours.unmarked')}</th><th>{t('lessons.hours.cancelled')}</th>
                            </tr></thead>
                            <tbody>
                                {hours.map((h) => (
                                    <tr key={`${String(h.CoachUserID ?? 0)}-${h.CoachName}`} data-testid={`lessons-hours-${String(h.CoachUserID ?? 0)}`}>
                                        <td>{h.CoachName || '—'}</td>
                                        <td>{Number(h.Held)}</td>
                                        <td>{(Math.round((Number(h.Minutes) / 60) * 100) / 100).toFixed(2).replace('.', ',')}</td>
                                        <td>{Number(h.Players)}</td>
                                        <td>{Number(h.NoShow)}</td>
                                        <td>{Number(h.Unmarked) > 0 ? <Badge tone="warning">{Number(h.Unmarked)}</Badge> : 0}</td>
                                        <td>{Number(h.Cancelled)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('lessons.pack.title')} count={data.packs.filter((p) => p.Status === 'active' && Number(p.Expired) === 0 && Number(p.Used) < Number(p.Lessons)).length} hint={t('lessons.pack.hint')}>
                    <div data-testid="lessons-packs">
                        <DataTable columns={packColumns} rows={data.packs} rowKey={(p) => p.PackID} loading={loading} emptyMessage={t('lessons.pack.none')}
                            csvName={`paketi-${club.Slug}.csv`} />
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
