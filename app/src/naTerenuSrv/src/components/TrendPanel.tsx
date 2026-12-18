import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAdminService, type AdminSeriesRow } from '@/services/adminService';
import { Notice, Panel } from '@/components/ui';
import { TimeSeriesChart, type Point } from '@/components/TimeSeriesChart';

// The dashboard's counters answer "how many now". This answers "more or fewer than
// last month", which is the question somebody opens a dashboard with (busLineSrv's
// TrendPanel with Na Terenu's series).
//
// The series are AdminTimeSeries' (api/mysql/proc/Admin/AdminTimeSeries.sql): signups,
// logins, alerts, clubs (created), roles (club roles given), children (persons added). One chart
// each — see TimeSeriesChart for why they are not one plot. Their title, unit and hint
// are trendPanel.series.<key>.*.

const WINDOWS = [30, 90, 365];

const SERIES = ['signups', 'logins', 'alerts', 'clubs', 'roles', 'children'] as const;

/**
 * Turns the sparse rows into one point per day in the window. The API omits days with
 * no activity; a chart that joined its dots across the gap would draw a slow day where
 * there was none at all, so every missing day becomes an explicit zero here.
 */
const fillDays = (rows: AdminSeriesRow[], series: string, days: number): Point[] => {
    const byDay = new Map<string, number>();
    rows.filter((r) => r.Series === series).forEach((r) => {
        // Already 'YYYY-MM-DD' — the proc formats it as a string so this cannot be a
        // timezone bug.
        byDay.set(String(r.Day).slice(0, 10), Number(r.N));
    });

    const out: Point[] = [];
    const start = new Date();
    start.setHours(12, 0, 0, 0);           // midday, so a DST shift cannot skip a date
    start.setDate(start.getDate() - (days - 1));
    for (let i = 0; i < days; i += 1) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        out.push({ day: key, n: byDay.get(key) ?? 0 });
    }
    return out;
};

export const TrendPanel: React.FC = () => {
    const { t } = useTranslation('srv');
    const { timeSeries } = useAdminService();
    const [days, setDays] = useState(30);
    const [rows, setRows] = useState<AdminSeriesRow[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (window: number) => {
        setLoading(true);
        const response = await timeSeries(window);
        setLoading(false);
        if (response.success && response.data) { setRows(response.data.rows); setError(null); }
        else setError(response.error ?? t('trendPanel.loadError'));
        // timeSeries() comes from a hook returning a fresh object each render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => { void load(days); }, [load, days]);

    return (
        <Panel
            title={t('trendPanel.title')}
            hint={t('trendPanel.hint')}
            actions={
                <div className="actionrow">
                    {WINDOWS.map((w) => (
                        <button
                            key={w}
                            type="button"
                            className={`iconbtn${w === days ? ' iconbtn--primary' : ''}`}
                            onClick={() => setDays(w)}
                            aria-pressed={w === days}
                        >
                            {w === 365 ? t('trendPanel.oneYear') : t('trendPanel.days', { count: w })}
                        </button>
                    ))}
                </div>
            }
        >
            {error ? <Notice kind="error">{error}</Notice> : null}
            {rows == null && loading ? (
                <div className="panel__hint">{t('common.loading')}</div>
            ) : (
                <div className="chartgrid">
                    {SERIES.map((s) => (
                        <TimeSeriesChart
                            key={s}
                            title={t(`trendPanel.series.${s}.title`)}
                            unit={t(`trendPanel.series.${s}.unit`)}
                            hint={t(`trendPanel.series.${s}.hint`)}
                            points={fillDays(rows ?? [], s, days)}
                        />
                    ))}
                </div>
            )}
        </Panel>
    );
};
