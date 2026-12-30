import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MEDICAL_MONTHS_MAX, MEDICAL_MONTHS_MIN, SPORT_KINDS, offeredBy, type SportKind } from '@library/services/clubsService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClubsAdminService, type AdminSportInput, type AdminSportRow } from '@/services/clubsAdminService';
import { isReadOnly } from '@/utils/readOnly';

/**
 * Sportovi (our admin; task 69, PLAN §4.17): the list a club's sections pick from. Our admin adds a sport and changes
 * its names (every section of it shows the new Croatian name), its KIND -- which decides what a club with an active
 * section of it is offered (`CLUB_FEATURES`: a racket sport offers courts, booking, prices, lessons, the ladder and
 * tournaments) --, its default medical interval (prefilled for a new section, the club may shorten it) and its order.
 * A sport is switched off, never deleted. Ostalo (kind other) is the one for a club's own sport: it keeps its code and
 * kind and stays on. The interval's source is the Pravilnik (NN 27/2026, čl. 6; the class from its Prilog I): a sport
 * the Pravilnik does not name keeps 12 months, marked "nije potvrđeno". Every save is audited ('sport.save').
 */
type Form = AdminSportInput & { id: number };

const EMPTY: Form = { id: 0, Code: '', NameHr: '', NameEn: '', Kind: 'team', MedicalMonths: 12, Aliases: '', SortOrder: 500, Active: 1 };

const formOf = (r: AdminSportRow): Form => ({
    id: r.SportID, Code: r.Code, NameHr: r.NameHr, NameEn: r.NameEn, Kind: r.Kind, MedicalMonths: Number(r.MedicalMonths),
    Aliases: r.Aliases ?? '', SortOrder: Number(r.SortOrder), Active: Number(r.Active) === 1 ? 1 : 0,
});

/** Why the form cannot be saved yet (the API's AdminSportDto and AdminSportSave say the same), or null. */
export const sportFormProblem = (f: Form, isOstalo: boolean): string | null => {
    if (!/^[a-z0-9]{2,30}$/.test(f.Code.trim().toLowerCase())) return 'badCode';
    if (f.NameHr.trim().length < 2 || f.NameEn.trim().length < 2) return 'badName';
    if (!Number.isInteger(f.MedicalMonths) || f.MedicalMonths < MEDICAL_MONTHS_MIN || f.MedicalMonths > MEDICAL_MONTHS_MAX) return 'badMonths';
    const aliases = f.Aliases.trim().toLowerCase().replace(/\s+/g, '');
    if (aliases !== '' && !/^[a-z0-9]+(,[a-z0-9]+)*$/.test(aliases)) return 'badAliases';
    if (isOstalo ? f.Kind !== 'other' || f.Active !== 1 : f.Kind === 'other') return 'badKind';
    return null;
};

