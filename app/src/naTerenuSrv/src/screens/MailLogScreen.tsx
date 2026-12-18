import React, { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAdminService, type AdminListQuery, type AdminMailLogRow } from '@/services/adminService';
import { useAdminList } from '@/hooks/useAdminList';
import { DataTable, Pager, type Column } from '@/components/DataTable';
import { useHeaderTools } from '@/components/AppShell';
import { SavedFilters } from '@/components/SavedFilters';
import { Badge, Notice, Panel, formatDateTime } from '@/components/ui';

// Every transactional mail the API tried to send (DB 29, busLineSrv's mail log). The
// daily log files record sends too, but they are read one day at a time; a support
// question arriving a fortnight later needs this.
//
// What it is NOT: proof of delivery. "Sent" means the mail server accepted it, and
// nothing downstream reports back. One-shot links (verify, reset, invite) were stripped
// when the row was written; the erase confirmation is recorded with no address.
//
// Filters live in the URL, so `/mail-log?userID=7` is what we sent that person.

// MailLog.Kind: the API's MailKind (api/src/common/mails/mailLog.ts, MAIL_KINDS).
const KINDS = ['verify_email', 'password_reset', 'data_export',
    'deletion_request', 'deletion_request_staff', 'account_erased',
    'club_role_added', 'club_role_invite', 'guardian_invite', 'own_account_invite',
    'club_request_approved', 'club_request_refused', 'member_invite', 'guardian_age18', 'signup_decided', 'signup_question', 'slip', 'payment_confirmation', 'fee_reminder', 'event_notice', 'rsvp_reminder', 'announcement', 'medical_reminder', 'medical_digest', 'background_reminder', 'coach_warnings', 'other'];

/** Sent: 1 sent, 0 failed, 2 suppressed -> the status's key (mailLog.status.*) and tone. */
const STATUS: Record<number, { tone: 'success' | 'danger' | 'neutral'; key: 'sent' | 'failed' | 'suppressed' }> = {
    1: { tone: 'success', key: 'sent' },
    0: { tone: 'danger', key: 'failed' },
    2: { tone: 'neutral', key: 'suppressed' },
};

