import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import {
    CLOSE_REASON_MAX, exportBusy, formatBytes, useClubExitService, type ClubExportRow, type ClubExportsList,
} from '@library/services/clubExitService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useClubExportFileService } from '@/services/clubExportFileService';

/** Postavke kluba's sub-navigation (task 26): the settings, and the export and closing. The president only (the menu entry's roles). */
export function SettingsNav() {
    const { t } = useTranslation('srv');
    const link = (to: string, label: string, testid: string) => (
        <NavLink end to={to} className={({ isActive }) => (isActive ? 'btn' : 'btn btn--ghost')} data-testid={testid}>{label}</NavLink>
    );
    return (
        <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 12 }} data-testid="settings-nav">
            {link('/club/settings', t('clubExit.nav.settings'), 'settings-nav-settings')}
            {link('/club/settings/export', t('clubExit.nav.export'), 'settings-nav-export')}
        </div>
    );
}

const STATUS_TONE: Record<ClubExportRow['Status'], 'success' | 'danger' | 'warning' | 'primary' | 'neutral'> = {
    queued: 'primary', running: 'primary', ready: 'success', failed: 'danger', expired: 'neutral',
};

/**
 * POSTAVKE KLUBA › IZVOZ I ZATVARANJE (/club/settings/export; PLAN §3.1 "When a club leaves"; task 26) -- THE PRESIDENT:
 *   * "Izvezite podatke kluba": one ZIP of CSV, Excel and PDF (the members list, charges and payments, statements, the treasury and the
 *     books, decisions with their files, attendance, events, announcements) -- NEVER a chat text; the health and criminal-record data
 *     only when the box is ticked (the look is logged in Evidencija uvida). The API's jobs worker builds it; the alert says when; the
 *     list here downloads it (kept 7 days; every download audited). While one is being made the list looks again every few seconds.
 *   * "Zatvaranje kluba": the president asks behind the password (the step-up), with a reason; the closing export is made at once and
 *     our admin confirms once it is ready -- then the club is closed: read-only for its board, gone for its parents, nothing more sent.
 */
