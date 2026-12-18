import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiResponse } from '@library/types';
import i18n from '@/i18n';
import type { AdminListQuery, AdminPage } from '@/services/adminService';

const DEFAULT_LIMIT = 50;
const SEARCH_DEBOUNCE_MS = 350;

interface UseAdminListResult<T> {
    rows: T[];
    total: number;
    limit: number;
    offset: number;
    loading: boolean;
    error: string | null;
    /** Raw value bound to the search input (updates on every keystroke). */
    search: string;
    setSearch: (value: string) => void;
    setOffset: (offset: number) => void;
    refresh: () => void;
}

/**
 * Drives a server-paged, server-searched admin list.
 *
 * `fetcher` must be stable across renders — pass a `useCallback`-wrapped function
 * (the useAdminService hooks return a new object each render, so calling them
 * inline here would loop).
 *
 * `initialSearch` seeds the box and the first request — a `?q=` handed over by the
 * header search — so the screen does not load unfiltered first.
 */
export function useAdminList<T>(
    fetcher: (query: AdminListQuery) => Promise<ApiResponse<AdminPage<T>>>,
    limit: number = DEFAULT_LIMIT,
    initialSearch: string = '',
): UseAdminListResult<T> {
    const [rows, setRows] = useState<T[]>([]);
    const [total, setTotal] = useState(0);
    const [offset, setOffset] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [search, setSearchRaw] = useState(initialSearch);
    // What actually goes to the server — the input value after it settles.
    const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
    const [reloadToken, setReloadToken] = useState(0);

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
        return () => window.clearTimeout(timer);
    }, [search]);

    // A new search means a new result set, so page 1 — otherwise a narrow search
    // from page 3 would look empty.
    const setSearch = useCallback((value: string) => {
        setSearchRaw(value);
        setOffset(0);
    }, []);

    const refresh = useCallback(() => setReloadToken((n) => n + 1), []);

    // Guards against a slow earlier request landing after a newer one and
    // overwriting it with stale rows.
    const requestIDRef = useRef(0);

    useEffect(() => {
        const requestID = ++requestIDRef.current;
        let cancelled = false;

        setLoading(true);
        void fetcher({ q: debouncedSearch, limit, offset })
            .then((response) => {
                if (cancelled || requestID !== requestIDRef.current) return;

                if (response.success && response.data) {
                    setRows(response.data.rows ?? []);
                    setTotal(Number(response.data.total ?? 0));
                    setError(null);
                } else {
                    // ApiClientProvider has already turned the numeric API code into
                    // a translated sentence; showing response.error is enough.
                    setError(response.error ?? i18n.t('srv:adminList.loadFailed'));
                    setRows([]);
                    setTotal(0);
                }
            })
            .finally(() => {
                if (!cancelled && requestID === requestIDRef.current) setLoading(false);
            });

        return () => { cancelled = true; };
    }, [fetcher, debouncedSearch, limit, offset, reloadToken]);

    return {
        rows, total, limit, offset, loading, error,
        search, setSearch, setOffset, refresh,
    };
}
