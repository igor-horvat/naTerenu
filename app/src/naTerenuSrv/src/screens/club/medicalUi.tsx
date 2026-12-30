import { useCallback, useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMedicalService, type MedicalIcon, type MedicalStatus, type MemberMedical } from '@library/services/medicalService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { formatDay } from './membersUi';

/**
 * MEDICAL CERTIFICATES AND THE SENSITIVE-DATA LOG in the console (task 20; PLAN §4.11, §5.8): the key maps (spelled out so the
 * i18n scan sees them), Uprava's sub-navigation, a status badge, one line per status, and THE MEMBER'S PANEL (the exams, record
 * one, confirm a parent's entry, delete a mistake). EVERY READ HERE IS A LOOK THE API LOGS -- the member's panel opens on a
 * click, never by itself, and nothing re-reads on a socket event.
 */
export const STATUS_KEY: Record<MedicalStatus, string> = {
    valid: 'srv:medical.status.valid', expiring: 'srv:medical.status.expiring', expired: 'srv:medical.status.expired', missing: 'srv:medical.status.missing',
};
export const FILTER_KEY: Record<string, string> = {
    '': 'srv:medical.filter.all', expired: 'srv:medical.filter.expired', missing: 'srv:medical.filter.missing', expiring: 'srv:medical.filter.expiring',
    valid: 'srv:medical.filter.valid', unconfirmed: 'srv:medical.filter.unconfirmed',
};
export const ENTERED_KEY: Record<string, string> = { staff: 'srv:medical.entered.staff', guardian: 'srv:medical.entered.guardian', self: 'srv:medical.entered.self' };
export const ACTION_KEY: Record<string, string> = {
    list: 'srv:sensitiveLog.action.list', view: 'srv:sensitiveLog.action.view', create: 'srv:sensitiveLog.action.create', change: 'srv:sensitiveLog.action.change',
    delete: 'srv:sensitiveLog.action.delete', export: 'srv:sensitiveLog.action.export',
};
export const CONTEXT_KEY: Record<string, string> = {
    roster: 'srv:sensitiveLog.context.roster', occurrence: 'srv:sensitiveLog.context.occurrence', list: 'srv:sensitiveLog.context.list',
    member: 'srv:sensitiveLog.context.member', check: 'srv:sensitiveLog.context.check', export: 'srv:sensitiveLog.context.export',
    obligations: 'srv:sensitiveLog.context.obligations', lesson: 'srv:sensitiveLog.context.lesson', squad: 'srv:sensitiveLog.context.squad',
};
/** Task 21: the log's criminal-record rows (Kind 'background'). */
export const BG_ACTION_KEY: Record<string, string> = {
    list: 'srv:sensitiveLog.bgAction.list', view: 'srv:sensitiveLog.bgAction.view', create: 'srv:sensitiveLog.bgAction.create',
    change: 'srv:sensitiveLog.bgAction.change', delete: 'srv:sensitiveLog.bgAction.delete', export: 'srv:sensitiveLog.bgAction.export',
};
export const BG_CONTEXT_KEY: Record<string, string> = {
    list: 'srv:sensitiveLog.bgContext.list', person: 'srv:sensitiveLog.bgContext.person', check: 'srv:sensitiveLog.bgContext.check', ban: 'srv:sensitiveLog.bgContext.ban',
    obligations: 'srv:sensitiveLog.bgContext.obligations',
};
export const APP_KEY: Record<string, string> = { naterenu: 'srv:sensitiveLog.app.naterenu', srv: 'srv:sensitiveLog.app.srv', web: 'srv:sensitiveLog.app.web' };
export const ROLE_KEY: Record<string, string> = {
    president: 'srv:roles.role.president', secretary: 'srv:roles.role.secretary', coach: 'srv:roles.role.coach', treasurer: 'srv:roles.role.treasurer',
    team_manager: 'srv:roles.role.team_manager',
};
const TONE: Record<MedicalIcon, 'success' | 'warning' | 'danger'> = { ok: 'success', warn: 'warning', bad: 'danger' };

export function MedicalBadge({ status, icon, testid }: { status: MedicalStatus; icon: MedicalIcon; testid?: string }) {
    const { t } = useTranslation('srv');
    return <span data-testid={testid}><Badge tone={TONE[icon]}>{t(STATUS_KEY[status])}</Badge></span>;
}

