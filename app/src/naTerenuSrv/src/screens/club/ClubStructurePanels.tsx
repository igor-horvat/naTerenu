import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    MEDICAL_MONTHS_MAX, MEDICAL_MONTHS_MIN, PLACE_KINDS, sportName, useClubsService,
    type ClubFeatureRow, type ClubGetReturn, type ClubPlace, type ClubRolePerson, type ClubSection, type PlaceKind, type Sport,
} from '@library/services/clubsService';
import type { ApiResponse } from '@library/types';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel } from '@/components/ui';

/**
 * Three panels of Postavke kluba that task 07 added (PLAN §3.1 steps 4-5): the club's SPORTS, each with its medical
 * interval (12 or 24 months, or shorter); its PLACES (fields and halls); the SAFEGUARDING CONTACT, picked from the
 * people who hold a role in the club. A sport and a place are switched off, never deleted. The API decides who may
 * (sports and places: the president or the secretary; the contact: the president) and says so in its own words.
 */
interface Props {
    clubID: number;
    data: ClubGetReturn;
    /** A closed or paused club, or read-only mode. */
    off: boolean;
    reload: () => void;
}

type Note = { kind: 'success' | 'error'; text: string } | null;
const PLACE_KIND_KEY: Record<PlaceKind, string> = { field: 'structure.place.kind.field', hall: 'structure.place.kind.hall', other: 'structure.place.kind.other' };
const MONTH_CHOICES = [24, 12, 6, 3] as const;

