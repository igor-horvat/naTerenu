import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, KV, Notice, Panel, Spinner, formatDateTime, formatNumber } from '@/components/ui';
import { useClubsAdminService, type RnoDryRun, type RnoStatus } from '@/services/clubsAdminService';
import { isReadOnly } from '@/utils/readOnly';

/**
 * RNO registar (PLAN §2.5, §3.1 step 1, §5.3; task 07): our copy of the Ministry of Finance's public register of
 * non-profit organisations, which the club request looks a club up in by OIB. OUR ADMIN UPLOADS THE CSV BY HAND
 * (banovac.mfin.hr/rnoprt; no job fetches it): first a DRY RUN that says what would change -- new, changed, gone --
 * then apply. The date of the last load is shown. A row missing from a newer file is marked "gone", never deleted.
 */
const SAMPLE_KIND: Record<string, string> = { new: 'rno.kind.new', changed: 'rno.kind.changed', gone: 'rno.kind.gone' };

export const RnoScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useClubsAdminService();
    const [data, setData] = useState<RnoStatus | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [q, setQ] = useState('');
    const [asked, setAsked] = useState('');
    const [dry, setDry] = useState<RnoDryRun | null>(null);
    const [note, setNote] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const [busy, setBusy] = useState(false);

    const reload = useCallback(async (search: string) => {
        const r = await svc.rnoStatus(search);
        if (r.success && r.data) { setData(r.data); setError(null); } else setError(r.error ?? t('common.error'));
        setAsked(search);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void reload(''); }, [reload]);

    useHeaderTools(t('staffMenu.rno'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void reload(asked); } },
    ], [asked, t]);

    const upload = async (file: File | undefined) => {
        if (!file || busy || isReadOnly()) return;
        setBusy(true);
        setNote(null);
        setDry(null);
        const r = await svc.rnoDryRun(file);
        setBusy(false);
        if (r.success && r.data) setDry(r.data); else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };

    const st = data?.status ?? null;
    if (!data && !error) return <Spinner />;

    return (
        <div className="page" data-testid="rno-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}

            <Panel title={t('rno.status.title')} hint={t('rno.status.hint')}>
                <div className="kv">
                    <KV label={t('rno.status.lastLoad')}>
                        <span data-testid="rno-last">{st?.LastAppliedAt ? formatDateTime(st.LastAppliedAt) : t('rno.status.never')}</span>
                        {st?.LastFileName ? <span className="table__muted"> · {st.LastFileName}{st.LastBy ? ` · ${st.LastBy}` : ''}</span> : null}
                    </KV>
                    <KV label={t('rno.status.listed')}><span data-testid="rno-listed">{formatNumber(st?.Listed ?? 0)}</span></KV>
                    <KV label={t('rno.status.gone')}>{formatNumber(st?.Gone ?? 0)}</KV>
                </div>
            </Panel>

            <Panel title={t('rno.load.title')} hint={t('rno.load.hint')}>
                {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}
                <div className="actionrow">
                    <label className="btn btn--ghost">
                        {busy ? t('common.loading') : t('rno.load.choose')}
                        <input type="file" accept=".csv,text/csv,text/plain" hidden data-testid="rno-file" disabled={busy || isReadOnly()}
                            onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                </div>
                {dry ? (
                    <div data-testid="rno-dry">
                        <h3 className="panel__subtitle">{t('rno.load.dryTitle', { file: dry.FileName })}</h3>
                        <Notice kind="info">{t('rno.load.dryNote')}</Notice>
                        <div className="kv">
                            <KV label={t('rno.load.total')}><span data-testid="rno-total">{formatNumber(dry.RowsTotal)}</span></KV>
                            <KV label={t('rno.kind.new')}><span data-testid="rno-new">{formatNumber(dry.RowsNew)}</span></KV>
                            <KV label={t('rno.kind.changed')}><span data-testid="rno-changed">{formatNumber(dry.RowsChanged)}</span></KV>
                            <KV label={t('rno.kind.gone')}><span data-testid="rno-gone">{formatNumber(dry.RowsGone)}</span></KV>
                            <KV label={t('rno.load.same')}>{formatNumber(dry.RowsSame)}</KV>
                            <KV label={t('rno.load.bad')}>
                                {formatNumber(dry.RowsBad)}
                                {dry.RowsBad > 0 ? <span className="table__muted"> · {t('rno.load.badWhy', { oib: dry.Bad.oib, name: dry.Bad.name, duplicate: dry.Bad.duplicate })}</span> : null}
                            </KV>
                            <KV label={t('rno.load.read')}>{dry.Encoding} · {dry.Columns.length}/7</KV>
                        </div>
                        {dry.RowsGone > 0 && dry.RowsGone > dry.Listed / 10 ? <Notice kind="warning">{t('rno.load.manyGone', { n: dry.RowsGone })}</Notice> : null}
                        {dry.sample.length > 0 ? (
                            <table className="table">
                                <thead><tr><th>{t('rno.col.change')}</th><th>OIB</th><th>{t('rno.col.name')}</th><th>{t('rno.col.was')}</th></tr></thead>
                                <tbody>
                                    {dry.sample.map((s) => (
                                        <tr key={`${s.Kind}-${s.Oib}`}>
                                            <td><Badge tone={s.Kind === 'new' ? 'success' : s.Kind === 'gone' ? 'danger' : 'warning'}>{t(SAMPLE_KIND[s.Kind] ?? 'rno.kind.changed')}</Badge></td>
                                            <td className="mono">{s.Oib}</td><td>{s.Name}</td><td>{s.OldName && s.OldName !== s.Name ? s.OldName : '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : null}
                        <div className="actionrow">
                            <ActionButton
                                label={t('rno.load.apply')}
                                look="btn"
                                confirm={{
                                    title: t('rno.load.applyTitle'),
                                    body: t('rno.load.applyBody', { n: dry.RowsNew, c: dry.RowsChanged, g: dry.RowsGone }),
                                    okLabel: t('rno.load.apply'),
                                }}
                                run={() => svc.rnoApply(dry.Token)}
                                onDone={() => { setDry(null); setNote({ kind: 'success', text: t('rno.load.applied') }); void reload(asked); }}
                            />
                            <button type="button" className="btn btn--ghost" onClick={() => setDry(null)}>{t('common.cancel')}</button>
                        </div>
                    </div>
                ) : null}
            </Panel>

            <Panel title={t('rno.search.title')} hint={t('rno.search.hint')}>
                <form className="formrow" onSubmit={(e) => { e.preventDefault(); void reload(q.trim()); }}>
                    <input className="input" value={q} maxLength={100} placeholder={t('rno.search.placeholder')} aria-label={t('rno.search.title')}
                        onChange={(e) => setQ(e.target.value)} data-testid="rno-q" />
                    <button type="submit" className="btn" data-testid="rno-search">{t('common.search')}</button>
                </form>
                {asked && (data?.rows.length ?? 0) === 0 ? <EmptyState>{t('rno.search.none')}</EmptyState> : null}
                {(data?.rows.length ?? 0) > 0 ? (
                    <table className="table" data-testid="rno-rows">
                        <thead><tr><th>OIB</th><th>{t('rno.col.rnoNumber')}</th><th>{t('rno.col.name')}</th><th>{t('rno.col.address')}</th><th>{t('rno.col.legalForm')}</th><th /></tr></thead>
                        <tbody>
                            {data?.rows.map((r) => (
                                <tr key={r.Oib}>
                                    <td className="mono">{r.Oib}</td><td>{r.RnoNumber || '—'}</td>
                                    <td>{r.Name}{r.Status === 'gone' ? <> <Badge tone="danger">{t('rno.kind.gone')}</Badge></> : null}</td>
                                    <td>{[r.Address, [r.PostalCode, r.City].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '—'}</td>
                                    <td>{r.LegalForm || '—'}</td>
                                    <td>{r.ClubID ? <Link to={`/admin/clubs/${String(r.ClubID)}`}>{t('rno.search.isClub')}</Link> : null}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : null}
            </Panel>

            <Panel title={t('rno.loads.title')} count={data?.loads.length ?? 0}>
                {(data?.loads.length ?? 0) === 0 ? <EmptyState>{t('rno.status.never')}</EmptyState> : (
                    <table className="table">
                        <thead>
                            <tr><th>{t('rno.loads.when')}</th><th>{t('rno.loads.file')}</th><th>{t('rno.load.total')}</th><th>{t('rno.kind.new')}</th>
                                <th>{t('rno.kind.changed')}</th><th>{t('rno.kind.gone')}</th><th>{t('rno.load.bad')}</th><th>{t('rno.loads.by')}</th></tr>
                        </thead>
                        <tbody>
                            {data?.loads.map((l) => (
                                <tr key={l.LoadID}>
                                    <td>{formatDateTime(l.AppliedAt)}</td><td>{l.FileName || '—'}</td><td>{formatNumber(l.RowsTotal)}</td><td>{formatNumber(l.RowsNew)}</td>
                                    <td>{formatNumber(l.RowsChanged)}</td><td>{formatNumber(l.RowsGone)}</td><td>{formatNumber(l.RowsBad)}</td><td>{l.LoadedBy || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Panel>
        </div>
    );
};