type T = (key: string, opts?: Record<string, unknown>) => string;
/** "do 23.11.2026." / "istječe za 10 dana" / "istekla 13.10.2026." / "potrebna do 13.12.2026." / "nema je". */
export function medicalLine(t: T, s: { Status: MedicalStatus; FitUntil: string | null; DueBy: string | null; DaysLeft: number | null }): string {
    if (s.Status === 'valid') return t('medical.line.valid', { date: formatDay(s.FitUntil) });
    if (s.Status === 'expiring') return t('medical.line.expiring', { n: s.DaysLeft ?? 0, date: formatDay(s.FitUntil) });
    if (s.Status === 'expired') return t('medical.line.expired', { date: formatDay(s.FitUntil) });
    if (s.DueBy) return (s.DaysLeft ?? -1) >= 0 ? t('medical.line.dueBy', { date: formatDay(s.DueBy) }) : t('medical.line.overdue', { date: formatDay(s.DueBy) });
    return t('medical.line.missing');
}

/** Uprava's parts: the medical certificates, the coach register and the criminal-record certificates (task 21), the sensitive-data log (the president), Obveze (task 25). */
export function UpravaNav() {
    const { t } = useTranslation('srv');
    const { access } = useClub();
    const link = (to: string, label: string, testid: string) => (
        <NavLink end to={to} className={({ isActive }) => (isActive ? 'btn' : 'btn btn--ghost')} data-testid={testid}>{label}</NavLink>
    );
    return (
        <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 12 }} data-testid="uprava-nav">
            {link('/club/board', t('uprava.medical'), 'uprava-nav-medical')}
            {link('/club/board/coaches', t('uprava.coaches'), 'uprava-nav-coaches')}
            {/* the secretary sees the item too: the API answers "nije pronađeno" until the president switches it on (Postavke kluba) */}
            {link('/club/board/background', t('uprava.background'), 'uprava-nav-background')}
            {access.president ? link('/club/board/sensitive-log', t('uprava.sensitiveLog'), 'uprava-nav-log') : null}
            {link('/club/board/obligations', t('uprava.duties'), 'uprava-nav-obligations')}
        </div>
    );
}

/**
 * ONE MEMBER'S MEDICAL CERTIFICATE (the president, the secretary): the status, the exams with who entered and confirmed each,
 * "Upiši pregled" (the exam's day, "vrijedi do" only when shorter, for a minor the consent tick: nothing else), "Potvrdi"
 * a parent's entry, "Obriši" a mistake. `closed`: on the member's page it opens on a click (each opening is a logged look).
 */
