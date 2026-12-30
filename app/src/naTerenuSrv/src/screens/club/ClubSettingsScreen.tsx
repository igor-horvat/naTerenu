import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    BOOKKEEPING, CLUB_SWITCHES, LEGAL_FORMS, formatIban, taxSwitches, useClubsService,
    type BankAccountInput, type Bookkeeping, type ClubBankAccount, type ClubDetail, type ClubPlan, type ClubSwitch, type ClubUpdate,
    type LegalForm,
} from '@library/services/clubsService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { EmptyState, Field, KV, Notice, Panel, Spinner, Badge, formatDate } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useClubLogoService } from '@/services/clubLogoService';
import { dateLocale } from '@/i18n';
import { isReadOnly } from '@/utils/readOnly';
import { BlobImg, StatusBadge, dayOf, euro, parseEuro, useClubDetail } from './clubUi';
import { FeaturesPanel, PlacesPanel, SafeguardingPanel, SectionsPanel } from './ClubStructurePanels';
import { SettingsNav } from './ClubExportScreen';

/**
 * Postavke kluba (PLAN §2.5, §3.1 steps 2 and 4, §6): the PRESIDENT's screen. The club's data (the official name as
 * the bank has it), the tax profile and what it switches, the contact, the logo, the bank accounts and the club's
 * settings with the plan's defaults.
 *
 * - Each panel saves only the fields that changed (PUT /clubs/:id takes a patch; 117020 when nothing is in it).
 * - A BANK ACCOUNT goes through the password step-up (ActionButton `reauth` -> X-Reauth-Proof): a changed IBAN is
 *   where every slip's money goes.
 * - The OIB, the page's address and the status are ours to change; the screen says so.
 * - The sports with their medical interval, the places and the safeguarding contact are ClubStructurePanels.tsx
 *   (task 07). What the API does not take yet is not offered: the reminder steps are task 15.
 * - WHAT THE TAX PROFILE SWITCHES is the library's taxSwitches (the API's twin): the plain case, whether the books are
 *   offered, and the notice every money screen carries.
 */

/** The plan's defaults (PLAN §6; the Clubs table's own): every switch off but ManagersEditEvents (task 16), the charge run on the 1st. */
const SWITCH_DEFAULT: Record<ClubSwitch, 0 | 1> = {
    AutoIssueCharges: 0, PhotosInMinorsChats: 0, ParentChats: 0, SecretarySeesBackground: 0, MembersSeeList: 0,
    ManagersTakeAttendance: 0, ManagersEditEvents: 1, PublicPage: 0,
};
const CHARGE_RUN_DAY_DEFAULT = 1;

type TextKey = 'LegalName' | 'ShortName' | 'Address' | 'PostalCode' | 'City' | 'RnoNumber' | 'RegistryNumber' | 'ActivityCode'
    | 'ContactEmail' | 'ContactPhone' | 'Website';

const DATA_FIELDS: readonly TextKey[] = ['LegalName', 'ShortName', 'Address', 'PostalCode', 'City', 'RnoNumber', 'RegistryNumber', 'ActivityCode'];
const CONTACT_FIELDS: readonly TextKey[] = ['ContactEmail', 'ContactPhone', 'Website'];
const MAX_LEN: Record<TextKey, number> = {
    LegalName: 200, ShortName: 60, Address: 200, PostalCode: 5, City: 80, RnoNumber: 20, RegistryNumber: 20, ActivityCode: 10,
    ContactEmail: 100, ContactPhone: 20, Website: 200,
};

const text = (v: unknown): string => (v == null ? '' : String(v));

interface BankForm { id: number; iban: string; bank: string; holder: string; opening: string; date: string; isDefault: boolean; active: boolean }
const emptyBank = (holder: string): BankForm => ({ id: 0, iban: '', bank: '', holder, opening: '', date: '', isDefault: false, active: true });

