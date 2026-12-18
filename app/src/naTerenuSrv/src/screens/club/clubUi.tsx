import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClubsService, parseIds, type ClubGetReturn, type ClubGroup, type ClubStatus } from '@library/services/clubsService';
import { Badge } from '@/components/ui';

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

/** '3,7' as "U9, U11", by the club's groups; an id that is not there is left out. */
export const groupNames = (raw: unknown, groups: ClubGroup[]): string =>
    parseIds(raw).map((id) => groups.find((g) => g.GroupID === id)?.Name).filter(Boolean).join(', ');

/** A 'YYYY-MM-DD…' or ISO value as the value of an <input type="date">. */
export const dayOf = (value: unknown): string => {
    const s = String(value ?? '');
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
};

/** GET /clubs/:id for the club picked in the header (the tax profile and settings come for the board only). */
export const useClubDetail = (clubID: number | null) => {
    const { get } = useClubsService();
    const [data, setData] = useState<ClubGetReturn | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const reload = useCallback(async () => {
        if (!clubID) { setData(null); return; }
        setLoading(true);
        const r = await get(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? null); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);

    useEffect(() => { void reload(); }, [reload]);
    return { data, error, loading, reload };
};

/** A private image fetched as a blob (an <img src> to the API would carry no token). `load` returns an object URL or null. */
export const BlobImg: React.FC<{ load: () => Promise<string | null>; alt: string; reloadKey?: unknown }> = ({ load, alt, reloadKey }) => {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        let alive = true;
        let made: string | null = null;
        void load().then((u) => {
            made = u;
            if (alive) setUrl(u); else if (u) URL.revokeObjectURL(u);
        });
        return () => { alive = false; if (made) URL.revokeObjectURL(made); };
        // `load` is recreated each render; the key says when to fetch again.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reloadKey]);
    return url ? <img src={url} alt={alt} /> : null;
};
