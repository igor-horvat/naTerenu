import type { MedicalStatus } from '@library/services/medicalService';
import { dateLocale } from './dateLocale';

/**
 * Medical certificates' words (task 20): what the API sent, put into words. The API works out every status, date and who may
 * see it (api/src/modules/core/medical/medicalRules.ts); nothing here decides.
 */
export const MEDICAL_STATUS_KEY: Record<MedicalStatus, string> = {
    valid: 'app:medical.status.valid', expiring: 'app:medical.status.expiring', expired: 'app:medical.status.expired', missing: 'app:medical.status.missing',
};
export const ENTERED_BY_KEY: Record<string, string> = {
    staff: 'app:medical.enteredBy.staff', guardian: 'app:medical.enteredBy.guardian', self: 'app:medical.enteredBy.self',
};
export const LOG_ACTION_KEY: Record<string, string> = {
    list: 'app:medical.log.action.list', view: 'app:medical.log.action.view', create: 'app:medical.log.action.create',
    change: 'app:medical.log.action.change', delete: 'app:medical.log.action.delete', export: 'app:medical.log.action.export',
};
export const LOG_CONTEXT_KEY: Record<string, string> = {
    roster: 'app:medical.log.context.roster', occurrence: 'app:medical.log.context.occurrence', list: 'app:medical.log.context.list',
    member: 'app:medical.log.context.member', check: 'app:medical.log.context.check', export: 'app:medical.log.context.export',
    obligations: 'app:medical.log.context.obligations', lesson: 'app:medical.log.context.lesson',
};
export const LOG_APP_KEY: Record<string, string> = { naterenu: 'app:medical.log.app.naterenu', srv: 'app:medical.log.app.srv', web: 'app:medical.log.app.web' };

/** 'YYYY-MM-DD' -> "23. 11. 2026." in the app's language ('' for none). A calendar day: no time zone. */
export const medicalDay = (day: string | null | undefined): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(day ?? ''));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : '';
};

type T = (key: string, opts?: Record<string, unknown>) => string;

/** One line for a status: "Vrijedi do 23. 11. 2026.", "Istječe za 10 dana (…)", "Istekla …", "Potrebna do …", "Nema svjedodžbe". */
export function medicalLine(t: T, s: { Status: MedicalStatus; FitUntil: string | null; DueBy: string | null; DaysLeft: number | null }): string {
    if (s.Status === 'valid') return t('medical.line.valid', { date: medicalDay(s.FitUntil) });
    if (s.Status === 'expiring') return s.DaysLeft === 0 ? t('medical.line.expiresToday', { date: medicalDay(s.FitUntil) }) : t('medical.line.expiring', { n: s.DaysLeft ?? 0, date: medicalDay(s.FitUntil) });
    if (s.Status === 'expired') return t('medical.line.expired', { date: medicalDay(s.FitUntil) });
    if (s.DueBy) return (s.DaysLeft ?? -1) >= 0 ? t('medical.line.dueBy', { date: medicalDay(s.DueBy) }) : t('medical.line.overdue', { date: medicalDay(s.DueBy) });
    return t('medical.line.missing');
}
