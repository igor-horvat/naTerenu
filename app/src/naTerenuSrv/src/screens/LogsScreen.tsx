import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAdminService, type AdminLogLine, type AdminLogResult } from '@/services/adminService';
import { useHeaderTools } from '@/components/AppShell';
import { DataTable, Pager, type Column } from '@/components/DataTable';
import { Badge, Notice, Panel, Spinner, dash } from '@/components/ui';
import { SavedFilters } from '@/components/SavedFilters';
import { dateLocale } from '@/i18n';

// The API's own request log (ported from busLineSrv, 2026-10-13).
//
// The field that makes this worth having is `request`: the same zero-padded counter
// the API returns in every response and stamps on every AdminActions row. So a request
// id off a user's screenshot, or off an audit entry, traces to what the server actually
// did — which was previously an ssh session and a grep.
//
// A date is required rather than optional. A day's file is fine to read whole; a month
// is not. When a file does exceed the line
// cap the response says so and this screen repeats it, because a browser that silently
// showed part of a truncated file would be worse than one that refused.
//
// The filter lives in the URL so a trace can be pasted into a ticket.

const LEVELS = ['', 'info', 'warn', 'error'] as const;

const today = () => new Date().toISOString().slice(0, 10);

export const LogsScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { logs } = useAdminService();
    const [params, setParams] = useSearchParams();

    const date = params.get('date') ?? today();
    const requestID = params.get('requestID') ?? '';
    const level = params.get('level') ?? '';
    const q = params.get('q') ?? '';

    const [data, setData] = useState<AdminLogResult | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [offset, setOffset] = useState(0);
    const LIMIT = 100;

    // Local draft for the text box, so the URL is not rewritten on every keystroke.
    const [draftQ, setDraftQ] = useState(q);
    const [draftRequest, setDraftRequest] = useState(requestID);

    const setParam = (key: string, value: string) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value); else next.delete(key);
        setParams(next, { replace: true });
        setOffset(0);
    };

    const load = useCallback(async () => {
        setLoading(true);
        const response = await logs({ date, q, requestID, level, limit: LIMIT, offset });
        setLoading(false);
        if (response.success && response.data) { setData(response.data); setError(null); }
        else setError(response.error ?? t('logs.loadError'));
        // logs() comes from a hook returning a fresh object each render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [date, q, requestID, level, offset]);

    useEffect(() => { void load(); }, [load]);

    useHeaderTools(
        t('logs.title'),
        [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => void load(), disabled: loading }],
        [loading, load, i18n.language],
        data ? t('logs.matching', { n: data.total.toLocaleString(dateLocale()) }) : undefined,
    );

    const columns = useMemo<Array<Column<AdminLogLine>>>(() => [
        {
            key: 'time',
            header: t('logs.col.time'),
            render: (r) => <span className="mono">{(r.timestamp || '').slice(11) || '—'}</span>,
        },
        {
            key: 'level',
            header: t('logs.col.level'),
            render: (r) => {
                const tone = r.level === 'error' ? 'danger' : r.level === 'warn' ? 'warning' : 'neutral';
                return r.level ? <Badge tone={tone}>{r.level}</Badge> : <span className="table__muted">—</span>;
            },
        },
        {
            key: 'request',
            header: t('logs.col.request'),
            render: (r) => (r.request && r.request !== '0000000'
                ? (
                    <button
                        type="button"
                        className="linkbtn mono"
                        onClick={() => { setDraftRequest(r.request); setParam('requestID', r.request); }}
                        title={t('logs.onlyThisRequest')}
                    >
                        {r.request}
                    </button>
                )
                // 0000000 is what the logger writes for anything outside a request —
                // boot and the nightly jobs.
                : <span className="table__muted" title={t('logs.outsideRequest')}>—</span>),
        },
        { key: 'context', header: t('logs.col.context'), render: (r) => <span className="mono">{r.context || '—'}</span> },
        { key: 'message', header: t('logs.col.message'), render: (r) => dash(r.message) },
        // setParam closes over params; the column set is cheap to rebuild.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    ], [params, i18n.language]);

    return (
        <div className="page">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {data && !data.ok && data.error ? <Notice kind="error">{data.error}</Notice> : null}
            {data?.truncated ? (
                <Notice kind="warning">{t('logs.truncated', { n: data.linesRead.toLocaleString(dateLocale()) })}</Notice>
            ) : null}

            <Panel title={t('logs.filter')} hint={data ? t('logs.reading', { file: data.file }) : undefined}>
                <div className="actionrow">
                    <label className="field">
                        <span className="field__label">{t('logs.day')}</span>
                        <select className="input" value={date} onChange={(e) => setParam('date', e.target.value)} aria-label={t('logs.day')}>
                            {/* Only days that actually have a file — an empty date picker
                                sends you looking for a log that never existed. */}
                            {(data?.availableDates ?? [date]).map((d) => (
                                <option key={d} value={d}>{d}</option>
                            ))}
                        </select>
                    </label>

                    <label className="field">
                        <span className="field__label">{t('logs.col.level')}</span>
                        <select className="input" value={level} onChange={(e) => setParam('level', e.target.value)} aria-label={t('logs.col.level')}>
                            {LEVELS.map((l) => <option key={l || 'all'} value={l}>{l || t('common.all')}</option>)}
                        </select>
                    </label>

                    <label className="field">
                        <span className="field__label">{t('logs.requestId')}</span>
                        <input
                            className="input input--num"
                            value={draftRequest}
                            onChange={(e) => setDraftRequest(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') setParam('requestID', draftRequest.trim()); }}
                            onBlur={() => setParam('requestID', draftRequest.trim())}
                            placeholder="0000007"
                            aria-label={t('logs.requestId')}
                        />
                    </label>

                    <label className="field" style={{ flex: '1 1 220px' }}>
                        <span className="field__label">{t('logs.contains')}</span>
                        <input
                            className="input"
                            value={draftQ}
                            onChange={(e) => setDraftQ(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') setParam('q', draftQ.trim()); }}
                            onBlur={() => setParam('q', draftQ.trim())}
                            placeholder={t('logs.containsPlaceholder')}
                            aria-label={t('logs.contains')}
                        />
                    </label>
                </div>
                {requestID ? (
                    <div className="panel__hint">
                        {t('logs.showingOnly')} <code className="mono">{requestID}</code> —{' '}
                        <button type="button" className="linkbtn" onClick={() => { setDraftRequest(''); setParam('requestID', ''); }}>
                            {t('logs.clear')}
                        </button>
                    </div>
                ) : null}
            </Panel>

            <div className="tablebar">
                <div className="header__spacer" />
                <Pager
                    total={data?.total ?? 0}
                    limit={LIMIT}
                    offset={offset}
                    onOffsetChange={setOffset}
                    disabled={loading}
                />
                <SavedFilters />
            </div>

            {loading && !data ? <Spinner label={t('logs.loading')} /> : (
                <DataTable
                    columns={columns}
                    rows={data?.rows ?? []}
                    rowKey={(r) => `${r.timestamp}-${r.request}-${r.message.slice(0, 24)}`}
                    loading={loading}
                    csvName={`naterenu-log-${date}.csv`}
                    emptyMessage={
                        requestID || q || level
                            ? t('logs.emptyFiltered')
                            : t('logs.emptyDay')
                    }
                />
            )}
        </div>
    );
};
