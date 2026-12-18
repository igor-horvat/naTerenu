import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    INCOME_TYPES, RHYTHMS, parseEurToCents, parseMonths, useFeesService, formatCents, type FeePlan, type FeePlanInput, type FeePlansAnswer, type IncomeType,
    type Rhythm,
} from '@library/services/feesService';
import { MEMBER_CATEGORIES, type MemberCategory } from '@library/services/membersService';
import { parseIds } from '@library/services/clubsService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { FeesNav, INCOME_HELP_KEY, INCOME_KEY, MONTH_KEY, RHYTHM_KEY, lang, money } from './feesUi';
import { CATEGORY_KEY, formatDay } from './membersUi';

/**
 * Članarine → Planovi (/club/fees; PLAN §4.3 step 1; task 12), for the treasurer and the president: WHAT A GROUP OR A
 * CATEGORY PAYS AND WHEN. A plan has a name, its season, its number in the club (P3 of every reference: never changed),
 * the groups or categories it reaches, the amount, the rhythm (monthly with its months, per season, per term, a
 * one-off), the due day and THE INCOME TYPE with its one-paragraph explanation. THE FORM SAYS WHAT THIS VERSION DOES
 * NOT DO: no invoice is issued; a camp or a kotizacija needs one per payer, issued outside the app; whether a training
 * fee needs one is the accountant's to answer. A plan is switched off, never deleted.
 */
