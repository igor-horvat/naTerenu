import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { dateLocale } from '@/i18n';

// One series, one chart, one y-scale (busLineSrv's chart, unchanged).
//
// SMALL MULTIPLES, and that is the whole design decision. These series differ by an
// order of magnitude — dozens of logins against a handful of signups — and the one
// way to put them on a single plot is a second y-axis, which is the most reliable
// way to make a chart lie: the crossing point of two lines becomes an artefact of
// where you put the scales. Small charts sharing an x-window compare honestly,
// each read against itself.
//
// A single series also means no legend and no palette: the title names the line, so
// identity is never carried by colour alone and there is no adjacent-pair
// separation to validate. The one colour used was still checked against both surfaces — the
// console's dark `primaryBright` (#7aabff) is too light for a dark chart surface, so
// the dark step is CHOSEN (#5a93f0), not an automatic flip of the light one.
//
// Drawn as inline SVG. A charting library would be ~50 kB for a handful of sparklines.
//
// Text is the console's language (timeSeriesChart.*); dates and numbers use dateLocale().
// The day key itself stays ISO ('YYYY-MM-DD') and is only formatted for display.

export interface Point {
    /** YYYY-MM-DD */
    day: string;
    n: number;
}

interface Props {
    title: string;
    /** What is counted — shown with the hovered number and as the table's column, so the number is never bare. */
    unit: string;
    points: Point[];
    /** Explains what the series counts and where it comes from. */
    hint?: string;
}

const W = 640;
const H = 140;
const PAD = { top: 12, right: 10, bottom: 20, left: 34 };

const niceTop = (max: number): number => {
    if (max <= 0) return 1;
    // Round up to something a person would put on an axis: 1,2,5 × 10^n.
    const pow = 10 ** Math.floor(Math.log10(max));
    for (const step of [1, 2, 5, 10]) {
        if (max <= step * pow) return step * pow;
    }
    return 10 * pow;
};

/** 'YYYY-MM-DD' as a short day and month ('03. 11.' / '03/11'), read at midday so no zone can move it. */
const shortDate = (day: string): string =>
    new Date(`${day}T12:00:00`).toLocaleDateString(dateLocale(), { day: '2-digit', month: '2-digit' });

