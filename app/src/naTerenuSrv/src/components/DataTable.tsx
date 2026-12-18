import React, { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import i18n, { dateLocale } from '@/i18n';
import { EmptyState, Notice, Spinner } from './ui';

// Table for the admin list screens.
//
// Sorting is client-side, over the rows of the CURRENT page — the admin list procs
// order by ID descending and page in SQL, so this reorders what you can see rather
// than the whole table. That is honest for a paged view and avoids pretending to a
// global sort the API does not offer; the column header shows which page you are
// sorting. Searching and paging ARE server-side (see each screen's `q`/offset).

export interface Column<T> {
    key: string;
    header: string;
    /** Cell contents. */
    render: (row: T) => ReactNode;
    /** Value used for sorting; omit to make the column unsortable. */
    sortValue?: (row: T) => string | number;
    /**
     * Text for the CSV, when `sortValue` is a computed RANK rather than the value
     * itself. The export prefers `sortValue` (see `exportCsv`), which is right for
     * a column that sorts on what it shows and wrong for one that sorts on a key —
     * a padded version key or a severity rank would land in the file instead of
     * the version or the label. Set this and the file gets the readable form.
     */
    csvValue?: (row: T) => string;
    /** Right-align and use tabular figures. */
    numeric?: boolean;
}

/**
 * Serialises rows to CSV and hands the browser a download.
 *
 * Separator: `;` while the console speaks Croatian, which is what Excel with Croatian
 * regional settings expects (it reads a comma file as one column); `,` in English.
 * LibreOffice and the accounting programs ask or detect it.
 *
 * Quoting: every field is wrapped and internal quotes are doubled, which is the only
 * form that survives a value containing a comma, a quote or a newline — club names,
 * addresses and audit summaries contain all three. A leading BOM is included so Excel opens it
 * as UTF-8 instead of guessing; without it Croatian diacritics arrive mangled, which
 * is the whole reason anyone notices the encoding of a CSV.
 */
const downloadCsv = (filename: string, header: string[], rows: string[][]): void => {
    const escape = (value: string) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const separator = i18n.language === 'en' ? ',' : ';';
    const body = [header, ...rows].map((row) => row.map(escape).join(separator)).join('\r\n');
    const blob = new Blob([`\uFEFF${body}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    // Revoking immediately would race the click on some browsers.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

interface DataTableProps<T> {
    columns: Array<Column<T>>;
    rows: T[];
    rowKey: (row: T) => string | number;
    loading?: boolean;
    error?: string | null;
    emptyMessage?: ReactNode;
    /**
     * Makes the whole row activate, for tables that drill into a detail screen.
     * Keep a real <Link> in one of the cells as well — this handles the click, but
     * only a link can be middle-clicked or opened in a new tab.
     */
    onRowClick?: (row: T) => void;
    /**
     * Adds an Export CSV button. The file contains THE CURRENT PAGE, not the whole
     * table — paging and filtering are server-side, so that is all the client has.
     * The button says so, because a CSV that silently holds 50 of 4,000 rows is worse
     * than no CSV.
     */
    csvName?: string;
}

type SortDir = 'asc' | 'desc';

export function DataTable<T>({
    columns, rows, rowKey, loading, error, emptyMessage, onRowClick, csvName,
}: DataTableProps<T>): React.ReactElement {
    const { t } = useTranslation('srv');
    const [sortKey, setSortKey] = useState<string | null>(null);
    const [sortDir, setSortDir] = useState<SortDir>('asc');

    const sorted = useMemo(() => {
        if (!sortKey) return rows;
        const column = columns.find((c) => c.key === sortKey);
        if (!column?.sortValue) return rows;

        const factor = sortDir === 'asc' ? 1 : -1;
        // Copy first: mutating the prop array would surprise the caller.
        return [...rows].sort((a, b) => {
            const av = column.sortValue!(a);
            const bv = column.sortValue!(b);
            if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * factor;
            // Croatian collation, so Č, Ć, Đ, Š and Ž sort after their base letters
            // whatever language the browser happens to be set to.
            return String(av).localeCompare(String(bv), 'hr', { numeric: true }) * factor;
        });
    }, [rows, columns, sortKey, sortDir]);

    const toggleSort = (key: string) => {
        if (sortKey === key) {
            setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortKey(key);
            setSortDir('asc');
        }
    };

    // Exports what is rendered, in the order and the columns on screen — a CSV that
    // disagrees with the table above it is a bug report waiting to happen. React
    // nodes are flattened to text; a cell that renders a badge exports its label.
    const exportCsv = () => {
        const header = columns.map((c) => c.header || c.key);
        const body = sorted.map((row) => columns.map((column) => {
            // An explicit csvValue wins: it exists for columns that sort on a
            // computed key, where sortValue is deliberately not human-readable.
            if (column.csvValue) return column.csvValue(row);
            // Otherwise sortValue is the column's own idea of its scalar value.
            if (column.sortValue) return String(column.sortValue(row) ?? '');
            return flattenNode(column.render(row));
        }));
        downloadCsv(csvName ?? 'export.csv', header, body);
    };

    if (error) return <Notice kind="error">{error}</Notice>;

    // Only show the spinner on a cold load. A refresh keeps the current rows on
    // screen so the table does not flash empty every time you type in the search box.
    if (loading && rows.length === 0) return <Spinner label={t('common.loading')} />;

    return (
        <div className="tablestack">
            {csvName ? (
                <div className="tablestack__bar">
                    <button
                        type="button"
                        className="iconbtn"
                        onClick={exportCsv}
                        disabled={sorted.length === 0}
                        title={t('dataTable.exportTitle', { n: sorted.length.toLocaleString(dateLocale()) })}
                    >
                        {t('dataTable.export', { n: sorted.length.toLocaleString(dateLocale()) })}
                    </button>
                </div>
            ) : null}
            <div className="tablewrap" aria-busy={loading || undefined}>
            <table className="table">
                <thead>
                    <tr>
                        {columns.map((column) => {
                            const active = sortKey === column.key;
                            const ariaSort = active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
                            return (
                                <th
                                    key={column.key}
                                    className={column.numeric ? 'table__num' : undefined}
                                    aria-sort={column.sortValue ? ariaSort : undefined}
                                >
                                    {column.sortValue ? (
                                        <button type="button" onClick={() => toggleSort(column.key)}>
                                            {column.header}
                                            <span className="table__sort" aria-hidden="true">
                                                {active ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                                            </span>
                                        </button>
                                    ) : column.header}
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {sorted.length === 0 ? (
                        <tr>
                            <td colSpan={columns.length} style={{ whiteSpace: 'normal' }}>
                                <EmptyState>{emptyMessage ?? t('dataTable.empty')}</EmptyState>
                            </td>
                        </tr>
                    ) : sorted.map((row) => (
                        <tr
                            key={rowKey(row)}
                            className={onRowClick ? 'table__row--click' : undefined}
                            // Enter/Space as well as the click: an admin table gets
                            // driven from the keyboard more than most screens.
                            tabIndex={onRowClick ? 0 : undefined}
                            onClick={onRowClick ? () => onRowClick(row) : undefined}
                            onKeyDown={onRowClick
                                ? (event) => {
                                    if (event.key !== 'Enter' && event.key !== ' ') return;
                                    // Let a real link inside a cell do its own thing.
                                    if ((event.target as HTMLElement).closest('a')) return;
                                    event.preventDefault();
                                    onRowClick(row);
                                }
                                : undefined}
                        >
                            {columns.map((column) => (
                                <td key={column.key} className={column.numeric ? 'table__num' : undefined}>
                                    {column.render(row)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
            </div>
        </div>
    );
}

/** Best-effort text of a rendered cell, for the CSV. */
const flattenNode = (node: ReactNode): string => {
    if (node == null || node === false || node === true) return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(flattenNode).join(' ');
    // A React element: recurse into its children. Anything without children (an
    // <img>, say) contributes nothing, which is the honest answer for a CSV.
    const element = node as { props?: { children?: ReactNode } };
    return element.props?.children != null ? flattenNode(element.props.children) : '';
};

// ── paging ──────────────────────────────────────────────────────────────────

interface PagerProps {
    total: number;
    limit: number;
    offset: number;
    onOffsetChange: (offset: number) => void;
    disabled?: boolean;
}

export const Pager: React.FC<PagerProps> = ({ total, limit, offset, onOffsetChange, disabled }) => {
    const { t } = useTranslation('srv');
    const num = (n: number) => n.toLocaleString(dateLocale());
    const from = total === 0 ? 0 : offset + 1;
    const to = Math.min(offset + limit, total);
    const canPrev = offset > 0;
    const canNext = offset + limit < total;

    return (
        <div className="pager">
            <button
                type="button"
                className="iconbtn"
                onClick={() => onOffsetChange(Math.max(offset - limit, 0))}
                disabled={disabled || !canPrev}
                title={t('dataTable.previousPage')}
            >
                ‹ {t('common.previous')}
            </button>
            <span className="pager__info">{t('dataTable.range', { from: num(from), to: num(to), total: num(total) })}</span>
            <button
                type="button"
                className="iconbtn"
                onClick={() => onOffsetChange(offset + limit)}
                disabled={disabled || !canNext}
                title={t('dataTable.nextPage')}
            >
                {t('common.next')} ›
            </button>
        </div>
    );
};