interface Draft {
    FeePlanID: number; SeasonID: number; Name: string; IncomeType: IncomeType; Amount: string; Rhythm: Rhythm; Months: number[]; DueDay: string; OneOffDate: string;
    GroupIDs: number[]; Categories: string[]; Active: boolean; Note: string;
}
const ALL_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const FeePlansScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useFeesService();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;

    const [data, setData] = useState<FeePlansAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.plans(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);

    const currentSeason = useMemo(() => data?.seasons.find((s) => s.IsCurrent === 1) ?? data?.seasons[0], [data]);
    const startNew = () => {
        setFormError(null);
        setDraft({
            FeePlanID: 0, SeasonID: currentSeason?.SeasonID ?? 0, Name: '', IncomeType: 'membership', Amount: '', Rhythm: 'monthly', Months: [], DueDay: '15',
            OneOffDate: '', GroupIDs: [], Categories: [], Active: true, Note: '',
        });
    };
    const startEdit = (p: FeePlan) => {
        setFormError(null);
        setDraft({
            FeePlanID: p.FeePlanID, SeasonID: p.SeasonID, Name: p.Name, IncomeType: p.IncomeType, Amount: formatCents(p.AmountCents, lang()), Rhythm: p.Rhythm,
            Months: parseMonths(p.Months), DueDay: String(p.DueDay), OneOffDate: p.OneOffDate ? String(p.OneOffDate).slice(0, 10) : '',
            GroupIDs: parseIds(p.GroupIDs), Categories: p.Categories ? p.Categories.split(',') : [], Active: p.Active === 1, Note: p.Note,
        });
    };

    useHeaderTools(t('fees.plans.title'), [
        { id: 'add', label: t('fees.plans.add'), icon: '+', onClick: startNew, disabled: readOnly || !data || (data.seasons.length === 0) },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, readOnly, data, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
    const save = async () => {
        if (!draft) return;
        const cents = parseEurToCents(draft.Amount);
        if (draft.Name.trim() === '') { setFormError(t('fees.plans.err.name')); return; }
        if (cents === null || cents <= 0) { setFormError(t('fees.plans.err.amount')); return; }
        if (draft.Rhythm === 'term' && draft.Months.length === 0) { setFormError(t('fees.plans.err.termMonths')); return; }
        if (draft.Rhythm === 'season' && draft.Months.length > 1) { setFormError(t('fees.plans.err.seasonMonth')); return; }
        if (draft.Rhythm === 'one_off' && !draft.OneOffDate) { setFormError(t('fees.plans.err.oneOffDate')); return; }
        const dueDay = Number(draft.DueDay);
        if (draft.Rhythm !== 'one_off' && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28)) { setFormError(t('fees.plans.err.dueDay')); return; }
        const input: FeePlanInput = {
            SeasonID: draft.SeasonID, Name: draft.Name.trim(), IncomeType: draft.IncomeType, AmountCents: cents, Rhythm: draft.Rhythm,
            Months: draft.Rhythm === 'one_off' ? [] : [...draft.Months].sort((a, b) => a - b),
            DueDay: draft.Rhythm === 'one_off' ? undefined : dueDay, OneOffDate: draft.Rhythm === 'one_off' ? draft.OneOffDate : undefined,
            GroupIDs: draft.GroupIDs, Categories: draft.Categories, Active: draft.Active ? 1 : 0, Note: draft.Note,
        };
        setSaving(true);
        const r = draft.FeePlanID ? await svc.planChange(clubID, draft.FeePlanID, input) : await svc.planAdd(clubID, input);
        setSaving(false);
        if (!r.success) { setFormError(r.error ?? t('common.error')); return; }
        setNote(draft.FeePlanID ? t('fees.plans.saved') : t('fees.plans.added', { no: r.data?.PlanNo ?? '' }));
        setDraft(null);
        void load();
    };

    const notes = data?.notes;
    const seasonGroups = (data?.groups ?? []).filter((g) => g.SeasonID === draft?.SeasonID && g.Active === 1);
    const rhythmText = (p: FeePlan): string => {
        const months = parseMonths(p.Months);
        if (p.Rhythm === 'one_off') return t('fees.plans.rhythmOneOff', { date: formatDay(p.OneOffDate) });
        const when = months.length === 0 ? t('fees.plans.everyMonth') : months.map((m) => t(MONTH_KEY[m])).join(', ');
        return p.Rhythm === 'monthly' ? t('fees.plans.rhythmMonthly', { months: when, day: p.DueDay })
            : p.Rhythm === 'term' ? t('fees.plans.rhythmTerm', { months: when, day: p.DueDay })
                : t('fees.plans.rhythmSeason', { month: months.length ? t(MONTH_KEY[months[0]]) : t('fees.plans.seasonStart'), day: p.DueDay });
    };

    return (
        <div className="page" data-testid="fees-plans-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            <Notice kind="info">
                <span data-testid="fees-no-invoice">{t('fees.plans.noInvoice')}</span>
                {notes?.FiscalNotice ? <> {t('clubSettings.tax.fiscalNotice')}</> : null}
            </Notice>

            {draft ? (
                <Panel title={draft.FeePlanID ? t('fees.plans.editTitle') : t('fees.plans.addTitle')} hint={t('fees.plans.formHint')}>
                    <div className="formstack" data-testid="fees-plan-form">
                        {formError ? <Notice kind="error">{formError}</Notice> : null}
                        <div className="formrow">
                            <Field label={t('fees.plans.name')} htmlFor="plan-name">
                                <input id="plan-name" className="input" maxLength={80} value={draft.Name} data-testid="fees-plan-name" onChange={(e) => setDraft({ ...draft, Name: e.target.value })} />
                            </Field>
                            <Field label={t('fees.plans.season')} htmlFor="plan-season">
                                <select id="plan-season" className="input input--select" value={draft.SeasonID} disabled={draft.FeePlanID > 0} data-testid="fees-plan-season"
                                    onChange={(e) => setDraft({ ...draft, SeasonID: Number(e.target.value), GroupIDs: [] })}>
                                    {(data?.seasons ?? []).map((s) => <option key={s.SeasonID} value={s.SeasonID}>{s.Name}</option>)}
                                </select>
                            </Field>
                            <Field label={t('fees.plans.amount')} htmlFor="plan-amount">
                                <input id="plan-amount" className="input" inputMode="decimal" placeholder="35,00" value={draft.Amount} data-testid="fees-plan-amount"
                                    onChange={(e) => setDraft({ ...draft, Amount: e.target.value })} />
                            </Field>
                        </div>

                        <Field label={t('fees.plans.incomeType')} htmlFor="plan-income">
                            <select id="plan-income" className="input input--select" value={draft.IncomeType} data-testid="fees-plan-income"
                                onChange={(e) => setDraft({ ...draft, IncomeType: e.target.value as IncomeType })}>
                                {INCOME_TYPES.map((x) => <option key={x} value={x}>{t(INCOME_KEY[x])}</option>)}
                            </select>
                        </Field>
                        <p className="panel__hint" data-testid="fees-plan-income-help">{t(INCOME_HELP_KEY[draft.IncomeType])}</p>
                        {notes?.InvoiceWarningTypes.includes(draft.IncomeType)
                            ? <Notice kind="warning"><span data-testid="fees-plan-invoice-warning">{t('fees.plans.invoiceWarning')}</span></Notice> : null}
                        {notes?.AccountantQuestionTypes.includes(draft.IncomeType)
                            ? <Notice kind="info"><span data-testid="fees-plan-accountant">{t('fees.plans.accountantQuestion')}</span></Notice> : null}
                        <p className="panel__hint">
                            {t('fees.plans.opinions')}{' '}
                            {(notes?.Opinions ?? []).map((o, i) => (
                                <React.Fragment key={o.url}>
                                    {i > 0 ? ', ' : ''}
                                    <a href={o.url} target="_blank" rel="noreferrer noopener" data-testid={`fees-plan-opinion-${String(i)}`}>{t('fees.plans.opinion', { date: formatDay(o.date) })}</a>
                                </React.Fragment>
                            ))}
                        </p>

                        <div className="formrow">
                            <Field label={t('fees.plans.rhythm')} htmlFor="plan-rhythm">
                                <select id="plan-rhythm" className="input input--select" value={draft.Rhythm} data-testid="fees-plan-rhythm"
                                    onChange={(e) => setDraft({ ...draft, Rhythm: e.target.value as Rhythm, Months: [] })}>
                                    {RHYTHMS.map((x) => <option key={x} value={x}>{t(RHYTHM_KEY[x])}</option>)}
                                </select>
                            </Field>
                            {draft.Rhythm === 'one_off' ? (
                                <Field label={t('fees.plans.oneOffDate')} htmlFor="plan-oneoff">
                                    <input id="plan-oneoff" type="date" className="input" value={draft.OneOffDate} data-testid="fees-plan-oneoff" onChange={(e) => setDraft({ ...draft, OneOffDate: e.target.value })} />
                                </Field>
                            ) : (
                                <Field label={t('fees.plans.dueDay')} htmlFor="plan-dueday">
                                    <input id="plan-dueday" type="number" min={1} max={28} className="input" value={draft.DueDay} data-testid="fees-plan-dueday" onChange={(e) => setDraft({ ...draft, DueDay: e.target.value })} />
                                </Field>
                            )}
                        </div>
                        {draft.Rhythm !== 'one_off' ? (
                            <div>
                                <div className="field__label">{draft.Rhythm === 'monthly' ? t('fees.plans.monthsMonthly') : draft.Rhythm === 'term' ? t('fees.plans.monthsTerm') : t('fees.plans.monthsSeason')}</div>
                                <div className="chips" role="group">
                                    {ALL_MONTHS.map((m) => (
                                        <button key={m} type="button" className={`chip${draft.Months.includes(m) ? ' chip--on' : ''}`} aria-pressed={draft.Months.includes(m)} data-testid={`fees-plan-month-${String(m)}`}
                                            onClick={() => setDraft({ ...draft, Months: draft.Rhythm === 'season' ? (draft.Months.includes(m) ? [] : [m]) : toggle(draft.Months, m) })}>{t(MONTH_KEY[m])}</button>
                                    ))}
                                </div>
                            </div>
                        ) : null}
                        {draft.Rhythm !== 'one_off' && data && Number(draft.DueDay) < data.club.ChargeRunDay && data.club.ChargeRunDay <= 15
                            ? <p className="panel__hint">{t('fees.plans.dueBeforeRun', { day: data.club.ChargeRunDay })}</p> : null}

                        <div>
                            <div className="field__label">{t('fees.plans.groups')}</div>
                            <div className="chips" role="group">
                                {seasonGroups.length === 0 ? <span className="table__muted">{t('fees.plans.noGroups')}</span> : null}
                                {seasonGroups.map((g) => (
                                    <button key={g.GroupID} type="button" className={`chip${draft.GroupIDs.includes(g.GroupID) ? ' chip--on' : ''}`} aria-pressed={draft.GroupIDs.includes(g.GroupID)}
                                        data-testid={`fees-plan-group-${String(g.GroupID)}`} onClick={() => setDraft({ ...draft, GroupIDs: toggle(draft.GroupIDs, g.GroupID) })}>{g.Name}</button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <div className="field__label">{t('fees.plans.categories')}</div>
                            <div className="chips" role="group">
                                {MEMBER_CATEGORIES.map((c) => (
                                    <button key={c} type="button" className={`chip${draft.Categories.includes(c) ? ' chip--on' : ''}`} aria-pressed={draft.Categories.includes(c)}
                                        data-testid={`fees-plan-category-${c}`} onClick={() => setDraft({ ...draft, Categories: toggle(draft.Categories, c) })}>{t(CATEGORY_KEY[c as MemberCategory])}</button>
                                ))}
                            </div>
                            <p className="panel__hint">{t('fees.plans.whoHint')}</p>
                        </div>
                        <Field label={t('fees.plans.note')} htmlFor="plan-note">
                            <input id="plan-note" className="input" maxLength={500} value={draft.Note} onChange={(e) => setDraft({ ...draft, Note: e.target.value })} />
                        </Field>
                        {draft.FeePlanID ? (
                            <label className="checkline">
                                <input type="checkbox" checked={draft.Active} data-testid="fees-plan-active" onChange={(e) => setDraft({ ...draft, Active: e.target.checked })} /> {t('fees.plans.active')}
                            </label>
                        ) : null}
                        <div className="formrow">
                            <button type="button" className="btn" disabled={saving || readOnly} data-testid="fees-plan-save" onClick={() => { void save(); }}>{saving ? t('common.loading') : t('common.save')}</button>
                            <button type="button" className="btn btn--ghost" disabled={saving} onClick={() => setDraft(null)}>{t('common.cancel')}</button>
                        </div>
                    </div>
                </Panel>
            ) : null}

            <Panel title={t('fees.plans.title')} count={data?.plans.length} hint={t('fees.plans.hint', { model: notes?.Model ?? 'HR01' })}>
                {loading && !data ? <Spinner /> : null}
                {data && data.seasons.length === 0 ? <EmptyState>{t('fees.plans.noSeason')}</EmptyState> : null}
                {data && data.seasons.length > 0 && data.plans.length === 0 ? <EmptyState>{t('fees.plans.none')}</EmptyState> : null}
                {data && data.plans.length > 0 ? (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="table" data-testid="fees-plans-table">
                            <thead>
                                <tr>
                                    <th>{t('fees.plans.col.no')}</th><th>{t('fees.plans.col.name')}</th><th>{t('fees.plans.col.season')}</th><th>{t('fees.plans.col.who')}</th>
                                    <th>{t('fees.plans.col.amount')}</th><th>{t('fees.plans.col.when')}</th><th>{t('fees.plans.col.type')}</th><th>{t('fees.plans.col.members')}</th><th />
                                </tr>
                            </thead>
                            <tbody>
                                {data.plans.map((p) => (
                                    <tr key={p.FeePlanID} data-testid={`fees-plan-row-${String(p.PlanNo)}`}>
                                        <td><strong>{p.PlanNo}</strong></td>
                                        <td>{p.Name}{p.Active !== 1 ? <> <Badge tone="neutral">{t('fees.plans.off')}</Badge></> : null}</td>
                                        <td>{p.SeasonName}</td>
                                        <td>{[p.Groups, p.Categories ? p.Categories.split(',').map((c) => t(CATEGORY_KEY[c as MemberCategory])).join(', ') : ''].filter(Boolean).join(' · ') || <span className="table__muted">{t('fees.plans.nobody')}</span>}</td>
                                        <td>{money(p.AmountCents)}</td>
                                        <td>{rhythmText(p)}</td>
                                        <td>{t(INCOME_KEY[p.IncomeType])}</td>
                                        <td>{p.Members}</td>
                                        <td><button type="button" className="btn btn--ghost" disabled={readOnly} data-testid={`fees-plan-edit-${String(p.PlanNo)}`} onClick={() => startEdit(p)}>{t('common.edit')}</button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : null}
                {data ? <p className="panel__hint">{t('fees.plans.runInfo', { day: data.club.ChargeRunDay })} {data.club.AutoIssueCharges === 1 ? t('fees.plans.autoOn') : t('fees.plans.autoOff')}</p> : null}
            </Panel>
        </div>
    );
};
