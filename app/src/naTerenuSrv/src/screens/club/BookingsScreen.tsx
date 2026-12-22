import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBookingsService, type ClubBookingRow, type ClubBookingsAnswer } from '@library/services/bookingsService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, EmptyState, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { dateLocale } from '@/i18n';
import { isReadOnly } from '@/utils/readOnly';
import type { ChargeStatus } from '@library/services/feesService';
import { ChargeStatusBadge, money } from './feesUi';

/**
 * REZERVACIJE (/club/bookings; PLAN §4.18 step 7; task 70), the board: THE CLUB'S COURTS BY THE DAY AND THE WEEK, AND THE LIST.
 *   * Dan: the courts side by side, an hour a row: each booking with for whom, the club's events and the board's blocks;
 *   * Tjedan: a court a row, a day a column;
 *   * Popis: every booking of the 31 days from the day picked, cancelled ones too (who cancelled and why), with the CSV
 *     (DataTable's export: the rows shown) and Otkaži with a reason (the booker gets an alert and a push).
 * Task 71: Popis has the booking's price (frozen when booked; "gost" when the guest's price), what it owes now (a cancel in time
 * 0, a late one by the club's rule), "nije došao" and its charge's state (the charge itself lives in Članarine i uplate).
 * Members book in the app (Moje › Rezerviraj teren), the board for somebody in the app's "Klub" › Tereni. The API sends the
 * staff every name, never a contact (ClubBookingsList). The feature `booking` must be on.
 */
type View = 'day' | 'week' | 'list';
interface Item { PlaceID: number; StartLocal: string; EndLocal: string; kind: 'booking' | 'event' | 'block' | 'lesson'; title: string; booking?: ClubBookingRow }

const WD_KEY = ['calendar.wd.0', 'calendar.wd.1', 'calendar.wd.2', 'calendar.wd.3', 'calendar.wd.4', 'calendar.wd.5', 'calendar.wd.6'];
/** Zagreb's wall clock now, 'YYYY-MM-DD HH:MM' (the API's times are Zagreb's). */
const zagrebNow = (): string => new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
}).format(new Date()).replace('T', ' ').slice(0, 16);
const plusDays = (day: string, n: number): string => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};
const mondayOf = (day: string): string => plusDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
const clock = (local: string): string => local.slice(11, 16);
const range = (s: string, e: string): string => `${clock(s)}–${e.slice(0, 10) !== s.slice(0, 10) && clock(e) === '00:00' ? '24:00' : clock(e)}`;
const minutesOf = (local: string): number => Date.UTC(+local.slice(0, 4), +local.slice(5, 7) - 1, +local.slice(8, 10), +local.slice(11, 13), +local.slice(14, 16)) / 60000;

