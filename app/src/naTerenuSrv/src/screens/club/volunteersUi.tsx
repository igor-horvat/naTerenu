import React from 'react';
import i18n from 'i18next';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { BadgeTone } from '@/components/ui';
import { formatDay } from './membersUi';

/**
 * Volonteri's shared parts in the console (task 83; PLAN §4.28): the sub-navigation (Akcije i volonteri | Godišnje izvješće), the key
 * maps of the API's words, the hours as "3 h 30 min", an API code in words, and the two notes every action form and page shows -- WHEN
 * THE LAW WANTS A WRITTEN CONTRACT (Zakon o volonterstvu čl. 26(3)) and THE AGE RULES (čl. 12, 13). The API decides each of them again.
 */
const TABS = [
    { to: '/club/volunteers', key: 'volunteers.nav.list', testid: 'volunteers-nav-list', end: true },
    { to: '/club/volunteers/report', key: 'volunteers.nav.report', testid: 'volunteers-nav-report', end: false },
] as const;

export const VolunteersNav: React.FC = () => {
    const { t } = useTranslation('srv');
    return (
        <nav className="chips" aria-label={t('menu.volunteers')} style={{ marginBottom: 12 }}>
            {TABS.map((tab) => (
                <NavLink key={tab.to} to={tab.to} end={tab.end} data-testid={tab.testid}
                    className={({ isActive }) => `chip${isActive ? ' chip--on' : ''}`} style={{ textDecoration: 'none' }}>{t(tab.key)}</NavLink>
            ))}
        </nav>
    );
};

export const ACTION_STATUS_TONE: Record<string, BadgeTone> = { open: 'success', closed: 'neutral', cancelled: 'danger' };
export const SIGNUP_STATUS_TONE: Record<string, BadgeTone> = {
    signed: 'warning', accepted: 'success', declined: 'neutral', withdrawn: 'neutral', removed: 'neutral', cancelled: 'danger',
};
export const HOURS_STATUS_TONE: Record<string, BadgeTone> = { entered: 'warning', confirmed: 'success', disputed: 'danger' };

/** `volunteers.<group>.<value>`, '—' for an empty value */
export const word = (group: string, value: unknown): string => {
    const v = String(value ?? '');
    return v ? String(i18n.t(`srv:volunteers.${group}.${v}`)) : '—';
};

/** minutes as "3 h 30 min" (the same in both languages) */
export const hoursText = (minutes: unknown): string => {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (h === 0) return `${String(r)} min`;
    return r ? `${String(h)} h ${String(r)} min` : `${String(h)} h`;
};

/** an API code (118310 …) in the shared texts' words */
export const codeText = (code: unknown): string => {
    const c = String(code ?? '');
    const key = `errorcode.${c}`;
    return i18n.exists(key) ? String(i18n.t(key)) : c;
};

/** the action's days: "12. 1. 2027. – 26. 1. 2027., 09:00–13:00" */
export const actionDays = (a: { StartsOn: string; EndsOn: string; StartTime?: string | null; EndTime?: string | null }): string => {
    const days = a.StartsOn === a.EndsOn ? formatDay(a.StartsOn) : `${formatDay(a.StartsOn)} – ${formatDay(a.EndsOn)}`;
    return a.StartTime && a.EndTime ? `${days}, ${a.StartTime}–${a.EndTime}` : days;
};

/** a full name */
export const nameOf = (p: { Name?: string | null; Surname?: string | null }): string => `${p.Name ?? ''} ${p.Surname ?? ''}`.trim() || '—';

/** euros from cents, "12,50 €" */
export const eur = (cents: unknown): string =>
    `${(Math.round(Number(cents) || 0) / 100).toLocaleString(i18n.language?.startsWith('en') ? 'en-GB' : 'hr-HR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** "12,50" or "12.50" → cents; null when it is not an amount above zero */
export const centsOf = (text: string): number | null => {
    const s = text.trim().replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    const c = Math.round(Number(s) * 100);
    return c > 0 ? c : null;
};

/** today in Zagreb, 'YYYY-MM-DD' */
export const todayZagreb = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/**
 * WHEN THE LAW WANTS THE CONTRACT IN WRITING (Zakon o volonterstvu čl. 26(3)) and THE AGE RULES (čl. 12, 13): the hint on the action's
 * form and page. `reasons` (the API's) names what applies to one sign-up; without it the note lists them all.
 */
export const ContractRuleNote: React.FC<{ testid?: string }> = ({ testid }) => {
    const { t } = useTranslation('srv');
    return (
        <div className="panel__hint" data-testid={testid ?? 'volunteers-contract-rule'}>
            <strong>{t('volunteers.rules.contractTitle')}</strong> {t('volunteers.rules.contract')}
        </div>
    );
};

export const AgeRuleNote: React.FC<{ testid?: string }> = ({ testid }) => {
    const { t } = useTranslation('srv');
    return (
        <div className="panel__hint" data-testid={testid ?? 'volunteers-age-rule'}>
            <strong>{t('volunteers.rules.ageTitle')}</strong> {t('volunteers.rules.age')}
        </div>
    );
};

/** a sign-up's reasons for a written contract, in words */
export const reasonsText = (reasons: readonly string[] | null | undefined): string =>
    (reasons ?? []).filter(Boolean).map((r) => String(i18n.t(`srv:volunteers.reason.${r}`))).join(', ');