export const ClubSettingsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club, refresh: refreshClubs, isPresident } = useClub();
    const svc = useClubsService();
    const files = useClubLogoService();
    const clubID = club?.ClubID ?? 0;
    const { data, error, loading, reload } = useClubDetail(clubID || null);
    const c: ClubDetail | null = data?.club ?? null;

    const [form, setForm] = useState<Record<TextKey, string>>({} as Record<TextKey, string>);
    const [founded, setFounded] = useState('');
    const [tax, setTax] = useState<{ LegalForm: LegalForm; InVat: boolean; ProfitTaxPayer: boolean; Bookkeeping: Bookkeeping }>(
        { LegalForm: 'udruga', InVat: false, ProfitTaxPayer: false, Bookkeeping: 'single' });
    const [switches, setSwitches] = useState<Record<ClubSwitch, boolean>>({} as Record<ClubSwitch, boolean>);
    const [runDay, setRunDay] = useState(String(CHARGE_RUN_DAY_DEFAULT));
    // task 21: the club's interval for a new criminal-record check (default 12 months)
    const [bgMonths, setBgMonths] = useState('12');
    const [note, setNote] = useState<{ panel: string; kind: 'success' | 'error'; text: string } | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [plan, setPlan] = useState<ClubPlan | null>(null);
    const [logoKey, setLogoKey] = useState(0);
    const [bank, setBank] = useState<BankForm | null>(null);

    // The forms follow what the API last said.
    useEffect(() => {
        if (!c) return;
        const next = {} as Record<TextKey, string>;
        for (const k of [...DATA_FIELDS, ...CONTACT_FIELDS]) next[k] = text(c[k]);
        setForm(next);
        setFounded(c.FoundedYear ? String(c.FoundedYear) : '');
        setTax({
            LegalForm: c.LegalForm ?? 'udruga', InVat: Number(c.InVat) === 1, ProfitTaxPayer: Number(c.ProfitTaxPayer) === 1,
            Bookkeeping: c.Bookkeeping ?? 'single',
        });
        const sw = {} as Record<ClubSwitch, boolean>;
        for (const k of CLUB_SWITCHES) sw[k] = Number(c[k]) === 1;
        setSwitches(sw);
        setRunDay(String(c.ChargeRunDay ?? CHARGE_RUN_DAY_DEFAULT));
        setBgMonths(String(c.BackgroundMonths ?? 12));
    }, [c]);

    useEffect(() => {
        if (!clubID) { setPlan(null); return; }
        void svc.plan(clubID).then((r) => setPlan(r.success && r.data ? r.data : null));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);

    useHeaderTools(t('menu.settings'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void reload(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    const frozen = c?.Status === 'closed' || c?.Status === 'paused';
    const off = frozen || isReadOnly();

    /** PUT the patch, say what happened under that panel. */
    const save = async (panel: string, patch: ClubUpdate) => {
        if (off || busy || Object.keys(patch).length === 0) return;
        setBusy(panel);
        setNote(null);
        const r = await svc.update(clubID, patch);
        setBusy(null);
        if (r.success) {
            setNote({ panel, kind: 'success', text: t('common.saved') });
            void reload();
            if (patch.ShortName !== undefined) void refreshClubs();
        } else {
            setNote({ panel, kind: 'error', text: r.error ?? t('common.error') });
        }
    };

    const textPatch = (keys: readonly TextKey[]): ClubUpdate => {
        const patch: Record<string, string> = {};
        if (!c) return patch;
        for (const k of keys) if ((form[k] ?? '').trim() !== text(c[k]).trim()) patch[k] = (form[k] ?? '').trim();
        return patch as ClubUpdate;
    };

    const dataPatch = useMemo<ClubUpdate>(() => {
        const patch = textPatch(DATA_FIELDS);
        if (c && founded.trim() !== (c.FoundedYear ? String(c.FoundedYear) : '')) patch.FoundedYear = founded.trim() ? Number(founded) : null;
        return patch;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [form, founded, c]);
    const contactPatch = useMemo<ClubUpdate>(() => textPatch(CONTACT_FIELDS),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [form, c]);
    const taxPatch = useMemo<ClubUpdate>(() => {
        const patch: ClubUpdate = {};
        if (!c) return patch;
        if (tax.LegalForm !== c.LegalForm) patch.LegalForm = tax.LegalForm;
        if (tax.InVat !== (Number(c.InVat) === 1)) patch.InVat = tax.InVat ? 1 : 0;
        if (tax.ProfitTaxPayer !== (Number(c.ProfitTaxPayer) === 1)) patch.ProfitTaxPayer = tax.ProfitTaxPayer ? 1 : 0;
        if (tax.Bookkeeping !== c.Bookkeeping) patch.Bookkeeping = tax.Bookkeeping;
        return patch;
    }, [tax, c]);
    const settingsPatch = useMemo<ClubUpdate>(() => {
        const patch: ClubUpdate = {};
        if (!c) return patch;
        for (const k of CLUB_SWITCHES) if (switches[k] !== (Number(c[k]) === 1)) patch[k] = switches[k] ? 1 : 0;
        const day = Number(runDay);
        if (Number.isInteger(day) && day >= 1 && day <= 28 && day !== Number(c.ChargeRunDay)) patch.ChargeRunDay = day;
        const months = Number(bgMonths);
        if (Number.isInteger(months) && months >= 1 && months <= 36 && months !== Number(c.BackgroundMonths ?? 12)) patch.BackgroundMonths = months;
        return patch;
    }, [switches, runDay, bgMonths, c]);

    const foundedBad = founded.trim() !== '' && !/^(18|19|20)\d{2}$/.test(founded.trim());
    const runDayBad = !(Number.isInteger(Number(runDay)) && Number(runDay) >= 1 && Number(runDay) <= 28);
    const bgMonthsBad = !(Number.isInteger(Number(bgMonths)) && Number(bgMonths) >= 1 && Number(bgMonths) <= 36);

    const noteOf = (panel: string) => (note && note.panel === panel ? <Notice kind={note.kind}>{note.text}</Notice> : null);
    const saveButton = (panel: string, patch: ClubUpdate, blocked = false) => (
        <div className="actionrow">
            <button
                type="button" className="btn" data-testid={`save-${panel}`}
                disabled={off || busy !== null || blocked || Object.keys(patch).length === 0}
                onClick={() => { void save(panel, patch); }}
            >
                {busy === panel ? t('common.loading') : t('common.save')}
            </button>
        </div>
    );
    const input = (k: TextKey, type = 'text') => (
        <Field label={t(`clubSettings.field.${k}`)} htmlFor={`cs-${k}`}>
            <input
                id={`cs-${k}`} className="input" type={type} maxLength={MAX_LEN[k]} value={form[k] ?? ''} disabled={off}
                onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
            />
        </Field>
    );

    const uploadLogo = async (file: File | undefined) => {
        if (!file || off) return;
        setBusy('logo');
        setNote(null);
        const r = await files.logoUpload(clubID, file);
        setBusy(null);
        if (r.success) {
            setNote({ panel: 'logo', kind: 'success', text: t('common.saved') });
            setLogoKey((k) => k + 1);
            void reload();
        } else {
            setNote({ panel: 'logo', kind: 'error', text: r.error ?? t('common.error') });
        }
    };

    // ---- bank accounts (the password step-up)
    const editBank = (b: ClubBankAccount): BankForm => ({
        id: b.BankAccountID, iban: formatIban(b.Iban), bank: text(b.BankName), holder: text(b.HolderName),
        opening: (Number(b.OpeningBalance ?? 0) / 100).toLocaleString(dateLocale(), { minimumFractionDigits: 2, useGrouping: false }),
        date: dayOf(b.OpeningDate), isDefault: Number(b.IsDefault) === 1, active: Number(b.Active) === 1,
    });
    const bankIban = (bank?.iban ?? '').replace(/\s+/g, '').toUpperCase();
    const bankCents = bank ? parseEuro(bank.opening) : 0;
    const bankBlocked = !bank ? null
        : !/^HR\d{19}$/.test(bankIban) ? t('clubSettings.bank.badIban')
            : bankCents === null ? t('clubSettings.bank.badAmount') : null;
    const bankBody: BankAccountInput | null = bank && bankCents !== null ? {
        Iban: bankIban, BankName: bank.bank.trim(), HolderName: bank.holder.trim(), OpeningBalance: bankCents,
        OpeningDate: bank.date || undefined, IsDefault: bank.isDefault ? 1 : 0, Active: bank.active ? 1 : 0,
    } : null;

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (loading && !data) return <Spinner />;
    if (!c) return <div className="page">{error ? <Notice kind="error">{error}</Notice> : <Spinner />}</div>;

    const sw = taxSwitches({ LegalForm: tax.LegalForm, InVat: tax.InVat ? 1 : 0, ProfitTaxPayer: tax.ProfitTaxPayer ? 1 : 0, Bookkeeping: tax.Bookkeeping });
    const plain = sw.plainCase;
    const accounts = data?.bankAccounts ?? [];

    return (
        <div className="page" data-testid="club-settings">
            <SettingsNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {c.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {c.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {c.Status === 'setup' ? <Notice kind="info">{t('clubSettings.setupNote')} <Link to="/club/onboarding">{t('menu.onboarding')}</Link></Notice> : null}

            <Panel title={t('clubSettings.status.title')}>
                <div className="kv">
                    <KV label={t('clubSettings.status.status')}><StatusBadge status={c.Status} /></KV>
                    <KV label={t('clubSettings.status.plan')}>
                        {plan ? (
                            <>
                                {t(`plans.${plan.PlanKey}`, { defaultValue: plan.PlanName })}
                                {Number(plan.IsBeta) === 1 ? <> <Badge tone="primary" title={t('clubSettings.status.betaHint')}>{t('clubSettings.status.beta')}</Badge></> : null}
                            </>
                        ) : '—'}
                        {' '}<Link to="/club/plan">{t('clubPlan.open')}</Link>
                    </KV>
                    <KV label={t('clubSettings.status.oib')}><span className="mono">{c.Oib ?? '—'}</span></KV>
                    <KV label={t('clubSettings.status.page')}><span className="mono">/k/{c.Slug}</span></KV>
                </div>
                <p className="panel__hint">{t('clubSettings.status.oursToChange')}</p>
            </Panel>

            <Panel title={t('clubSettings.data.title')} hint={t('clubSettings.data.hint')}>
                {noteOf('data')}
                <div className="formgrid">
                    {DATA_FIELDS.map((k) => <React.Fragment key={k}>{input(k)}</React.Fragment>)}
                    <Field label={t('clubSettings.field.FoundedYear')} htmlFor="cs-founded">
                        <input id="cs-founded" className="input" inputMode="numeric" maxLength={4} value={founded} disabled={off}
                            onChange={(e) => setFounded(e.target.value)} />
                    </Field>
                </div>
                {foundedBad ? <Notice kind="warning">{t('clubSettings.data.badYear')}</Notice> : null}
                {saveButton('data', dataPatch, foundedBad || !(form.LegalName ?? '').trim() || !(form.ShortName ?? '').trim())}
            </Panel>

            <Panel title={t('clubSettings.tax.title')} hint={t('clubSettings.tax.hint')}>
                {noteOf('tax')}
                <div className="formgrid">
                    <Field label={t('clubSettings.tax.legalForm')} htmlFor="cs-form">
                        <select id="cs-form" className="input input--select" value={tax.LegalForm} disabled={off}
                            onChange={(e) => setTax((x) => ({ ...x, LegalForm: e.target.value as LegalForm }))}>
                            {LEGAL_FORMS.map((f) => <option key={f} value={f}>{t(`legalForm.${f}`)}</option>)}
                        </select>
                    </Field>
                    <Field label={t('clubSettings.tax.bookkeeping')} htmlFor="cs-books">
                        <select id="cs-books" className="input input--select" value={tax.Bookkeeping} disabled={off}
                            onChange={(e) => setTax((x) => ({ ...x, Bookkeeping: e.target.value as Bookkeeping }))}>
                            {BOOKKEEPING.map((b) => <option key={b} value={b}>{t(`bookkeeping.${b}`)}</option>)}
                        </select>
                    </Field>
                    <Field label={t('clubSettings.tax.inVat')} htmlFor="cs-vat">
                        <select id="cs-vat" className="input input--select" value={tax.InVat ? '1' : '0'} disabled={off}
                            onChange={(e) => setTax((x) => ({ ...x, InVat: e.target.value === '1' }))}>
                            <option value="0">{t('common.no')}</option><option value="1">{t('common.yes')}</option>
                        </select>
                    </Field>
                    <Field label={t('clubSettings.tax.profitTax')} htmlFor="cs-profit">
                        <select id="cs-profit" className="input input--select" value={tax.ProfitTaxPayer ? '1' : '0'} disabled={off}
                            onChange={(e) => setTax((x) => ({ ...x, ProfitTaxPayer: e.target.value === '1' }))}>
                            <option value="0">{t('common.no')}</option><option value="1">{t('common.yes')}</option>
                        </select>
                    </Field>
                </div>
                {/* What the profile switches (PLAN §3.1 step 2). */}
                <Notice kind={plain ? 'success' : 'warning'}>{plain ? t('clubSettings.tax.plain') : t('clubSettings.tax.notPlain')}</Notice>
                <Notice kind="info">{sw.offersBooks ? t('clubSettings.tax.single') : t('clubSettings.tax.double')}</Notice>
                {sw.fiscalNotice ? <Notice kind="warning"><span data-testid="fiscal-notice">{t('clubSettings.tax.fiscalNotice')}</span></Notice> : null}
                {saveButton('tax', taxPatch)}
            </Panel>

            {data ? <SectionsPanel clubID={clubID} data={data} off={off} reload={() => { void reload(); void refreshClubs(); }} /> : null}
            {/* task 69: what the club's sports switch on (Moduli). */}
            {data ? <FeaturesPanel clubID={clubID} data={data} off={off} isPresident={isPresident} reload={() => { void reload(); void refreshClubs(); }} /> : null}
            {data ? <PlacesPanel clubID={clubID} data={data} off={off} reload={() => { void reload(); }} /> : null}
            {data ? <SafeguardingPanel clubID={clubID} data={data} off={off} reload={() => { void reload(); }} /> : null}

            <Panel title={t('clubSettings.bank.title')} count={accounts.length} hint={t('clubSettings.bank.hint')}>
                {accounts.length === 0 ? <EmptyState>{t('clubSettings.bank.none')}</EmptyState> : (
                    <table className="table" data-testid="bank-table">
                        <thead>
                            <tr>
                                <th>{t('clubSettings.bank.iban')}</th><th>{t('clubSettings.bank.bank')}</th><th>{t('clubSettings.bank.holder')}</th>
                                <th>{t('clubSettings.bank.opening')}</th><th />
                            </tr>
                        </thead>
                        <tbody>
                            {accounts.map((b) => (
                                <tr key={b.BankAccountID}>
                                    <td>
                                        <span className="mono">{formatIban(b.Iban)}</span>
                                        {Number(b.IsDefault) === 1 ? <> <Badge tone="success">{t('clubSettings.bank.default')}</Badge></> : null}
                                        {Number(b.Active) !== 1 ? <> <Badge tone="neutral">{t('clubSettings.bank.inactive')}</Badge></> : null}
                                    </td>
                                    <td>{b.BankName || '—'}</td>
                                    <td>{b.HolderName || '—'}</td>
                                    <td>{euro(b.OpeningBalance, dateLocale())}{b.OpeningDate ? ` · ${formatDate(b.OpeningDate)}` : ''}</td>
                                    <td>
                                        {!off ? (
                                            <button type="button" className="btn btn--ghost" onClick={() => setBank(editBank(b))} data-testid={`bank-edit-${String(b.BankAccountID)}`}>
                                                {t('common.edit')}
                                            </button>
                                        ) : null}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}

                {!off && !bank ? (
                    <div className="actionrow">
                        <button type="button" className="btn btn--ghost" onClick={() => setBank(emptyBank(c.LegalName))} data-testid="bank-add">
                            {t('clubSettings.bank.add')}
                        </button>
                    </div>
                ) : null}

                {bank ? (
                    <div data-testid="bank-form">
                        <h3 className="panel__subtitle">{bank.id ? t('clubSettings.bank.editTitle') : t('clubSettings.bank.addTitle')}</h3>
                        <Notice kind="warning">{t('clubSettings.bank.passwordNote')}</Notice>
                        <div className="formgrid">
                            <Field label={t('clubSettings.bank.iban')} htmlFor="bank-iban">
                                <input id="bank-iban" className="input mono" maxLength={34} value={bank.iban} placeholder="HR12 3456 7890 1234 5678 9"
                                    onChange={(e) => setBank({ ...bank, iban: e.target.value })} />
                            </Field>
                            <Field label={t('clubSettings.bank.bank')} htmlFor="bank-name">
                                <input id="bank-name" className="input" maxLength={100} value={bank.bank} onChange={(e) => setBank({ ...bank, bank: e.target.value })} />
                            </Field>
                            <Field label={t('clubSettings.bank.holder')} htmlFor="bank-holder">
                                <input id="bank-holder" className="input" maxLength={200} value={bank.holder} onChange={(e) => setBank({ ...bank, holder: e.target.value })} />
                            </Field>
                            <Field label={t('clubSettings.bank.openingAmount')} htmlFor="bank-opening">
                                <input id="bank-opening" className="input" inputMode="decimal" value={bank.opening} placeholder="0,00"
                                    onChange={(e) => setBank({ ...bank, opening: e.target.value })} />
                            </Field>
                            <Field label={t('clubSettings.bank.openingDate')} htmlFor="bank-date">
                                <input id="bank-date" className="input" type="date" value={bank.date} onChange={(e) => setBank({ ...bank, date: e.target.value })} />
                            </Field>
                        </div>
                        <div className="formrow">
                            <label><input type="checkbox" checked={bank.isDefault} onChange={(e) => setBank({ ...bank, isDefault: e.target.checked })} /> {t('clubSettings.bank.makeDefault')}</label>
                            {bank.id ? (
                                <label><input type="checkbox" checked={bank.active} onChange={(e) => setBank({ ...bank, active: e.target.checked })} /> {t('clubSettings.bank.inUse')}</label>
                            ) : null}
                        </div>
                        <p className="panel__hint">{t('clubSettings.bank.holderHint')}</p>
                        <div className="actionrow">
                            <ActionButton
                                label={t('clubSettings.bank.save')}
                                look="btn"
                                reauth
                                confirm={{
                                    title: bank.id ? t('clubSettings.bank.confirmEdit') : t('clubSettings.bank.confirmAdd'),
                                    body: t('clubSettings.bank.confirmBody', { iban: formatIban(bankIban) }),
                                    okLabel: t('clubSettings.bank.save'),
                                }}
                                disabled={Boolean(bankBlocked)}
                                disabledReason={bankBlocked ?? undefined}
                                run={(_w, proof) => (bankBody
                                    ? (bank.id ? svc.bankAccountUpdate(clubID, bank.id, bankBody, proof) : svc.bankAccountAdd(clubID, bankBody, proof))
                                    : Promise.resolve({ success: false, error: t('common.error') }))}
                                onDone={() => { setBank(null); void reload(); }}
                            />
                            <button type="button" className="btn btn--ghost" onClick={() => setBank(null)}>{t('common.cancel')}</button>
                        </div>
                        {bankBlocked ? <p className="panel__hint">{bankBlocked}</p> : null}
                    </div>
                ) : null}
            </Panel>

            <Panel title={t('clubSettings.contact.title')} hint={t('clubSettings.contact.hint')}>
                {noteOf('contact')}
                <div className="formgrid">
                    {input('ContactEmail', 'email')}
                    {input('ContactPhone', 'tel')}
                    {input('Website', 'url')}
                </div>
                {saveButton('contact', contactPatch)}
            </Panel>

            <Panel title={t('clubSettings.logo.title')} hint={t('clubSettings.logo.hint')}>
                {noteOf('logo')}
                <div className="formrow">
                    {Number(c.HasLogo) === 1 ? (
                        <div className="thumb thumb--logo">
                            <BlobImg load={() => files.logoUrl(clubID)} alt={t('clubSettings.logo.alt', { club: c.ShortName })} reloadKey={`${String(clubID)}-${String(logoKey)}`} />
                        </div>
                    ) : <EmptyState>{t('clubSettings.logo.none')}</EmptyState>}
                    {!off ? (
                        <label className="btn btn--ghost">
                            {busy === 'logo' ? t('common.loading') : Number(c.HasLogo) === 1 ? t('clubSettings.logo.replace') : t('clubSettings.logo.upload')}
                            <input type="file" accept="image/jpeg,image/png,image/webp" hidden data-testid="logo-file"
                                onChange={(e) => { void uploadLogo(e.target.files?.[0]); e.target.value = ''; }} />
                        </label>
                    ) : null}
                </div>
            </Panel>

            <Panel title={t('clubSettings.settings.title')} hint={t('clubSettings.settings.hint')}>
                {noteOf('settings')}
                <div className="switchlist">
                    <div className="switchrow">
                        <div>
                            <div className="switchrow__label">{t('clubSettings.settings.ChargeRunDay')}</div>
                            <div className="switchrow__hint">{t('clubSettings.settings.hintOf.ChargeRunDay')}</div>
                            <div className="switchrow__default">{t('clubSettings.settings.defaultValue', { value: String(CHARGE_RUN_DAY_DEFAULT) })}</div>
                        </div>
                        <input className="input input--num" style={{ width: 72 }} inputMode="numeric" maxLength={2} value={runDay} disabled={off}
                            aria-label={t('clubSettings.settings.ChargeRunDay')} onChange={(e) => setRunDay(e.target.value)} data-testid="set-ChargeRunDay" />
                    </div>
                    {CLUB_SWITCHES.map((k) => (
                        <label key={k} className="switchrow">
                            <div>
                                <div className="switchrow__label">{t(`clubSettings.settings.${k}`)}</div>
                                <div className="switchrow__hint">{t(`clubSettings.settings.hintOf.${k}`)}</div>
                                <div className="switchrow__default">
                                    {t('clubSettings.settings.defaultValue', { value: SWITCH_DEFAULT[k] ? t('common.on') : t('common.off') })}
                                </div>
                            </div>
                            <input type="checkbox" checked={Boolean(switches[k])} disabled={off} data-testid={`set-${k}`}
                                onChange={(e) => setSwitches((s) => ({ ...s, [k]: e.target.checked }))} />
                        </label>
                    ))}
                </div>
                <div className="switchlist">
                    <div className="switchrow">
                        <div>
                            <div className="switchrow__label">{t('clubSettings.settings.BackgroundMonths')}</div>
                            <div className="switchrow__hint">{t('clubSettings.settings.hintOf.BackgroundMonths')}</div>
                            <div className="switchrow__default">{t('clubSettings.settings.defaultValue', { value: '12' })}</div>
                        </div>
                        <input className="input input--num" style={{ width: 72 }} inputMode="numeric" maxLength={2} value={bgMonths} disabled={off}
                            aria-label={t('clubSettings.settings.BackgroundMonths')} onChange={(e) => setBgMonths(e.target.value)} data-testid="set-BackgroundMonths" />
                    </div>
                </div>
                {runDayBad ? <Notice kind="warning">{t('clubSettings.settings.badDay')}</Notice> : null}
                {bgMonthsBad ? <Notice kind="warning">{t('clubSettings.settings.badMonths')}</Notice> : null}
                <p className="panel__hint">{t('clubSettings.settings.later')}</p>
                {settingsPatch.SecretarySeesBackground !== undefined ? (
                    // task 21: who sees criminal-record certificates changes -- the password step-up (PLAN §2.5)
                    <div className="actionrow">
                        <ActionButton look="btn" reauth label={t('common.save')} testid="save-settings"
                            disabled={off || busy !== null || runDayBad || bgMonthsBad}
                            run={async (_w, proof) => { const r = await svc.update(clubID, settingsPatch, proof); if (r.success) { setNote({ panel: 'settings', kind: 'success', text: t('common.saved') }); void reload(); } return r; }} />
                    </div>
                ) : saveButton('settings', settingsPatch, runDayBad || bgMonthsBad)}
            </Panel>
        </div>
    );
};
