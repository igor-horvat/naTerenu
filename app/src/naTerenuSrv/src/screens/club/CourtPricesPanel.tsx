import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    COURT_WEEKDAYS, DEFAULT_PRICE_SETTINGS, MAX_DUE_DAYS, MAX_PRICE_LABEL, useBookingsService, type CourtBilling, type CourtPriceRule, type CourtPricesAnswer,
    type CourtPriceSettings, type CourtRow, type LateCancelRule,
} from '@library/services/bookingsService';
import { chargeName, formatCents, formatReference, parseEurToCents, periodLabel, type ChargeStatus } from '@library/services/feesService';
import { ActionButton } from '@/components/ActionButton';
import { FiscalNotice } from '@/components/FiscalNotice';
import { EmptyState, Field, Notice, Panel, Spinner, formatDate } from '@/components/ui';
import { isReadOnly } from '@/utils/readOnly';
import { ChargeStatusBadge, lang, money } from './feesUi';

/**
 * TERENI › CIJENE (task 71; PLAN §4.18 steps 11-16), the president and the treasurer: WHAT A BOOKING COSTS AND HOW IT IS BILLED.
 *   * the price rules: every court or one, the weekdays, a window of the day (on the half hour), a period (od / do, open on
 *     either side), the member's and the guest's price an hour, the lights' surcharge an hour (a court with lights). The API
 *     refuses a rule that overlaps another of the same scope and names it (118078); no rule = free;
 *   * the billing: a charge per booking due in N days, or once a month (the month's bookings summed by the charge run);
 *     a late cancel (none / half / all), a no-show's fee, the stop for members who owe more than an amount (0 = off);
 *   * Obračunaj terene: the month's charges now (what the daily step does from the club's day), the bookings waiting for it
 *     and the last court charges with their status.
 * The API decides again on every call (ClubCourtPricesGet / Save: role, ClubWriteCheck, the feature). The fiscal notice shows
 * for a club outside the plain case (ClubTaxSwitchesGet).
 */
interface RuleDraft {
    RuleID: number; PlaceID: number; Label: string; Days: number[]; FromTime: string; ToTime: string; FromDate: string; ToDate: string;
    Member: string; Guest: string; Lights: string;
}
interface SettingsDraft { Billing: CourtBilling; DueDays: string; LateCancel: LateCancelRule; NoShow: string; Stop: string }

const WD_KEY = ['calendar.wd.0', 'calendar.wd.1', 'calendar.wd.2', 'calendar.wd.3', 'calendar.wd.4', 'calendar.wd.5', 'calendar.wd.6'];
const HALF_HOURS = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const BILLING_KEY: Record<CourtBilling, string> = { booking: 'courts.prices.billing.booking', monthly: 'courts.prices.billing.monthly' };
const LATE_KEY: Record<LateCancelRule, string> = { none: 'courts.prices.late.none', half: 'courts.prices.late.half', all: 'courts.prices.late.all' };

const eurText = (cents: number): string => formatCents(cents, lang());
const maskOf = (days: readonly number[]): number => days.reduce((m, w) => m | (1 << w), 0);
const daysOf = (mask: number): number[] => COURT_WEEKDAYS.filter((w) => (Number(mask) & (1 << w)) !== 0);
/** '' -> 0 (a price may be 0); anything else must read as euros. */
const centsOrZero = (s: string): number | null => (s.trim() === '' ? 0 : parseEurToCents(s));

