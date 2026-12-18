import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiResponse } from '@library/types';
import i18n from '@/i18n';

interface UseAdminDetailResult<T> {
    data: T | null;
    loading: boolean;
    error: string | null;
    refresh: () => void;
}

/**
 * Loads one admin detail payload and re-loads it on demand.
 *
 * `fetcher` must be stable across renders — the useAdminService hooks return a new
 * object every render, so calling one inline here would loop. Wrap it in a
 * useCallback keyed on the id, exactly as the list screens do.
 *
 * Deliberately keeps the previous payload on screen while refreshing: a detail
 * screen that blanks to a spinner on every Refresh loses the reader's place.
 */
export function useAdminDetail<T>(
    fetcher: () => Promise<ApiResponse<T>>,
): UseAdminDetailResult<T> {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [reloadToken, setReloadToken] = useState(0);

    const refresh = useCallback(() => setReloadToken((n) => n + 1), []);

    // Guards against a slow earlier request landing after a newer one.
    const requestIDRef = useRef(0);

    useEffect(() => {
        const requestID = ++requestIDRef.current;
        let cancelled = false;

        setLoading(true);
        void fetcher()
            .then((response) => {
                if (cancelled || requestID !== requestIDRef.current) return;
                if (response.success && response.data) {
                    setData(response.data);
                    setError(null);
                } else {
                    // ApiClientProvider has already turned the numeric API code into a
                    // translated sentence — 115204 arrives as "no such user".
                    setError(response.error ?? i18n.t('srv:adminDetail.loadFailed'));
                    setData(null);
                }
            })
            .finally(() => {
                if (!cancelled && requestID === requestIDRef.current) setLoading(false);
            });

        return () => { cancelled = true; };
    }, [fetcher, reloadToken]);

    return { data, loading, error, refresh };
}
