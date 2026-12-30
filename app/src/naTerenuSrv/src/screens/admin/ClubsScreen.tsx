import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ApiResponse } from '@library/types';
import { BOOKKEEPING, CLUB_STATUSES, LEGAL_FORMS, sportName, useClubsService, type Bookkeeping, type LegalForm, type Sport } from '@library/services/clubsService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, Field, Notice, Panel, formatDate } from '@/components/ui';
import { isValidOib, slugOf, useClubsAdminService, type AdminClubRow, type NewClub } from '@/services/clubsAdminService';
import { isReadOnly } from '@/utils/readOnly';
import { StatusBadge } from '@/components/clubParts';
import { EMPTY_SPORTS, SportsPicker, sportsBody, sportsProblem, type SportsPickState } from '@/components/SportsPicker';

/**
 * Klubovi (our admin; PLAN §2.5, §3.1 step 3): every club, searched by a name, the page's address, the OIB or the
 * town, filtered by status; and a new club with its first president's e-mail. The OIB's check digit is checked here
 * and again by the API (117011); a club that already exists is refused (117013). The new club starts in `setup`: its
 * board works, nothing goes to parents. Until task 07 builds the club request, this form is how a club gets in.
 * Task 69: the list shows each club's sports in the reader's language and filters by one; the new club asks "Koji sport?"
 * as Prijava kluba does (a section of each, the sport's default interval).
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EMPTY: NewClub & { InVatB: boolean; ProfitB: boolean } = {
    Oib: '', LegalName: '', ShortName: '', Slug: '', Address: '', PostalCode: '', City: '', LegalForm: 'udruga', Bookkeeping: 'single',
    PresidentEmail: '', PresidentName: '', InVatB: false, ProfitB: false,
};

export const ClubsScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const lang = i18n.language?.startsWith('en') ? 'en' : 'hr';
    const svc = useClubsAdminService();
    const clubsSvc = useClubsService();
    const navigate = useNavigate();
    const [rows, setRows] = useState<AdminClubRow[]>([]);
    const [q, setQ] = useState('');
    const [status, setStatus] = useState('');
    const [sport, setSport] = useState(0);
    const [sports, setSports] = useState<Sport[]>([]);
    const [picked, setPicked] = useState<SportsPickState>(EMPTY_SPORTS);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    // The sports list (task 69): the filter and the new club's question.
    useEffect(() => {
        void clubsSvc.sports().then((r) => { if (r.success && r.data) setSports(r.data.sports ?? []); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const load = useCallback(async (search: string, st: string, sp: number) => {
        setLoading(true);
        const r = await svc.clubs({ q: search, status: st, sport: sp });
        setLoading(false);
        if (r.success && r.data) { setRows(r.data.rows ?? []); setError(null); } else { setRows([]); setError(r.error ?? null); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Search as you type, a beat after the last key.
    useEffect(() => {
        const timer = window.setTimeout(() => { void load(q, status, sport); }, 250);
        return () => window.clearTimeout(timer);
    }, [q, status, sport, load]);

    useHeaderTools(t('staffMenu.clubs'), [
        { id: 'new', label: t('adminClubs.new'), icon: '＋', primary: true, onClick: () => setOpen((v) => !v) },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(q, status, sport); }, disabled: loading },
    ], [loading, q, status, sport, t]);

    const oib = form.Oib.trim();
    const oibBad = oib.length > 0 && !isValidOib(oib);
    const slug = (form.Slug ?? '').trim() || slugOf(form.ShortName);
    const sportsBad = sportsProblem(sports, picked);
    const blocked = !isValidOib(oib) || !form.LegalName.trim() || !form.ShortName.trim() || slug.length < 3
        || !EMAIL_RE.test(form.PresidentEmail.trim()) || sportsBad !== null;

    // A club and its first president's role: behind the password (task 32; ActionButton `reauth`, the proof as
    // X-Reauth-Proof). Enter in a field does not send it: the button asks first.
    const create = async (proof: string): Promise<ApiResponse<unknown>> => {
        if (blocked || busy || isReadOnly()) return { success: false, error: t('common.error') } as ApiResponse<unknown>;
        setBusy(true);
        setFormError(null);
        const r = await svc.clubCreate({
            Oib: oib, LegalName: form.LegalName.trim(), ShortName: form.ShortName.trim(), Slug: (form.Slug ?? '').trim() || undefined,
            Address: form.Address?.trim() || undefined, PostalCode: form.PostalCode?.trim() || undefined, City: form.City?.trim() || undefined,
            LegalForm: form.LegalForm, InVat: form.InVatB ? 1 : 0, ProfitTaxPayer: form.ProfitB ? 1 : 0, Bookkeeping: form.Bookkeeping,
            PresidentEmail: form.PresidentEmail.trim(), PresidentName: form.PresidentName?.trim() || undefined,
            Sports: sportsBody(sports, picked),
        }, proof || undefined);
        setBusy(false);
        if (r.success && r.data) {
            setForm(EMPTY);
            setPicked(EMPTY_SPORTS);
            setOpen(false);
            // The club's page says what happened to the president's invitation.
            navigate(`/admin/clubs/${String(r.data.ClubID)}`, {
                state: { created: true, president: r.data.President?.Result ?? null, email: form.PresidentEmail.trim() },
            });
        } else if (!['46901', '46902', '46903'].includes(String(r.errorCode ?? ''))) {
            // A password refusal is ActionButton's to show (it asks again); anything else is the form's.
            setFormError(r.error ?? t('common.error'));
        }
        return r;
    };

    const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));

    const columns: Array<Column<AdminClubRow>> = [
        {
            key: 'club', header: t('adminClubs.col.club'), sortValue: (r) => r.ShortName.toLowerCase(),
            render: (r) => (
                <>
                    <Link to={`/admin/clubs/${String(r.ClubID)}`} className="table__link">{r.ShortName}</Link>
                    <div className="table__muted">{r.LegalName}</div>
                </>
            ),
        },
        { key: 'oib', header: 'OIB', sortValue: (r) => r.Oib, render: (r) => <span className="mono">{r.Oib}</span> },
        { key: 'city', header: t('adminClubs.col.city'), sortValue: (r) => r.City ?? '', render: (r) => r.City || '—' },
        {
            key: 'sports', header: t('adminClubs.col.sports'), sortValue: (r) => (lang === 'en' ? r.SportsEn : r.SportsHr) ?? '',
            render: (r) => <span data-testid={`club-sports-${String(r.ClubID)}`}>{(lang === 'en' ? r.SportsEn : r.SportsHr) || '—'}</span>,
        },
        { key: 'status', header: t('adminClubs.col.status'), sortValue: (r) => CLUB_STATUSES.indexOf(r.Status), csvValue: (r) => t(`clubStatus.${r.Status}`), render: (r) => <StatusBadge status={r.Status} /> },
        { key: 'presidents', header: t('adminClubs.col.presidents'), sortValue: (r) => r.Presidents ?? '', render: (r) => r.Presidents || <Badge tone="warning">{t('adminClubs.noPresident')}</Badge> },
        {
            key: 'dpa', header: t('adminClubs.col.dpa'), sortValue: (r) => Number(r.HasDpa), csvValue: (r) => (Number(r.HasDpa) === 1 ? t('common.yes') : t('common.no')),
            render: (r) => (Number(r.HasDpa) === 1 ? <Badge tone="success">{t('adminClubs.dpaSigned')}</Badge> : <Badge tone="warning">{t('adminClubs.dpaMissing')}</Badge>),
        },
        { key: 'plan', header: t('adminClubs.col.plan'), sortValue: (r) => Number(r.PlanID), csvValue: (r) => t(`plans.id${String(r.PlanID)}`), render: (r) => t(`plans.id${String(r.PlanID)}`) },
        { key: 'roles', header: t('adminClubs.col.roles'), numeric: true, sortValue: (r) => Number(r.Roles), render: (r) => String(r.Roles) },
        { key: 'created', header: t('adminClubs.col.created'), sortValue: (r) => r.CreatedAt, render: (r) => formatDate(r.CreatedAt) },
    ];

    return (
        <div className="page" data-testid="admin-clubs">
            {error ? <Notice kind="error">{error}</Notice> : null}

            {open ? (
                <Panel title={t('adminClubs.newTitle')} hint={t('adminClubs.newHint')}>
                    {formError ? <Notice kind="error">{formError}</Notice> : null}
                    <form onSubmit={(e) => { e.preventDefault(); }} data-testid="club-form">
                        <div className="formgrid">
                            <Field label="OIB" htmlFor="nc-oib">
                                <input id="nc-oib" className="input mono" inputMode="numeric" maxLength={11} value={form.Oib} onChange={(e) => set({ Oib: e.target.value.replace(/\D/g, '') })} />
                            </Field>
                            <Field label={t('adminClubs.form.legalName')} htmlFor="nc-legal">
                                <input id="nc-legal" className="input" maxLength={200} value={form.LegalName} onChange={(e) => set({ LegalName: e.target.value })} />
                            </Field>
                            <Field label={t('adminClubs.form.shortName')} htmlFor="nc-short">
                                <input id="nc-short" className="input" maxLength={60} value={form.ShortName} onChange={(e) => set({ ShortName: e.target.value })} />
                            </Field>
                            <Field label={t('adminClubs.form.slug')} htmlFor="nc-slug">
                                <input id="nc-slug" className="input mono" maxLength={60} value={form.Slug} placeholder={slugOf(form.ShortName)} onChange={(e) => set({ Slug: e.target.value.toLowerCase() })} />
                            </Field>
                            <Field label={t('adminClubs.form.address')} htmlFor="nc-address">
                                <input id="nc-address" className="input" maxLength={200} value={form.Address} onChange={(e) => set({ Address: e.target.value })} />
                            </Field>
                            <Field label={t('adminClubs.form.postalCode')} htmlFor="nc-postal">
                                <input id="nc-postal" className="input" inputMode="numeric" maxLength={5} value={form.PostalCode} onChange={(e) => set({ PostalCode: e.target.value.replace(/\D/g, '') })} />
                            </Field>
                            <Field label={t('adminClubs.form.city')} htmlFor="nc-city">
                                <input id="nc-city" className="input" maxLength={80} value={form.City} onChange={(e) => set({ City: e.target.value })} />
                            </Field>
                            <Field label={t('clubSettings.tax.legalForm')} htmlFor="nc-form">
                                <select id="nc-form" className="input input--select" value={form.LegalForm} onChange={(e) => set({ LegalForm: e.target.value as LegalForm })}>
                                    {LEGAL_FORMS.map((f) => <option key={f} value={f}>{t(`legalForm.${f}`)}</option>)}
                                </select>
                            </Field>
                            <Field label={t('clubSettings.tax.bookkeeping')} htmlFor="nc-books">
                                <select id="nc-books" className="input input--select" value={form.Bookkeeping} onChange={(e) => set({ Bookkeeping: e.target.value as Bookkeeping })}>
                                    {BOOKKEEPING.map((b) => <option key={b} value={b}>{t(`bookkeeping.${b}`)}</option>)}
                                </select>
                            </Field>
                            <Field label={t('adminClubs.form.presidentEmail')} htmlFor="nc-pemail">
                                <input id="nc-pemail" className="input" type="email" maxLength={100} value={form.PresidentEmail} onChange={(e) => set({ PresidentEmail: e.target.value })} />
                            </Field>
                            <Field label={t('adminClubs.form.presidentName')} htmlFor="nc-pname">
                                <input id="nc-pname" className="input" maxLength={100} value={form.PresidentName} onChange={(e) => set({ PresidentName: e.target.value })} />
                            </Field>
                        </div>
                        <h4 className="panel__subtitle">{t('sports.question')}</h4>
                        <SportsPicker sports={sports} value={picked} onChange={setPicked} idPrefix="nc" />
                        {sportsBad === 'otherName' ? <Notice kind="warning">{t('sports.needOtherName')}</Notice> : null}
                        {sportsBad === 'tooMany' ? <Notice kind="warning">{t('sports.tooMany')}</Notice> : null}
                        <div className="formrow">
                            <label><input type="checkbox" checked={form.InVatB} onChange={(e) => set({ InVatB: e.target.checked })} /> {t('clubSettings.tax.inVat')}</label>
                            <label><input type="checkbox" checked={form.ProfitB} onChange={(e) => set({ ProfitB: e.target.checked })} /> {t('clubSettings.tax.profitTax')}</label>
                        </div>
                        {oibBad ? <Notice kind="warning">{t('adminClubs.form.oibBad')}</Notice> : null}
                        <p className="panel__hint">{t('adminClubs.form.pageWillBe', { slug: slug || '…' })}</p>
                        <div className="actionrow">
                            <ActionButton
                                label={t('adminClubs.form.create')}
                                look="btn"
                                reauth
                                testid="club-create"
                                confirm={{
                                    title: t('adminClubs.form.confirmTitle', { club: form.ShortName.trim() }),
                                    body: t('adminClubs.form.confirmBody', { email: form.PresidentEmail.trim() }),
                                    okLabel: t('adminClubs.form.create'),
                                }}
                                disabled={blocked || busy}
                                disabledReason={blocked ? t('adminClubs.form.fillFirst') : undefined}
                                run={(_w, proof) => create(proof)}
                            />
                            <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
                        </div>
                    </form>
                </Panel>
            ) : null}

            <Panel title={t('adminClubs.listTitle')} count={rows.length} hint={t('adminClubs.listHint')}>
                <div className="formrow">
                    <input className="input" type="search" value={q} placeholder={t('adminClubs.search')} aria-label={t('adminClubs.search')}
                        onChange={(e) => setQ(e.target.value)} data-testid="club-search" />
                    <select className="input input--select" value={status} aria-label={t('adminClubs.col.status')} onChange={(e) => setStatus(e.target.value)}>
                        <option value="">{t('adminClubs.allStatuses')}</option>
                        {CLUB_STATUSES.map((s) => <option key={s} value={s}>{t(`clubStatus.${s}`)}</option>)}
                    </select>
                    <select className="input input--select" value={String(sport)} aria-label={t('adminClubs.col.sports')} data-testid="club-sport-filter"
                        onChange={(e) => setSport(Number(e.target.value))}>
                        <option value="0">{t('adminClubs.allSports')}</option>
                        {sports.map((sp) => <option key={sp.SportID} value={String(sp.SportID)}>{sportName(sp, lang)}</option>)}
                    </select>
                </div>
                <DataTable
                    columns={columns}
                    rows={rows}
                    rowKey={(r) => r.ClubID}
                    loading={loading}
                    emptyMessage={q || status || sport ? t('adminClubs.noneFound') : t('adminClubs.none')}
                    csvName="klubovi.csv"
                />
            </Panel>
        </div>
    );
};
