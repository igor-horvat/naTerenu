import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    COACH_PROFILE_KEYS, useCoachesService, type CoachPage, type CoachProfileFields, type CoachWarning,
} from '@library/services/backgroundService';
import type { ApiResponse } from '@library/types';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { formatDay } from './membersUi';

/**
 * THE COACH REGISTER in the console (task 21; PLAN §4.12): the key maps (spelled out so the i18n scan sees them), a warning's
 * line, a proposal's changes in words, and THE COACH'S PANEL (the profile's form: only the changed fields are sent; the
 * coach's warnings and proposals). THE WARNINGS NEVER BLOCK ANYTHING: they say what is missing.
 */
export const WARNING_KEY: Record<string, string> = {
    noCheck: 'srv:coaches.warning.noCheck', level1Alone: 'srv:coaches.warning.level1Alone',
    notInRegister: 'srv:coaches.warning.notInRegister', licence: 'srv:coaches.warning.licence',
};
export const FIELD_KEY: Record<string, string> = {
    Level: 'srv:coaches.field.Level', InRegister: 'srv:coaches.field.InRegister', RegisterNumber: 'srv:coaches.field.RegisterNumber',
    Pedagogical: 'srv:coaches.field.Pedagogical', MentorName: 'srv:coaches.field.MentorName', MentorLevel: 'srv:coaches.field.MentorLevel',
    LicenceNumber: 'srv:coaches.field.LicenceNumber', LicenceValidUntil: 'srv:coaches.field.LicenceValidUntil', TrainingHours: 'srv:coaches.field.TrainingHours',
    TrainingFrom: 'srv:coaches.field.TrainingFrom', HasContract: 'srv:coaches.field.HasContract', ContractFrom: 'srv:coaches.field.ContractFrom',
    BirthDate: 'srv:coaches.field.BirthDate',
};
export const PROPOSAL_STATUS_KEY: Record<string, string> = {
    open: 'srv:coaches.status.open', accepted: 'srv:coaches.status.accepted', refused: 'srv:coaches.status.refused', withdrawn: 'srv:coaches.status.withdrawn',
};
export const ROLE_NAME_KEY: Record<string, string> = {
    coach: 'srv:roles.role.coach', team_manager: 'srv:roles.role.team_manager', president: 'srv:roles.role.president',
    secretary: 'srv:roles.role.secretary', treasurer: 'srv:roles.role.treasurer',
};

type T = (key: string, opts?: Record<string, unknown>) => string;
export const rolesText = (t: T, roles: string): string => roles.split(',').filter(Boolean).map((r) => t(ROLE_NAME_KEY[r] ?? 'srv:roles.role.coach')).join(', ');

/** "Nema posebnog uvjerenja" / "Licencija istječe za 30 dana" / "Razina 1 sam s mlađima od 16" / "Nije upisan u Registar". */
export function warningText(t: T, w: CoachWarning): string {
    if (w.Kind === 'licence') return (w.DaysLeft ?? 0) < 0 ? t('coaches.warning.licenceExpired', { n: -(w.DaysLeft ?? 0) }) : t('coaches.warning.licence', { n: w.DaysLeft ?? 0 });
    if (w.Kind === 'notInRegister' && Number(w.Unknown) === 1) return t('coaches.warning.notInRegisterUnknown');
    return t(WARNING_KEY[w.Kind] ?? 'srv:coaches.warning.noCheck');
}

/** A proposal's / a profile's value in words. */
export function fieldValue(t: T, key: string, v: unknown): string {
    if (v === null || v === undefined || v === '') return '—';
    if (key === 'InRegister' || key === 'Pedagogical' || key === 'HasContract') return Number(v) === 1 || v === true ? t('common.yes') : t('common.no');
    if (/(Until|From|Date)$/.test(key)) return formatDay(String(v));
    return String(v);
}

