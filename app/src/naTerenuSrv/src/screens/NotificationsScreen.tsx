import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    useAdminService, type AdminListQuery, type AdminNotificationRow, type AdminPushTokenRow,
} from '@/services/adminService';
import { useAdminList } from '@/hooks/useAdminList';
import { DataTable, Pager, type Column } from '@/components/DataTable';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { SavedFilters } from '@/components/SavedFilters';
import { Badge, Notice, Panel, dash, formatDateTime } from '@/components/ui';

// Alerts, as the platform sees them — and the devices they could be pushed to
// (busLineSrv's NotificationsScreen, 2026-10-13).
//
// The two belong on one screen because they are two halves of one delivery, and only
// one of them is durable:
//   * `Notifications` is the ROW. The app lists it on its next open or poll, so it
//     arrives whether or not a push ever does. Nothing could read this table except the
//     user it belonged to, so "was this person actually told?" had no answer.
//   * `UserDeviceTokens` is the ADDRESS. Without one an OS notification reaches nobody,
//     silently.
//
// Filters live in the URL, so `/notifications?userID=7` is that person's inbox.

// Notifications.Type (the API's Notifications table): club_role_added (a role in a club), guardian_added /
// guardian_invite / guardian_removed / guardian_changed (a link to a child), reminder (the queue's), member_invite / member_request /
// member_request_decided / guardian_age18 (a club's member record: task 10), signup_request / signup_decided /
// signup_question (a sign-up request: task 11). An unknown one
// from a newer API still filters through a pasted link and shows as its raw code.
const TYPES = ['club_role_added', 'guardian_added', 'guardian_invite', 'guardian_removed', 'guardian_changed', 'reminder',
    'club_request_approved', 'club_request_refused',
    'member_invite', 'member_request', 'member_request_decided', 'guardian_age18',
    'signup_request', 'signup_decided', 'signup_question', 'slip_new', 'fee_reminder',
    'event_cancelled', 'event_changed', 'rsvp_reminder',
    // task 18: a reported chat message, a concern (the message is the club's name, never the text)
    'chat_report', 'chat_concern',
    // task 19: a club's announcement, and its correction to those who had opened it
    'announcement', 'announcement_corrected',
    // task 20: a medical certificate is needed by a day (to the member's adults); the weekly counts (to the secretary, a coach)
    'medical_reminder', 'medical_digest',
    // task 21: the president's weekly counts / a ban step's day, the secretary's coach-register count, a coach's proposal and its answer
    'background_reminder', 'coach_warnings', 'coach_proposal', 'coach_proposal_decided',
    // task 24: a club's poll reached you (the message starts with the advisory notice)
    'poll',
    // task 26: the club's export is ready / failed, a request to close a club (our admin), a club closed (its board)
    'club_export_ready', 'club_export_failed', 'club_close_asked', 'club_closed',
    // task 70: a court booking cancelled by the club (an event or a block over it, or the board's cancel with a reason)
    'booking_cancelled',
    // task 72: a private lesson booked (its coach) or cancelled (its players and their guardians; the coach when a member cancels)
    'lesson_booked', 'lesson_cancelled', 'ladder_challenged', 'ladder_answered', 'ladder_deadline', 'ladder_result', 'ladder_disputed',
    'ladder_decided', 'ladder_moved'];

/** The type's label key (notifications.type.*), or null for a type this console does not know. */
const typeKey = (type: string): string | null => (TYPES.includes(type) ? `notifications.type.${type}` : null);

const STATES = ['', 'live', 'unread', 'read', 'deleted'] as const;