export const ClubExportScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useClubExitService();
    const files = useClubExportFileService();
    const clubID = club?.ClubID ?? 0;
    const [data, setData] = useState<ClubExportsList | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [sensitive, setSensitive] = useState(false);
    const [reason, setReason] = useState('');
    const [closeSensitive, setCloseSensitive] = useState(false);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.list(clubID);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('clubExit.failed')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    // while an export is being made, look again every few seconds (the alert says the same in the app)
    const busy = data ? exportBusy(data.exports) : false;
    useEffect(() => {
        if (!busy) return undefined;
        const id = window.setInterval(() => { void load(); }, 3000);
        return () => window.clearInterval(id);
    }, [busy, load]);

    if (!clubID) return <EmptyState>{t('clubCommon.noClub')}</EmptyState>;
    if (!data && !error) return <Spinner />;
    const status = data?.club?.Status ?? club?.Status ?? '';
    const closure = data?.closure ?? null;
    const asked = closure?.Status === 'asked';
    const closed = status === 'closed';

    const download = async (x: ClubExportRow) => {
        const r = await files.download(x.ExportID, x.FileName || `izvoz-${String(x.ExportID)}.zip`);
        if (r.success) { setNotice(t('clubExit.downloaded', { name: r.data?.FileName ?? '' })); void load(); } else setError(r.error ?? t('clubExit.failed'));
    };

    return (
        <div className="page" data-testid="club-export">
            <SettingsNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {notice ? <Notice kind="success">{notice}</Notice> : null}
            {closed ? <Notice kind="warning">{t('clubExit.closedNote')}</Notice> : null}

            <Panel title={t('clubExit.export.title')} hint={t('clubExit.export.hint')}>
                <div className="formstack">
                    <label className="checkbox">
                        <input type="checkbox" checked={sensitive} onChange={(e) => setSensitive(e.target.checked)} data-testid="export-sensitive" />
                        {' '}{t('clubExit.export.sensitive')}
                    </label>
                    {sensitive ? <Notice kind="info">{t('clubExit.export.sensitiveNote')}</Notice> : null}
                    <div className="formrow">
                        <ActionButton look="btn" label={t('clubExit.export.request')} pendingLabel={t('clubExit.export.requesting')} allowedInReadOnly
                            disabled={busy} disabledReason={busy ? t('clubExit.export.busy') : undefined}
                            run={async () => {
                                const r = await svc.request(clubID, sensitive);
                                if (r.success) setNotice(t('clubExit.export.requested'));
                                return r;
                            }}
                            onDone={() => { void load(); }} testid="export-request" />
                    </div>
                </div>
                {data && data.exports.length > 0 ? (
                    <table className="table" data-testid="exports-table">
                        <thead>
                            <tr>
                                <th>{t('clubExit.export.col.asked')}</th><th>{t('clubExit.export.col.kind')}</th><th>{t('clubExit.export.col.status')}</th>
                                <th>{t('clubExit.export.col.size')}</th><th>{t('clubExit.export.col.until')}</th><th>{t('clubExit.export.col.downloads')}</th><th />
                            </tr>
                        </thead>
                        <tbody>
                            {data.exports.map((x) => (
                                <tr key={x.ExportID} data-testid={`export-row-${String(x.ExportID)}`}>
                                    <td>{formatDateTime(x.RequestedAt)}<div className="stat__hint">{x.RequestedByName}</div></td>
                                    <td>
                                        {t(`clubExit.kind.${x.Kind}`)}
                                        {Number(x.WithSensitive) === 1 ? <> <Badge tone="warning" title={t('clubExit.export.sensitiveBadgeHint')}>{t('clubExit.export.sensitiveBadge')}</Badge></> : null}
                                    </td>
                                    <td>
                                        <Badge tone={STATUS_TONE[x.Status]}>{t(`clubExit.status.${x.Status}`)}</Badge>
                                        {x.Status === 'failed' && x.ErrorCode ? <div className="stat__hint">{t(`errorcode.${String(x.ErrorCode)}`, { defaultValue: String(x.ErrorCode) })}</div> : null}
                                    </td>
                                    <td>{formatBytes(Number(x.SizeBytes))}</td>
                                    <td>{x.Status === 'ready' ? formatDateTime(x.ExpiresAt) : '—'}</td>
                                    <td>{Number(x.Downloads)}</td>
                                    <td>
                                        {Number(x.CanDownload) === 1 ? (
                                            <button type="button" className="btn btn--ghost" onClick={() => { void download(x); }} data-testid={`export-download-${String(x.ExportID)}`}>
                                                {t('clubExit.export.download')}
                                            </button>
                                        ) : x.Status === 'ready' && Number(x.WithSensitive) === 1 && Number(x.Mine) === 0 ? (
                                            <span className="stat__hint">{t('clubExit.export.notYours')}</span>
                                        ) : null}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : <EmptyState>{t('clubExit.export.none')}</EmptyState>}
            </Panel>

            <Panel title={t('clubExit.close.title')} hint={t('clubExit.close.hint')}>
                {closed ? (
                    <div className="kv" data-testid="closure-closed">
                        <KV label={t('clubExit.close.status')}><Badge tone="neutral">{t('clubExit.closure.closed')}</Badge></KV>
                        {closure?.ClosedAt ? <KV label={t('clubExit.close.closedAt')}>{formatDateTime(closure.ClosedAt)}</KV> : null}
                    </div>
                ) : asked && closure ? (
                    <div className="formstack" data-testid="closure-asked">
                        <div className="kv">
                            <KV label={t('clubExit.close.status')}><Badge tone="warning">{t('clubExit.closure.asked')}</Badge></KV>
                            <KV label={t('clubExit.close.askedBy')}>{closure.AskedByName} · {formatDateTime(closure.AskedAt)}</KV>
                            <KV label={t('clubExit.close.reason')}>{closure.Reason}</KV>
                            <KV label={t('clubExit.close.export')}>
                                {closure.ExportStatus ? <Badge tone={STATUS_TONE[closure.ExportStatus]}>{t(`clubExit.status.${closure.ExportStatus}`)}</Badge> : '—'}
                            </KV>
                        </div>
                        <Notice kind="info">{t('clubExit.close.waiting')}</Notice>
                        <div className="formrow">
                            <ActionButton look="ghost" label={t('clubExit.close.withdraw')}
                                confirm={{ title: t('clubExit.close.withdrawTitle'), body: t('clubExit.close.withdrawBody') }}
                                run={() => svc.closeWithdraw(clubID)} onDone={() => { void load(); }} testid="close-withdraw" />
                        </div>
                    </div>
                ) : (
                    <div className="formstack" data-testid="closure-form">
                        <Notice kind="warning">{t('clubExit.close.warning')}</Notice>
                        <Field label={t('clubExit.close.reason')} htmlFor="close-reason">
                            <textarea id="close-reason" rows={3} maxLength={CLOSE_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)}
                                data-testid="close-reason" />
                        </Field>
                        <label className="checkbox">
                            <input type="checkbox" checked={closeSensitive} onChange={(e) => setCloseSensitive(e.target.checked)} data-testid="close-sensitive" />
                            {' '}{t('clubExit.export.sensitive')}
                        </label>
                        <div className="formrow">
                            <ActionButton look="btn" tone="danger" label={t('clubExit.close.ask')} reauth
                                disabled={reason.trim() === ''} disabledReason={t('clubExit.close.reasonFirst')}
                                confirm={{ title: t('clubExit.close.askTitle'), body: t('clubExit.close.askBody', { club: data?.club?.ShortName ?? club?.ShortName ?? '' }) }}
                                confirmWord={data?.club?.ShortName ?? club?.ShortName ?? ''}
                                run={(_w, proof) => svc.closeAsk(clubID, reason, closeSensitive, proof)}
                                onDone={() => { setReason(''); setNotice(t('clubExit.close.asked')); void load(); }} testid="close-ask" />
                        </div>
                    </div>
                )}
            </Panel>
        </div>
    );
};
