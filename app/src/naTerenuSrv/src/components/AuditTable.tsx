import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { AdminActionRow } from '@/services/adminService';
import { DataTable, type Column } from './DataTable';
import { Badge, JsonBlock, formatDateTime } from './ui';

// One rendering of the AdminActions audit trail (ported from busLineSrv), used by the
// Audit screen, the user's screen and the short "latest" panel on System. `compact`
// drops the columns that panel does not need.
//
// Details is a JSON blob. It is opened per row rather than shown inline: most rows are
// one line and one wide row would set the column width for all of them.
//
// A user target opens the user's screen (whose Admin activity panel is this table,
// filtered). Any other target links to the audit trail of that ONE record: this console
// has no screen for a contract, a guardian link or an invitation by id. A club target opens the club's page.
//
// The Summary column is the API's own English sentence (AdminActions.Summary) and is
// shown as it is; the action gets a readable label per known verb, the raw verb as the
// tooltip and as the fallback for one this console does not know.

/** Users.Role at the time: 0 our admin, 1 our support. */
const ACTOR_ROLES = [0, 1];

/** Every TargetType the API writes (runAudited / logRefusal callers, 2026-11-11). */
export const AUDIT_TARGET_TYPES = ['user', 'club', 'contract', 'invite', 'guardian', 'deletion_request', 'announcement', 'system', 'club-request', 'rno', 'import', 'member', 'member_request', 'signup_request', 'charge_run', 'charge', 'statement', 'bank_line', 'payment', 'dunning_pause',
    // task 18
    'chat_report', 'chat_kept', 'chat_concern',
    // task 21
    'coach-proposal', 'background-person', 'background-check', 'ban',
    // task 22
    'treasury_entry', 'treasury_file',
    // task 24
    'poll', 'decision', 'obligation',
    // task 69; task 84: the price list, the settings and the notices
    'sport', 'subscription'] as const;

/**
 * Every Action the API writes (runAudited / @RequireReauth callers, 2026-11-11). The label key is
 * `auditTable.action.<the verb with dots and dashes as underscores>`.
 */
const KNOWN_ACTIONS: readonly string[] = [
    'user.view', 'user.export', 'user.erase', 'user.sessions_revoke', 'user.clear_retry', 'user.password_reset',
    'deletion_request.create', 'deletion_request.resolve',
    'club.create', 'club.view', 'club.status', 'club.plan', 'club.role-invite', 'club.role-remove', 'club.invite-revoke',
    'club.president', 'club.bank-account', 'club.go-active',
    'members.list-export', 'members.import',
    'members.invite-batch', 'members.claim-letters', 'member.guardian-end', 'member.request-decide',
    'signup.decide', 'consents.export',
    'fees.run-issue', 'fees.charge-issue', 'fees.charge-edit', 'fees.charge-cancel', 'fees.charge-write-off', 'fees.opening', 'fees.openings-import',
    // task 13: "Pošaljite neposlane" and every batch PDF of slips
    'fees.slips-send', 'fees.slips-batch',
    // task 14: bank statements, matching, payments, cash
    'statements.import', 'statements.file', 'statements.rematch', 'statements.line-accept', 'statements.line-assign', 'statements.line-not-fee',
    'statements.line-ignore', 'statements.line-reopen', 'statements.payment-undo', 'statements.cash',
    // task 15: reminders and debtors
    'dunning.settings', 'dunning.pause', 'dunning.pause-end', 'dunning.debtors-export',
    // task 17
    'attendance.export',
    // task 18: the safeguarding contact's logged opening of a kept copy, a report / a concern handled (never a text in the summary)
    'chat.kept-open', 'chat.report-handle', 'chat.concern-handle',
    // task 19: a club's announcement sent, corrected, withdrawn (the summary names ids and counts, never a text)
    'announcement.send', 'announcement.correct', 'announcement.withdraw',
    // task 20: the medical certificates list downloaded as Excel (the club, the group, the count; never a name)
    'medical.export',
    // task 21: the coach register (a profile saved, a proposal decided: ids and the keys, never a value); criminal-record data
    // -- a person added to the list, a check, a ban, a step, a lift, the secretary's switch (ids only: never a date or a kind)
    'coach.profile', 'coach.proposal', 'background.person', 'background.check', 'background.ban', 'background.ban-step', 'background.ban-lift',
    'club.background-switch',
    // task 32: naming the safeguarding contact (behind the password; a refusal is the only row it writes)
    'club.safeguarding',
    // task 22: the treasury (ids, kinds, amounts and cash documents' numbers; a storno's reason; never a partner or a member)
    'treasury.entry-add', 'treasury.entry-edit', 'treasury.storno', 'treasury.file-add', 'treasury.file-delete', 'treasury.opening', 'treasury.month-close',
    'treasury.export',
    // task 23: the books -- a book's file (the book, the format, the period, the rows), our admin recording the accountant's confirmation
    'treasury.books', 'books.confirm',
    // task 24: Glas kluba -- a poll asked / closed / its Excel (ids and counts, never a question or a choice); a decision entered, a scan
    // added, the register exported, a refused edit (never a text)
    'poll.create', 'poll.close', 'poll.export', 'decision.enter', 'decision.file-add', 'decision.edit', 'decisions.export',
    // task 25
    'obligation.decide',
    // task 26: the club's export (asked, downloaded), closing (asked, withdrawn, our admin's confirmation), our admin's panel and the
    // read-only support view (every opening)
    'club.export', 'club.export-download', 'club.close-ask', 'club.close-withdraw', 'club.close-confirm', 'club.exit-view', 'club.support-view',
    // task 69: a feature switched in Postavke kluba › Moduli (the president), a sport of the list added or changed (our admin)
    'club.feature', 'sport.save',
    // task 84: Pretplate -- a club's agreement, a payment recorded and cancelled, the price list, the settings, clubs told about the switch
    'subscription.save', 'subscription.payment', 'subscription.payment-cancel', 'subscription.prices', 'subscription.settings', 'subscription.notice',
    'rno.dry-run', 'rno.apply', 'club-request.view', 'club-request.approve', 'club-request.refuse',
    'contract.save', 'contract.file', 'contract.file-view',
    'guardian.view', 'guardian.remove',
    'announcement.save', 'flags.set', 'config.set', 'jobs.run',
    'storage.sweep.dry_run', 'storage.sweep.apply',
    'push.token.delete', 'push.token.test',
    'refdata.language.set', 'refdata.theme.set',
];

