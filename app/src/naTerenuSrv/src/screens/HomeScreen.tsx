import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useCheckService } from '@library/services/checkService';
import { useAdminService, type AdminAttentionItem, type AdminDashboardKpi } from '@/services/adminService';
import { useAuth } from '@/providers/AuthProvider';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, Card, KV, Notice, Panel, Stat, formatDateTime, formatNumber } from '@/components/ui';
import { HealthPanel } from '@/components/HealthPanel';
import { BackupPanel } from '@/components/BackupPanel';
import { TrendPanel } from '@/components/TrendPanel';
import { config, APP_VERSION } from '@/environment';
import { roleLabel } from './UsersScreen';

type ApiState = 'checking' | 'ok' | 'unreachable';

const SEVERITY: Record<number, { tone: 'danger' | 'warning' | 'neutral'; key: 'now' | 'soon' | 'look' }> = {
    1: { tone: 'danger', key: 'now' },
    2: { tone: 'warning', key: 'soon' },
    3: { tone: 'neutral', key: 'look' },
};

/**
 * One attention row in the console's language. AdminDashboard sends English Title / Detail
 * plus the parts (RefID, N, Subject, Note); a known Kind is worded here from the parts, an
 * unknown one -- or a row from an API older than this console, without the parts -- is shown
 * as the API wrote it.
 */
const attentionText = (a: AdminAttentionItem, t: TFunction): { title: string; detail: string } => {
    const asSent = { title: a.Title, detail: a.Detail };
    if (a.RefID == null) return asSent;
    const id = a.RefID;
    const n = Number(a.N ?? 0);
    const subject = a.Subject ?? '';
    switch (a.Kind) {
        case 'deletion':
            return { title: t('home.attention.deletion', { id, days: n }), detail: a.Detail };
        case 'locked':
            return { title: t('home.attention.locked', { email: subject }), detail: t('home.attention.lockedDetail', { n }) };
        case 'club':
            // A paused club is read-only for its board (PLAN §1.4): somebody has to look.
            return { title: t('home.attention.clubPaused', { name: subject }), detail: a.Detail };
        case 'contract':
            // An active club without a signed data processing agreement (PLAN §3.1 step 3).
            return { title: t('home.attention.noDpa', { name: subject }), detail: a.Detail };
        default:
            return asSent;
    }
};