interface ProfileForm {
    Level: string; InRegister: '' | '0' | '1'; RegisterNumber: string; Pedagogical: boolean; MentorName: string; MentorLevel: string;
    LicenceNumber: string; LicenceValidUntil: string; TrainingHours: string; TrainingFrom: string; HasContract: boolean; ContractFrom: string; BirthDate: string;
}
const formOf = (p: CoachPage['profile']): ProfileForm => ({
    Level: p?.Level ? String(p.Level) : '', InRegister: p?.InRegister === null || p?.InRegister === undefined ? '' : (String(p.InRegister) as '0' | '1'),
    RegisterNumber: p?.RegisterNumber ?? '', Pedagogical: Number(p?.Pedagogical ?? 0) === 1, MentorName: p?.MentorName ?? '',
    MentorLevel: p?.MentorLevel ? String(p.MentorLevel) : '', LicenceNumber: p?.LicenceNumber ?? '', LicenceValidUntil: p?.LicenceValidUntil ?? '',
    TrainingHours: p?.TrainingHours !== null && p?.TrainingHours !== undefined ? String(p.TrainingHours) : '', TrainingFrom: p?.TrainingFrom ?? '',
    HasContract: Number(p?.HasContract ?? 0) === 1, ContractFrom: p?.ContractFrom ?? '', BirthDate: p?.BirthDate ?? '',
});
/** The form as the API takes it: numbers, 0 / 1, null for an emptied field. */
const fieldsOf = (f: ProfileForm): CoachProfileFields => ({
    Level: f.Level ? Number(f.Level) : null, InRegister: f.InRegister === '' ? null : (Number(f.InRegister) as 0 | 1), RegisterNumber: f.RegisterNumber.trim() || null,
    Pedagogical: f.Pedagogical ? 1 : 0, MentorName: f.MentorName.trim() || null, MentorLevel: f.MentorLevel ? Number(f.MentorLevel) : null,
    LicenceNumber: f.LicenceNumber.trim() || null, LicenceValidUntil: f.LicenceValidUntil || null, TrainingHours: f.TrainingHours.trim() ? Number(f.TrainingHours) : null,
    TrainingFrom: f.TrainingFrom || null, HasContract: f.HasContract ? 1 : 0, ContractFrom: f.HasContract ? (f.ContractFrom || null) : null, BirthDate: f.BirthDate || null,
});
/** Only what changed (null empties a field). */
export function changedFields(before: CoachProfileFields, after: CoachProfileFields): CoachProfileFields {
    const out: Record<string, unknown> = {};
    for (const k of COACH_PROFILE_KEYS) {
        const a = (after as Record<string, unknown>)[k] ?? null;
        const b = (before as Record<string, unknown>)[k] ?? null;
        if (String(a) !== String(b)) out[k] = a;
    }
    return out as CoachProfileFields;
}

