import React, { useCallback, useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import { useAdminService, type AdminUserRow, type AdminListQuery } from '@/services/adminService';
import { useAdminList } from '@/hooks/useAdminList';
import { DataTable, Pager, type Column } from '@/components/DataTable';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, dash, formatDateTime, formatNumber } from '@/components/ui';

// Every account on the platform, staff included. UserSearchByName filters out
// Role <= 1 to keep admins out of customer-facing search; AdminUsersList
// deliberately does not, since this is where you go to find them.
//
// Users.Role is the PLATFORM's (0 our admin, 1 a console login of ours, 2 everybody
// else). It has nothing to do with a person's roles in clubs (ClubRoles: president,
// treasurer, secretary, coach, team manager) or with their children (guardian links) --
// those are per club / per child and are counted here, listed on the user's screen.

/** Users.Role in words, in the console's language (read at call time). */
const roleLabel = (role: number): string => {
    if (role === 0) return i18n.t('srv:users.role.admin');
    if (role === 1) return i18n.t('srv:users.role.staff');
    if (role === 2) return i18n.t('srv:users.role.user');
    return i18n.t('srv:users.role.other', { role });
};

const roleBadge = (role: number) => {
    if (role === 0) return <Badge tone="danger" title={i18n.t('srv:users.role.adminHint')}>{roleLabel(role)}</Badge>;
    if (role === 1) return <Badge tone="primary" title={i18n.t('srv:users.role.staffHint')}>{roleLabel(role)}</Badge>;
    if (role === 2) return <Badge tone="neutral">{roleLabel(role)}</Badge>;
    // 255 is the raw table default; rows predating the signup procs still carry it.
    return <Badge tone="neutral" title={`Users.Role = ${role}`}>{roleLabel(role)}</Badge>;
};

export const UsersScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { users } = useAdminService();
    const navigate = useNavigate();

    const fetcher = useCallback(
        (query: AdminListQuery) => users(query),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
    );

    // `?q=` is how the header search hands a match over.
    const [params] = useSearchParams();
    const urlQ = params.get('q') ?? '';
    const list = useAdminList<AdminUserRow>(fetcher, undefined, urlQ);
    // A second hand-over while this screen is already open does not remount it.
    const { setSearch } = list;
    useEffect(() => { if (urlQ) setSearch(urlQ); }, [urlQ, setSearch]);

    useHeaderTools(
        t('users.title'),
        [
            {
                id: 'refresh',
                label: t('common.refresh'),
                icon: '⟳',
                onClick: list.refresh,
                disabled: list.loading,
            },
        ],
        [list.loading, list.refresh, t],
        list.loading ? t('common.loading') : t('common.total', { count: formatNumber(list.total) }),
    );

    const columns = useMemo<Array<Column<AdminUserRow>>>(() => [
        {
            key: 'id',
            header: 'ID',
            numeric: true,
            sortValue: (r) => r.UserID,
            render: (r) => r.UserID,
        },
        {
            key: 'email',
            header: t('common.email'),
            sortValue: (r) => r.Email || '',
            // A real link as well as the row click: only a link opens in a new tab.
            render: (r) => (r.Email ? <Link to={`/users/${r.UserID}`}>{r.Email}</Link> : dash(r.Email)),
        },
        {
            key: 'name',
            header: t('common.name'),
            sortValue: (r) => `${r.Surname || ''} ${r.Name || ''}`.trim(),
            render: (r) => dash([r.Name, r.Surname].filter(Boolean).join(' ')),
        },
        {
            key: 'role',
            header: t('users.col.role'),
            sortValue: (r) => r.Role,
            csvValue: (r) => roleLabel(r.Role),
            render: (r) => roleBadge(r.Role),
        },
        {
            key: 'activity',
            header: t('users.col.account'),
            sortValue: (r) => r.Activity,
            csvValue: (r) => (r.DeletedAt ? t('users.state.erased') : r.Activity === 1 ? t('users.state.active') : t('users.state.inactive')),
            render: (r) => (r.DeletedAt
                // A tombstone is Activity 0 forever: never "inactive", never to reactivate.
                ? <Badge tone="neutral" title={t('users.state.erasedHint', { date: formatDateTime(r.DeletedAt) })}>{t('users.state.erased')}</Badge>
                : r.Activity === 1
                ? <Badge tone="success">{t('users.state.active')}</Badge>
                : <Badge tone="warning" title={t('users.state.inactiveHint')}>{t('users.state.inactive')}</Badge>),
        },
        {
            key: 'clubs',
            header: t('users.col.clubs'),
            numeric: true,
            sortValue: (r) => Number(r.ClubCount ?? 0),
            render: (r) => (Number(r.ClubCount ?? 0) > 0 ? formatNumber(r.ClubCount) : <span className="table__muted">0</span>),
        },
        {
            key: 'children',
            header: t('users.col.children'),
            numeric: true,
            sortValue: (r) => Number(r.ChildCount ?? 0),
            render: (r) => (Number(r.ChildCount ?? 0) > 0 ? formatNumber(r.ChildCount) : <span className="table__muted">0</span>),
        },
        {
            key: 'created',
            header: t('users.col.created'),
            sortValue: (r) => r.CreatedAt ?? '',
            render: (r) => formatDateTime(r.CreatedAt),
        },
        {
            key: 'lastdate',
            header: t('users.col.lastSeen'),
            sortValue: (r) => r.LastDate ?? '',
            render: (r) => formatDateTime(r.LastDate),
        },
    ], [t]);

    return (
        <div className="page">
            <div className="tablebar">
                <input
                    type="search"
                    className="input input--search"
                    placeholder={t('users.searchPlaceholder')}
                    value={list.search}
                    onChange={(e) => list.setSearch(e.target.value)}
                    aria-label={t('users.searchAria')}
                />
                <div className="header__spacer" />
                <Pager
                    total={list.total}
                    limit={list.limit}
                    offset={list.offset}
                    onOffsetChange={list.setOffset}
                    disabled={list.loading}
                />
            </div>

            <DataTable
                columns={columns}
                rows={list.rows}
                rowKey={(r) => r.UserID}
                csvName="naterenu-users.csv"
                onRowClick={(r) => navigate(`/users/${r.UserID}`)}
                loading={list.loading}
                error={list.error}
                emptyMessage={list.search
                    ? t('users.emptySearch', { q: list.search })
                    : t('users.empty')}
            />
        </div>
    );
};

export { roleLabel, roleBadge };
