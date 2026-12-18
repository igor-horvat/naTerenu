import React, { useCallback, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useAdminService, type AdminActionRow, type AdminGuardianLink, type AdminListQuery, type AdminUserDetail } from '@/services/adminService';
import { useAdminDetail } from '@/hooks/useAdminDetail';
import { useAdminList } from '@/hooks/useAdminList';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { AuditTable } from '@/components/AuditTable';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, BoolBadge, EmptyState, KV, Notice, Panel, Spinner, dash, formatDate, formatDateTime, formatNumber } from '@/components/ui';
import { roleBadge } from './UsersScreen';

// Everything about one account, from one call (GET /user/admin/:UserID, AdminUserDetail;
// busLineSrv's UserDetailScreen, ported from weAndMe with the person's club roles, children
// and guardian links instead of families and plans). Opening it is itself audited
// (user.view): it reads a person's data.
//
// The write actions live in the panel they belong to rather than in one "Actions" block,
// so the thing you are changing is the thing you are reading. All are audited on the API
// side; the screen reloads after each one because the payload it is showing is stale the
// moment a write lands.
//
// NOT here, deliberately: changing a platform role (manual SQL), editing a profile, a
// person's roles in clubs (the president and the secretary give and take them; our admin
// from the club's page). The erase lives in the deletion queue, export first.
//
// GUARDIAN LINKS (PLAN §2.1, §8 decision 9): the panel lists the account's own links (the
// child's name and birth year only). "Show every adult" reads the children's other adults
// too (GET /persons/admin/users/:id/guardians, audited as guardian.view) -- what a written
// request is checked against -- and there a link can be removed, a guardian's included:
// the password step-up, audited (guardian.remove). A child left with nobody is erased.

type Detail = AdminUserDetail;

/** DataDeletionRequests.Status -> the deletion queue's own words. */
const DELETION_STATUS_KEY: Record<number, string> = { 0: 'open', 1: 'erased', 2: 'refused', 3: 'withdrawn' };
const SOURCES = ['app', 'email', 'console'];
const CLUB_ROLE_KEYS = ['president', 'treasurer', 'secretary', 'coach', 'team_manager'];
const CLUB_STATUS_KEYS = ['requested', 'setup', 'active', 'paused', 'closed'];
const RELATIONS = ['mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other'];
const STATUS_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'indigo'> = {
    requested: 'neutral', setup: 'warning', active: 'success', paused: 'indigo', closed: 'danger',
};

/**
 * The children this account is tied to, each with ALL its adults, on request (the read is audited). A link is removed
 * here -- a guardian's too, which no parent can do to another: the password step-up, audited.
 */
