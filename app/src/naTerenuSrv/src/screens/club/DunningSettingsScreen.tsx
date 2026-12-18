import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    DUNNING_STEP_KEYS, useDunningService, type DunningAnswer, type DunningSample, type DunningStepInput, type DunningStepKey,
} from '@library/services/dunningService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { formatDay } from './membersUi';
import { DebtorsNav, STEP_HINT_KEY, STEP_KEY, StopNotice, stepWhen } from './dunningUi';

/**
 * DUŽNICI I OPOMENE → KORACI I TEKSTOVI (/club/debtors/settings; PLAN §4.6 step 1, §9 question 22; task 15), the treasurer
 * and the president: THE CLUB'S REMINDER STEPS -- 3 days before (push), 7 days after (push + mail with the slip), 21 days
 * after ("opomena": mail with the slip and the member card), then monthly -- each switchable, its days and channels, and
 * ITS TEXT in Croatian and English (empty = our template, shown as the field's placeholder; {{club}} {{member}}
 * {{amount}} {{due}}). One "Spremite" sends all four (the API checks the ranges, the order and the placeholders). "What
 * parents will get" draws one step's text and mail as saved -- nothing is sent.
 */
type Draft = Record<DunningStepKey, DunningStepInput>;

export const DunningSettingsScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { club } = useClub();
    const svc = useDunningService();
    const clubID = club?.ClubID ?? 0;
    const [data, setData] = useState<DunningAnswer | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [sampleStep, setSampleStep] = useState<DunningStepKey>('after');
    const [sampleLang, setSampleLang] = useState<'hr' | 'en'>(i18n.language === 'en' ? 'en' : 'hr');
    const [sample, setSample] = useState<DunningSample | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.get(clubID);
        if (r.success && r.data) {
            setData(r.data);
            const d = {} as Draft;
            for (const s of r.data.steps) {
                d[s.StepKey] = { StepKey: s.StepKey, Enabled: s.Enabled, Days: s.Days, Push: s.Push, Email: s.Email, WithSlip: s.WithSlip, WithCard: s.WithCard, TextHr: s.TextHr, TextEn: s.TextEn };
            }
            setDraft(d);
            setError(null);
        } else setError(r.error ?? t('common.error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);

    const loadSample = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.sample(clubID, sampleStep, sampleLang);
        setSample(r.success && r.data ? r.data : null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, sampleStep, sampleLang]);
    useEffect(() => { void loadSample(); }, [loadSample]);

    const readOnly = club?.Status === 'paused' || club?.Status === 'closed';
    const save = async (): Promise<void> => {
        if (!draft) return;
        setSaving(true);
        const r = await svc.stepsSave(clubID, DUNNING_STEP_KEYS.map((k) => draft[k]));
        setSaving(false);
        if (r.success) { setInfo(t('dunning.settings.saved')); setError(null); await load(); await loadSample(); } else { setInfo(null); setError(r.error ?? t('common.error')); }
    };

    useHeaderTools(t('dunning.settings.title'), [], [t], club?.ShortName);
    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (!data || !draft) return <div className="page"><DebtorsNav />{error ? <Notice kind="error">{error}</Notice> : <Spinner />}</div>;

    const set = (k: DunningStepKey, patch: Partial<DunningStepInput>): void => setDraft({ ...draft, [k]: { ...draft[k], ...patch } });
    const flag = (k: DunningStepKey, f: 'Enabled' | 'Push' | 'Email' | 'WithSlip' | 'WithCard', label: string) => (
        <label className="checkline"><input type="checkbox" checked={draft[k][f] === 1} disabled={readOnly} data-testid={`dunning-step-${k}-${f}`}
            onChange={(e) => set(k, { [f]: e.target.checked ? 1 : 0 })} /> {label}</label>
    );

    return (
        <div className="page" data-testid="dunning-settings-screen">
            <DebtorsNav />
            <StopNotice state={data.state} />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {info ? <Notice kind="success">{info}</Notice> : null}
            <Panel title={t('dunning.settings.steps')} hint={t('dunning.settings.hint', { n: data.notes.StatementMaxAgeDays })}>
                <div className="formstack">
                    {data.steps.map((s) => {
                        const k = s.StepKey;
                        const d = draft[k];
                        return (
                            <div key={k} className="card" style={{ padding: 12 }} data-testid={`dunning-step-${k}`}>
                                <div className="formrow" style={{ alignItems: 'center' }}>
                                    <strong>{t(STEP_KEY[k])}</strong>
                                    <span className="table__muted">{stepWhen(t, k, d.Days)}</span>
                                    {s.Custom ? <Badge tone="primary">{t('dunning.settings.custom')}</Badge> : <Badge tone="neutral">{t('dunning.settings.default')}</Badge>}
                                </div>
                                <p className="panel__hint">{t(STEP_HINT_KEY[k])}</p>
                                <div className="formrow">
                                    {flag(k, 'Enabled', t('dunning.settings.on'))}
                                    <Field label={k === 'monthly' ? t('dunning.settings.every') : k === 'before' ? t('dunning.settings.daysBefore') : t('dunning.settings.daysAfter')} htmlFor={`dunning-days-${k}`}>
                                        <input id={`dunning-days-${k}`} type="number" className="input input--num" disabled={readOnly}
                                            min={k === 'before' ? 1 : s.Range?.[0]} max={k === 'before' ? 14 : s.Range?.[1]}
                                            value={k === 'before' ? -d.Days : d.Days} data-testid={`dunning-step-${k}-days`}
                                            onChange={(e) => set(k, { Days: k === 'before' ? -Math.abs(Number(e.target.value)) : Number(e.target.value) })} />
                                    </Field>
                                    {flag(k, 'Push', t('dunning.channel.push'))}
                                    {flag(k, 'Email', t('dunning.channel.email'))}
                                    {d.Email ? flag(k, 'WithSlip', t('dunning.settings.withSlip')) : null}
                                    {d.Email ? flag(k, 'WithCard', t('dunning.settings.withCard')) : null}
                                </div>
                                <Field label={t('dunning.settings.textHr')} htmlFor={`dunning-text-${k}-hr`}>
                                    <textarea id={`dunning-text-${k}-hr`} className="input" rows={3} maxLength={data.notes.TextMax} disabled={readOnly} placeholder={s.TemplateHr}
                                        value={d.TextHr ?? ''} data-testid={`dunning-step-${k}-texthr`} onChange={(e) => set(k, { TextHr: e.target.value || null })} />
                                </Field>
                                <Field label={t('dunning.settings.textEn')} htmlFor={`dunning-text-${k}-en`}>
                                    <textarea id={`dunning-text-${k}-en`} className="input" rows={3} maxLength={data.notes.TextMax} disabled={readOnly} placeholder={s.TemplateEn}
                                        value={d.TextEn ?? ''} data-testid={`dunning-step-${k}-texten`} onChange={(e) => set(k, { TextEn: e.target.value || null })} />
                                </Field>
                                {d.TextHr || d.TextEn ? (
                                    <button type="button" className="btn btn--ghost" disabled={readOnly} data-testid={`dunning-step-${k}-reset`} onClick={() => set(k, { TextHr: null, TextEn: null })}>{t('dunning.settings.ourText')}</button>
                                ) : null}
                            </div>
                        );
                    })}
                    <p className="panel__hint">{t('dunning.settings.placeholders', { list: data.notes.Placeholders.map((p) => `{{${p}}}`).join(' ') })}</p>
                    {data.state.UpdatedByName ? <p className="panel__hint">{t('dunning.settings.updated', { name: data.state.UpdatedByName, day: formatDay(String(data.state.UpdatedAt ?? '').slice(0, 10)) })}</p> : null}
                    <div><button type="button" className="btn" disabled={saving || readOnly} data-testid="dunning-settings-save" onClick={() => { void save(); }}>{saving ? t('dunning.settings.saving') : t('common.save')}</button></div>
                </div>
            </Panel>
            <Panel title={t('dunning.settings.sample')} hint={t('dunning.settings.sampleHint')}>
                <div className="formrow" style={{ marginBottom: 8 }}>
                    <select className="input input--select" value={sampleStep} aria-label={t('dunning.col.step')} data-testid="dunning-sample-step" onChange={(e) => setSampleStep(e.target.value as DunningStepKey)}>
                        {DUNNING_STEP_KEYS.map((k) => <option key={k} value={k}>{t(STEP_KEY[k])}</option>)}
                    </select>
                    <select className="input input--select" value={sampleLang} aria-label={t('dunning.settings.lang')} data-testid="dunning-sample-lang" onChange={(e) => setSampleLang(e.target.value as 'hr' | 'en')}>
                        <option value="hr">{t('dunning.settings.langHr')}</option>
                        <option value="en">{t('dunning.settings.langEn')}</option>
                    </select>
                </div>
                {sample ? (
                    <div className="formstack" data-testid="dunning-sample">
                        {sample.Push ? <div><div className="table__muted">{t('dunning.settings.samplePush')}</div><div className="card" style={{ padding: 10 }} data-testid="dunning-sample-alert">{sample.Alert}</div></div> : null}
                        {sample.Html ? (
                            <div><div className="table__muted">{t('dunning.settings.sampleMail', { subject: sample.Subject })}</div>
                                <iframe sandbox="" srcDoc={sample.Html} title={t('dunning.settings.sample')} data-testid="dunning-sample-mail" style={{ width: '100%', height: 520, border: '1px solid var(--c-border)', borderRadius: 8, background: '#fff' }} />
                            </div>
                        ) : null}
                        {!sample.Push && !sample.Html ? <Notice kind="info">{t('dunning.settings.sampleNothing')}</Notice> : null}
                    </div>
                ) : <Spinner />}
            </Panel>
        </div>
    );
};
