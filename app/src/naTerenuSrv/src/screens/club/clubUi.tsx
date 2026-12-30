import React, { useCallback, useEffect, useState } from 'react';
import { useClubsService, parseIds, type ClubGetReturn, type ClubGroup } from '@library/services/clubsService';

// Since task 75 (the two amounts since task 84) these live in components/clubParts.tsx (our admin's screens draw them too); the board's
// screens keep importing them from here.
export { StatusBadge, personLabel, dayOf, euro, parseEuro } from '@/components/clubParts';

/** '3,7' as "U9, U11", by the club's groups; an id that is not there is left out. */
export const groupNames = (raw: unknown, groups: ClubGroup[]): string =>
    parseIds(raw).map((id) => groups.find((g) => g.GroupID === id)?.Name).filter(Boolean).join(', ');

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