const isKnownTarget = (type: string): boolean => (AUDIT_TARGET_TYPES as readonly string[]).includes(type);

interface AuditTableProps {
    rows: AdminActionRow[];
    loading?: boolean;
    error?: string | null;
    /** Hide the target column and the actor's role — for a short panel. */
    compact?: boolean;
    emptyMessage?: React.ReactNode;
}

export const AuditTable: React.FC<AuditTableProps> = ({
    rows, loading, error, compact, emptyMessage,
}) => {
    const { t } = useTranslation('srv');
    const [openID, setOpenID] = useState<number | null>(null);

    const columns = useMemo<Array<Column<AdminActionRow>>>(() => {
        const actionLabel = (action: string): string =>
            (KNOWN_ACTIONS.includes(action) ? t(`auditTable.action.${action.replace(/[.-]/g, '_')}`) : action);
        const targetLabel = (type: string): string => (isKnownTarget(type) ? t(`auditTable.target.${type}`) : type);

        const targetCell = (row: AdminActionRow): React.ReactNode => {
            if (!row.TargetType) return <span className="table__muted">{t('common.dash')}</span>;
            const id = Number(row.TargetID ?? 0);
            const label = targetLabel(row.TargetType);
            if (!id) return <span>{label}</span>;
            // A user has a screen of its own; everything else links to its own history.
            if (row.TargetType === 'user') return <Link to={`/users/${id}`}>{label} #{id}</Link>;
            if (row.TargetType === 'club') return <Link to={`/admin/clubs/${id}`}>{label} #{id}</Link>;
            return (
                <Link
                    to={`/audit?targetType=${encodeURIComponent(row.TargetType)}&targetID=${id}`}
                    title={t('auditTable.targetHistory', { target: label, id })}
                >
                    {label} #{id}
                </Link>
            );
        };

        const base: Array<Column<AdminActionRow>> = [
            {
                key: 'id',
                header: 'ID',
                numeric: true,
                sortValue: (r) => r.AdminActionID,
                render: (r) => r.AdminActionID,
            },
            {
                key: 'when',
                header: t('auditTable.colWhen'),
                sortValue: (r) => r.DateLC ?? '',
                render: (r) => formatDateTime(r.DateLC),
            },
            {
                key: 'actor',
                header: t('auditTable.colWho'),
                sortValue: (r) => r.ActorName || String(r.ActorUserID),
                render: (r) => (
                    <span title={`UserID ${r.ActorUserID}`}>
                        {/* A deleted actor keeps its ID: the audit row outlives the
                            account, which is the point of having no foreign key. */}
                        {r.ActorName || <span className="table__muted">#{r.ActorUserID}</span>}
                    </span>
                ),
            },
            {
                key: 'action',
                header: t('auditTable.colAction'),
                sortValue: (r) => r.Action,
                csvValue: (r) => r.Action,
                render: (r) => (KNOWN_ACTIONS.includes(r.Action)
                    ? <span title={r.Action}>{actionLabel(r.Action)}</span>
                    : <code className="mono">{r.Action}</code>),
            },
            {
                key: 'summary',
                header: t('auditTable.colSummary'),
                render: (r) => r.Summary || <span className="table__muted">{t('common.dash')}</span>,
            },
            {
                key: 'result',
                header: t('auditTable.colResult'),
                sortValue: (r) => Number(r.Result),
                csvValue: (r) => (Number(r.Result) === 1 ? t('auditTable.applied') : t('auditTable.refused')),
                render: (r) => (Number(r.Result) === 1
                    ? <Badge tone="success">{t('auditTable.applied')}</Badge>
                    : <Badge tone="danger" title={t('auditTable.refusedTitle')}>{t('auditTable.refused')}</Badge>),
            },
            {
                key: 'details',
                header: '',
                render: (r) => (r.Details == null ? null : (
                    <button
                        type="button"
                        className="linkbtn"
                        onClick={() => setOpenID((current) => (current === r.AdminActionID ? null : r.AdminActionID))}
                        aria-expanded={openID === r.AdminActionID}
                    >
                        {openID === r.AdminActionID ? t('auditTable.hide') : t('common.details')}
                    </button>
                )),
            },
        ];

        if (compact) return base;

        // Full view: which record, and what the actor was at the time.
        base.splice(3, 0, {
            key: 'target',
            header: t('auditTable.colTarget'),
            sortValue: (r) => `${r.TargetType ?? ''}${r.TargetID ?? ''}`,
            csvValue: (r) => (r.TargetType ? `${targetLabel(r.TargetType)}${Number(r.TargetID ?? 0) ? ` #${r.TargetID}` : ''}` : ''),
            render: targetCell,
        });
        base.splice(3, 0, {
            key: 'actorrole',
            header: t('auditTable.colWas'),
            sortValue: (r) => r.ActorRole ?? 255,
            csvValue: (r) => (r.ActorRole == null ? '' : ACTOR_ROLES.includes(Number(r.ActorRole))
                ? t(`auditTable.actorRole.${Number(r.ActorRole)}`)
                : t('auditTable.actorRoleOther', { role: r.ActorRole })),
            render: (r) => (r.ActorRole == null
                ? <span className="table__muted">{t('common.dash')}</span>
                : <Badge tone={Number(r.ActorRole) === 0 ? 'danger' : 'primary'} title={t('auditTable.actorRoleTitle')}>
                    {ACTOR_ROLES.includes(Number(r.ActorRole))
                        ? t(`auditTable.actorRole.${Number(r.ActorRole)}`)
                        : t('auditTable.actorRoleOther', { role: r.ActorRole })}
                </Badge>),
        });
        return base;
    }, [compact, openID, t]);

    const open = rows.find((r) => r.AdminActionID === openID) ?? null;

    return (
        <>
            <DataTable
                columns={columns}
                rows={rows}
                rowKey={(r) => r.AdminActionID}
                loading={loading}
                error={error}
                // No export on the compact panel: that one shows the latest few rows,
                // and a file called "audit" holding ten rows would be read as the audit.
                csvName={compact ? undefined : 'naterenu-audit.csv'}
                emptyMessage={emptyMessage ?? t('auditTable.empty')}
            />
            {open ? (
                <div className="auditdetail">
                    <div className="auditdetail__head">
                        <span>#{open.AdminActionID} · {open.Action}</span>
                        <span className="table__muted">
                            {t('auditTable.request')}{' '}
                            {open.RequestID
                                // The same counter the request log carries: what the API did for it.
                                ? <Link to={`/logs?date=${String(open.DateLC).slice(0, 10)}&requestID=${encodeURIComponent(open.RequestID)}`} className="mono">{open.RequestID}</Link>
                                : <code className="mono">{t('common.dash')}</code>}
                        </span>
                    </div>
                    <JsonBlock value={open.Details} />
                </div>
            ) : null}
        </>
    );
};