/** The profile's form (the board's edit, and the coach's proposal): the same fields, the same checks. */
export function CoachProfileForm({ page, submitLabel, onSubmit, testid, disabled }: {
    page: CoachPage; submitLabel: string; testid: string; disabled?: boolean;
    onSubmit: (changes: CoachProfileFields) => Promise<ApiResponse<unknown>>;
}) {
    const { t } = useTranslation('srv');
    const [f, setF] = useState<ProfileForm>(formOf(page.profile));
    useEffect(() => { setF(formOf(page.profile)); }, [page.profile]);
    const changes = changedFields(fieldsOf(formOf(page.profile)), fieldsOf(f));
    const set = (k: keyof ProfileForm, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
    const text = (k: keyof ProfileForm, type = 'text', max = 40) => (
        <label>{t(FIELD_KEY[k])} <input className="input" type={type} maxLength={max} value={String(f[k])} disabled={disabled}
            onChange={(e) => set(k, e.target.value)} data-testid={`${testid}-${k}`} /></label>
    );
    return (
        <div className="formstack" data-testid={testid}>
            <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                <label>{t('coaches.field.Level')} <select className="input input--select" value={f.Level} disabled={disabled} onChange={(e) => set('Level', e.target.value)} data-testid={`${testid}-Level`}>
                    <option value="">—</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select></label>
                <label>{t('coaches.field.InRegister')} <select className="input input--select" value={f.InRegister} disabled={disabled} onChange={(e) => set('InRegister', e.target.value)} data-testid={`${testid}-InRegister`}>
                    <option value="">{t('coaches.notEntered')}</option><option value="1">{t('common.yes')}</option><option value="0">{t('common.no')}</option>
                </select></label>
                {f.InRegister === '1' ? text('RegisterNumber', 'text', 30) : null}
                <label><input type="checkbox" checked={f.Pedagogical} disabled={disabled} onChange={(e) => set('Pedagogical', e.target.checked)} data-testid={`${testid}-Pedagogical`} /> {t('coaches.field.Pedagogical')}</label>
            </div>
            <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                {text('MentorName', 'text', 101)}
                <label>{t('coaches.field.MentorLevel')} <select className="input input--select" value={f.MentorLevel} disabled={disabled} onChange={(e) => set('MentorLevel', e.target.value)} data-testid={`${testid}-MentorLevel`}>
                    <option value="">—</option>{[3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select></label>
                {text('LicenceNumber', 'text', 40)}
                {text('LicenceValidUntil', 'date')}
            </div>
            <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                {text('TrainingHours', 'number', 4)}
                {text('TrainingFrom', 'date')}
                <label><input type="checkbox" checked={f.HasContract} disabled={disabled} onChange={(e) => set('HasContract', e.target.checked)} data-testid={`${testid}-HasContract`} /> {t('coaches.field.HasContract')}</label>
                {f.HasContract ? text('ContractFrom', 'date') : null}
                {text('BirthDate', 'date')}
            </div>
            <p className="table__muted">{t('coaches.formHint')}</p>
            <div className="actionrow">
                <ActionButton look="btn" label={submitLabel} testid={`${testid}-save`} disabled={disabled || Object.keys(changes).length === 0}
                    disabledReason={t('coaches.nothingChanged')} run={() => onSubmit(changes)} />
            </div>
        </div>
    );
}

/** ONE COACH (the president, the secretary): the profile's form, the warnings, the proposals. Not criminal-record data. */
export function CoachProfilePanel({ clubID, userID, onChanged }: { clubID: number; userID: number; onChanged?: () => void }) {
    const { t } = useTranslation('srv');
    const svc = useCoachesService();
    const [page, setPage] = useState<CoachPage | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(async () => {
        const r = await svc.get(clubID, userID);
        if (r.success && r.data) { setPage(r.data); setError(null); } else { setPage(null); setError(r.error ?? t('coaches.failed')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, userID]);
    useEffect(() => { void load(); }, [load]);
    const name = page?.coach ? `${page.coach.Name} ${page.coach.Surname}` : '';
    return (
        <Panel title={t('coaches.panelTitle', { name })} hint={t('coaches.panelHint')}>
            <div data-testid="coach-panel">
                {error ? <Notice kind="error">{error}</Notice> : null}
                {!page && !error ? <Spinner /> : null}
                {page ? (
                    <>
                        <p>{rolesText(t, page.coach?.Roles ?? '')}{page.groups.length ? ` · ${page.groups.map((g) => g.Name).join(', ')}` : ''}
                            {page.profile?.UpdatedAt ? <span className="table__muted"> · {t('coaches.updated', { name: page.profile.UpdatedByName ?? '', at: formatDateTime(page.profile.UpdatedAt) })}</span> : null}</p>
                        {page.warnings.length ? (
                            <ul data-testid="coach-panel-warnings">{page.warnings.map((w, i) => (
                                <li key={`${w.Kind}-${String(w.GroupID)}-${String(i)}`}><Badge tone="warning">{warningText(t, w)}</Badge> {w.GroupName ?? ''}</li>
                            ))}</ul>
                        ) : <p data-testid="coach-panel-nowarnings">{t('coaches.noWarnings')}</p>}
                        <CoachProfileForm page={page} testid="coach-form" submitLabel={t('common.save')} disabled={Number(page.my.CanWrite) !== 1}
                            onSubmit={async (changes) => { const r = await svc.save(clubID, userID, changes); if (r.success && r.data) { setPage(r.data); onChanged?.(); } return r; }} />
                        {page.proposals.length ? (
                            <table className="table" data-testid="coach-panel-proposals">
                                <thead><tr><th>{t('coaches.col.proposal')}</th><th>{t('coaches.col.status')}</th><th>{t('coaches.col.when')}</th></tr></thead>
                                <tbody>{page.proposals.map((p) => (
                                    <tr key={p.ProposalID}>
                                        <td>{Object.entries(p.Changes ?? {}).map(([k, v]) => `${t(FIELD_KEY[k] ?? k)}: ${fieldValue(t, k, v)}`).join('; ')}</td>
                                        <td>{t(PROPOSAL_STATUS_KEY[p.Status ?? 'open'] ?? 'srv:coaches.status.open')}{p.Reason ? <div className="table__muted">{p.Reason}</div> : null}</td>
                                        <td>{formatDateTime(p.CreatedAt)}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        ) : null}
                    </>
                ) : null}
                {page && page.warnings.length === 0 && page.groups.length === 0 ? <EmptyState>{t('coaches.noGroups')}</EmptyState> : null}
            </div>
        </Panel>
    );
}
