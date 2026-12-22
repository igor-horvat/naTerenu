import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    COURT_WEEKDAYS, SURFACES, useBookingsService, type BookingClash, type ClubCourtsAnswer, type CourtBlockRow, type CourtPeriodRow, type CourtRow,
    type CourtRules, type Surface,
} from '@library/services/bookingsService';
import { parseIds } from '@library/services/clubsService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, formatDate } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { BookingClashCard } from './bookingsUi';
import { CourtPricesPanel } from './CourtPricesPanel';

/**
 * TERENI (/club/courts; PLAN §4.18 steps 1-3; task 70), the board: THE CLUB'S COURTS AND HOW THEY ARE BOOKED.
 *   * Tereni: each court (a place of the kind `court`) with the sports it serves (the club's sections), its surface, indoor or
 *     out, lights, and whether members may book it;
 *   * Radno vrijeme: periods (Zima, Ljeto, Balon …) with the hours per weekday, the club's (every court) or one court's own (it
 *     wins over the club's on its days);
 *   * Pravila: the slot, the shortest and longest booking, how many days ahead, how many open bookings a member holds, the
 *     cancel window, whether members see who booked (off: "zauzeto");
 *   * Blokade: the board's one-off or weekly blocks (a club event on a court blocks its time by itself). A new block over
 *     bookings lists them, and the board may cancel them with a reason (the bookers get an alert and a push).
 *   * Cijene (task 71, `CourtPricesPanel`): the price rules, the billing, the month's run and the court charges -- for the
 *     president and the treasurer while the feature `courtPrices` is on (ClubCourtsGet's `my.PricesOn` / `my.CanPrice`).
 * The president and the secretary change the courts, the hours and the rules (ClubCourtsGet's `my.CanEdit`); the treasurer
 * reads them and adds blocks (`my.CanBlock`). The API decides again on every call. The feature `courts` must be on.
 */
interface CourtDraft { PlaceID: number; Name: string; Address: string; Surface: Surface | ''; Indoor: boolean; Lights: boolean; Bookable: boolean; Active: boolean; SectionIDs: number[] }
interface DayHours { open: boolean; OpensAt: string; ClosesAt: string }
interface PeriodDraft { PeriodID: number; PlaceID: number; Name: string; FromDate: string; ToDate: string; days: DayHours[] }
interface BlockDraft { PlaceID: number; Reason: string; Day: string; Start: string; End: string; Days: number[]; Until: string }

const WD_KEY = ['calendar.wd.0', 'calendar.wd.1', 'calendar.wd.2', 'calendar.wd.3', 'calendar.wd.4', 'calendar.wd.5', 'calendar.wd.6'];
/** The half hours of a day, '00:00' .. '24:00' (a period's hours are on the half hour: ClubCourtPeriodSave). */
const HALF_HOURS = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
/** Quarter hours for a block (BookingCreate's grid is the slot; a block may be any 15 minutes). */
const QUARTERS = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);

const todayLocal = (): string => {
    const d = new Date();
    return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const plusDays = (day: string, n: number): string => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};
const daysOfMask = (mask: number): number[] => COURT_WEEKDAYS.filter((w) => (Number(mask) & (1 << w)) !== 0);
const toggle = (xs: readonly number[], x: number): number[] => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]).sort((a, b) => a - b);