export function MemberMedicalPanel({ memberID, closed = false }: { memberID: number; closed?: boolean }) {
    const { t } = useTranslation('srv');
    const svc = useMedicalService();
    const [open, setOpen] = useState(!closed);
    const [data, setData] = useState<MemberMedical | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [exam, setExam] = useState('');
    const [fit, setFit] = useState('');
    const [consent, setConsent] = useState(true);
    const load = useCallback(async () => {
        const r = await svc.member(memberID);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('medical.failed')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);
    useEffect(() => { if (open) void load(); else setData(null); }, [open, load]);
    useEffect(() => { setOpen(!closed); }, [memberID, closed]);

    if (!open) {
        return (
            <Panel title={t('medical.panelTitle')} hint={t('medical.closedHint')}>
                <button type="button" className="btn" onClick={() => setOpen(true)} data-testid="member-medical-open">{t('medical.show')}</button>
            </Panel>
        );
    }
    const s = data?.status ?? null;
    const minor = Number(data?.member?.IsMinor ?? 1) === 1;
    const after = (r: { success: boolean; data?: MemberMedical | null }) => { if (r.success && r.data) setData(r.data); return r; };
    return (
        <Panel title={t('medical.panelTitle')} hint={t('medical.panelHint')} actions={closed ? <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>{t('common.close')}</button> : undefined}>
            <div data-testid="member-medical">
                {error ? <Notice kind="error">{error}</Notice> : null}
                {!data && !error ? <Spinner /> : null}
                {s ? (
                    <p data-testid={`member-medical-status-${s.Status}`}>
                        <MedicalBadge status={s.Status} icon={s.Icon} /> {medicalLine(t, s)} · {t('medical.interval', { n: s.Months })}
                        {Number(s.Unconfirmed) === 1 ? <> · <Badge tone="warning">{t('medical.entered.guardian')}</Badge></> : null}
                        {Number(s.ConsentMissing) === 1 ? <> · <Badge tone="warning">{t('medical.consentMissing')}</Badge></> : null}
                    </p>
                ) : null}
                {data && data.checks.length === 0 ? <EmptyState>{t('medical.noChecks')}</EmptyState> : null}
                {data && data.checks.length > 0 ? (
                    <table className="table" data-testid="member-medical-checks">
                        <thead><tr><th>{t('medical.col.exam')}</th><th>{t('medical.col.fitUntil')}</th><th>{t('medical.col.consent')}</th><th>{t('medical.col.entered')}</th><th>{t('medical.col.confirmed')}</th><th /></tr></thead>
                        <tbody>{data.checks.map((c) => (
                            <tr key={c.MedicalCheckID} data-testid={`member-medical-check-${String(c.MedicalCheckID)}`}>
                                <td>{formatDay(c.ExamDate)}</td>
                                <td>{formatDay(c.FitUntil)}{Number(c.Shortened) === 1 ? <div className="table__muted">{t('medical.shortened')}</div> : null}</td>
                                <td>{c.GuardianConsent === null ? '—' : c.GuardianConsent === 1 ? t('common.yes') : <Badge tone="warning">{t('common.no')}</Badge>}</td>
                                <td>{t(ENTERED_KEY[c.EnteredBy] ?? 'srv:medical.entered.staff')}<div className="table__muted">{c.EnteredByName} · {formatDateTime(c.EnteredAt)}</div></td>
                                <td>{c.ConfirmedAt ? <>{c.ConfirmedByName}<div className="table__muted">{formatDateTime(c.ConfirmedAt)}</div></> : <Badge tone="warning">{t('medical.notConfirmed')}</Badge>}</td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                    {Number(data.my.CanConfirm) === 1 && c.EnteredBy !== 'staff' && !c.ConfirmedAt ? (
                                        <ActionButton label={t('medical.confirm')} testid={`member-medical-confirm-${String(c.MedicalCheckID)}`}
                                            run={async () => after(await svc.confirm(c.MedicalCheckID))} />
                                    ) : null}
                                    {Number(data.my.CanWrite) === 1 ? (
                                        <ActionButton label={t('medical.delete')} look="ghost" tone="danger" testid={`member-medical-delete-${String(c.MedicalCheckID)}`}
                                            confirm={{ title: t('medical.deleteTitle'), body: t('medical.deleteBody', { date: formatDay(c.ExamDate) }) }}
                                            run={async () => after(await svc.remove(c.MedicalCheckID))} />
                                    ) : null}
                                </td>
                            </tr>
                        ))}</tbody>
                    </table>
                ) : null}
                {data && Number(data.my.CanWrite) === 1 ? (
                    <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, marginTop: 12, alignItems: 'flex-end' }} data-testid="member-medical-form">
                        <label>{t('medical.col.exam')} <input className="input" type="date" value={exam} onChange={(e) => setExam(e.target.value)} data-testid="member-medical-exam" /></label>
                        <label title={t('medical.fitHint')}>{t('medical.fitShorter')} <input className="input" type="date" value={fit} onChange={(e) => setFit(e.target.value)} data-testid="member-medical-fit" /></label>
                        {minor ? <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-testid="member-medical-consent" /> {t('medical.consentTick')}</label> : null}
                        <ActionButton label={t('medical.add')} disabled={!exam} disabledReason={t('medical.examNeeded')} testid="member-medical-save"
                            run={async () => { const r = after(await svc.add(memberID, { ExamDate: exam, ...(fit ? { FitUntil: fit } : {}), ...(minor ? { GuardianConsent: consent ? 1 : 0 } : {}) })); if (r.success) { setExam(''); setFit(''); } return r; }} />
                    </div>
                ) : null}
                {data ? <p className="table__muted" style={{ marginTop: 8 }}>{t('medical.datesOnly')}</p> : null}
            </div>
        </Panel>
    );
}
