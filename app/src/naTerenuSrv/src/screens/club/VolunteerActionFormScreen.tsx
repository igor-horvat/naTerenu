import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    VOLUNTEER_LIMITS, VOLUNTEER_REGIONS, VOLUNTEER_SERVICES, useVolunteersService, type VolunteerActionInput, type VolunteerOptions, type VolunteerRegion,
    type VolunteerService,
} from '@library/services/volunteersService';
import { Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { AgeRuleNote, ContractRuleNote, VolunteersNav, nameOf, todayZagreb } from './volunteersUi';

interface Draft {
    Title: string; What: string; Expected: string; Place: string; StartsOn: string; StartTime: string; EndsOn: string; EndTime: string; Needed: string;
    LeaderUserID: number; LongTerm: boolean; WithChildren: boolean; Abroad: boolean; AbroadRegion: VolunteerRegion; MinorsAccompanied: boolean;
    HigherRisk: boolean; Educational: boolean; EduBasis: string; Service: VolunteerService;
}
const empty = (): Draft => ({
    Title: '', What: '', Expected: '', Place: '', StartsOn: todayZagreb(), StartTime: '', EndsOn: todayZagreb(), EndTime: '', Needed: '',
    LeaderUserID: 0, LongTerm: false, WithChildren: false, Abroad: false, AbroadRegion: '', MinorsAccompanied: false, HigherRisk: false,
    Educational: false, EduBasis: '', Service: 'physical',
});
const FLAGS = ['LongTerm', 'WithChildren', 'Abroad', 'MinorsAccompanied', 'HigherRisk', 'Educational'] as const;
const bit = (b: boolean): 0 | 1 => (b ? 1 : 0);

/**
 * NOVA AKCIJA / UREDI AKCIJU (/club/volunteers/actions/new, /club/volunteers/actions/:actionID/edit; PLAN §4.28 step 1; task 83): what,
 * when, where, how many people, what is expected, who leads it (an account the club knows: in the app the leader accepts sign-ups
 * and enters the hours), and what the law asks about -- long-term (three months or more), work with children (the criminal-record
 * check, čl. 10), abroad (and where; minors only accompanied, čl. 12(5)), higher risk (no minor, čl. 12), the educational kind for
 * children under 15 (čl. 13(1), its basis), the kind of service for the report. Above the switches: when a written contract is
 * required (čl. 26(3)) and the age rules. The API checks it all again (118306, 118315, 118316, 118317, 118318).
 */
export const VolunteerActionFormScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useVolunteersService();
    const navigate = useNavigate();
    const { actionID: raw } = useParams();
    const actionID = Number(raw ?? 0);
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;

    const [d, setD] = useState<Draft>(empty);
    const [options, setOptions] = useState<VolunteerOptions | null>(null);
    const [loading, setLoading] = useState(actionID > 0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!clubID) return;
        void svc.options(clubID, '').then((r) => { if (r.success && r.data) setOptions(r.data); });
        if (actionID > 0) {
            void svc.actionGet(actionID).then((r) => {
                setLoading(false);
                const a = r.success ? r.data?.action : null;
                if (!a) { setError(r.error ?? t('common.error')); return; }
                setD({
                    Title: a.Title, What: a.What ?? '', Expected: a.Expected ?? '', Place: a.Place ?? '', StartsOn: a.StartsOn, StartTime: a.StartTime ?? '',
                    EndsOn: a.EndsOn, EndTime: a.EndTime ?? '', Needed: Number(a.Needed) > 0 ? String(a.Needed) : '', LeaderUserID: Number(a.LeaderUserID ?? 0),
                    LongTerm: Number(a.LongTerm) === 1, WithChildren: Number(a.WithChildren) === 1, Abroad: Number(a.Abroad) === 1,
                    AbroadRegion: a.AbroadRegion ?? '', MinorsAccompanied: Number(a.MinorsAccompanied) === 1, HigherRisk: Number(a.HigherRisk) === 1,
                    Educational: Number(a.Educational) === 1, EduBasis: a.EduBasis ?? '', Service: a.Service,
                });
            });
        }
        // svc is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, actionID]);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

    const why = (): string | null => {
        const title = d.Title.trim();
        if (title.length < VOLUNTEER_LIMITS.titleMin || title.length > VOLUNTEER_LIMITS.titleMax) return t('volunteers.form.titleWhy', { min: VOLUNTEER_LIMITS.titleMin, max: VOLUNTEER_LIMITS.titleMax });
        if (!d.StartsOn || !d.EndsOn) return t('volunteers.form.daysWhy');
        if (d.EndsOn < d.StartsOn) return t('volunteers.form.daysOrder');
        if (!!d.StartTime !== !!d.EndTime) return t('volunteers.form.timesBoth');
        if (d.Abroad && !d.AbroadRegion) return t('volunteers.form.regionWhy');
        if (d.Educational && (d.EduBasis.trim().length < 5 || !d.StartTime)) return t('volunteers.form.eduWhy');
        return null;
    };
    const reason = why();
    const save = async () => {
        const input: VolunteerActionInput = {
            Title: d.Title.trim(), What: d.What.trim(), Expected: d.Expected.trim(), Place: d.Place.trim(), StartsOn: d.StartsOn, EndsOn: d.EndsOn,
            ...(d.StartTime && d.EndTime ? { StartTime: d.StartTime, EndTime: d.EndTime } : {}),
            Needed: Math.max(0, Math.trunc(Number(d.Needed) || 0)), ...(d.LeaderUserID ? { LeaderUserID: d.LeaderUserID } : {}),
            LongTerm: bit(d.LongTerm), WithChildren: bit(d.WithChildren), Abroad: bit(d.Abroad), AbroadRegion: d.Abroad ? d.AbroadRegion : '',
            MinorsAccompanied: bit(d.Abroad && d.MinorsAccompanied), HigherRisk: bit(d.HigherRisk), Educational: bit(d.Educational),
            EduBasis: d.Educational ? d.EduBasis.trim() : '', Service: d.Service,
        };
        setBusy(true); setError(null);
        const r = actionID > 0 ? await svc.actionUpdate(clubID, actionID, input) : await svc.actionCreate(clubID, input);
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('common.error')); return; }
        navigate(`/club/volunteers/actions/${String(r.data.action.ActionID)}`);
    };

    return (
        <div className="page" data-testid="volunteer-form-screen">
            <VolunteersNav />
            <div className="actionrow">
                <Link to={actionID > 0 ? `/club/volunteers/actions/${String(actionID)}` : '/club/volunteers'} data-testid="volunteer-form-back">← {t('common.back')}</Link>
            </div>
            {loading ? <Spinner /> : null}
            <Panel title={actionID > 0 ? t('volunteers.form.editTitle') : t('volunteers.form.newTitle')} hint={t('volunteers.form.hint')}>
                <div className="formstack" data-testid="volunteer-form">
                    <div className="formgrid">
                        <Field label={t('volunteers.f.title')} htmlFor="va-title">
                            <input id="va-title" className="input" maxLength={VOLUNTEER_LIMITS.titleMax} value={d.Title} data-testid="volunteer-form-title" onChange={(e) => set({ Title: e.target.value })} />
                        </Field>
                        <Field label={t('volunteers.f.place')} htmlFor="va-place">
                            <input id="va-place" className="input" maxLength={VOLUNTEER_LIMITS.placeMax} value={d.Place} data-testid="volunteer-form-place" onChange={(e) => set({ Place: e.target.value })} />
                        </Field>
                        <Field label={t('volunteers.f.startsOn')} htmlFor="va-starts">
                            <input id="va-starts" className="input" type="date" value={d.StartsOn} data-testid="volunteer-form-starts" onChange={(e) => set({ StartsOn: e.target.value })} />
                        </Field>
                        <Field label={t('volunteers.f.endsOn')} htmlFor="va-ends">
                            <input id="va-ends" className="input" type="date" value={d.EndsOn} data-testid="volunteer-form-ends" onChange={(e) => set({ EndsOn: e.target.value })} />
                        </Field>
                        <Field label={t('volunteers.f.startTime')} htmlFor="va-from">
                            <input id="va-from" className="input" type="time" step={900} value={d.StartTime} data-testid="volunteer-form-from" onChange={(e) => set({ StartTime: e.target.value })} />
                        </Field>
                        <Field label={t('volunteers.f.endTime')} htmlFor="va-to">
                            <input id="va-to" className="input" type="time" step={900} value={d.EndTime} data-testid="volunteer-form-to" onChange={(e) => set({ EndTime: e.target.value })} />
                        </Field>
                        <Field label={t('volunteers.f.needed')} htmlFor="va-needed">
                            <input id="va-needed" className="input" type="number" min={0} max={999} value={d.Needed} data-testid="volunteer-form-needed" onChange={(e) => set({ Needed: e.target.value })} />
                        </Field>
                        <Field label={t('volunteers.f.leader')} htmlFor="va-leader">
                            <select id="va-leader" className="input" value={String(d.LeaderUserID)} data-testid="volunteer-form-leader" onChange={(e) => set({ LeaderUserID: Number(e.target.value) })}>
                                <option value="0">{t('volunteers.form.noLeader')}</option>
                                {(options?.people ?? []).map((p) => <option key={p.UserID} value={String(p.UserID)}>{`${nameOf(p)}${p.Roles ? ` · ${p.Roles}` : ''}`}</option>)}
                            </select>
                        </Field>
                        <Field label={t('volunteers.f.service')} htmlFor="va-service">
                            <select id="va-service" className="input" value={d.Service} data-testid="volunteer-form-service" onChange={(e) => set({ Service: e.target.value as VolunteerService })}>
                                {VOLUNTEER_SERVICES.map((s) => <option key={s} value={s}>{t(`volunteers.service.${s}`)}</option>)}
                            </select>
                        </Field>
                    </div>
                    <Field label={t('volunteers.f.what')} htmlFor="va-what">
                        <textarea id="va-what" className="input" rows={3} maxLength={VOLUNTEER_LIMITS.textMax} value={d.What} data-testid="volunteer-form-what" onChange={(e) => set({ What: e.target.value })} />
                    </Field>
                    <Field label={t('volunteers.f.expected')} htmlFor="va-expected">
                        <textarea id="va-expected" className="input" rows={2} maxLength={VOLUNTEER_LIMITS.textMax} value={d.Expected} data-testid="volunteer-form-expected" onChange={(e) => set({ Expected: e.target.value })} />
                    </Field>
                    <ContractRuleNote />
                    <AgeRuleNote />
                    <div className="formstack">
                        {FLAGS.filter((f) => f !== 'MinorsAccompanied' || d.Abroad).map((f) => (
                            <label key={f} className="checkline">
                                <input type="checkbox" checked={d[f]} data-testid={`volunteer-form-${f}`} onChange={(e) => set({ [f]: e.target.checked } as Partial<Draft>)} />
                                {' '}{t(`volunteers.form.flag.${f}`)}
                            </label>
                        ))}
                        {d.Abroad ? (
                            <Field label={t('volunteers.f.region')} htmlFor="va-region">
                                <select id="va-region" className="input input--select" value={d.AbroadRegion} data-testid="volunteer-form-region" onChange={(e) => set({ AbroadRegion: e.target.value as VolunteerRegion })}>
                                    <option value="">{t('volunteers.form.choose')}</option>
                                    {VOLUNTEER_REGIONS.map((r) => <option key={r} value={r}>{t(`volunteers.region.${r}`)}</option>)}
                                </select>
                            </Field>
                        ) : null}
                        {d.Educational ? (
                            <Field label={t('volunteers.f.eduBasis')} htmlFor="va-edu">
                                <input id="va-edu" className="input" maxLength={VOLUNTEER_LIMITS.reasonMax} value={d.EduBasis} placeholder={t('volunteers.form.eduPh')} data-testid="volunteer-form-edu"
                                    onChange={(e) => set({ EduBasis: e.target.value })} />
                            </Field>
                        ) : null}
                    </div>
                    {error ? <Notice kind="error">{error}</Notice> : null}
                    <div className="actionrow">
                        <button type="button" className="btn" disabled={readOnly || busy || !!reason} title={reason ?? undefined} data-testid="volunteer-form-save" onClick={() => { void save(); }}>
                            {actionID > 0 ? t('common.save') : t('volunteers.form.create')}
                        </button>
                        {reason ? <span className="panel__hint" data-testid="volunteer-form-why">{reason}</span> : null}
                    </div>
                </div>
            </Panel>
        </div>
    );
};