export const NotificationsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { notifications, pushTokens, pushTokenDelete, pushTokenTest } = useAdminService();
    const [params, setParams] = useSearchParams();
    const type = params.get('type') ?? '';
    const state = params.get('state') ?? '';
    const userID = Number(params.get('userID') ?? 0) || 0;

    const fetcher = useCallback(
        (query: AdminListQuery) => notifications({ ...query, type, state, userID }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [type, state, userID],
    );
    const list = useAdminList<AdminNotificationRow>(fetcher);

    const [tokens, setTokens] = useState<AdminPushTokenRow[] | null>(null);
    const [tokenError, setTokenError] = useState<string | null>(null);
    const loadTokens = useCallback(async () => {
        const res = await pushTokens(userID);
        if (res.success && res.data) { setTokens(res.data.rows); setTokenError(null); } else setTokenError(res.error ?? t('notifications.devicesLoadError'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userID]);
    useEffect(() => { void loadTokens(); }, [loadTokens]);

    useHeaderTools(
        t('notifications.title'),
        [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { list.refresh(); void loadTokens(); }, disabled: list.loading }],
        [list.loading, list.refresh, loadTokens, t],
        list.loading ? t('common.loading') : t('notifications.count', { count: list.total }),
    );

    const setParam = (key: string, value: string) => {
        const next = new URLSearchParams(params);
        if (value && value !== '0') next.set(key, value); else next.delete(key);
        setParams(next, { replace: true });
    };

    const typeLabel = useCallback((value: string): string => {
        const key = typeKey(value);
        return key ? t(key) : value;
    }, [t]);

    const columns = useMemo<Array<Column<AdminNotificationRow>>>(() => [
        { key: 'when', header: t('notifications.colWhen'), sortValue: (r) => r.DateLC, render: (r) => formatDateTime(r.DateLC) },
        {
            key: 'to', header: t('notifications.colTo'), sortValue: (r) => r.Email ?? '',
            render: (r) => (r.Email ? <Link to={`/users/${r.UserID}`}>{r.Email}</Link> : <span className="table__muted">#{r.UserID}</span>),
        },
        {
            key: 'type', header: t('notifications.colType'), sortValue: (r) => r.Type,
            csvValue: (r) => typeLabel(r.Type),
            render: (r) => (typeKey(r.Type)
                ? <span title={r.Type}>{typeLabel(r.Type)}</span>
                : <code className="mono">{r.Type}</code>),
        },
        { key: 'message', header: t('notifications.colMessage'), render: (r) => dash(r.Message) },
        {
            key: 'from', header: t('notifications.colFrom'),
            render: (r) => (r.FromUserID
                ? (r.FromEmail ? <Link to={`/users/${r.FromUserID}`}>{r.FromEmail}</Link> : `#${r.FromUserID}`)
                : <span className="table__muted">{t('notifications.fromSystem')}</span>),
        },
        {
            key: 'state', header: t('notifications.colState'), sortValue: (r) => Number(r.IsDeleted) * 2 + Number(r.IsRead),
            csvValue: (r) => (Number(r.IsDeleted) === 1
                ? t('notifications.badgeDismissed')
                : Number(r.IsRead) === 1 ? t('notifications.badgeRead') : t('notifications.badgeUnread')),
            render: (r) => (Number(r.IsDeleted) === 1
                ? <Badge tone="neutral" title={t('notifications.badgeDismissedTitle')}>{t('notifications.badgeDismissed')}</Badge>
                : Number(r.IsRead) === 1
                    ? <Badge tone="success">{t('notifications.badgeRead')}</Badge>
                    : <Badge tone="warning">{t('notifications.badgeUnread')}</Badge>),
        },
    ], [t, typeLabel]);

    return (
        <div className="page">
            <div className="tablebar">
                <input
                    type="search"
                    className="input input--search"
                    placeholder={t('notifications.searchPlaceholder')}
                    value={list.search}
                    onChange={(e) => list.setSearch(e.target.value)}
                    aria-label={t('notifications.searchLabel')}
                />
                <select className="input input--select" value={type} onChange={(e) => setParam('type', e.target.value)} aria-label={t('notifications.colType')}>
                    <option value="">{t('notifications.everyType')}</option>
                    {(TYPES.includes(type) || !type ? TYPES : [type, ...TYPES]).map((v) => <option key={v} value={v} title={v}>{typeLabel(v)}</option>)}
                </select>
                <select className="input input--select" value={state} onChange={(e) => setParam('state', e.target.value)} aria-label={t('notifications.colState')}>
                    {STATES.map((s) => <option key={s || 'all'} value={s}>{t(`notifications.state.${s || 'any'}`)}</option>)}
                </select>
                {userID ? (
                    <button type="button" className="iconbtn" onClick={() => setParam('userID', '')}>{t('notifications.userFilter', { id: userID })} ✕</button>
                ) : null}
                <div className="header__spacer" />
                <Pager total={list.total} limit={list.limit} offset={list.offset} onOffsetChange={list.setOffset} disabled={list.loading} />
                <SavedFilters />
            </div>

            <DataTable
                columns={columns}
                rows={list.rows}
                rowKey={(r) => r.NotificationID}
                loading={list.loading}
                error={list.error}
                csvName="naterenu-notifications.csv"
                emptyMessage={t('notifications.empty')}
            />

            <Panel
                title={t('notifications.devicesTitle')}
                count={tokens?.length ?? 0}
                hint={t('notifications.devicesHint')}
            >
                {tokenError ? <Notice kind="error">{tokenError}</Notice> : null}
                {tokens && tokens.length === 0 ? (
                    <span className="table__muted">
                        {userID ? t('notifications.noDevicesForUser') : t('notifications.noDevices')}
                    </span>
                ) : null}
                {tokens && tokens.length > 0 ? (
                    <table className="table">
                        <thead>
                            <tr>
                                <th>{t('notifications.colOwner')}</th>
                                <th>{t('notifications.colPlatform')}</th>
                                <th>{t('notifications.colVersion')}</th>
                                <th>{t('notifications.colToken')}</th>
                                <th>{t('notifications.colLastSeen')}</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {tokens.map((tok) => (
                                <tr key={tok.UserDeviceTokenID}>
                                    <td>{tok.Email ? <Link to={`/users/${tok.UserID}`}>{tok.Email}</Link> : `#${tok.UserID}`}</td>
                                    <td>{tok.Platform}</td>
                                    <td>{tok.AppVersion ?? <span className="table__muted">{t('common.dash')}</span>}</td>
                                    <td>
                                        <code className="mono">{tok.TokenMasked}</code>{' '}
                                        {Number(tok.Expo) !== 1
                                            ? <Badge tone="danger" title={t('notifications.notExpoTitle')}>{t('notifications.notExpo')}</Badge>
                                            : null}
                                    </td>
                                    <td>
                                        {formatDateTime(tok.LastSeenLC)}{' '}
                                        {Number(tok.StaleDays) > 60
                                            ? <Badge tone="warning">{t('notifications.staleDays', { count: Number(tok.StaleDays) })}</Badge>
                                            : null}
                                    </td>
                                    <td>
                                        <div className="actionrow actionrow--tight">
                                            <ActionButton
                                                label={t('notifications.test')}
                                                pendingLabel={t('notifications.testPending')}
                                                confirm={{
                                                    title: t('notifications.testConfirmTitle'),
                                                    body: t('notifications.testConfirmBody'),
                                                    okLabel: t('notifications.testConfirmOk'),
                                                }}
                                                run={() => pushTokenTest(tok.UserDeviceTokenID)}
                                            />
                                            <ActionButton
                                                label={t('common.remove')}
                                                tone="danger"
                                                pendingLabel={t('notifications.removePending')}
                                                confirm={{
                                                    title: t('notifications.removeConfirmTitle'),
                                                    body: t('notifications.removeConfirmBody'),
                                                    okLabel: t('common.remove'),
                                                }}
                                                run={() => pushTokenDelete(tok.UserDeviceTokenID)}
                                                onDone={() => { void loadTokens(); }}
                                            />
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : null}
            </Panel>
        </div>
    );
};
