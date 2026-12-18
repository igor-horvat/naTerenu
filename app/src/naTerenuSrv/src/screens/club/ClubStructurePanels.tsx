import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    MEDICAL_MONTHS_MAX, MEDICAL_MONTHS_MIN, PLACE_KINDS, useClubsService,
    type ClubGetReturn, type ClubPlace, type ClubRolePerson, type ClubSection, type PlaceKind,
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
    const { t } = useTranslation('srv');
    const svc = useClubsService();
    const [form, setForm] = useState<{ id: number; sport: string; months: string; active: boolean } | null>(null);
    const [note, setNote] = useState<Note>(null);
    const [busy, setBusy] = useState(false);
    const months = Number(form?.months ?? 0);
    const bad = !form ? null
        : !form.sport.trim() ? t('structure.section.badName')
            : !(Number.isInteger(months) && months >= MEDICAL_MONTHS_MIN && months <= MEDICAL_MONTHS_MAX) ? t('structure.section.badMonths') : null;

    const save = async () => {
        if (!form || bad || busy || off) return;
        setBusy(true);
        const r = await svc.sectionSave(clubID, form.id, { Sport: form.sport.trim(), MedicalMonths: months, Active: form.active ? 1 : 0 });
        setBusy(false);
        if (r.success) { setNote({ kind: 'success', text: t('common.saved') }); setForm(null); reload(); } else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };

    return (
        <Panel title={t('structure.section.title')} count={data.sections.length} hint={t('structure.section.hint')}>
            {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}
            {data.sections.length === 0 ? <EmptyState>{t('structure.section.none')}</EmptyState> : (
                <table className="table" data-testid="sections-table">
                    <thead><tr><th>{t('structure.section.sport')}</th><th>{t('structure.section.months')}</th><th /></tr></thead>
                    <tbody>
                        {data.sections.map((s: ClubSection) => (
                            <tr key={s.SectionID}>
                                <td>{s.Sport}{Number(s.Active) !== 1 ? <> <Badge tone="neutral">{t('structure.inactive')}</Badge></> : null}</td>
                                <td>{t('structure.section.monthsValue', { n: s.MedicalMonths })}</td>
                                <td>{!off ? (
                                    <button type="button" className="btn btn--ghost" data-testid={`section-edit-${String(s.SectionID)}`}
                                        onClick={() => { setNote(null); setForm({ id: s.SectionID, sport: s.Sport, months: String(s.MedicalMonths), active: Number(s.Active) === 1 }); }}>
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
                        onClick={() => { setNote(null); setForm({ id: 0, sport: '', months: '12', active: true }); }}>{t('structure.section.add')}</button>
                </div>
            ) : null}
            {form ? (
                <div data-testid="section-form">
                    <div className="formgrid">
                        <Field label={t('structure.section.sport')} htmlFor="sec-sport">
                            <input id="sec-sport" className="input" maxLength={60} value={form.sport} onChange={(e) => setForm({ ...form, sport: e.target.value })} />
                        </Field>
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

export const PlacesPanel: React.FC<Props> = ({ clubID, data, off, reload }) => {
    const { t } = useTranslation('srv');
    const svc = useClubsService();
    const [form, setForm] = useState<{ id: number; name: string; address: string; kind: PlaceKind; active: boolean } | null>(null);
    const [note, setNote] = useState<Note>(null);
    const [busy, setBusy] = useState(false);
    const places = data.places ?? [];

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
                        {places.map((p: ClubPlace) => (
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