export const BookingsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useBookingsService();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;
    const [view, setView] = useState<View>('day');
    const [day, setDay] = useState(zagrebNow().slice(0, 10));
    const [placeID, setPlaceID] = useState(0);
    const [showCancelled, setShowCancelled] = useState(false);
    const [data, setData] = useState<ClubBookingsAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [reason, setReason] = useState('');

    const from = view === 'week' ? mondayOf(day) : day;
    const to = view === 'day' ? day : view === 'week' ? plusDays(mondayOf(day), 6) : plusDays(day, 30);
    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.clubList(clubID, from, to, placeID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, from, to, placeID]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('bookings.title'), [
        { id: 'today', label: t('bookings.today'), icon: '◎', onClick: () => setDay(zagrebNow().slice(0, 10)) },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    const courts = useMemo(() => (data?.courts ?? []).filter((c) => Number(c.Active) === 1 && (!placeID || c.PlaceID === placeID)), [data, placeID]);
    const items = useMemo((): Item[] => [
        ...(data?.bookings ?? []).filter((b) => b.Status === 'booked').map((b): Item => ({
            PlaceID: b.PlaceID, StartLocal: b.StartLocal, EndLocal: b.EndLocal, kind: 'booking', title: b.ForName || '—', booking: b,
        })),
        ...(data?.busy ?? []).map((x): Item => ({ PlaceID: x.PlaceID, StartLocal: x.StartLocal, EndLocal: x.EndLocal, kind: x.Kind, title: x.Title })),
    ].sort((a, b) => (a.StartLocal < b.StartLocal ? -1 : a.StartLocal > b.StartLocal ? 1 : 0)), [data]);
    const now = zagrebNow();

    const shift = (n: number) => setDay(plusDays(day, view === 'week' ? 7 * n : n));
    const dayWords = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' });
    const chip = (it: Item, withTime: boolean) => (
        <div key={`${it.kind}-${String(it.booking?.BookingID ?? '')}-${it.StartLocal}-${String(it.PlaceID)}`} data-testid={it.booking ? `bookings-item-${String(it.booking.BookingID)}` : undefined}
            title={`${range(it.StartLocal, it.EndLocal)} · ${it.title}${it.booking?.Players ? ` · ${it.booking.Players}` : ''}`}
            style={{
                fontSize: 12, lineHeight: '16px', margin: '2px 0', padding: '2px 6px', borderRadius: 4, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                background: it.kind === 'booking' ? 'var(--c-primary-surface)' : it.kind === 'event' || it.kind === 'lesson' ? 'var(--c-surface-muted)' : 'var(--c-danger-surface)',
                color: it.kind === 'booking' ? 'var(--c-primary-bright)' : it.kind === 'event' || it.kind === 'lesson' ? 'var(--c-text)' : 'var(--c-danger)',
            }}>
            {withTime ? `${range(it.StartLocal, it.EndLocal)} ` : ''}{it.kind === 'booking' ? it.title : `${t(`bookings.kind.${it.kind}`)}${it.title ? `: ${it.title}` : ''}`}
        </div>
    );

    // the day: an hour a row, from the earliest item (07:00 at the latest) to the last (22:00 at the earliest)
    const hours = useMemo(() => {
        const dayItems = items.filter((i) => i.StartLocal.slice(0, 10) === day);
        const first = Math.min(7, ...dayItems.map((i) => +i.StartLocal.slice(11, 13)));
        const last = Math.max(22, ...dayItems.map((i) => (i.EndLocal.slice(0, 10) > day ? 24 : Math.ceil((+i.EndLocal.slice(11, 13) * 60 + +i.EndLocal.slice(14, 16)) / 60))));
        return Array.from({ length: Math.max(0, last - first) }, (_, i) => first + i);
    }, [items, day]);
    const inHour = (placeID_: number, h: number) => {
        const s = minutesOf(`${day} 00:00`) + h * 60;
        return items.filter((i) => i.PlaceID === placeID_ && minutesOf(i.StartLocal) < s + 60 && minutesOf(i.EndLocal) > s);
    };

    const rows = (data?.bookings ?? []).filter((b) => showCancelled || b.Status === 'booked');
    const priced = (b: ClubBookingRow): boolean => Number(b.Priced) === 1;
    const priceCsv = (b: ClubBookingRow): string => (!priced(b) ? '' : [
        money(Number(b.PriceCents ?? 0)), Number(b.PriceGuest) === 1 ? t('bookings.price.guest') : '',
        Number(b.BillCents ?? 0) !== Number(b.PriceCents ?? 0) ? t('bookings.price.owes', { amount: money(Number(b.BillCents ?? 0)) }) : '',
        Number(b.NoShow) === 1 ? t('bookings.price.noShow') : '', Number(b.CancelLate) === 1 ? t('bookings.price.late') : '',
    ].filter(Boolean).join(' · '));
    const priceCell = (b: ClubBookingRow): React.ReactNode => (!priced(b) ? <span className="table__muted">—</span> : (
        <span data-testid={`bookings-price-${String(b.BookingID)}`}>
            {Number(b.PriceCents ?? 0) === 0 ? t('bookings.price.free') : money(Number(b.PriceCents ?? 0))}
            {Number(b.PriceGuest) === 1 ? <span className="table__muted"> · {t('bookings.price.guest')}</span> : null}
            {Number(b.BillCents ?? 0) !== Number(b.PriceCents ?? 0) ? <div className="table__muted">{t('bookings.price.owes', { amount: money(Number(b.BillCents ?? 0)) })}{Number(b.CancelLate) === 1 ? ` · ${t('bookings.price.late')}` : ''}</div> : null}
            {Number(b.NoShow) === 1 ? <> <Badge tone="danger">{t('bookings.price.noShow')}</Badge></> : null}
            {b.ChargeStatus ? <> <ChargeStatusBadge status={b.ChargeStatus as ChargeStatus} /></> : null}
        </span>
    ));
    const columns: Array<Column<ClubBookingRow>> = [
        { key: 'day', header: t('bookings.col.day'), sortValue: (b) => b.StartLocal, csvValue: (b) => b.StartLocal.slice(0, 10), render: (b) => new Date(`${b.StartLocal.slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'numeric' }) },
        { key: 'time', header: t('bookings.col.time'), csvValue: (b) => range(b.StartLocal, b.EndLocal), render: (b) => range(b.StartLocal, b.EndLocal) },
        { key: 'court', header: t('bookings.col.court'), sortValue: (b) => b.Court, render: (b) => b.Court },
        { key: 'for', header: t('bookings.col.for'), sortValue: (b) => b.ForName, render: (b) => b.ForName || '—' },
        { key: 'players', header: t('bookings.col.players'), csvValue: (b) => b.Players ?? '', render: (b) => b.Players || <span className="table__muted">—</span> },
        { key: 'price', header: t('bookings.col.price'), sortValue: (b) => Number(b.PriceCents ?? 0), csvValue: (b) => priceCsv(b), render: (b) => priceCell(b) },
        { key: 'by', header: t('bookings.col.by'), csvValue: (b) => `${b.BookedByName}${b.Source === 'staff' ? ` (${t('bookings.source.staff')})` : ''}`,
            render: (b) => <>{b.BookedByName || '—'}{b.Source === 'staff' ? <> <Badge tone="indigo">{t('bookings.source.staff')}</Badge></> : null}</> },
        { key: 'status', header: t('bookings.col.status'), sortValue: (b) => b.Status,
            csvValue: (b) => (b.Status === 'booked' ? t('bookings.status.booked') : `${t('bookings.status.cancelled')}${b.CancelledByName ? ` (${b.CancelledByName})` : ''}${b.CancelReason ? `: ${b.CancelReason}` : ''}`),
            render: (b) => (b.Status === 'booked' ? <Badge tone="success">{t('bookings.status.booked')}</Badge> : (
                <span title={b.CancelReason || undefined}><Badge tone="danger">{t('bookings.status.cancelled')}</Badge>
                    <span className="table__muted"> {[b.CancelledByName, b.CancelReason].filter(Boolean).join(': ')}</span></span>
            )) },
        { key: 'actions', header: '', csvValue: () => '', render: (b) => (b.Status === 'booked' && b.StartLocal > now && !readOnly ? (
            <ActionButton label={t('bookings.cancel')} look="ghost" tone="danger" testid={`bookings-cancel-${String(b.BookingID)}`}
                confirm={{
                    title: t('bookings.cancelTitle', { court: b.Court, time: range(b.StartLocal, b.EndLocal), name: b.ForName }),
                    body: (
                        <div className="formstack">
                            <div>{t('bookings.cancelBody')}</div>
                            <input className="input" maxLength={200} value={reason} placeholder={t('bookings.clash.reasonPlaceholder')} aria-label={t('bookings.clash.reason')}
                                data-testid={`bookings-cancel-${String(b.BookingID)}-reason`} onChange={(e) => setReason(e.target.value)} />
                        </div>
                    ),
                    okLabel: t('bookings.cancel'),
                }}
                confirmBlocked={reason.trim().length < 3 ? t('bookings.clash.reasonShort') : null}
                run={async () => {
                    const r = await svc.cancelMany(clubID, [b.BookingID], reason.trim());
                    if (r.success && r.data && r.data.refused.length > 0) setNote(t('bookings.cancelRefused'));
                    else if (r.success) setNote(t('bookings.cancelled', { name: b.ForName }));
                    return r;
                }}
                onDone={() => { setReason(''); void load(); }} />
        ) : null) },
    ];

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const title = view === 'day' ? dayWords(day)
        : view === 'week' ? t('bookings.weekOf', { from: new Date(`${from}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric' }), to: new Date(`${to}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) })
            : t('bookings.listFrom', { from: new Date(`${from}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) });
    return (
        <div className="page" data-testid="bookings-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="info">{note}</Notice> : null}
            <Panel title={title} count={data ? (data.bookings ?? []).filter((b) => b.Status === 'booked').length : undefined} hint={t('bookings.hint')}
                actions={(
                    <div className="formrow">
                        <button type="button" className="btn btn--ghost" onClick={() => shift(-1)} title={t('bookings.prev')} data-testid="bookings-prev">‹</button>
                        <button type="button" className="btn btn--ghost" onClick={() => shift(1)} title={t('bookings.next')} data-testid="bookings-next">›</button>
                    </div>
                )}>
                <div className="formrow" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
                    {(['day', 'week', 'list'] as const).map((v) => (
                        <button key={v} type="button" className={view === v ? 'btn' : 'btn btn--ghost'} aria-pressed={view === v} onClick={() => setView(v)} data-testid={`bookings-view-${v}`}>
                            {t(`bookings.view.${v}`)}
                        </button>
                    ))}
                    <input type="date" className="input" value={day} aria-label={t('bookings.day')} data-testid="bookings-day" onChange={(e) => { if (e.target.value) setDay(e.target.value); }} />
                    <select className="input input--select" value={placeID} aria-label={t('bookings.court')} data-testid="bookings-court" onChange={(e) => setPlaceID(Number(e.target.value))}>
                        <option value={0}>{t('bookings.allCourts')}</option>
                        {(data?.courts ?? []).map((c) => <option key={c.PlaceID} value={c.PlaceID}>{c.Name}</option>)}
                    </select>
                </div>
                {loading && !data ? <Spinner /> : null}
                {data && courts.length === 0 ? <EmptyState>{t('bookings.noCourts')}</EmptyState> : null}

                {data && courts.length > 0 && view === 'day' ? (
                    <table className="table" data-testid="bookings-day-grid">
                        <thead><tr><th style={{ width: 64 }} />{courts.map((c) => <th key={c.PlaceID}>{c.Name}{Number(c.Bookable) === 1 ? null : <> <Badge tone="neutral">{t('bookings.notBookable')}</Badge></>}</th>)}</tr></thead>
                        <tbody>
                            {hours.map((h) => (
                                <tr key={h}>
                                    <td className="table__muted">{`${String(h).padStart(2, '0')}:00`}</td>
                                    {courts.map((c) => <td key={c.PlaceID} data-testid={`bookings-cell-${String(c.PlaceID)}-${String(h)}`}>{inHour(c.PlaceID, h).map((it) => chip(it, true))}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : null}

                {data && courts.length > 0 && view === 'week' ? (
                    <table className="table" data-testid="bookings-week-grid">
                        <thead><tr><th />{Array.from({ length: 7 }, (_, i) => plusDays(from, i)).map((d, i) => (
                            <th key={d} style={{ fontWeight: d === now.slice(0, 10) ? 800 : 600 }}>{t(WD_KEY[i])} {Number(d.slice(8, 10))}.{Number(d.slice(5, 7))}.</th>
                        ))}</tr></thead>
                        <tbody>
                            {courts.map((c) => (
                                <tr key={c.PlaceID}>
                                    <td>{c.Name}</td>
                                    {Array.from({ length: 7 }, (_, i) => plusDays(from, i)).map((d) => (
                                        <td key={d} data-testid={`bookings-week-${String(c.PlaceID)}-${d}`} style={{ verticalAlign: 'top', minWidth: 110 }}>
                                            {items.filter((it) => it.PlaceID === c.PlaceID && it.StartLocal.slice(0, 10) === d).map((it) => chip(it, true))}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : null}

                {data && view === 'list' ? (
                    <>
                        <label style={{ display: 'block', margin: '4px 0 8px' }}>
                            <input type="checkbox" checked={showCancelled} data-testid="bookings-show-cancelled" onChange={(e) => setShowCancelled(e.target.checked)} /> {t('bookings.showCancelled')}
                        </label>
                        <div data-testid="bookings-list">
                            <DataTable columns={columns} rows={rows} rowKey={(b) => b.BookingID} loading={loading} emptyMessage={t('bookings.none')}
                                csvName={`rezervacije-${club.Slug}-${from}-${to}.csv`} />
                        </div>
                    </>
                ) : null}
                {data && view !== 'list' ? <div style={{ fontSize: 12, color: 'var(--c-text-muted)', marginTop: 8 }}>{t('bookings.legend')}</div> : null}
            </Panel>
        </div>
    );
};