export const SportsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useClubsAdminService();
    const [rows, setRows] = useState<AdminSportRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState<Form | null>(null);
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const r = await svc.sports();
        setLoading(false);
        if (r.success && r.data) { setRows(r.data.rows ?? []); setError(null); } else { setRows([]); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('staffMenu.sports'), [
        { id: 'new', label: t('sports.add'), icon: '＋', primary: true, onClick: () => { setNote(null); setForm({ ...EMPTY }); } },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t]);

    const editing = form && form.id > 0 ? (rows ?? []).find((r) => r.SportID === form.id) ?? null : null;
    const isOstalo = editing?.Code === 'ostalo';
    const problem = form ? sportFormProblem(form, isOstalo) : null;

    const save = async () => {
        if (!form || problem || busy || isReadOnly()) return;
        setBusy(true);
        const r = await svc.sportSave(form.id, {
            Code: form.Code.trim().toLowerCase(), NameHr: form.NameHr.trim(), NameEn: form.NameEn.trim(), Kind: form.Kind,
            MedicalMonths: form.MedicalMonths, Aliases: form.Aliases.trim().toLowerCase().replace(/\s+/g, ''), SortOrder: form.SortOrder, Active: form.Active,
        });
        setBusy(false);
        if (r.success) { setNote({ kind: 'success', text: t('common.saved') }); setForm(null); void load(); } else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };

    const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));

    return (
        <div className="page" data-testid="admin-sports">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}

            {form ? (
                <Panel title={form.id > 0 ? t('sports.editTitle', { sport: editing?.NameHr ?? '' }) : t('sports.newTitle')} hint={t('sports.formHint')}>
                    <form onSubmit={(e) => { e.preventDefault(); void save(); }} data-testid="sport-form">
                        <div className="formgrid">
                            <Field label={t('sports.col.nameHr')} htmlFor="sp-hr">
                                <input id="sp-hr" className="input" maxLength={60} value={form.NameHr} onChange={(e) => set({ NameHr: e.target.value })} />
                            </Field>
                            <Field label={t('sports.col.nameEn')} htmlFor="sp-en">
                                <input id="sp-en" className="input" maxLength={60} value={form.NameEn} onChange={(e) => set({ NameEn: e.target.value })} />
                            </Field>
                            <Field label={t('sports.col.code')} htmlFor="sp-code">
                                <input id="sp-code" className="input mono" maxLength={30} value={form.Code} disabled={isOstalo}
                                    onChange={(e) => set({ Code: e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '') })} />
                            </Field>
                            <Field label={t('sports.col.kind')} htmlFor="sp-kind">
                                <select id="sp-kind" className="input input--select" value={form.Kind} disabled={isOstalo}
                                    onChange={(e) => set({ Kind: e.target.value as SportKind })}>
                                    {SPORT_KINDS.filter((k) => (isOstalo ? k === 'other' : k !== 'other')).map((k) => <option key={k} value={k}>{t(`sports.kind.${k}`)}</option>)}
                                </select>
                            </Field>
                            <Field label={t('sports.col.months')} htmlFor="sp-months">
                                <input id="sp-months" className="input input--num" type="number" min={MEDICAL_MONTHS_MIN} max={MEDICAL_MONTHS_MAX}
                                    value={String(form.MedicalMonths)} onChange={(e) => set({ MedicalMonths: Number(e.target.value) })} />
                            </Field>
                            <Field label={t('sports.col.order')} htmlFor="sp-order">
                                <input id="sp-order" className="input input--num" type="number" min={0} max={9999}
                                    value={String(form.SortOrder)} onChange={(e) => set({ SortOrder: Number(e.target.value) })} />
                            </Field>
                            <Field label={t('sports.col.aliases')} htmlFor="sp-aliases">
                                <input id="sp-aliases" className="input mono" maxLength={200} value={form.Aliases} placeholder="soccer,malinogomet"
                                    onChange={(e) => set({ Aliases: e.target.value })} />
                            </Field>
                        </div>
                        <div className="formrow">
                            <label><input type="checkbox" checked={form.Active === 1} disabled={isOstalo} onChange={(e) => set({ Active: e.target.checked ? 1 : 0 })} /> {t('sports.active')}</label>
                        </div>
                        <p className="panel__hint" data-testid="sport-form-switches">
                            {offeredBy([form.Kind]).length === 0 ? t('sports.basic')
                                : t('sports.switches', { what: offeredBy([form.Kind]).map((k) => t(`features.key.${k}.name`)).join(', ') })}
                        </p>
                        {problem ? <Notice kind="warning">{t(`sports.problem.${problem}`)}</Notice> : null}
                        <div className="actionrow">
                            <button type="submit" className="btn" disabled={problem !== null || busy} data-testid="sport-save">{busy ? t('common.loading') : t('common.save')}</button>
                            <button type="button" className="btn btn--ghost" onClick={() => setForm(null)}>{t('common.cancel')}</button>
                        </div>
                    </form>
                </Panel>
            ) : null}

            <Panel title={t('sports.listTitle')} count={rows?.length ?? 0} hint={t('sports.listHint')}>
                {rows === null ? <Spinner /> : rows.length === 0 ? <EmptyState>{t('sports.none')}</EmptyState> : (
                    <table className="table" data-testid="sports-table">
                        <thead>
                            <tr>
                                <th>{t('sports.col.nameHr')}</th><th>{t('sports.col.nameEn')}</th><th>{t('sports.col.kind')}</th>
                                <th>{t('sports.col.months')}</th><th>{t('sports.col.class')}</th><th>{t('sports.col.used')}</th><th />
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((r) => (
                                <tr key={r.SportID} data-testid={`sport-${r.Code}`}>
                                    <td><strong>{r.NameHr}</strong><div className="table__muted mono">{r.Code}</div></td>
                                    <td>{r.NameEn}</td>
                                    <td>{t(`sports.kind.${r.Kind}`)}</td>
                                    <td>{t('structure.section.monthsValue', { n: r.MedicalMonths })}</td>
                                    <td>
                                        {Number(r.ClassConfirmed) === 1
                                            ? <Badge tone="success">{t('sports.classConfirmed', { cls: r.MedicalClass })}</Badge>
                                            : <Badge tone="warning">{t('sports.classUnconfirmed')}</Badge>}
                                    </td>
                                    <td>{t('sports.usedValue', { sections: r.Sections, clubs: r.Clubs })}{Number(r.Active) === 1 ? null : <> <Badge tone="neutral">{t('sports.inactive')}</Badge></>}</td>
                                    <td>
                                        <button type="button" className="btn btn--ghost" data-testid={`sport-edit-${r.Code}`}
                                            onClick={() => { setNote(null); setForm(formOf(r)); }}>{t('common.edit')}</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                <p className="panel__hint">{t('sports.source')}</p>
            </Panel>
        </div>
    );
};