// The morning screen (busLineSrv's Home, rebuilt on GET /admin/dashboard): the platform,
// its clubs in numbers, the queue of things waiting for a person, the
// trends, and whether the services and the backups are healthy.
export const HomeScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { user, loginNotice } = useAuth();
    const { dashboard } = useAdminService();
    const { token } = useCheckService();

    const [kpi, setKpi] = useState<AdminDashboardKpi | null>(null);
    const [attention, setAttention] = useState<AdminAttentionItem[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [apiState, setApiState] = useState<ApiState>('checking');
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        setApiState('checking');
        const [dash, tokenRes] = await Promise.all([dashboard(), token()]);
        if (dash.success && dash.data) {
            setKpi(dash.data.kpi);
            setAttention(dash.data.attention);
            setError(null);
        } else {
            setError(dash.error ?? t('home.loadFailed'));
        }
        // GET /check/token needs a valid Bearer token, so a success here means both
        // "the API is up" and "this session is still good".
        setApiState(tokenRes.success ? 'ok' : 'unreachable');
        setLoading(false);
        // The service hooks return fresh objects each render; a one-shot loader plus an
        // explicit Refresh, so it deliberately holds no deps.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => { void load(); }, [load]);

    useHeaderTools(
        t('home.title'),
        [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => void load(), disabled: loading }],
        [loading, load, t],
        t('home.subtitle'),
    );

    const fullName = [user?.name, user?.surname].filter(Boolean).join(' ') || '—';
    // Every count is a number from MySQL (COUNT), sometimes as a string.
    const num = (v: unknown): number => Number(v ?? 0) || 0;
    const n = (v: unknown) => (kpi ? formatNumber(num(v)) : '…');
    const clubs = kpi
        ? num(kpi.ClubsRequested) + num(kpi.ClubsSetup) + num(kpi.ClubsActive) + num(kpi.ClubsPaused) + num(kpi.ClubsClosed)
        : 0;

    return (
        <div className="page">
            {loginNotice ? <Notice kind="warning">{loginNotice}</Notice> : null}
            {error ? <Notice kind="error">{error}</Notice> : null}

            <div className="statgrid">
                <Stat
                    label={t('home.kpi.users')}
                    value={<Link to="/users">{n(kpi?.UsersTotal)}</Link>}
                    hint={kpi ? t('home.kpi.usersHint', {
                        active: n(kpi.UsersActive), unverified: n(kpi.UsersUnverified), erased: n(kpi.UsersErased), staff: n(kpi.Staff),
                    }) : undefined}
                />
                <Stat
                    label={t('home.kpi.signups')}
                    value={n(kpi?.Signups7d)}
                    hint={kpi ? t('home.kpi.signupsHint', { month: n(kpi.Signups30d) }) : undefined}
                />
                <Stat
                    label={t('home.kpi.signedIn')}
                    value={n(kpi?.SignedIn7d)}
                    hint={kpi ? t('home.kpi.signedInHint', { sessions: n(kpi.LiveSessions) }) : undefined}
                />
                <Stat
                    label={t('home.kpi.clubs')}
                    value={kpi ? <Link to="/admin/clubs">{formatNumber(clubs)}</Link> : '…'}
                    hint={kpi ? t('home.kpi.clubsHint', {
                        active: n(kpi.ClubsActive), setup: n(kpi.ClubsSetup), requested: n(kpi.ClubsRequested),
                        paused: n(kpi.ClubsPaused), closed: n(kpi.ClubsClosed),
                    }) : undefined}
                />
                <Stat
                    label={t('home.kpi.contracts')}
                    value={n(kpi?.ContractsSigned)}
                    hint={t('home.kpi.contractsHint')}
                />
                <Stat
                    label={t('home.kpi.people')}
                    value={n(kpi?.ClubStaffPeople)}
                    hint={kpi ? t('home.kpi.peopleHint', { invites: n(kpi.InvitesPending) }) : undefined}
                />
                <Stat
                    label={t('home.kpi.children')}
                    value={n(kpi?.Children)}
                    hint={kpi ? t('home.kpi.childrenHint', { links: n(kpi.GuardianLinks), invites: n(kpi.GuardianInvitesPending) }) : undefined}
                />
                <Stat
                    label={t('home.kpi.deletion')}
                    value={<Link to="/deletion-requests">{n(kpi?.DeletionOpen)}</Link>}
                    hint={t('home.kpi.deletionHint')}
                />
                <Stat
                    label={t('home.kpi.alerts')}
                    value={<Link to="/notifications">{n(kpi?.Alerts24h)}</Link>}
                    hint={kpi ? t('home.kpi.alertsHint', { tokens: n(kpi.PushTokens) }) : undefined}
                />
                <Stat
                    label="API"
                    value={apiState === 'checking'
                        ? '…'
                        : apiState === 'ok'
                            ? <Badge tone="success">{t('home.api.ok')}</Badge>
                            : <Badge tone="danger">{t('home.api.down')}</Badge>}
                    hint={config.api.baseUrl}
                />
            </div>

            {kpi && kpi.MaintenanceEnabled === '1' ? (
                <div className="actionrow">
                    <Badge tone="danger">{t('home.maintenanceOn')}</Badge>
                </div>
            ) : null}

            <Panel
                title={t('home.attention.title')}
                count={attention.length}
                hint={t('home.attention.hint')}
            >
                {attention.length === 0
                    ? <span className="table__muted">{kpi ? t('home.attention.empty') : t('common.loading')}</span>
                    : (
                        <ul className="queue">
                            {attention.map((a, i) => {
                                const sev = SEVERITY[a.Severity];
                                const text = attentionText(a, t);
                                return (
                                    <li className="queue__item" key={`${a.Kind}-${a.RefID ?? i}-${i}`}>
                                        <Badge tone={sev?.tone ?? 'neutral'}>{sev ? t(`home.severity.${sev.key}`) : a.Severity}</Badge>
                                        <div className="queue__body">
                                            <div className="queue__title"><Link to={a.Link}>{text.title}</Link></div>
                                            <div className="queue__detail">{text.detail}</div>
                                        </div>
                                        <span className="queue__since">{a.Since ? formatDateTime(a.Since) : ''}</span>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
            </Panel>

            <TrendPanel />

            {/* The morning questions (ported from busLineSrv): is everything reachable,
                and is there a recent backup. */}
            <div className="detailgrid">
                <HealthPanel />
                <BackupPanel />
            </div>

            <Card title={t('home.me.title')}>
                <div className="kv">
                    <KV label={t('common.name')}>{fullName}</KV>
                    <KV label={t('common.email')}>{user?.email ?? '—'}</KV>
                    <KV label={t('home.me.userID')}>{user?.userID ?? '—'}</KV>
                    <KV label={t('common.role')}>{user ? `${roleLabel(user.role)} (${user.role})` : '—'}</KV>
                    <KV label={t('home.me.console')}>v{APP_VERSION} · {config.name}</KV>
                </div>
            </Card>
        </div>
    );
};
