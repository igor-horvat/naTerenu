import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ClubStatus } from '@library/services/clubsService';
import { Badge } from '@/components/ui';

/**
 * The club bits BOTH consoles draw (task 75, moved from screens/club/clubUi.tsx): our admin's Klubovi, the club's page and
 * Ugovori i paketi, and the board's screens (clubUi.tsx re-exports them). A screen of one build imports only from
 * components/ or its own folder, never from the other build's screens/.
 */
const STATUS_TONE: Record<ClubStatus, 'neutral' | 'warning' | 'success' | 'danger' | 'indigo'> = {
    requested: 'neutral',
    setup: 'warning',
    active: 'success',
    paused: 'indigo',
    closed: 'danger',
};

/** A club's status (PLAN §1.4) as a coloured badge, its meaning as the tooltip. */
export const StatusBadge: React.FC<{ status: ClubStatus }> = ({ status }) => {
    const { t } = useTranslation('srv');
    return <Badge tone={STATUS_TONE[status] ?? 'neutral'} title={t(`clubStatus.hint.${status}`)}>{t(`clubStatus.${status}`)}</Badge>;
};

/** "Ana Anić <ana@x.hr>" or the e-mail alone. */
export const personLabel = (p: { Name?: string | null; Surname?: string | null; Email?: string | null }): string => {
    const name = [p.Name, p.Surname].filter(Boolean).join(' ');
    return name ? `${name}${p.Email ? ` <${p.Email}>` : ''}` : (p.Email ?? '—');
};

/** A 'YYYY-MM-DD…' or ISO value as the value of an <input type="date">. */
export const dayOf = (value: unknown): string => {
    const s = String(value ?? '');
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
};

/** Euro cents as "12,50 €" in the console's locale. */
export const euro = (cents: number | null | undefined, locale: string): string =>
    cents == null ? '—' : (Number(cents) / 100).toLocaleString(locale, { style: 'currency', currency: 'EUR' });

/** "12,50" or "12.50" typed by a person, as euro cents; null when it is not an amount. */
export const parseEuro = (text: string): number | null => {
    const s = text.trim().replace(/\s+/g, '').replace(',', '.');
    if (s === '') return 0;
    if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
    return Math.round(Number(s) * 100);
};