const GuardianLinks: React.FC<{ userID: number; onChanged: () => void }> = ({ userID, onChanged }) => {
    const { t } = useTranslation('srv');
    const { guardiansOfUser, guardianRemove } = useAdminService();
    const [links, setLinks] = useState<AdminGuardianLink[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = async () => {
        setBusy(true);
        const r = await guardiansOfUser(userID);
        setBusy(false);
        if (r.success && r.data) { setLinks(r.data.links ?? []); setError(null); } else { setError(r.error ?? t('common.error')); }
    };

    if (links === null) {
        return (
            <div className="actionrow actionrow--sep">
                <button type="button" className="btn btn--ghost" onClick={() => { void load(); }} disabled={busy} data-testid="guardians-show">
                    {busy ? t('common.loading') : t('userDetail.children.showAll')}
                </button>
                {error ? <Notice kind="error">{error}</Notice> : null}
            </div>
        );
    }

    return (
        <div data-testid="guardian-links">
            <h3 className="panel__subtitle">{t('userDetail.children.allTitle')}</h3>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {links.length === 0 ? <EmptyState>{t('userDetail.children.empty')}</EmptyState> : (
                <table className="table">
                    <thead>
                        <tr>
                            <th>{t('userDetail.children.col.child')}</th><th>{t('userDetail.children.col.adult')}</th>
                            <th>{t('userDetail.children.col.relation')}</th><th>{t('userDetail.children.col.level')}</th><th />
                        </tr>
                    </thead>
                    <tbody>
                        {links.map((g) => (
                            <tr key={g.GuardianID}>
                                <td>{g.ChildName}{g.BirthDate ? <span className="table__muted"> ({String(g.BirthDate).slice(0, 4)})</span> : null}</td>
                                <td>{Number(g.AdultUserID) === userID ? g.AdultName : <Link to={`/users/${g.AdultUserID}`}>{g.AdultName}</Link>}</td>
                                <td>{RELATIONS.includes(g.Relation) ? t(`userDetail.children.relation.${g.Relation}`) : g.Relation}</td>
                                <td>{t(`userDetail.children.level.${g.Level === 'full' ? 'full' : 'helper'}`)}</td>
                                <td>
                                    <ActionButton
                                        label={t('userDetail.children.remove')}
                                        look="ghost"
                                        tone="danger"
                                        reauth
                                        confirm={{
                                            title: t('userDetail.children.removeTitle'),
                                            body: t('userDetail.children.removeBody', { adult: g.AdultName, child: g.ChildName }),
                                            okLabel: t('userDetail.children.remove'),
                                        }}
                                        run={(_w, proof) => guardianRemove(g.GuardianID, proof)}
                                        onDone={() => { void load(); onChanged(); }}
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
};

const sessionColumns = (t: TFunction): Array<Column<Detail['sessions'][number]>> => [
    {
        key: 'state', header: t('userDetail.sessionCol.state'), sortValue: (r) => Number(r.IsLive),
        render: (r) => (Number(r.IsLive) === 1
            ? <Badge tone="success">{t('userDetail.sessionState.live')}</Badge>
            : r.RevokedAt
                ? (
                    <Badge
                        tone="neutral"
                        title={r.RevokedByUserID
                            ? t('userDetail.sessionState.revokedBy', { date: formatDateTime(r.RevokedAt), id: r.RevokedByUserID })
                            : t('userDetail.sessionState.revoked', { date: formatDateTime(r.RevokedAt) })}
                    >
                        {t('userDetail.sessionState.signedOut')}
                    </Badge>
                )
                : <Badge tone="neutral">{t('userDetail.sessionState.expired')}</Badge>),
    },
    { key: 'app', header: t('userDetail.sessionCol.app'), render: (r) => `${r.AppName ?? '—'} ${r.AppVersion ?? ''}` },
    { key: 'device', header: t('userDetail.sessionCol.device'), render: (r) => <code className="mono">{r.DeviceID}</code> },
    { key: 'issued', header: t('userDetail.sessionCol.issued'), sortValue: (r) => r.IssuedAt, render: (r) => formatDateTime(r.IssuedAt) },
    { key: 'expires', header: t('userDetail.sessionCol.expires'), sortValue: (r) => r.ExpiresAt, render: (r) => formatDateTime(r.ExpiresAt) },
    { key: 'jti', header: t('userDetail.sessionCol.session'), render: (r) => <code className="mono">{r.JtiPrefix}</code> },
];

const deviceColumns = (t: TFunction): Array<Column<Detail['devices'][number]>> => [
    { key: 'device', header: t('userDetail.deviceCol.device'), render: (r) => <code className="mono">{r.DeviceID}</code> },
    { key: 'info', header: t('userDetail.deviceCol.info'), render: (r) => dash(r.DeviceInfo) },
    { key: 'app', header: t('userDetail.deviceCol.lastApp'), render: (r) => (r.AppName ? `${r.AppName} ${r.AppVersion ?? ''}` : dash(null)) },
    { key: 'logins', header: t('userDetail.deviceCol.logins'), numeric: true, sortValue: (r) => r.Logins, render: (r) => formatNumber(r.Logins) },
    { key: 'last', header: t('userDetail.deviceCol.lastLogin'), sortValue: (r) => r.LastLoginAt ?? '', render: (r) => formatDateTime(r.LastLoginAt) },
    { key: 'first', header: t('userDetail.deviceCol.firstSeen'), sortValue: (r) => r.FirstSeen, render: (r) => formatDate(r.FirstSeen) },
];

export const UserDetailScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { userID: raw } = useParams();
    const userID = Number(raw) || 0;
    const { userDetail, revokeAllSessions, clearRetry, sendPasswordReset, actions } = useAdminService();

    const fetcher = useCallback(
        () => userDetail(userID),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [userID],
    );
    const { data, loading, error, refresh } = useAdminDetail<Detail>(fetcher);

    const auditFetcher = useCallback(
        (query: AdminListQuery) => actions({ ...query, targetType: 'user', targetID: userID }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [userID],
    );
    const audit = useAdminList<AdminActionRow>(auditFetcher, 10);

    const reload = useCallback(() => { refresh(); audit.refresh(); }, [refresh, audit.refresh]);

    const sessionCols = useMemo(() => sessionColumns(t), [t]);
    const deviceCols = useMemo(() => deviceColumns(t), [t]);

    const core = data?.core ?? null;
    const name = core ? ([core.Name, core.Surname].filter(Boolean).join(' ') || core.Email) : `#${userID}`;

    useHeaderTools(
        core ? name : t('userDetail.titleFallback', { id: userID }),
        [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: reload, disabled: loading }],
        [loading, reload, t],
        core ? `#${core.UserID} · ${core.Email}` : undefined,
    );

    if (!data && loading) return <Spinner label={t('userDetail.loading')} />;
    if (!data || !core) {
        return (
            <div className="page">
                <Notice kind="error">{error ?? t('userDetail.loadFailed')}</Notice>
                <Link to="/users">{t('userDetail.backToUsers')}</Link>
            </div>
        );
    }

    const erased = Boolean(core.DeletedAt);
    const locked = Number(core.RetryNr) > 10;
    const liveSessions = data.sessions.filter((s) => Number(s.IsLive) === 1).length;
    const openDeletion = data.deletion.find((d) => Number(d.Status) === 0);
    // Absent from an API older than this console: an empty list, never a crash.
    const clubRows = data.clubs ?? [];
    const childRows = data.children ?? [];
    const clubIDs = new Set(clubRows.filter((c) => Number(c.Active) === 1).map((c) => c.ClubID));
    const activeClubID = Number(data.settings?.['ActiveClubID'] ?? 0);

    const label = (prefix: string, known: string[], value: string) => (known.includes(value) ? t(`${prefix}.${value}`) : value);
    const sourceLabel = (source: string) => label('deletionRequests.source', SOURCES, source);

    return (
        <div className="page">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {erased ? (
                <Notice kind="warning">{t('userDetail.erasedNotice', { date: formatDateTime(core.DeletedAt) })}</Notice>
            ) : null}
            {openDeletion ? (
                <Notice kind="warning">
                    <Trans
                        t={t}
                        i18nKey="userDetail.deletionRequested"
                        values={{ date: formatDate(openDeletion.RequestedAt) }}
                        components={{ queue: <Link to="/deletion-requests" /> }}
                    />
                </Notice>
            ) : null}

            <div className="detailgrid">
                <Panel title={t('userDetail.account.title')}>
                    <div className="kv">
                        <KV label={t('common.email')}>{dash(core.Email)}</KV>
                        <KV label={t('userDetail.account.phone')}>{dash(core.Phone)}</KV>
                        <KV label={t('users.col.role')}>{roleBadge(Number(core.Role))}</KV>
                        <KV label={t('userDetail.account.state')}>
                            {erased
                                ? <Badge tone="neutral">{t('users.state.erased')}</Badge>
                                : Number(core.Activity) === 1
                                    ? <Badge tone="success">{t('users.state.active')}</Badge>
                                    : <Badge tone="warning" title={t('userDetail.account.notVerifiedHint')}>{t('userDetail.account.notVerified')}</Badge>}
                        </KV>
                        <KV label={t('userDetail.account.failedSignIns')} title={t('userDetail.account.failedSignInsHint')}>
                            {locked ? <Badge tone="danger">{t('userDetail.account.lockedOut', { n: core.RetryNr })}</Badge> : core.RetryNr}
                        </KV>
                        <KV label={t('userDetail.account.timezone')}>{dash(core.Timezone)}</KV>
                        <KV label={t('userDetail.account.since')}>{formatDateTime(core.CreatedAt ?? core.FirstDate)}</KV>
                        <KV label={t('userDetail.account.lastChange')}>{formatDateTime(core.LastDate)}</KV>
                        <KV label={t('userDetail.account.avatar')}>
                            <BoolBadge value={core.HasAvatar} on={t('common.yes')} off={t('userDetail.account.noAvatar')} />
                        </KV>
                    </div>
                    {!erased ? (
                        <div className="actionrow">
                            <ActionButton
                                label={t('userDetail.reset.label')}
                                pendingLabel={t('userDetail.reset.pending')}
                                confirm={{
                                    title: t('userDetail.reset.confirmTitle'),
                                    body: t('userDetail.reset.confirmBody', { email: core.Email }),
                                    okLabel: t('userDetail.reset.ok'),
                                }}
                                run={async () => {
                                    const res = await sendPasswordReset(userID);
                                    if (res.success && Number(res.data?.Sent) !== 1) {
                                        return { success: false, error: t('userDetail.reset.notSent') };
                                    }
                                    return res;
                                }}
                                onDone={reload}
                            />
                            {Number(core.RetryNr) > 0 ? (
                                <ActionButton
                                    label={t('userDetail.clearRetry.label', { n: core.RetryNr })}
                                    pendingLabel={t('userDetail.clearRetry.pending')}
                                    confirm={locked ? {
                                        title: t('userDetail.clearRetry.confirmTitle'),
                                        body: t('userDetail.clearRetry.confirmBody'),
                                        okLabel: t('userDetail.clearRetry.ok'),
                                    } : undefined}
                                    run={() => clearRetry(userID)}
                                    onDone={reload}
                                />
                            ) : null}
                        </div>
                    ) : null}
                </Panel>

                <Panel title={t('userDetail.clubs.title')} count={clubIDs.size} hint={t('userDetail.clubs.hint')}>
                    {clubRows.length === 0 ? <EmptyState>{t('userDetail.clubs.empty')}</EmptyState> : (
                        <div className="kv" data-testid="user-clubs">
                            {clubRows.map((c) => (
                                <KV key={c.ClubRoleID} label={`#${c.ClubID}`}>
                                    <Link to={`/admin/clubs/${c.ClubID}`}>{c.ClubName}</Link>{' '}
                                    <Badge tone={c.Role === 'president' ? 'primary' : 'indigo'}>
                                        {label('roles.role', CLUB_ROLE_KEYS, c.Role)}
                                    </Badge>
                                    {c.ClubStatus !== 'active'
                                        ? <> <Badge tone={STATUS_TONE[c.ClubStatus] ?? 'neutral'}>{label('clubStatus', CLUB_STATUS_KEYS, c.ClubStatus)}</Badge></>
                                        : null}
                                    {Number(c.Active) !== 1 ? <> <Badge tone="neutral">{t('userDetail.clubs.ended', { date: formatDate(c.ToDate) })}</Badge></> : null}
                                    {activeClubID === c.ClubID && Number(c.Active) === 1
                                        ? <> <Badge tone="success" title={t('userDetail.clubs.activeHint')}>{t('userDetail.clubs.active')}</Badge></>
                                        : null}
                                    <span className="table__muted"> · {t('userDetail.clubs.from', { date: formatDate(c.FromDate) })}</span>
                                </KV>
                            ))}
                        </div>
                    )}
                </Panel>

                <Panel
                    title={t('userDetail.children.title')}
                    count={childRows.filter((c) => !c.EndedAt).length}
                    hint={t('userDetail.children.hint')}
                >
                    {childRows.length === 0 ? <EmptyState>{t('userDetail.children.empty')}</EmptyState> : (
                        <div className="kv" data-testid="user-children">
                            {childRows.map((c) => (
                                <KV key={c.GuardianID} label={`#${c.PersonID}`}>
                                    {[c.Name, c.Surname].filter(Boolean).join(' ')}
                                    {c.BirthYear ? <span className="table__muted"> ({c.BirthYear})</span> : null}{' '}
                                    <Badge tone={c.Level === 'full' ? 'primary' : 'neutral'}>{t(`userDetail.children.level.${c.Level === 'full' ? 'full' : 'helper'}`)}</Badge>
                                    <span className="table__muted"> · {label('userDetail.children.relation', RELATIONS, c.Relation)}</span>
                                    {c.EndedAt
                                        ? <> <Badge tone="neutral">{t('userDetail.children.ended', { date: formatDate(c.EndedAt) })}</Badge></>
                                        : <span className="table__muted"> · {t('userDetail.clubs.from', { date: formatDate(c.CreatedAt) })}</span>}
                                </KV>
                            ))}
                        </div>
                    )}
                    {childRows.some((c) => !c.EndedAt) && !erased ? (
                        <GuardianLinks userID={userID} onChanged={reload} />
                    ) : null}
                </Panel>

                <Panel title={t('userDetail.activity.title')} hint={t('userDetail.activity.hint')}>
                    <div className="kv">
                        <KV label={t('userDetail.activity.alerts')}>
                            <Link to={`/notifications?userID=${userID}`}>{formatNumber(data.counters?.Alerts ?? 0)}</Link>{' '}
                            {t('userDetail.activity.unread', { n: formatNumber(data.counters?.AlertsUnread ?? 0) })}
                        </KV>
                        <KV label={t('userDetail.activity.liveSessions')}>{formatNumber(data.counters?.LiveSessions ?? 0)}</KV>
                        <KV label={t('userDetail.activity.mails')}>
                            <Link to={`/mail-log?userID=${userID}`}>{t('userDetail.activity.mailsLink')}</Link>
                        </KV>
                    </div>
                </Panel>

                <Panel title={t('userDetail.consents.title')} count={data.consents.length}>
                    {data.consents.length === 0 ? <EmptyState>{t('userDetail.consents.empty')}</EmptyState> : (
                        <div className="kv">
                            {data.consents.map((c) => (
                                <KV key={c.ConsentID} label={`${c.DocType} ${c.DocVersion}`}>
                                    {formatDateTime(c.AcceptedAt)} <span className="table__muted">· {c.Source}{c.AppName ? ` · ${c.AppName}` : ''}{c.Locale ? ` · ${c.Locale}` : ''}</span>
                                </KV>
                            ))}
                        </div>
                    )}
                </Panel>
            </div>

            <Panel
                title={t('userDetail.sessions.title')}
                count={liveSessions}
                hint={t('userDetail.sessions.hint')}
                actions={!erased ? (
                    <ActionButton
                        tone="danger"
                        label={t('userDetail.sessions.signOut')}
                        pendingLabel={t('userDetail.sessions.signingOut')}
                        disabled={liveSessions === 0}
                        disabledReason={t('userDetail.sessions.noneLive')}
                        confirm={{
                            title: t('userDetail.sessions.confirmTitle', { name, n: liveSessions }),
                            body: t('userDetail.sessions.confirmBody'),
                            okLabel: t('userDetail.sessions.ok'),
                        }}
                        run={() => revokeAllSessions(userID)}
                        onDone={reload}
                    />
                ) : undefined}
            >
                <DataTable columns={sessionCols} rows={data.sessions} rowKey={(r) => r.SessionID} emptyMessage={t('userDetail.sessions.empty')} />
            </Panel>

            <Panel title={t('userDetail.devices.title')} count={data.devices.length}>
                <DataTable columns={deviceCols} rows={data.devices} rowKey={(r) => r.UserDeviceID} emptyMessage={t('userDetail.devices.empty')} />
            </Panel>

            {data.pushtokens.length > 0 ? (
                <Panel title={t('userDetail.push.title')} count={data.pushtokens.length} hint={t('userDetail.push.hint')}>
                    <div className="kv">
                        {data.pushtokens.map((p) => (
                            <KV key={p.UserDeviceTokenID} label={p.Platform}>
                                <code className="mono">{p.PushTokenPrefix}</code> · {formatDateTime(p.LastSeenLC)}
                            </KV>
                        ))}
                    </div>
                </Panel>
            ) : null}

            <div className="detailgrid">
                <Panel title={t('userDetail.logins.title')} count={data.logins.length}>
                    {data.logins.length === 0 ? <EmptyState>{t('userDetail.logins.empty')}</EmptyState> : (
                        <div className="kv">
                            {data.logins.map((l) => (
                                <KV key={l.UserLoginID} label={formatDateTime(l.DateLC)}>
                                    {l.AppName ?? '—'} {l.AppVersion ?? ''} <span className="table__muted">· {l.DeviceID}</span>
                                </KV>
                            ))}
                        </div>
                    )}
                </Panel>

                <Panel title={t('userDetail.deletion.title')} count={data.deletion.length}>
                    {data.deletion.length === 0 ? <EmptyState>{t('userDetail.deletion.empty')}</EmptyState> : (
                        <div className="kv">
                            {data.deletion.map((d) => {
                                const statusKey = DELETION_STATUS_KEY[Number(d.Status)];
                                return (
                                    <KV key={d.RequestID} label={`#${d.RequestID}`}>
                                        {statusKey ? t(`deletionRequests.status.${statusKey}`) : d.Status} · {formatDate(d.RequestedAt)} · <span title={d.Source}>{sourceLabel(d.Source)}</span>
                                        {d.ExportedAt ? ` · ${t('userDetail.deletion.exportTaken')}` : ''}
                                        {d.ProcessedNote ? <span className="table__muted"> · {d.ProcessedNote}</span> : null}
                                    </KV>
                                );
                            })}
                        </div>
                    )}
                </Panel>

                <Panel title={t('userDetail.settings.title')} hint={t('userDetail.settings.hint')}>
                    {data.settings ? (
                        <div className="kv">
                            {Object.entries(data.settings)
                                .filter(([k]) => k !== '_set' && k !== 'UserID')
                                .map(([k, v]) => <KV key={k} label={k}>{dash(v)}</KV>)}
                        </div>
                    ) : <EmptyState>{t('userDetail.settings.defaults')}</EmptyState>}
                </Panel>
            </div>

            <Panel
                title={t('userDetail.audit.title')}
                count={audit.total}
                actions={<Link to={`/audit?targetType=user&targetID=${userID}`}>{t('userDetail.audit.all')}</Link>}
            >
                <AuditTable compact rows={audit.rows} loading={audit.loading} error={audit.error}
                    emptyMessage={t('userDetail.audit.empty')} />
            </Panel>
        </div>
    );
};
