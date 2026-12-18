import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { dateLocale } from '@/i18n';
import { useAdminService, type AdminHealthCheck } from '@/services/adminService';
import { Badge, Notice, Panel, formatDateTime } from '@/components/ui';

// Can this API still reach what it depends on?
//
// ON DEMAND, behind a button (ported from busLineSrv), and that is not laziness: two of
// these checks touch somebody else's server — authenticating against the mail host and
// a HEAD on the S3 bucket — and a panel that ran them every time Home was opened would
// eventually get the console rate-limited by a service it was only trying to watch.
//
// Every result carries what it does NOT prove, from the API rather than from a
// caption written here, so the two cannot drift: `detail` and `proves` are shown as the
// API sends them. Only the check's NAME is translated, by its key (db, mail, s3, disk),
// with the API's own label for a key this console does not know.

const TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
    ok: 'success',
    warn: 'warning',
    fail: 'danger',
    skip: 'neutral',
};

/** healthPanel.status.* -- "Not configured" is a different answer from "working", and collapsing the two is how an unconfigured bucket reads as a healthy one. */
const STATUSES = ['ok', 'warn', 'fail', 'skip'];

/** The checks the API runs (api/src/modules/core/audit/ops/healthChecks.ts): healthPanel.check.*. */
const CHECKS = ['db', 'mail', 's3', 'disk'];

export const HealthPanel: React.FC = () => {
    const { t } = useTranslation('srv');
    const { health } = useAdminService();
    const [checks, setChecks] = useState<AdminHealthCheck[] | null>(null);
    const [at, setAt] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const run = async () => {
        setLoading(true);
        setError(null);
        const response = await health();
        setLoading(false);
        if (response.success && response.data) {
            setChecks(response.data.checks);
            setAt(response.data.checkedAt);
        } else {
            setError(response.error ?? t('healthPanel.runError'));
        }
    };

    const bad = (checks ?? []).filter((c) => c.status === 'fail').length;
    const warn = (checks ?? []).filter((c) => c.status === 'warn').length;

    return (
        <Panel
            title={t('healthPanel.title')}
            hint={t('healthPanel.hint')}
            actions={
                <>
                    {checks
                        ? bad
                            ? <Badge tone="danger">{t('healthPanel.failing', { count: bad })}</Badge>
                            : warn
                                ? <Badge tone="warning">{t('healthPanel.toWatch', { count: warn })}</Badge>
                                : <Badge tone="success">{t('healthPanel.allClear')}</Badge>
                        : null}
                    <button type="button" className="iconbtn" onClick={() => void run()} disabled={loading}>
                        {loading ? t('healthPanel.checking') : checks ? t('healthPanel.runAgain') : t('healthPanel.run')}
                    </button>
                </>
            }
        >
            {error ? <Notice kind="error">{error}</Notice> : null}

            {checks == null ? (
                <div className="panel__hint">{t('healthPanel.intro')}</div>
            ) : (
                <>
                    <ul className="queue">
                        {checks.map((c) => (
                            <li className="queue__item" key={c.key}>
                                <Badge tone={TONE[c.status] ?? 'neutral'}>
                                    {STATUSES.includes(c.status) ? t(`healthPanel.status.${c.status}`) : c.status}
                                </Badge>
                                <div className="queue__body">
                                    <div className="queue__title">
                                        {CHECKS.includes(c.key) ? t(`healthPanel.check.${c.key}`) : c.label}
                                        <span className="table__muted"> · {c.ms.toLocaleString(dateLocale())} ms</span>
                                    </div>
                                    <div className="queue__detail">{c.detail}</div>
                                    {/* The limit travels with the result, always — this is the
                                        line that stops a green light being read as a promise. */}
                                    <div className="queue__detail table__muted">{c.proves}</div>
                                </div>
                            </li>
                        ))}
                    </ul>
                    <div className="panel__hint">{t('healthPanel.checkedAt', { when: formatDateTime(at) })}</div>
                </>
            )}
        </Panel>
    );
};