export const CourtsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useBookingsService();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;

    const [data, setData] = useState<ClubCourtsAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [court, setCourt] = useState<CourtDraft | null>(null);
    const [period, setPeriod] = useState<PeriodDraft | null>(null);
    const [rules, setRules] = useState<CourtRules | null>(null);
    const [block, setBlock] = useState<BlockDraft | null>(null);
    const [clashes, setClashes] = useState<BookingClash[]>([]);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.courts(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setRules(r.data.rules); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('courts.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    const canEdit = !readOnly && Number(data?.my.CanEdit) === 1;
    const canBlock = !readOnly && Number(data?.my.CanBlock) === 1;
    const courts = data?.courts ?? [];
    const sections = data?.sections ?? [];
    const courtName = useCallback((placeID: number | null) => (placeID ? courts.find((c) => c.PlaceID === Number(placeID))?.Name ?? '—' : t('courts.allCourts')), [courts, t]);
    const sectionNames = (c: CourtRow) => parseIds(c.SectionIDs).map((id) => sections.find((s) => s.SectionID === id)?.Sport).filter(Boolean).join(', ');
    const hoursOf = useMemo(() => {
        const m = new Map<number, Map<number, { OpensAt: string; ClosesAt: string }>>();
        for (const h of data?.hours ?? []) {
            const p = m.get(Number(h.PeriodID)) ?? new Map<number, { OpensAt: string; ClosesAt: string }>();
            p.set(Number(h.Weekday), { OpensAt: h.OpensAt.slice(0, 5), ClosesAt: h.ClosesAt.slice(0, 5) });
            m.set(Number(h.PeriodID), p);
        }
        return m;
    }, [data]);

    const done = (text: string) => { setNote(text); setFormError(null); void load(); };
    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>, ok: string, close: () => void) => {
        setSaving(true);
        const r = await call();
        setSaving(false);
        if (r.success) { close(); done(ok); } else setFormError(r.error ?? t('common.error'));
    };

    // ---- a court
    const openCourt = (c: CourtRow | null) => {
        setFormError(null); setPeriod(null); setBlock(null);
        setCourt(c ? {
            PlaceID: c.PlaceID, Name: c.Name, Address: c.Address ?? '', Surface: c.Surface ?? '', Indoor: Number(c.Indoor) === 1, Lights: Number(c.Lights) === 1,
            Bookable: Number(c.Bookable) === 1, Active: Number(c.Active) === 1, SectionIDs: parseIds(c.SectionIDs),
        } : { PlaceID: 0, Name: '', Address: '', Surface: 'clay', Indoor: false, Lights: false, Bookable: true, Active: true, SectionIDs: sections.filter((s) => Number(s.Active) === 1).map((s) => s.SectionID) });
    };
    const saveCourt = (d: CourtDraft) => run(() => svc.courtSave(clubID, d.PlaceID, {
        Name: d.Name.trim(), Address: d.Address.trim(), Surface: d.Surface, Indoor: d.Indoor ? 1 : 0, Lights: d.Lights ? 1 : 0, Bookable: d.Bookable ? 1 : 0,
        Active: d.Active ? 1 : 0, SectionIDs: d.SectionIDs,
    }), t('courts.court.saved', { name: d.Name.trim() }), () => setCourt(null));

    // ---- a period and its hours
    const openPeriod = (p: CourtPeriodRow | null) => {
        setFormError(null); setCourt(null); setBlock(null);
        const h = p ? hoursOf.get(Number(p.PeriodID)) : undefined;
        setPeriod({
            PeriodID: p?.PeriodID ?? 0, PlaceID: p?.PlaceID ? Number(p.PlaceID) : 0, Name: p?.Name ?? '', FromDate: p ? p.FromDate.slice(0, 10) : todayLocal(),
            ToDate: p ? p.ToDate.slice(0, 10) : plusDays(todayLocal(), 120),
            days: COURT_WEEKDAYS.map((w) => {
                const x = h?.get(w);
                return x ? { open: true, OpensAt: x.OpensAt, ClosesAt: x.ClosesAt } : { open: !p, OpensAt: '07:00', ClosesAt: '22:00' };
            }),
        });
    };
    const savePeriod = (d: PeriodDraft) => run(() => svc.periodSave(clubID, d.PeriodID, {
        PlaceID: d.PlaceID, Name: d.Name.trim(), FromDate: d.FromDate, ToDate: d.ToDate,
        Hours: d.days.flatMap((x, w) => (x.open ? [{ Weekday: w, OpensAt: x.OpensAt, ClosesAt: x.ClosesAt }] : [])),
    }), t('courts.period.saved', { name: d.Name.trim() }), () => setPeriod(null));
    const hoursLine = (p: CourtPeriodRow): string => {
        const h = hoursOf.get(Number(p.PeriodID));
        if (!h || h.size === 0) return t('courts.period.closedAll');
        return COURT_WEEKDAYS.map((w) => `${t(WD_KEY[w])} ${h.get(w) ? `${h.get(w)!.OpensAt}–${h.get(w)!.ClosesAt}` : t('courts.period.closed')}`).join(' · ');
    };

    // ---- the rules
    const setRule = (k: keyof CourtRules, v: number) => setRules((r) => (r ? { ...r, [k]: v } : r));

    // ---- a block
    const openBlock = () => {
        setFormError(null); setCourt(null); setPeriod(null); setClashes([]);
        const day = todayLocal();
        setBlock({ PlaceID: 0, Reason: '', Day: day, Start: '08:00', End: '10:00', Days: [], Until: plusDays(day, 90) });
    };
    const saveBlock = async (d: BlockDraft) => {
        setSaving(true);
        const mask = d.Days.reduce((m, w) => m | (1 << w), 0);
        const r = await svc.blockAdd(clubID, {
            PlaceID: d.PlaceID, Reason: d.Reason.trim(), StartLocal: `${d.Day} ${d.Start}`, EndLocal: `${d.Day} ${d.End}`, RepeatDays: mask, RepeatUntil: mask ? d.Until : null,
        });
        setSaving(false);
        if (r.success && r.data) {
            setBlock(null);
            setClashes(r.data.bookingClashes ?? []);
            done(t('courts.block.saved', { reason: d.Reason.trim() }));
        } else setFormError(r.error ?? t('common.error'));
    };
    const blockWhen = (b: CourtBlockRow): string => {
        const time = `${b.StartLocal.slice(11, 16)}–${b.EndLocal.slice(11, 16)}`;
        if (!Number(b.RepeatDays)) return `${formatDate(b.StartLocal.slice(0, 10))} · ${time}`;
        return t('courts.block.weekly', {
            days: daysOfMask(b.RepeatDays).map((w) => t(WD_KEY[w])).join(', '), time, from: formatDate(b.StartLocal.slice(0, 10)), until: formatDate(b.RepeatUntil),
        });
    };

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    return (
        <div className="page" data-testid="courts-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            {data && !canEdit ? <Notice kind="info">{readOnly ? t('courts.readOnlyConsole') : t('courts.readOnly')}</Notice> : null}
            {clashes.length > 0 ? <BookingClashCard clubID={clubID} clashes={clashes} onDone={() => { setClashes([]); void load(); }} testid="courts-block-clashes" /> : null}

            {data ? (
                <Panel title={t('courts.court.title')} count={courts.length} hint={t('courts.court.hint')}>
                    {courts.length === 0 ? <EmptyState>{t('courts.court.none')}</EmptyState> : (
                        <table className="table" data-testid="courts-table">
                            <thead><tr>
                                <th>{t('courts.court.name')}</th><th>{t('courts.court.sports')}</th><th>{t('courts.court.surface')}</th>
                                <th>{t('courts.court.where')}</th><th>{t('courts.court.bookable')}</th><th />
                            </tr></thead>
                            <tbody>
                                {courts.map((c) => (
                                    <tr key={c.PlaceID} data-testid={`courts-row-${String(c.PlaceID)}`}>
                                        <td>{c.Name}{Number(c.Active) === 1 ? null : <> <Badge tone="neutral">{t('courts.court.inactive')}</Badge></>}
                                            {c.Address ? <div className="table__muted">{c.Address}</div> : null}</td>
                                        <td>{sectionNames(c) || <span className="table__muted">—</span>}</td>
                                        <td>{c.Surface ? t(`courts.surface.${c.Surface}`) : '—'}</td>
                                        <td>{Number(c.Indoor) === 1 ? t('courts.court.indoor') : t('courts.court.outdoor')}{Number(c.Lights) === 1 ? ` · ${t('courts.court.lights')}` : ''}</td>
                                        <td>{Number(c.Bookable) === 1 ? <Badge tone="success">{t('courts.court.yes')}</Badge> : <Badge tone="neutral">{t('courts.court.no')}</Badge>}</td>
                                        <td>{canEdit ? <button type="button" className="btn btn--ghost" onClick={() => openCourt(c)} data-testid={`courts-edit-${String(c.PlaceID)}`}>{t('courts.edit')}</button> : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {canEdit && !court ? <div className="actionrow"><button type="button" className="btn" onClick={() => openCourt(null)} data-testid="courts-add">{t('courts.court.add')}</button></div> : null}
                    {court ? (
                        <div className="formstack" data-testid="courts-form">
                            <h3 className="panel__subtitle">{court.PlaceID ? t('courts.court.editTitle', { name: court.Name }) : t('courts.court.add')}</h3>
                            <div className="formgrid">
                                <Field label={t('courts.court.name')} htmlFor="cf-name">
                                    <input id="cf-name" className="input" maxLength={100} placeholder={t('courts.court.namePlaceholder')} value={court.Name} data-testid="courts-form-name"
                                        onChange={(e) => setCourt({ ...court, Name: e.target.value })} />
                                </Field>
                                <Field label={t('courts.court.address')} htmlFor="cf-address">
                                    <input id="cf-address" className="input" maxLength={200} value={court.Address} onChange={(e) => setCourt({ ...court, Address: e.target.value })} />
                                </Field>
                                <Field label={t('courts.court.surface')} htmlFor="cf-surface">
                                    <select id="cf-surface" className="input input--select" value={court.Surface} data-testid="courts-form-surface"
                                        onChange={(e) => setCourt({ ...court, Surface: e.target.value as Surface | '' })}>
                                        <option value="">—</option>
                                        {SURFACES.map((s) => <option key={s} value={s}>{t(`courts.surface.${s}`)}</option>)}
                                    </select>
                                </Field>
                            </div>
                            <div className="formrow" style={{ flexWrap: 'wrap' }}>
                                <label><input type="checkbox" checked={court.Indoor} onChange={(e) => setCourt({ ...court, Indoor: e.target.checked })} /> {t('courts.court.indoor')}</label>
                                <label><input type="checkbox" checked={court.Lights} onChange={(e) => setCourt({ ...court, Lights: e.target.checked })} /> {t('courts.court.lights')}</label>
                                <label><input type="checkbox" checked={court.Bookable} data-testid="courts-form-bookable" onChange={(e) => setCourt({ ...court, Bookable: e.target.checked })} /> {t('courts.court.bookableLong')}</label>
                                <label><input type="checkbox" checked={court.Active} onChange={(e) => setCourt({ ...court, Active: e.target.checked })} /> {t('courts.court.active')}</label>
                            </div>
                            <div className="field">
                                <span className="field__label">{t('courts.court.sportsLong')}</span>
                                <div className="formrow" style={{ flexWrap: 'wrap' }}>
                                    {sections.length === 0 ? <span className="table__muted">{t('courts.court.noSections')}</span> : sections.map((s) => (
                                        <label key={s.SectionID}><input type="checkbox" checked={court.SectionIDs.includes(s.SectionID)} data-testid={`courts-form-section-${String(s.SectionID)}`}
                                            onChange={() => setCourt({ ...court, SectionIDs: toggle(court.SectionIDs, s.SectionID) })} /> {s.Sport}{Number(s.Active) === 1 ? '' : ` (${t('courts.court.inactive')})`}</label>
                                    ))}
                                </div>
                            </div>
                            {formError ? <Notice kind="error">{formError}</Notice> : null}
                            <div className="actionrow">
                                <button type="button" className="btn btn--ghost" onClick={() => setCourt(null)}>{t('common.cancel')}</button>
                                <button type="button" className="btn" disabled={saving || court.Name.trim().length < 1} title={court.Name.trim() ? undefined : t('courts.court.nameMissing')}
                                    onClick={() => { void saveCourt(court); }} data-testid="courts-form-save">{t('common.save')}</button>
                            </div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('courts.period.title')} count={data.periods.length} hint={t('courts.period.hint')}>
                    {data.periods.length === 0 ? <EmptyState>{t('courts.period.none')}</EmptyState> : (
                        <table className="table" data-testid="courts-periods">
                            <thead><tr><th>{t('courts.period.name')}</th><th>{t('courts.period.court')}</th><th>{t('courts.period.dates')}</th><th>{t('courts.period.hours')}</th><th /></tr></thead>
                            <tbody>
                                {data.periods.map((p) => (
                                    <tr key={p.PeriodID} data-testid={`courts-period-${String(p.PeriodID)}`}>
                                        <td>{p.Name}{Number(p.Current) === 1 ? <> <Badge tone="success">{t('courts.period.current')}</Badge></> : null}</td>
                                        <td>{courtName(p.PlaceID)}</td>
                                        <td>{formatDate(p.FromDate)} – {formatDate(p.ToDate)}</td>
                                        <td style={{ fontSize: 12 }}>{hoursLine(p)}</td>
                                        <td>{canEdit ? (
                                            <div className="actionrow actionrow--tight">
                                                <button type="button" className="btn btn--ghost" onClick={() => openPeriod(p)} data-testid={`courts-period-edit-${String(p.PeriodID)}`}>{t('courts.edit')}</button>
                                                <ActionButton label={t('courts.period.delete')} look="ghost" tone="danger" testid={`courts-period-delete-${String(p.PeriodID)}`}
                                                    confirm={{ title: t('courts.period.deleteTitle', { name: p.Name }), body: t('courts.period.deleteBody'), okLabel: t('courts.period.delete') }}
                                                    run={() => svc.periodDelete(p.PeriodID)} onDone={() => done(t('courts.period.deleted', { name: p.Name }))} />
                                            </div>
                                        ) : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {canEdit && !period ? <div className="actionrow"><button type="button" className="btn" onClick={() => openPeriod(null)} data-testid="courts-period-add">{t('courts.period.add')}</button></div> : null}
                    {period ? (
                        <div className="formstack" data-testid="courts-period-form">
                            <h3 className="panel__subtitle">{period.PeriodID ? t('courts.period.editTitle', { name: period.Name }) : t('courts.period.add')}</h3>
                            <div className="formgrid">
                                <Field label={t('courts.period.name')} htmlFor="pf-name">
                                    <input id="pf-name" className="input" maxLength={60} placeholder={t('courts.period.namePlaceholder')} value={period.Name} data-testid="courts-period-name"
                                        onChange={(e) => setPeriod({ ...period, Name: e.target.value })} />
                                </Field>
                                <Field label={t('courts.period.court')} htmlFor="pf-court">
                                    <select id="pf-court" className="input input--select" value={period.PlaceID} data-testid="courts-period-court" onChange={(e) => setPeriod({ ...period, PlaceID: Number(e.target.value) })}>
                                        <option value={0}>{t('courts.allCourts')}</option>
                                        {courts.map((c) => <option key={c.PlaceID} value={c.PlaceID}>{t('courts.period.ownOf', { name: c.Name })}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('courts.period.from')} htmlFor="pf-from">
                                    <input id="pf-from" type="date" className="input" value={period.FromDate} onChange={(e) => setPeriod({ ...period, FromDate: e.target.value })} />
                                </Field>
                                <Field label={t('courts.period.to')} htmlFor="pf-to">
                                    <input id="pf-to" type="date" className="input" value={period.ToDate} onChange={(e) => setPeriod({ ...period, ToDate: e.target.value })} />
                                </Field>
                            </div>
                            <table className="table" data-testid="courts-period-hours">
                                <tbody>
                                    {period.days.map((d, w) => {
                                        const setDay = (x: Partial<DayHours>) => setPeriod({ ...period, days: period.days.map((y, i) => (i === w ? { ...y, ...x } : y)) });
                                        return (
                                            <tr key={w}>
                                                <td style={{ width: 120 }}><label><input type="checkbox" checked={d.open} data-testid={`courts-period-open-${String(w)}`} onChange={(e) => setDay({ open: e.target.checked })} /> {t(WD_KEY[w])}</label></td>
                                                <td>{d.open ? (
                                                    <div className="formrow">
                                                        <select className="input input--select" value={d.OpensAt} aria-label={t('courts.period.opens')} onChange={(e) => setDay({ OpensAt: e.target.value })}>
                                                            {HALF_HOURS.slice(0, 48).map((h) => <option key={h} value={h}>{h}</option>)}
                                                        </select>
                                                        <span>–</span>
                                                        <select className="input input--select" value={d.ClosesAt} aria-label={t('courts.period.closes')} onChange={(e) => setDay({ ClosesAt: e.target.value })}>
                                                            {HALF_HOURS.slice(1).map((h) => <option key={h} value={h}>{h}</option>)}
                                                        </select>
                                                    </div>
                                                ) : <span className="table__muted">{t('courts.period.closed')}</span>}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                            {formError ? <Notice kind="error">{formError}</Notice> : null}
                            <div className="actionrow">
                                <button type="button" className="btn btn--ghost" onClick={() => setPeriod(null)}>{t('common.cancel')}</button>
                                <button type="button" className="btn" disabled={saving || period.Name.trim().length < 1 || !period.FromDate || !period.ToDate}
                                    onClick={() => { void savePeriod(period); }} data-testid="courts-period-save">{t('common.save')}</button>
                            </div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {data && rules ? (
                <Panel title={t('courts.rules.title')} hint={t('courts.rules.hint')}>
                    <div className="formgrid" data-testid="courts-rules">
                        <Field label={t('courts.rules.slot')} htmlFor="rf-slot">
                            <select id="rf-slot" className="input input--select" value={rules.SlotMinutes} disabled={!canEdit} data-testid="courts-rules-slot" onChange={(e) => setRule('SlotMinutes', Number(e.target.value))}>
                                {[30, 60].map((n) => <option key={n} value={n}>{t('courts.rules.minutes', { n })}</option>)}
                            </select>
                        </Field>
                        {([['MinMinutes', 30, 240, 30], ['MaxMinutes', 30, 480, 30], ['DaysAhead', 1, 90, 1], ['MaxOpen', 1, 20, 1], ['CancelHours', 0, 168, 1]] as const).map(([k, min, max, step]) => (
                            <Field key={k} label={t(`courts.rules.${k}`)} htmlFor={`rf-${k}`}>
                                <input id={`rf-${k}`} type="number" className="input" min={min} max={max} step={step} value={rules[k]} disabled={!canEdit} data-testid={`courts-rules-${k}`}
                                    onChange={(e) => setRule(k, Number(e.target.value))} />
                            </Field>
                        ))}
                    </div>
                    <label style={{ display: 'block', margin: '8px 0' }}>
                        <input type="checkbox" checked={Number(rules.MembersSeeNames) === 1} disabled={!canEdit} data-testid="courts-rules-names"
                            onChange={(e) => setRule('MembersSeeNames', e.target.checked ? 1 : 0)} /> {t('courts.rules.MembersSeeNames')}
                    </label>
                    <div className="panel__hint">{Number(rules.MembersSeeNames) === 1 ? t('courts.rules.namesOn') : t('courts.rules.namesOff')}</div>
                    {canEdit ? (
                        <div className="actionrow">
                            <button type="button" className="btn btn--ghost" onClick={() => setRules(data.rules)}>{t('courts.rules.reset')}</button>
                            <button type="button" className="btn" disabled={saving} data-testid="courts-rules-save"
                                onClick={() => { void run(() => svc.rulesSave(clubID, rules), t('courts.rules.saved'), () => undefined); }}>{t('common.save')}</button>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('courts.block.title')} count={data.blocks.length} hint={t('courts.block.hint')}>
                    {data.blocks.length === 0 ? <EmptyState>{t('courts.block.none')}</EmptyState> : (
                        <table className="table" data-testid="courts-blocks">
                            <thead><tr><th>{t('courts.block.court')}</th><th>{t('courts.block.reason')}</th><th>{t('courts.block.when')}</th><th /></tr></thead>
                            <tbody>
                                {data.blocks.map((b) => (
                                    <tr key={b.BlockID} data-testid={`courts-block-${String(b.BlockID)}`}>
                                        <td>{b.Court || courtName(b.PlaceID)}</td>
                                        <td>{b.Reason}</td>
                                        <td>{blockWhen(b)}</td>
                                        <td>{canBlock ? (
                                            <ActionButton label={t('courts.block.remove')} look="ghost" tone="danger" testid={`courts-block-remove-${String(b.BlockID)}`}
                                                confirm={{ title: t('courts.block.removeTitle', { reason: b.Reason }), body: t('courts.block.removeBody'), okLabel: t('courts.block.remove') }}
                                                run={() => svc.blockRemove(b.BlockID)} onDone={() => done(t('courts.block.removed', { reason: b.Reason }))} />
                                        ) : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {canBlock && !block ? <div className="actionrow"><button type="button" className="btn" onClick={openBlock} data-testid="courts-block-add">{t('courts.block.add')}</button></div> : null}
                    {block ? (
                        <div className="formstack" data-testid="courts-block-form">
                            <h3 className="panel__subtitle">{t('courts.block.add')}</h3>
                            <div className="formgrid">
                                <Field label={t('courts.block.court')} htmlFor="bf-court">
                                    <select id="bf-court" className="input input--select" value={block.PlaceID} data-testid="courts-block-court" onChange={(e) => setBlock({ ...block, PlaceID: Number(e.target.value) })}>
                                        <option value={0}>{t('courts.allCourts')}</option>
                                        {courts.map((c) => <option key={c.PlaceID} value={c.PlaceID}>{c.Name}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('courts.block.reason')} htmlFor="bf-reason">
                                    <input id="bf-reason" className="input" maxLength={200} placeholder={t('courts.block.reasonPlaceholder')} value={block.Reason} data-testid="courts-block-reason"
                                        onChange={(e) => setBlock({ ...block, Reason: e.target.value })} />
                                </Field>
                                <Field label={t('courts.block.day')} htmlFor="bf-day">
                                    <input id="bf-day" type="date" className="input" value={block.Day} data-testid="courts-block-day" onChange={(e) => setBlock({ ...block, Day: e.target.value })} />
                                </Field>
                                <Field label={t('courts.block.time')} htmlFor="bf-start">
                                    <div className="formrow">
                                        <select id="bf-start" className="input input--select" value={block.Start} data-testid="courts-block-start" onChange={(e) => setBlock({ ...block, Start: e.target.value })}>
                                            {QUARTERS.map((h) => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                        <span>–</span>
                                        <select className="input input--select" value={block.End} aria-label={t('courts.block.end')} data-testid="courts-block-end" onChange={(e) => setBlock({ ...block, End: e.target.value })}>
                                            {QUARTERS.slice(1).map((h) => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                </Field>
                            </div>
                            <div className="field">
                                <span className="field__label">{t('courts.block.repeat')}</span>
                                <div className="formrow" style={{ flexWrap: 'wrap' }}>
                                    {COURT_WEEKDAYS.map((w) => (
                                        <label key={w}><input type="checkbox" checked={block.Days.includes(w)} data-testid={`courts-block-weekday-${String(w)}`}
                                            onChange={() => setBlock({ ...block, Days: toggle(block.Days, w) })} /> {t(WD_KEY[w])}</label>
                                    ))}
                                </div>
                                {block.Days.length > 0 ? (
                                    <Field label={t('courts.block.until')} htmlFor="bf-until">
                                        <input id="bf-until" type="date" className="input" value={block.Until} onChange={(e) => setBlock({ ...block, Until: e.target.value })} />
                                    </Field>
                                ) : <div className="panel__hint">{t('courts.block.once')}</div>}
                            </div>
                            {formError ? <Notice kind="error">{formError}</Notice> : null}
                            <div className="actionrow">
                                <button type="button" className="btn btn--ghost" onClick={() => setBlock(null)}>{t('common.cancel')}</button>
                                <button type="button" className="btn" disabled={saving || block.Reason.trim().length < 2 || block.End <= block.Start}
                                    title={block.Reason.trim().length < 2 ? t('courts.block.reasonMissing') : block.End <= block.Start ? t('courts.block.timesWrong') : undefined}
                                    onClick={() => { void saveBlock(block); }} data-testid="courts-block-save">{t('courts.block.save')}</button>
                            </div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {data && Number(data.my.PricesOn) === 1 && Number(data.my.CanPrice) === 1 ? <CourtPricesPanel clubID={clubID} courts={courts} /> : null}
        </div>
    );
};
