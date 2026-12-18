import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatBytes } from '@library/services/clubExitService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClubsAdminService, type AdminClubExit } from '@/services/clubsAdminService';

/**
 * OUR ADMIN ON A CLUB'S PAGE (task 26; PLAN §3.1 "When a club leaves"): the president's request to close the club and the club's exports
 * -- status, size, downloads; NEVER THE FILE (a ZIP is its president's) -- and "Potvrdite zatvaranje" behind the password, enabled
 * only once the closing export is ready (the API answers 118015 otherwise). The link to the read-only support view (every opening is
 * an audit row).
 */
export function ClubExitPanel({ clubID, onClosed }: { clubID: number; onClosed?: () => void }) {
    const { t } = useTranslation('srv');
    const svc = useClubsAdminService();
    const [data, setData] = useState<AdminClubExit | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(async () => {
        const r = await svc.clubExit(clubID);
        if (r.success && r.data) { setData(r.data); setError(null); } else setError(r.error ?? t('clubExit.failed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    const c = data?.closure ?? null;
    const ready = c?.ExportStatus === 'ready' || c?.ExportStatus === 'expired';
    return (
        <Panel title={t('clubExit.admin.title')} hint={t('clubExit.admin.hint')}
            actions={<Link className="btn btn--ghost" to={`/admin/clubs/${String(clubID)}/support`} data-testid="club-support-link">{t('clubExit.admin.support')}</Link>}>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {!data && !error ? <Spinner /> : null}
            {data ? (
                <div data-testid="club-exit-admin">
                    {c ? (
                        <div className="kv">
                            <KV label={t('clubExit.close.status')}><Badge tone={c.Status === 'asked' ? 'warning' : 'neutral'}>{t(`clubExit.closure.${c.Status}`)}</Badge></KV>
                            <KV label={t('clubExit.close.askedBy')}>{c.AskedByName} · {formatDateTime(c.AskedAt)}</KV>
                            <KV label={t('clubExit.close.reason')}>{c.Reason}</KV>
                            <KV label={t('clubExit.close.export')}>{c.ExportStatus ? t(`clubExit.status.${c.ExportStatus}`) : '—'}</KV>
                            {c.ClosedAt ? <KV label={t('clubExit.close.closedAt')}>{formatDateTime(c.ClosedAt)}</KV> : null}
                        </div>
                    ) : <p className="panel__hint">{t('clubExit.admin.noRequest')}</p>}
                    {c?.Status === 'asked' ? (
                        <div className="formrow">
                            <ActionButton look="btn" tone="danger" label={t('clubExit.admin.confirm')} reauth
                                disabled={!ready} disabledReason={t('clubExit.admin.notReady')}
                                confirm={{ title: t('clubExit.admin.confirmTitle'), body: t('clubExit.admin.confirmBody') }}
                                run={(_w, proof) => svc.clubCloseConfirm(clubID, proof)}
                                onDone={() => { void load(); onClosed?.(); }} testid="club-close-confirm" />
                        </div>
                    ) : null}
                    {data.exports.length > 0 ? (
                        <table className="table" data-testid="club-exit-exports">
                            <thead><tr><th>{t('clubExit.export.col.asked')}</th><th>{t('clubExit.export.col.kind')}</th><th>{t('clubExit.export.col.status')}</th><th>{t('clubExit.export.col.size')}</th><th>{t('clubExit.export.col.downloads')}</th></tr></thead>
                            <tbody>
                                {data.exports.map((x) => (
                                    <tr key={x.ExportID}>
                                        <td>{formatDateTime(x.RequestedAt)}<div className="stat__hint">{x.RequestedByName}</div></td>
                                        <td>{t(`clubExit.kind.${x.Kind}`)}{Number(x.WithSensitive) === 1 ? <> <Badge tone="warning">{t('clubExit.export.sensitiveBadge')}</Badge></> : null}</td>
                                        <td>{t(`clubExit.status.${x.Status}`)}</td>
                                        <td>{formatBytes(Number(x.SizeBytes))}</td>
                                        <td>{Number(x.Downloads)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : null}
                </div>
            ) : null}
        </Panel>
    );
}