export const MailLogScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { mailLog } = useAdminService();
    const [params, setParams] = useSearchParams();
    const kind = params.get('kind') ?? '';
    const status = params.get('status') ?? '';
    const userID = Number(params.get('userID') ?? 0) || 0;
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? '';
    const [openID, setOpenID] = useState<number | null>(null);

    const fetcher = useCallback(
        (query: AdminListQuery) => mailLog({ ...query, kind, status, userID, from, to }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [kind, status, userID, from, to],
    );
    const list = useAdminList<AdminMailLogRow>(fetcher);

    useHeaderTools(
        t('mailLog.title'),
        [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: list.refresh, disabled: list.loading }],
        [list.loading, list.refresh, t],
        list.loading ? t('common.loading') : t('mailLog.count', { count: list.total }),
    );

    const setParam = (key: string, value: string) => {
        const next = new URLSearchParams(params);
        if (value && value !== '0') next.set(key, value); else next.delete(key);
        setParams(next, { replace: true });
    };

    const kindLabel = useCallback((value: string): string => (KINDS.includes(value) ? t(`mailLog.kind.${value}`) : value), [t]);

    const columns = useMemo<Array<Column<AdminMailLogRow>>>(() => [
        { key: 'when', header: t('mailLog.colWhen'), sortValue: (r) => r.DateLC, render: (r) => formatDateTime(r.DateLC) },
        {
            key: 'to', header: t('mailLog.colTo'), sortValue: (r) => r.ToMail,
            render: (r) => (r.UserID ? <Link to={`/users/${r.UserID}`}>{r.ToMail}</Link> : <span>{r.ToMail}</span>),
        },
        {
            key: 'kind', header: t('mailLog.colKind'), sortValue: (r) => r.Kind,
            csvValue: (r) => kindLabel(r.Kind),
            render: (r) => (KINDS.includes(r.Kind)
                ? <span title={r.Kind}>{kindLabel(r.Kind)}</span>
                : <code className="mono">{r.Kind}</code>),
        },
        { key: 'subject', header: t('mailLog.colSubject'), render: (r) => r.Subject },
        {
            key: 'status', header: t('common.status'), sortValue: (r) => r.Sent,
            csvValue: (r) => t(`mailLog.status.${(STATUS[Number(r.Sent)] ?? STATUS[0]).key}`),
            render: (r) => {
                const st = STATUS[Number(r.Sent)] ?? STATUS[0];
                const title = t(`mailLog.statusTitle.${st.key}`);
                return <Badge tone={st.tone} title={r.Reason ? `${title}: ${r.Reason}` : title}>{t(`mailLog.status.${st.key}`)}</Badge>;
            },
        },
        {
            key: 'body', header: '',
            render: (r) => (r.BodyPreview || r.Reason || r.Attachment ? (
                <button type="button" className="linkbtn" onClick={() => setOpenID((c) => (c === r.MailLogID ? null : r.MailLogID))}>
                    {openID === r.MailLogID ? t('mailLog.hide') : t('mailLog.show')}
                </button>
            ) : null),
        },
    ], [openID, t, kindLabel]);

    const open = list.rows.find((r) => r.MailLogID === openID) ?? null;

    return (
        <div className="page">
            <div className="tablebar">
                <input
                    type="search"
                    className="input input--search"
                    placeholder={t('mailLog.searchPlaceholder')}
                    value={list.search}
                    onChange={(e) => list.setSearch(e.target.value)}
                    aria-label={t('mailLog.searchLabel')}
                />
                <select className="input input--select" value={kind} onChange={(e) => setParam('kind', e.target.value)} aria-label={t('mailLog.colKind')}>
                    <option value="">{t('mailLog.everyKind')}</option>
                    {(KINDS.includes(kind) || !kind ? KINDS : [kind, ...KINDS]).map((k) => <option key={k} value={k} title={k}>{kindLabel(k)}</option>)}
                </select>
                <select className="input input--select" value={status} onChange={(e) => setParam('status', e.target.value)} aria-label={t('common.status')}>
                    <option value="">{t('mailLog.anyStatus')}</option>
                    <option value="sent">{t('mailLog.status.sent')}</option>
                    <option value="failed">{t('mailLog.status.failed')}</option>
                    <option value="suppressed">{t('mailLog.status.suppressed')}</option>
                </select>
                <input type="date" className="input" value={from} onChange={(e) => setParam('from', e.target.value)} aria-label={t('mailLog.fromDate')} />
                <input type="date" className="input" value={to} onChange={(e) => setParam('to', e.target.value)} aria-label={t('mailLog.toDate')} />
                {userID ? <button type="button" className="iconbtn" onClick={() => setParam('userID', '')}>{t('mailLog.userFilter', { id: userID })} ✕</button> : null}
                <div className="header__spacer" />
                <Pager total={list.total} limit={list.limit} offset={list.offset} onOffsetChange={list.setOffset} disabled={list.loading} />
                <SavedFilters />
            </div>

            <DataTable
                columns={columns}
                rows={list.rows}
                rowKey={(r) => r.MailLogID}
                loading={list.loading}
                error={list.error}
                csvName="naterenu-mail-log.csv"
                emptyMessage={t('mailLog.empty')}
            />

            {open ? (
                <Panel
                    title={`#${open.MailLogID} · ${open.Subject}`}
                    hint={open.MessageID
                        ? t('mailLog.openHintWithMessage', { to: open.ToMail, when: formatDateTime(open.DateLC), messageID: open.MessageID })
                        : t('mailLog.openHint', { to: open.ToMail, when: formatDateTime(open.DateLC) })}
                    actions={open.RequestID
                        ? (
                            <Link to={`/logs?date=${String(open.DateLC).slice(0, 10)}&requestID=${encodeURIComponent(open.RequestID)}`}>
                                {t('mailLog.request', { id: open.RequestID })}
                            </Link>
                        )
                        : undefined}
                >
                    {open.Reason ? <Notice kind={Number(open.Sent) === 0 ? 'error' : 'info'}>{open.Reason}</Notice> : null}
                    {open.Attachment ? (
                        <div className="panel__hint">
                            {t('mailLog.attached')} <code className="mono">{open.Attachment}</code> {t('mailLog.attachedNote')}
                        </div>
                    ) : null}
                    {open.BodyPreview ? <pre className="jsonblock">{open.BodyPreview}{Number(open.BodyTruncated) === 1 ? '\n…' : ''}</pre> : null}
                </Panel>
            ) : null}
        </div>
    );
};