export const CourtPricesPanel: React.FC<{ clubID: number; courts: CourtRow[] }> = ({ clubID, courts }) => {
    const { t } = useTranslation('srv');
    const svc = useBookingsService();
    const readOnly = isReadOnly();
    const [data, setData] = useState<CourtPricesAnswer | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [rule, setRule] = useState<RuleDraft | null>(null);
    const [settings, setSettings] = useState<SettingsDraft | null>(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const settingsDraftOf = (s: CourtPriceSettings): SettingsDraft => ({
        Billing: s.Billing, DueDays: String(s.DueDays), LateCancel: s.LateCancel, NoShow: eurText(Number(s.NoShowCents)), Stop: eurText(Number(s.StopOverdueCents)),
    });
    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.prices(clubID);
        if (r.success && r.data) { setData(r.data); setSettings(settingsDraftOf({ ...DEFAULT_PRICE_SETTINGS, ...r.data.settings })); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);

    const canWrite = !readOnly && Number(data?.my.CanWrite) === 1;
    const lightsCourts = courts.filter((c) => Number(c.Lights) === 1);
    const courtName = (placeID: number | null, court?: string | null): string => (placeID ? court || courts.find((c) => c.PlaceID === Number(placeID))?.Name || '—' : t('courts.allCourts'));
    const daysLine = (mask: number): string => (Number(mask) === 127 ? t('courts.prices.everyDay') : daysOf(mask).map((w) => t(WD_KEY[w])).join(', '));
    const periodLine = (r: Pick<CourtPriceRule, 'FromDate' | 'ToDate'>): string => (
        !r.FromDate && !r.ToDate ? t('courts.prices.always')
            : !r.ToDate ? t('courts.prices.fromOnly', { from: formatDate(r.FromDate) })
                : !r.FromDate ? t('courts.prices.toOnly', { to: formatDate(r.ToDate) })
                    : `${formatDate(r.FromDate)} – ${formatDate(r.ToDate)}`);
    const done = (text: string) => { setNote(text); setFormError(null); void load(); };

    // ---- a rule
    const openRule = (r: (CourtPriceRule & { Court: string | null }) | null) => {
        setFormError(null); setNote(null);
        setRule(r ? {
            RuleID: r.RuleID, PlaceID: r.PlaceID ? Number(r.PlaceID) : 0, Label: r.Label, Days: daysOf(r.Days), FromTime: r.FromTime.slice(0, 5), ToTime: r.ToTime.slice(0, 5),
            FromDate: r.FromDate ? r.FromDate.slice(0, 10) : '', ToDate: r.ToDate ? r.ToDate.slice(0, 10) : '',
            Member: eurText(Number(r.MemberCents)), Guest: eurText(Number(r.GuestCents)), Lights: eurText(Number(r.LightsCents)),
        } : { RuleID: 0, PlaceID: 0, Label: '', Days: [...COURT_WEEKDAYS], FromTime: '18:00', ToTime: '22:00', FromDate: '', ToDate: '', Member: '', Guest: '', Lights: '' });
    };
    const ruleProblem = (d: RuleDraft): string | null => {
        if (d.Days.length === 0) return t('courts.prices.rule.noDays');
        if (d.ToTime <= d.FromTime) return t('courts.prices.rule.timesWrong');
        if (d.FromDate && d.ToDate && d.ToDate < d.FromDate) return t('courts.prices.rule.datesWrong');
        for (const v of [d.Member, d.Guest, d.Lights]) if (centsOrZero(v) === null) return t('courts.prices.rule.amountWrong');
        return null;
    };
    const saveRule = async (d: RuleDraft) => {
        setSaving(true);
        const r = await svc.priceSave(clubID, d.RuleID, {
            PlaceID: d.PlaceID, Label: d.Label.trim(), Days: maskOf(d.Days), FromTime: d.FromTime, ToTime: d.ToTime, FromDate: d.FromDate || null, ToDate: d.ToDate || null,
            MemberCents: centsOrZero(d.Member) ?? 0, GuestCents: centsOrZero(d.Guest) ?? 0, LightsCents: centsOrZero(d.Lights) ?? 0,
        });
        setSaving(false);
        if (r.success) { setRule(null); done(t('courts.prices.rule.saved')); } else setFormError(r.error ?? t('common.error'));
    };

    // ---- the billing
    const settingsProblem = (d: SettingsDraft): string | null => {
        const due = Number(d.DueDays);
        if (!Number.isInteger(due) || due < 0 || due > MAX_DUE_DAYS) return t('courts.prices.settings.dueWrong', { max: MAX_DUE_DAYS });
        if (centsOrZero(d.NoShow) === null || centsOrZero(d.Stop) === null) return t('courts.prices.rule.amountWrong');
        return null;
    };
    const saveSettings = async (d: SettingsDraft) => {
        setSaving(true);
        const r = await svc.priceSettings(clubID, {
            Billing: d.Billing, DueDays: Number(d.DueDays), LateCancel: d.LateCancel, NoShowCents: centsOrZero(d.NoShow) ?? 0, StopOverdueCents: centsOrZero(d.Stop) ?? 0,
        });
        setSaving(false);
        if (r.success) done(t('courts.prices.settings.saved')); else setFormError(r.error ?? t('common.error'));
    };

    if (error) return <Panel title={t('courts.prices.title')}><Notice kind="error">{error}</Notice></Panel>;
    if (!data || !settings) return <Panel title={t('courts.prices.title')}><Spinner /></Panel>;
    const s = data.settings;
    const ready = data.pending.filter((p) => Number(p.Ready) === 1);
    const rProblem = rule ? ruleProblem(rule) : null;
    const sProblem = settingsProblem(settings);
    return (
        <>
            <Panel title={t('courts.prices.title')} count={data.rules.length} hint={t('courts.prices.hint')}>
                <div data-testid="courts-prices">
                    <FiscalNotice fiscalNotice={Number(data.my.FiscalNotice)} />
                    {note ? <Notice kind="success">{note}</Notice> : null}
                    {data.rules.length === 0 ? <EmptyState>{t('courts.prices.none')}</EmptyState> : (
                        <table className="table" data-testid="courts-prices-table">
                            <thead><tr>
                                <th>{t('courts.prices.rule.label')}</th><th>{t('courts.prices.rule.court')}</th><th>{t('courts.prices.rule.days')}</th>
                                <th>{t('courts.prices.rule.time')}</th><th>{t('courts.prices.rule.period')}</th><th>{t('courts.prices.rule.member')}</th>
                                <th>{t('courts.prices.rule.guest')}</th><th>{t('courts.prices.rule.lights')}</th><th />
                            </tr></thead>
                            <tbody>
                                {data.rules.map((r) => (
                                    <tr key={r.RuleID} data-testid={`courts-price-${String(r.RuleID)}`}>
                                        <td>{r.Label || <span className="table__muted">—</span>}</td>
                                        <td>{courtName(r.PlaceID, r.Court)}</td>
                                        <td>{daysLine(r.Days)}</td>
                                        <td>{r.FromTime}–{r.ToTime}</td>
                                        <td>{periodLine(r)}</td>
                                        <td>{Number(r.MemberCents) === 0 ? t('courts.prices.free') : money(Number(r.MemberCents))}</td>
                                        <td>{Number(r.GuestCents) === 0 ? t('courts.prices.free') : money(Number(r.GuestCents))}</td>
                                        <td>{Number(r.LightsCents) === 0 ? '—' : money(Number(r.LightsCents))}</td>
                                        <td>{canWrite ? (
                                            <div className="actionrow actionrow--tight">
                                                <button type="button" className="btn btn--ghost" onClick={() => openRule(r)} data-testid={`courts-price-edit-${String(r.RuleID)}`}>{t('courts.edit')}</button>
                                                <ActionButton label={t('courts.prices.rule.delete')} look="ghost" tone="danger" testid={`courts-price-delete-${String(r.RuleID)}`}
                                                    confirm={{ title: t('courts.prices.rule.deleteTitle', { name: r.Label || `${r.FromTime}–${r.ToTime}` }), body: t('courts.prices.rule.deleteBody'), okLabel: t('courts.prices.rule.delete') }}
                                                    run={() => svc.priceDelete(clubID, r.RuleID)} onDone={() => done(t('courts.prices.rule.deleted'))} />
                                            </div>
                                        ) : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    <div className="panel__hint">{t('courts.prices.ruleHint')}</div>
                    {canWrite && !rule ? <div className="actionrow"><button type="button" className="btn" onClick={() => openRule(null)} data-testid="courts-price-add">{t('courts.prices.rule.add')}</button></div> : null}
                    {rule ? (
                        <div className="formstack" data-testid="courts-price-form">
                            <h3 className="panel__subtitle">{rule.RuleID ? t('courts.prices.rule.editTitle') : t('courts.prices.rule.add')}</h3>
                            <div className="formgrid">
                                <Field label={t('courts.prices.rule.label')} htmlFor="pr-label">
                                    <input id="pr-label" className="input" maxLength={MAX_PRICE_LABEL} placeholder={t('courts.prices.rule.labelPlaceholder')} value={rule.Label}
                                        data-testid="courts-price-label" onChange={(e) => setRule({ ...rule, Label: e.target.value })} />
                                </Field>
                                <Field label={t('courts.prices.rule.court')} htmlFor="pr-court">
                                    <select id="pr-court" className="input input--select" value={rule.PlaceID} data-testid="courts-price-court" onChange={(e) => setRule({ ...rule, PlaceID: Number(e.target.value) })}>
                                        <option value={0}>{t('courts.allCourts')}</option>
                                        {courts.map((c) => <option key={c.PlaceID} value={c.PlaceID}>{c.Name}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('courts.prices.rule.time')} htmlFor="pr-from">
                                    <div className="formrow">
                                        <select id="pr-from" className="input input--select" value={rule.FromTime} data-testid="courts-price-from" onChange={(e) => setRule({ ...rule, FromTime: e.target.value })}>
                                            {HALF_HOURS.slice(0, 48).map((h) => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                        <span>–</span>
                                        <select className="input input--select" value={rule.ToTime} aria-label={t('courts.prices.rule.to')} data-testid="courts-price-to" onChange={(e) => setRule({ ...rule, ToTime: e.target.value })}>
                                            {HALF_HOURS.slice(1).map((h) => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                </Field>
                                <Field label={t('courts.prices.rule.fromDate')} htmlFor="pr-fromdate">
                                    <input id="pr-fromdate" type="date" className="input" value={rule.FromDate} data-testid="courts-price-fromdate" onChange={(e) => setRule({ ...rule, FromDate: e.target.value })} />
                                </Field>
                                <Field label={t('courts.prices.rule.toDate')} htmlFor="pr-todate">
                                    <input id="pr-todate" type="date" className="input" value={rule.ToDate} data-testid="courts-price-todate" onChange={(e) => setRule({ ...rule, ToDate: e.target.value })} />
                                </Field>
                                <Field label={t('courts.prices.rule.memberLong')} htmlFor="pr-member">
                                    <input id="pr-member" className="input" inputMode="decimal" placeholder="0,00" value={rule.Member} data-testid="courts-price-member" onChange={(e) => setRule({ ...rule, Member: e.target.value })} />
                                </Field>
                                <Field label={t('courts.prices.rule.guestLong')} htmlFor="pr-guest">
                                    <input id="pr-guest" className="input" inputMode="decimal" placeholder="0,00" value={rule.Guest} data-testid="courts-price-guest" onChange={(e) => setRule({ ...rule, Guest: e.target.value })} />
                                </Field>
                                <Field label={t('courts.prices.rule.lightsLong')} htmlFor="pr-lights">
                                    <input id="pr-lights" className="input" inputMode="decimal" placeholder="0,00" value={rule.Lights} data-testid="courts-price-lights" onChange={(e) => setRule({ ...rule, Lights: e.target.value })} />
                                </Field>
                            </div>
                            <div className="field">
                                <span className="field__label">{t('courts.prices.rule.days')}</span>
                                <div className="formrow" style={{ flexWrap: 'wrap' }}>
                                    {COURT_WEEKDAYS.map((w) => (
                                        <label key={w}><input type="checkbox" checked={rule.Days.includes(w)} data-testid={`courts-price-weekday-${String(w)}`}
                                            onChange={() => setRule({ ...rule, Days: rule.Days.includes(w) ? rule.Days.filter((x) => x !== w) : [...rule.Days, w].sort((a, b) => a - b) })} /> {t(WD_KEY[w])}</label>
                                    ))}
                                </div>
                            </div>
                            <div className="panel__hint">
                                {lightsCourts.length > 0 ? t('courts.prices.rule.lightsHint', { courts: lightsCourts.map((c) => c.Name).join(', ') }) : t('courts.prices.rule.noLights')}
                                {' '}{t('courts.prices.rule.guestHint')}
                            </div>
                            {formError ? <Notice kind="error"><span data-testid="courts-price-error">{formError}</span></Notice> : null}
                            <div className="actionrow">
                                <button type="button" className="btn btn--ghost" onClick={() => { setRule(null); setFormError(null); }}>{t('common.cancel')}</button>
                                <button type="button" className="btn" disabled={saving || rProblem !== null} title={rProblem ?? undefined}
                                    onClick={() => { void saveRule(rule); }} data-testid="courts-price-save">{t('common.save')}</button>
                            </div>
                            {rProblem ? <div className="panel__hint" data-testid="courts-price-problem">{rProblem}</div> : null}
                        </div>
                    ) : null}
                </div>
            </Panel>

            <Panel title={t('courts.prices.settings.title')} hint={t('courts.prices.settings.hint')}>
                <div className="formgrid" data-testid="courts-price-settings">
                    <Field label={t('courts.prices.settings.billing')} htmlFor="ps-billing">
                        <select id="ps-billing" className="input input--select" value={settings.Billing} disabled={!canWrite} data-testid="courts-price-billing"
                            onChange={(e) => setSettings({ ...settings, Billing: e.target.value as CourtBilling })}>
                            {(['booking', 'monthly'] as const).map((b) => <option key={b} value={b}>{t(BILLING_KEY[b])}</option>)}
                        </select>
                    </Field>
                    <Field label={t('courts.prices.settings.dueDays')} htmlFor="ps-due">
                        <input id="ps-due" type="number" className="input" min={0} max={MAX_DUE_DAYS} value={settings.DueDays} disabled={!canWrite} data-testid="courts-price-due"
                            onChange={(e) => setSettings({ ...settings, DueDays: e.target.value })} />
                    </Field>
                    <Field label={t('courts.prices.settings.lateCancel')} htmlFor="ps-late">
                        <select id="ps-late" className="input input--select" value={settings.LateCancel} disabled={!canWrite} data-testid="courts-price-late"
                            onChange={(e) => setSettings({ ...settings, LateCancel: e.target.value as LateCancelRule })}>
                            {(['none', 'half', 'all'] as const).map((l) => <option key={l} value={l}>{t(LATE_KEY[l])}</option>)}
                        </select>
                    </Field>
                    <Field label={t('courts.prices.settings.noShow')} htmlFor="ps-noshow">
                        <input id="ps-noshow" className="input" inputMode="decimal" value={settings.NoShow} disabled={!canWrite} data-testid="courts-price-noshow"
                            onChange={(e) => setSettings({ ...settings, NoShow: e.target.value })} />
                    </Field>
                    <Field label={t('courts.prices.settings.stop')} htmlFor="ps-stop">
                        <input id="ps-stop" className="input" inputMode="decimal" value={settings.Stop} disabled={!canWrite} data-testid="courts-price-stop"
                            onChange={(e) => setSettings({ ...settings, Stop: e.target.value })} />
                    </Field>
                </div>
                <div className="panel__hint" data-testid="courts-price-settings-line">
                    {settings.Billing === 'monthly' ? t('courts.prices.settings.monthlyLine', { day: data.my.ChargeRunDay, n: settings.DueDays }) : t('courts.prices.settings.bookingLine', { n: settings.DueDays })}
                    {' '}{t('courts.prices.settings.lateLine')}{' '}
                    {(centsOrZero(settings.Stop) ?? 0) > 0 ? t('courts.prices.settings.stopOn', { amount: money(centsOrZero(settings.Stop) ?? 0) }) : t('courts.prices.settings.stopOff')}
                </div>
                {canWrite ? (
                    <div className="actionrow">
                        <button type="button" className="btn btn--ghost" onClick={() => { setSettings(settingsDraftOf(s)); setFormError(null); }}>{t('courts.rules.reset')}</button>
                        <button type="button" className="btn" disabled={saving || sProblem !== null} title={sProblem ?? undefined} data-testid="courts-price-settings-save"
                            onClick={() => { void saveSettings(settings); }}>{t('common.save')}</button>
                    </div>
                ) : null}
                {sProblem ? <div className="panel__hint">{sProblem}</div> : null}
            </Panel>

            <Panel title={t('courts.prices.run.title')} count={data.pending.length} hint={t('courts.prices.run.hint', { day: data.my.ChargeRunDay })}>
                <div data-testid="courts-price-run">
                    {data.pending.length === 0 ? <EmptyState>{t('courts.prices.run.nothing')}</EmptyState> : (
                        <table className="table" data-testid="courts-price-pending">
                            <thead><tr><th>{t('courts.prices.run.member')}</th><th>{t('courts.prices.run.month')}</th><th>{t('courts.prices.run.bookings')}</th><th>{t('courts.prices.run.amount')}</th><th /></tr></thead>
                            <tbody>
                                {data.pending.map((p) => (
                                    <tr key={`${String(p.MemberID)}-${p.Period}`}>
                                        <td>{p.Name}</td><td>{periodLabel(p.Period)}</td>
                                        <td>{t('courts.prices.run.hours', { n: p.Bookings, h: formatCents(Math.round(Number(p.Minutes) * 100 / 60), lang()) })}</td>
                                        <td>{money(Number(p.Cents))}</td>
                                        <td>{Number(p.Ready) === 1 ? t('courts.prices.run.ready') : <span className="table__muted">{t('courts.prices.run.notYet')}</span>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {canWrite ? (
                        <div className="actionrow">
                            <ActionButton label={t('courts.prices.run.button')} look="btn" testid="courts-price-run-now"
                                disabled={ready.length === 0} disabledReason={t('courts.prices.run.nothingReady')}
                                confirm={{ title: t('courts.prices.run.confirmTitle', { n: ready.length }), body: t('courts.prices.run.confirmBody'), okLabel: t('courts.prices.run.button') }}
                                run={() => svc.chargesRun(clubID)} onDone={() => done(t('courts.prices.run.done'))} />
                        </div>
                    ) : null}
                </div>
            </Panel>

            <Panel title={t('courts.prices.charges.title')} count={data.charges.length} hint={t('courts.prices.charges.hint')}>
                {data.charges.length === 0 ? <EmptyState>{t('courts.prices.charges.none')}</EmptyState> : (
                    <table className="table" data-testid="courts-price-charges">
                        <thead><tr>
                            <th>{t('courts.prices.charges.member')}</th><th>{t('courts.prices.charges.what')}</th><th>{t('courts.prices.charges.amount')}</th>
                            <th>{t('courts.prices.charges.due')}</th><th>{t('courts.prices.charges.reference')}</th><th>{t('courts.prices.charges.status')}</th>
                        </tr></thead>
                        <tbody>
                            {data.charges.map((c) => (
                                <tr key={c.ChargeID} data-testid={`courts-price-charge-${String(c.ChargeID)}`}>
                                    <td>{c.Name}</td>
                                    <td>{chargeName(c.PlanName, c.Period)}{c.Reason ? <div className="table__muted">{c.Reason}</div> : null}</td>
                                    <td>{money(Number(c.AmountCents))}{Number(c.PaidCents) > 0 && Number(c.PaidCents) < Number(c.AmountCents) ? <div className="table__muted">{t('courts.prices.charges.paid', { amount: money(Number(c.PaidCents)) })}</div> : null}</td>
                                    <td>{formatDate(c.DueDate)}</td>
                                    <td>{c.Reference ? formatReference('HR01', c.Reference) : '—'}</td>
                                    <td><ChargeStatusBadge status={c.Status as ChargeStatus} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Panel>
        </>
    );
};