export const SectionsPanel: React.FC<Props> = ({ clubID, data, off, reload }) => {
    const { t, i18n } = useTranslation('srv');
    const svc = useClubsService();
    // Task 69: a section is a SPORT OF THE LIST (GET /clubs/sports); Ostalo with the club's own name. The months start at the
    // sport's default (the Pravilnik's class) and stay editable (1-24).
    const [sports, setSports] = useState<Sport[]>([]);
    const [form, setForm] = useState<{ id: number; code: string; name: string; months: string; active: boolean } | null>(null);
    const [note, setNote] = useState<Note>(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        void svc.sports().then((r) => { if (r.success && r.data) setSports(r.data.sports); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const sport = form ? sports.find((x) => x.Code === form.code) ?? null : null;
    const isOther = sport?.Kind === 'other';
    const months = Number(form?.months ?? 0);
    const bad = !form ? null
        : !sport ? t('structure.section.badSport')
            : isOther && form.name.trim().length < 2 ? t('structure.section.badName')
                : !(Number.isInteger(months) && months >= MEDICAL_MONTHS_MIN && months <= MEDICAL_MONTHS_MAX) ? t('structure.section.badMonths') : null;
    const nameOf = (x: Sport) => (i18n.language === 'en' ? x.NameEn : x.NameHr);

    const save = async () => {
        if (!form || !sport || bad || busy || off) return;
        setBusy(true);
        const r = await svc.sectionSave(clubID, form.id, {
            SportID: sport.SportID, ...(isOther ? { Sport: form.name.trim() } : {}), MedicalMonths: months, Active: form.active ? 1 : 0,
        });
        setBusy(false);
        if (r.success) { setNote({ kind: 'success', text: t('common.saved') }); setForm(null); reload(); } else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };
    /** A sport picked: its default interval, unless the months were typed for this section already. */
    const pick = (code: string) => {
        if (!form) return;
        const x = sports.find((y) => y.Code === code);
        setForm({ ...form, code, months: form.id && form.code === code ? form.months : String(x?.MedicalMonths ?? 12) });
    };

    return (
        <Panel title={t('structure.section.title')} count={data.sections.length} hint={t('structure.section.hint')}>
            {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}
            {data.sections.length === 0 ? <EmptyState>{t('structure.section.none')}</EmptyState> : (
                <table className="table" data-testid="sections-table">
                    <thead><tr><th>{t('structure.section.sport')}</th><th>{t('structure.section.kind')}</th><th>{t('structure.section.months')}</th><th /></tr></thead>
                    <tbody>
                        {data.sections.map((s: ClubSection) => (
                            <tr key={s.SectionID} data-testid={`section-row-${s.SportCode ?? 'ostalo'}`}>
                                <td>{sportName({ NameHr: s.SportNameHr, NameEn: s.SportNameEn, Kind: s.SportKind, Sport: s.Sport }, i18n.language)}
                                    {Number(s.Active) !== 1 ? <> <Badge tone="neutral">{t('structure.inactive')}</Badge></> : null}</td>
                                <td>{s.SportKind ? t(`sports.kind.${s.SportKind}`) : ''}</td>
                                <td>{t('structure.section.monthsValue', { n: s.MedicalMonths })}</td>
                                <td>{!off ? (
                                    <button type="button" className="btn btn--ghost" data-testid={`section-edit-${String(s.SectionID)}`}
                                        onClick={() => {
                                            setNote(null);
                                            setForm({ id: s.SectionID, code: s.SportCode ?? 'ostalo', name: s.SportKind === 'other' ? s.Sport : '', months: String(s.MedicalMonths), active: Number(s.Active) === 1 });
                                        }}>
                                        {t('common.edit')}
                                    </button>
                                ) : null}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {!off && !form ? (
                <div className="actionrow">
                    <button type="button" className="btn btn--ghost" data-testid="section-add"
                        onClick={() => { setNote(null); setForm({ id: 0, code: '', name: '', months: '12', active: true }); }}>{t('structure.section.add')}</button>
                </div>
            ) : null}
            {form ? (
                <div data-testid="section-form">
                    <div className="formgrid">
                        <Field label={t('structure.section.sport')} htmlFor="sec-sport-id">
                            <select id="sec-sport-id" className="input" value={form.code} onChange={(e) => pick(e.target.value)} data-testid="section-sport">
                                <option value="">{t('structure.section.pickSport')}</option>
                                {sports.map((x) => <option key={x.SportID} value={x.Code}>{nameOf(x)}</option>)}
                            </select>
                        </Field>
                        {isOther ? (
                            <Field label={t('structure.section.otherName')} htmlFor="sec-sport">
                                <input id="sec-sport" className="input" maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                            </Field>
                        ) : null}
                        <Field label={t('structure.section.months')} htmlFor="sec-months">
                            <input id="sec-months" className="input" inputMode="numeric" maxLength={2} list="sec-months-list" value={form.months}
                                onChange={(e) => setForm({ ...form, months: e.target.value })} />
                            <datalist id="sec-months-list">{MONTH_CHOICES.map((m) => <option key={m} value={m} />)}</datalist>
                        </Field>
                    </div>
                    {form.id ? (
                        <div className="formrow">
                            <label><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> {t('structure.inUse')}</label>
                        </div>
                    ) : null}
                    <p className="panel__hint">{t('structure.section.monthsHint')}</p>
                    {sport ? <p className="panel__hint" data-testid="section-default">{t('structure.section.defaultMonths', { sport: nameOf(sport), n: sport.MedicalMonths })}</p> : null}
                    {bad ? <p className="panel__hint">{bad}</p> : null}
                    <div className="actionrow">
                        <button type="button" className="btn" data-testid="section-save" disabled={Boolean(bad) || busy} onClick={() => { void save(); }}>
                            {busy ? t('common.loading') : t('common.save')}
                        </button>
                        <button type="button" className="btn btn--ghost" onClick={() => setForm(null)}>{t('common.cancel')}</button>
                    </div>
                </div>
            ) : null}
        </Panel>
    );
};

/**
 * MODULI (task 69, PLAN §4.17): what the club's sports switch on. Each offered feature with one line on what it does, on by
 * default; "dolazi sa zadatkom N" while its task has not built it. Only the president switches (the API says so to anybody
 * else: 117002); the switch is audited ('club.feature'). No feature is offered without an active section of a kind that
 * offers it (a tennis section: the six racket features; a football club: none).
 */
export const FeaturesPanel: React.FC<Props & { isPresident: boolean }> = ({ clubID, data, off, reload, isPresident }) => {
    const { t } = useTranslation('srv');
    const svc = useClubsService();
    const [note, setNote] = useState<Note>(null);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const features: ClubFeatureRow[] = data.features ?? [];
    const flip = async (f: ClubFeatureRow) => {
        if (busyKey || off || !isPresident) return;
        setBusyKey(f.Feature);
        const r = await svc.featureSet(clubID, f.Feature, Number(f.Enabled) === 1 ? 0 : 1);
        setBusyKey(null);
        if (r.success) { setNote({ kind: 'success', text: t('common.saved') }); reload(); } else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };
    return (
        <Panel title={t('features.title')} count={features.length} hint={t('features.hint')}>
            {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}
            {features.length === 0 ? <EmptyState><span data-testid="features-none">{t('features.none')}</span></EmptyState> : (
                <table className="table" data-testid="features-table">
                    <thead><tr><th>{t('features.name')}</th><th>{t('features.state')}</th><th /></tr></thead>
                    <tbody>
                        {features.map((f) => (
                            <tr key={f.Feature} data-testid={`feature-${f.Feature}`}>
                                <td><strong>{t(`features.key.${f.Feature}.name`)}</strong><div className="panel__hint">{t(`features.key.${f.Feature}.what`)}</div></td>
                                <td data-testid={`feature-state-${f.Feature}`}>
                                    {Number(f.Task) > 0
                                        ? <Badge tone="neutral">{t('features.comesWith', { n: f.Task })}</Badge>
                                        : Number(f.IsOn) === 1 ? <Badge tone="success">{t('features.on')}</Badge> : <Badge tone="neutral">{t('features.off')}</Badge>}
                                    {Number(f.Task) > 0 && Number(f.Enabled) !== 1 ? <> <Badge tone="neutral">{t('features.switchedOff')}</Badge></> : null}
                                </td>
                                <td>{isPresident && !off ? (
                                    <button type="button" className="btn btn--ghost" disabled={busyKey !== null} data-testid={`feature-switch-${f.Feature}`}
                                        onClick={() => { void flip(f); }}>
                                        {busyKey === f.Feature ? t('common.loading') : Number(f.Enabled) === 1 ? t('features.switchOff') : t('features.switchOn')}
                                    </button>
                                ) : null}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </Panel>
    );
};

export const PlacesPanel: React.FC<Props> = ({ clubID, data, off, reload }) => {
    const { t } = useTranslation('srv');
    const svc = useClubsService();
    const [form, setForm] = useState<{ id: number; name: string; address: string; kind: PlaceKind; active: boolean } | null>(null);
    const [note, setNote] = useState<Note>(null);
    const [busy, setBusy] = useState(false);
    // courts (task 70) are edited in Tereni: ClubPlaceSave refuses them (117019)
    const places = (data.places ?? []).filter((p): p is ClubPlace & { Kind: PlaceKind } => p.Kind !== 'court');

    const save = async () => {
        if (!form || !form.name.trim() || busy || off) return;
        setBusy(true);
        const r = await svc.placeSave(clubID, form.id, { Name: form.name.trim(), Address: form.address.trim(), Kind: form.kind, Active: form.active ? 1 : 0 });
        setBusy(false);
        if (r.success) { setNote({ kind: 'success', text: t('common.saved') }); setForm(null); reload(); } else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };

    return (
        <Panel title={t('structure.place.title')} count={places.length} hint={t('structure.place.hint')}>
            {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}
            {places.length === 0 ? <EmptyState>{t('structure.place.none')}</EmptyState> : (
                <table className="table" data-testid="places-table">
                    <thead><tr><th>{t('structure.place.name')}</th><th>{t('structure.place.kindLabel')}</th><th>{t('structure.place.address')}</th><th /></tr></thead>
                    <tbody>
                        {places.map((p) => (
                            <tr key={p.PlaceID}>
                                <td>{p.Name}{Number(p.Active) !== 1 ? <> <Badge tone="neutral">{t('structure.inactive')}</Badge></> : null}</td>
                                <td>{t(PLACE_KIND_KEY[p.Kind] ?? PLACE_KIND_KEY.other)}</td>
                                <td>{p.Address || '—'}</td>
                                <td>{!off ? (
                                    <button type="button" className="btn btn--ghost" data-testid={`place-edit-${String(p.PlaceID)}`}
                                        onClick={() => { setNote(null); setForm({ id: p.PlaceID, name: p.Name, address: p.Address ?? '', kind: p.Kind, active: Number(p.Active) === 1 }); }}>
                                        {t('common.edit')}
                                    </button>
                                ) : null}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {!off && !form ? (
                <div className="actionrow">
                    <button type="button" className="btn btn--ghost" data-testid="place-add"
                        onClick={() => { setNote(null); setForm({ id: 0, name: '', address: '', kind: 'field', active: true }); }}>{t('structure.place.add')}</button>
                </div>
            ) : null}
            {form ? (
                <div data-testid="place-form">
                    <div className="formgrid">
                        <Field label={t('structure.place.name')} htmlFor="pl-name">
                            <input id="pl-name" className="input" maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                        </Field>
                        <Field label={t('structure.place.kindLabel')} htmlFor="pl-kind">
                            <select id="pl-kind" className="input input--select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as PlaceKind })}>
                                {PLACE_KINDS.map((k) => <option key={k} value={k}>{t(PLACE_KIND_KEY[k])}</option>)}
                            </select>
                        </Field>
                        <Field label={t('structure.place.address')} htmlFor="pl-address">
                            <input id="pl-address" className="input" maxLength={200} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                        </Field>
                    </div>
                    {form.id ? (
                        <div className="formrow">
                            <label><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> {t('structure.inUse')}</label>
                        </div>
                    ) : null}
                    <div className="actionrow">
                        <button type="button" className="btn" data-testid="place-save" disabled={!form.name.trim() || busy} onClick={() => { void save(); }}>
                            {busy ? t('common.loading') : t('common.save')}
                        </button>
                        <button type="button" className="btn btn--ghost" onClick={() => setForm(null)}>{t('common.cancel')}</button>
                    </div>
                </div>
            ) : null}
        </Panel>
    );
};

export const SafeguardingPanel: React.FC<Props> = ({ clubID, data, off, reload }) => {
    const { t } = useTranslation('srv');
    const svc = useClubsService();
    const [people, setPeople] = useState<ClubRolePerson[]>([]);
    const [pick, setPick] = useState('0');
    const [note, setNote] = useState<Note>(null);
    const [busy, setBusy] = useState(false);
    const current = Number(data.club?.SafeguardingUserID ?? 0);

    useEffect(() => {
        void svc.roles(clubID).then((r) => setPeople(r.success && r.data ? r.data.roles : []));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { setPick(String(current)); }, [current]);

    // One row per person (a person may hold several roles).
    const unique = people.filter((p, i) => people.findIndex((o) => o.UserID === p.UserID) === i);

    // NAMING SOMEBODY ASKS FOR THE PASSWORD (task 32): the contact reads the reports, the kept copies and the concerns.
    // "Nobody" does not. ActionButton shows a refusal itself, and asks again on 46901-46903.
    const save = async (proof: string): Promise<ApiResponse<unknown>> => {
        setBusy(true);
        setNote(null);
        const r = await svc.safeguardingSet(clubID, Number(pick), proof || undefined);
        setBusy(false);
        if (r.success) { setNote({ kind: 'success', text: t('common.saved') }); reload(); }
        return r;
    };
    const naming = Number(pick) !== 0;
    const personName = (p?: ClubRolePerson): string => (p ? [p.Name, p.Surname].filter(Boolean).join(' ') || p.Email : '');

    return (
        <Panel title={t('structure.safeguarding.title')} hint={t('structure.safeguarding.hint')}>
            {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}
            {current === 0 ? <Notice kind="warning">{t('structure.safeguarding.none')}</Notice> : null}
            <div className="formgrid">
                <Field label={t('structure.safeguarding.person')} htmlFor="safe-person">
                    <select id="safe-person" className="input input--select" value={pick} disabled={off} onChange={(e) => setPick(e.target.value)} data-testid="safeguarding-pick">
                        <option value="0">{t('structure.safeguarding.nobody')}</option>
                        {current > 0 && !unique.some((p) => p.UserID === current) ? <option value={current}>{data.club?.SafeguardingName ?? `#${String(current)}`}</option> : null}
                        {unique.map((p) => <option key={p.UserID} value={p.UserID}>{[p.Name, p.Surname].filter(Boolean).join(' ') || p.Email}</option>)}
                    </select>
                </Field>
            </div>
            <p className="panel__hint">{t('structure.safeguarding.who')}</p>
            <div className="actionrow">
                <ActionButton
                    label={t('common.save')}
                    look="btn"
                    testid="safeguarding-save"
                    reauth={naming}
                    confirm={naming ? {
                        title: t('structure.safeguarding.confirmTitle'),
                        body: t('structure.safeguarding.confirmBody', { person: personName(unique.find((p) => p.UserID === Number(pick))) }),
                        okLabel: t('common.save'),
                    } : undefined}
                    disabled={off || busy || Number(pick) === current}
                    run={(_w, proof) => save(proof)}
                />
            </div>
        </Panel>
    );
};
