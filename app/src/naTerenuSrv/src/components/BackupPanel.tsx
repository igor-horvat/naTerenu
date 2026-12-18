import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import i18n, { dateLocale } from '@/i18n';
import { useAdminService, type AdminBackupScan } from '@/services/adminService';
import { Badge, Notice, Panel, formatDateTime } from '@/components/ui';

// Is there a recent backup of the whole database? (busLineSrv's BackupPanel, rebuilt
// for the ladder of bin/backupDatabase.sh: hourly / daily / weekly / monthly directories
// under <root>/backups/, the longer tiers as hard links to an hourly dump.)
//
// THE ONE THING THIS PANEL MUST NOT DO is let a file count read as a promise. A backup
// is not a backup until it has been restored, and nothing here has restored anything.
// The footer says so.
//
// Loaded with the page, unlike the service checks: it is a directory listing on a host
// we already talk to.

/** Hours since the newest dump: the script runs hourly, so over two is a missed run. */
const STALE_HOURS = 2;

/** The tier directories (api/src/modules/core/audit/ops/backupScan.ts BACKUP_TIERS): backupPanel.tier.*. */
const TIERS = ['hourly', 'daily', 'weekly', 'monthly'];

/** How long ago, in the console's language (called at render time). */
const ago = (iso: string | null): string => {
    if (!iso) return '—';
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 90) return i18n.t('srv:backupPanel.agoMinutes', { count: mins });
    const hours = Math.round(mins / 60);
    return hours < 48
        ? i18n.t('srv:backupPanel.agoHours', { count: hours })
        : i18n.t('srv:backupPanel.agoDays', { count: Math.round(hours / 24) });
};

const size = (bytes: number): string =>
    bytes < 1024 * 1024
        ? `${(bytes / 1024).toLocaleString(dateLocale(), { maximumFractionDigits: 0 })} kB`
        : `${(bytes / 1024 / 1024).toLocaleString(dateLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

export const BackupPanel: React.FC = () => {
    const { t } = useTranslation('srv');
    const { backups } = useAdminService();
    const [scan, setScan] = useState<AdminBackupScan | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const res = await backups();
        if (res.success && res.data) { setScan(res.data); setError(null); } else setError(res.error ?? t('backupPanel.loadError'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    const newestHours = scan?.newest ? (Date.now() - new Date(scan.newest.modifiedAt).getTime()) / 3600000 : null;

    return (
        <Panel
            title={t('backupPanel.title')}
            hint={t('backupPanel.hint')}
            actions={scan
                ? !scan.readable
                    ? <Badge tone="danger">{t('backupPanel.couldNotLook')}</Badge>
                    : !scan.newest
                        ? <Badge tone="danger">{t('backupPanel.none')}</Badge>
                        : newestHours !== null && newestHours > STALE_HOURS
                            ? <Badge tone="warning" title={t('backupPanel.staleTitle')}>{t('backupPanel.last', { ago: ago(scan.newest.modifiedAt) })}</Badge>
                            : <Badge tone="success">{t('backupPanel.last', { ago: ago(scan.newest.modifiedAt) })}</Badge>
                : null}
        >
            {error ? <Notice kind="error">{error}</Notice> : null}
            {scan && !scan.readable ? (
                // "Could not look" must never render as "there are none".
                <Notice kind="error">
                    {t('backupPanel.unreadable', { dir: scan.dir || t('backupPanel.theDirectory'), error: scan.error ?? '' })}
                </Notice>
            ) : null}
            {scan?.readable ? (
                <>
                    <table className="table">
                        <thead>
                            <tr>
                                <th>{t('backupPanel.colTier')}</th>
                                <th className="table__num">{t('backupPanel.colFiles')}</th>
                                <th>{t('backupPanel.colNewest')}</th>
                                <th>{t('backupPanel.colOldest')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {scan.tiers.map((tier) => (
                                <tr key={tier.tier}>
                                    <td title={tier.tier}>{TIERS.includes(tier.tier) ? t(`backupPanel.tier.${tier.tier}`) : tier.tier}</td>
                                    <td className="table__num">{tier.count.toLocaleString(dateLocale())}</td>
                                    <td>{tier.newest ? `${formatDateTime(tier.newest)} (${ago(tier.newest)})` : <span className="table__muted">{t('common.dash')}</span>}</td>
                                    <td>{tier.oldest ? formatDateTime(tier.oldest) : <span className="table__muted">{t('common.dash')}</span>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {scan.newest ? (
                        <div className="panel__hint">
                            {t('backupPanel.newest')} <code className="mono">{scan.newest.tier}/{scan.newest.name}</code>, {size(scan.newest.bytes)}.
                        </div>
                    ) : null}
                    {scan.strays.length > 0 ? (
                        <Notice kind="warning">
                            {t('backupPanel.strays', { count: scan.strays.length, files: scan.strays.slice(0, 5).join(', ') })}
                        </Notice>
                    ) : null}
                    <div className="panel__hint">{t('backupPanel.footer')}</div>
                </>
            ) : null}
        </Panel>
    );
};