/** 'YYYY-MM-DD' as a full date in the console's language. */
const longDate = (day: string): string =>
    new Date(`${day}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });

const fmt = (n: number): string => n.toLocaleString(dateLocale());

export const TimeSeriesChart: React.FC<Props> = ({ title, unit, points, hint }) => {
    const { t } = useTranslation('srv');
    const [hover, setHover] = useState<number | null>(null);
    const [showNumbers, setShowNumbers] = useState(false);

    const { path, area, top, total, peak, plotW, plotH } = useMemo(() => {
        const plotWidth = W - PAD.left - PAD.right;
        const plotHeight = H - PAD.top - PAD.bottom;
        const maxN = points.reduce((m, p) => Math.max(m, p.n), 0);
        const topValue = niceTop(maxN);
        const x = (i: number) => PAD.left + (points.length <= 1 ? plotWidth / 2 : (i / (points.length - 1)) * plotWidth);
        const y = (n: number) => PAD.top + plotHeight - (n / topValue) * plotHeight;

        const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.n).toFixed(1)}`).join(' ');
        const a = points.length
            ? `${d} L${x(points.length - 1).toFixed(1)},${(PAD.top + plotHeight).toFixed(1)} L${x(0).toFixed(1)},${(PAD.top + plotHeight).toFixed(1)} Z`
            : '';

        return {
            path: d,
            area: a,
            top: topValue,
            total: points.reduce((sum, p) => sum + p.n, 0),
            peak: maxN,
            plotW: plotWidth,
            plotH: plotHeight,
        };
    }, [points]);

    const xAt = (i: number) => PAD.left + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
    const yAt = (n: number) => PAD.top + plotH - (n / top) * plotH;

    // The nearest point to the pointer, in data space — a hit target the width of a
    // slot rather than the width of the 2px line.
    const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = ((e.clientX - rect.left) / rect.width) * W;
        if (points.length === 0) return;
        const rel = (px - PAD.left) / plotW;
        const idx = Math.round(rel * (points.length - 1));
        setHover(Math.min(Math.max(idx, 0), points.length - 1));
    };

    const hovered = hover != null ? points[hover] : null;

    return (
        <div className="chart">
            <div className="chart__head">
                <h3 className="chart__title">{title}</h3>
                <div className="chart__meta">
                    <span title={t('timeSeriesChart.totalTitle')}>{t('timeSeriesChart.total', { total: fmt(total) })}</span>
                    <span className="table__muted"> · {t('timeSeriesChart.peak', { peak: fmt(peak) })}</span>
                    <button
                        type="button"
                        className="linkbtn"
                        onClick={() => setShowNumbers((v) => !v)}
                        // The table view is not a nicety: it is how this is read
                        // without colour, with a screen reader, or when the shape is
                        // ambiguous.
                        title={t('timeSeriesChart.numbersTitle')}
                    >
                        {showNumbers ? t('timeSeriesChart.hideNumbers') : t('timeSeriesChart.showNumbers')}
                    </button>
                </div>
            </div>
            {hint ? <div className="chart__hint">{hint}</div> : null}

            <svg
                className="chart__svg"
                viewBox={`0 0 ${W} ${H}`}
                role="img"
                aria-label={t('timeSeriesChart.ariaLabel', { title, total: fmt(total), days: points.length, peak: fmt(peak) })}
                onMouseMove={onMove}
                onMouseLeave={() => setHover(null)}
            >
                {/* Two gridlines only — 0 and the top. More would compete with the data. */}
                <line className="chart__grid" x1={PAD.left} x2={W - PAD.right} y1={yAt(0)} y2={yAt(0)} />
                <line className="chart__grid" x1={PAD.left} x2={W - PAD.right} y1={yAt(top)} y2={yAt(top)} />
                <text className="chart__tick" x={PAD.left - 6} y={yAt(top) + 4} textAnchor="end">{fmt(top)}</text>
                <text className="chart__tick" x={PAD.left - 6} y={yAt(0) + 4} textAnchor="end">0</text>

                {points.length > 0 ? (
                    <>
                        <path className="chart__area" d={area} />
                        <path className="chart__line" d={path} />
                    </>
                ) : null}

                {/* First and last day, so the window is legible without a full axis. */}
                {points.length > 1 ? (
                    <>
                        <text className="chart__tick" x={PAD.left} y={H - 6} textAnchor="start">{shortDate(points[0].day)}</text>
                        <text className="chart__tick" x={W - PAD.right} y={H - 6} textAnchor="end">{shortDate(points[points.length - 1].day)}</text>
                    </>
                ) : null}

                {hovered ? (
                    <>
                        <line className="chart__crosshair" x1={xAt(hover!)} x2={xAt(hover!)} y1={PAD.top} y2={PAD.top + plotH} />
                        {/* A ring in the surface colour, so the marker reads on top of the line. */}
                        <circle className="chart__dot" cx={xAt(hover!)} cy={yAt(hovered.n)} r={4.5} />
                    </>
                ) : null}
            </svg>

            <div className="chart__readout">
                {hovered
                    ? <>{unit}: <strong>{fmt(hovered.n)}</strong> · {longDate(hovered.day)}</>
                    : <span className="table__muted">{t('timeSeriesChart.pointHint')}</span>}
            </div>

            {showNumbers ? (
                <div className="chart__table">
                    <table className="table">
                        <thead><tr><th>{t('timeSeriesChart.colDay')}</th><th className="table__num">{unit}</th></tr></thead>
                        <tbody>
                            {points.filter((p) => p.n > 0).map((p) => (
                                <tr key={p.day}><td>{longDate(p.day)}</td><td className="table__num">{fmt(p.n)}</td></tr>
                            ))}
                        </tbody>
                    </table>
                    {points.every((p) => p.n === 0)
                        ? <div className="empty">{t('timeSeriesChart.emptyWindow')}</div>
                        : <div className="panel__hint">{t('timeSeriesChart.zeroDaysNote')}</div>}
                </div>
            ) : null}
        </div>
    );
};
