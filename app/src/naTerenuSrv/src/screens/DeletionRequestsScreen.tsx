import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    useAdminService, type AdminDeletionRequestRow, type AdminEraseSummary, type AdminListQuery,
} from '@/services/adminService';
import { useAdminList } from '@/hooks/useAdminList';
import { DataTable, Pager, type Column } from '@/components/DataTable';
import type { ApiResponse } from '@library/types';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, Card, Field, Notice, dash, formatDate, formatDateTime, formatNumber } from '@/components/ui';

// The account-deletion queue -- busLine's console screen, adjusted to the platform
// (ver13_to_ver14).
//
// It exists because the app promises deletion within 30 days of the request, and
// a promise nobody can see the state of expires quietly. Each row shows the two
// things that decide whether the erase can run at all: whether an export has been
// taken, and what blocks it.
//
// busLine keeps the ERASE on the user's own screen, behind a typed address,
// because an irreversible action reached from a list is one mis-click from the
// wrong row. The same separation is made here (the user screen only links here): the
// list only selects, and every action lives in the panel of the ONE selected
// request -- export first, then the erase behind the account's address typed by
// hand, or close it with a reason.

/** DataDeletionRequests.Status: the filter's values and their keys (255 = any). */
const STATUSES: Array<{ value: number; key: string; note: boolean }> = [
    { value: 0, key: 'open', note: true },
    { value: 1, key: 'erased', note: true },
    { value: 2, key: 'refused', note: true },
    { value: 3, key: 'withdrawn', note: true },
    { value: 255, key: 'all', note: false },
];

// DataDeletionRequests.Source as the proc writes it; the raw value stays in the title.
const SOURCES = ['app', 'email', 'console'];

// A week of margin on the 30 days: enough to take the export and run the erase
// without the deadline being the reason it happened.
const URGENT_AGE_DAYS = 23;

/** What stops the erase, before anybody presses it: the proc's own refusals (as keys). */
const blockersOf = (r: AdminDeletionRequestRow): string[] => {
    const out: string[] = [];
    if (r.TargetRole < 2) out.push('deletionRequests.blocker.staff');
    if (!r.ExportedAt) out.push('deletionRequests.blocker.noExport');
    return out;
};

const saveJson = (fileName: string, data: unknown): void => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
};

export const DeletionRequestsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { deletionRequests, exportUser, eraseUser, resolveDeletionRequest, fileDeletionRequest } = useAdminService();
    const [status, setStatus] = useState(0);
    const [selectedID, setSelectedID] = useState<number | null>(null);

    // panel state. Pending and refusals live in each ActionButton; this is the success
    // line, which outlives the button that produced it.
    const [message, setMessage] = useState<{ kind: 'success' | 'error' | 'warning'; text: string } | null>(null);
    const [typedEmail, setTypedEmail] = useState('');
    const [erased, setErased] = useState<AdminEraseSummary | null>(null);
    const [closeStatus, setCloseStatus] = useState<2 | 3>(2);
    const [closeNote, setCloseNote] = useState('');

    // file-on-behalf form
    const [fileUserID, setFileUserID] = useState('');
    const [fileSource, setFileSource] = useState<'email' | 'console'>('email');
    const [fileReason, setFileReason] = useState('');

    const fetcher = useCallback(
        (query: AdminListQuery) => deletionRequests({ status, limit: query.limit, offset: query.offset }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [status],
    );
    const list = useAdminList<AdminDeletionRequestRow>(fetcher);
    const entry = STATUSES.find((s) => s.value === status);
    const selected = list.rows.find((r) => r.RequestID === selectedID) ?? null;

    const sourceLabel = useCallback(
        (source: string): string => (SOURCES.includes(source) ? t(`deletionRequests.source.${source}`) : source),
        [t],
    );

    useHeaderTools(
        t('deletionRequests.title'),
        [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: list.refresh, disabled: list.loading }],
        [list.loading, list.refresh, t],
        list.loading ? t('common.loading') : t('common.total', { count: formatNumber(list.total) }),
    );

    const select = (r: AdminDeletionRequestRow) => {
        setSelectedID(r.RequestID);
        setMessage(null);
        setTypedEmail('');
        setErased(null);
        setCloseNote('');
    };

    const statusText = (s: number): string => {
        if (s === 0) return t('deletionRequests.status.open');
        if (s === 1) return t('deletionRequests.status.erased');
        if (s === 2) return t('deletionRequests.status.refused');
        return t('deletionRequests.status.withdrawn');
    };

    const columns = useMemo<Array<Column<AdminDeletionRequestRow>>>(() => [
        {
            key: 'account',
            header: t('deletionRequests.col.account'),
            sortValue: (r) => r.Email || '',
            render: (r) => (
                <span>
                    {dash(r.Email)} <span className="table__muted">#{r.UserID}</span>
                </span>
            ),
        },
        { key: 'requested', header: t('deletionRequests.col.requested'), sortValue: (r) => r.RequestedAt, render: (r) => formatDate(r.RequestedAt) },
        {
            key: 'age',
            header: t('deletionRequests.col.age'),
            numeric: true,
            sortValue: (r) => r.AgeDays,
            render: (r) => {
                if (r.Status !== 0) return <span className="table__muted">{t('deletionRequests.age.days', { days: r.AgeDays })}</span>;
                const tone = r.AgeDays >= 30 ? 'danger' : r.AgeDays >= URGENT_AGE_DAYS ? 'warning' : 'neutral';
                return (
                    <Badge tone={tone} title={t('deletionRequests.age.due', { date: formatDate(r.DueAt) })}>
                        {t('deletionRequests.age.ofThirty', { days: r.AgeDays })}
                    </Badge>
                );
            },
        },
        {
            key: 'export',
            header: t('deletionRequests.col.export'),
            render: (r) => (r.ExportedAt
                ? <Badge tone="success" title={t('deletionRequests.export.takenAt', { date: formatDateTime(r.ExportedAt) })}>{t('deletionRequests.export.taken')}</Badge>
                : <Badge tone="warning" title={t('deletionRequests.export.notTakenHint')}>{t('deletionRequests.export.notTaken')}</Badge>),
        },
        {
            key: 'blockers',
            header: t('deletionRequests.col.blockers'),
            render: (r) => (r.TargetRole < 2
                ? <Badge tone="danger" title={t('deletionRequests.blocker.staffBadgeHint')}>{t('deletionRequests.blocker.staffBadge')}</Badge>
                : <span className="table__muted">—</span>),
        },
        {
            key: 'source',
            header: t('deletionRequests.col.source'),
            render: (r) => <span className="table__muted" title={r.Source}>{sourceLabel(r.Source)}</span>,
        },
        {
            key: 'status',
            header: t('common.status'),
            sortValue: (r) => r.Status,
            render: (r) => {
                if (r.Status === 0) return <Badge tone="warning">{statusText(0)}</Badge>;
                if (r.Status === 1) {
                    return (
                        <Badge tone="neutral" title={r.DeletedAt ? t('deletionRequests.erasedAt', { date: formatDateTime(r.DeletedAt) }) : undefined}>
                            {statusText(1)}
                        </Badge>
                    );
                }
                if (r.Status === 2) return <Badge tone="danger" title={r.ProcessedNote || undefined}>{statusText(2)}</Badge>;
                return <Badge tone="neutral" title={r.ProcessedNote || undefined}>{statusText(3)}</Badge>;
            },
        },
        {
            key: 'open',
            header: '',
            render: (r) => (
                <button type="button" className="btn btn--ghost" onClick={() => select(r)}>
                    {r.RequestID === selectedID ? t('deletionRequests.selected') : t('common.open')}
                </button>
            ),
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
    ], [selectedID, t, sourceLabel]);

    // ── actions on the selected request ──────────────────────────────────────
    // Each is an ActionButton `run`: it returns the response, and a refusal is shown
    // under the button that was pressed.

    const takeExport = async (r: AdminDeletionRequestRow, proof: string): Promise<ApiResponse<unknown>> => {
        setMessage(null);
        const res = await exportUser(r.UserID, proof);
        if (!res.success || !res.data) return res;
        const day = new Date().toISOString().slice(0, 10);
        saveJson(`naterenu-export-${r.UserID}-${day}.json`, res.data);
        setMessage({ kind: 'success', text: t('deletionRequests.msg.exported') });
        list.refresh();
        return res;
    };

    const runErase = async (r: AdminDeletionRequestRow, proof: string): Promise<ApiResponse<unknown>> => {
        setMessage(null);
        // What was TYPED, never the address off the loaded row: that is the check.
        const res = await eraseUser(r.UserID, typedEmail.trim(), r.RequestID, proof);
        if (!res.success || !res.data) return res;
        setErased(res.data);
        setTypedEmail('');
        setMessage({ kind: 'success', text: t('deletionRequests.msg.erased', { id: r.UserID }) });
        list.refresh();
        return res;
    };

    const closeRequest = async (r: AdminDeletionRequestRow): Promise<ApiResponse<unknown>> => {
        setMessage(null);
        const res = await resolveDeletionRequest(r.RequestID, closeStatus, closeNote.trim());
        if (!res.success) return res;
        setMessage({ kind: 'success', text: t('deletionRequests.msg.closed', { id: r.RequestID }) });
        setCloseNote('');
        list.refresh();
        return res;
    };

    const fileRequest = async (): Promise<ApiResponse<unknown>> => {
        const id = Number(fileUserID);
        if (!Number.isInteger(id) || id <= 0) return { success: false, error: t('deletionRequests.file.typeUserID') };
        setMessage(null);
        const res = await fileDeletionRequest(id, fileSource, fileReason.trim());
        if (!res.success || !res.data) return res;
        setMessage({
            kind: 'success',
            text: Number(res.data.AlreadyOpen) === 1
                ? t('deletionRequests.msg.alreadyOpen', { id, requestID: res.data.RequestID })
                : t('deletionRequests.msg.filed', { id, requestID: res.data.RequestID }),
        });
        setFileUserID('');
        setFileReason('');
        if (status === 0) list.refresh();
        return res;
    };

    const blockers = selected ? blockersOf(selected) : [];
    const eraseReady = selected !== null && selected.Status === 0 && blockers.length === 0
        && typedEmail.trim().length > 0;

    return (
        <div className="page">
            <div className="tablebar">
                <select
                    className="input"
                    style={{ maxWidth: 220 }}
                    value={status}
                    onChange={(e) => { setStatus(Number(e.target.value)); setSelectedID(null); }}
                    aria-label={t('common.status')}
                >
                    {STATUSES.map((s) => <option key={s.value} value={s.value}>{t(`deletionRequests.filter.${s.key}`)}</option>)}
                </select>
                <div className="header__spacer" />
                <Pager
                    total={list.total}
                    limit={list.limit}
                    offset={list.offset}
                    onOffsetChange={list.setOffset}
                    disabled={list.loading}
                />
            </div>

            {entry?.note ? <Notice kind="info">{t(`deletionRequests.note.${entry.key}`)}</Notice> : null}

            <DataTable
                columns={columns}
                rows={list.rows}
                rowKey={(r) => r.RequestID}
                loading={list.loading}
                error={list.error}
                emptyMessage={status === 0 ? t('deletionRequests.emptyOpen') : t('deletionRequests.emptyFilter')}
            />

            {message ? <Notice kind={message.kind}>{message.text}</Notice> : null}

            {/* Its own card, not inside the request panel: the erase closes the request, the
                Open list refreshes without it, and the panel -- with these counts -- would
                vanish the moment they arrive (found clicking through, 2026-10-14). */}
            {erased ? (
                <Card title={t('deletionRequests.result.title', { id: erased.UserID })}>
                    <div className="kv">
                        <span className="kv__k">{t('deletionRequests.result.clubRoles')}</span><span className="kv__v">{formatNumber(erased.ClubRolesRemoved)}</span>
                        <span className="kv__k">{t('deletionRequests.result.guardianLinks')}</span><span className="kv__v">{formatNumber(erased.GuardianLinksEnded)}</span>
                        <span className="kv__k">{t('deletionRequests.result.childrenErased')}</span><span className="kv__v">{formatNumber(erased.ChildrenErased)}</span>
                        <span className="kv__k">{t('deletionRequests.result.alerts')}</span><span className="kv__v">{formatNumber(erased.AlertsTheyTriggeredDeleted)}</span>
                        <span className="kv__k">{t('deletionRequests.result.devices')}</span><span className="kv__v">{formatNumber(erased.DevicesSignedOut)}</span>
                        <span className="kv__k">{t('deletionRequests.result.files')}</span><span className="kv__v">{formatNumber(erased.FilesToDelete)}</span>
                    </div>
                </Card>
            ) : null}

            {selected ? (
                <Card title={t('deletionRequests.panel.title', { requestID: selected.RequestID, userID: selected.UserID })}>
                    <div className="kv">
                        <span className="kv__k">{t('deletionRequests.col.account')}</span>
                        <span className="kv__v">{dash(selected.Email)} {selected.Name} {selected.Surname}</span>
                        <span className="kv__k">{t('deletionRequests.col.requested')}</span>
                        <span className="kv__v">
                            {t('deletionRequests.panel.requestedDue', { date: formatDateTime(selected.RequestedAt), due: formatDate(selected.DueAt) })}
                        </span>
                        <span className="kv__k">{t('deletionRequests.col.source')}</span>
                        <span className="kv__v" title={selected.Source}>{sourceLabel(selected.Source)}</span>
                        <span className="kv__k">{t('deletionRequests.panel.reason')}</span><span className="kv__v">{dash(selected.Reason)}</span>
                        <span className="kv__k">{t('deletionRequests.col.export')}</span>
                        <span className="kv__v">
                            {selected.ExportedAt
                                ? t('deletionRequests.panel.exportTaken', { date: formatDateTime(selected.ExportedAt) })
                                : t('deletionRequests.panel.exportNotTaken')}
                        </span>
                        {selected.Status !== 0 ? (
                            <>
                                <span className="kv__k">{t('deletionRequests.panel.closed')}</span>
                                <span className="kv__v">{formatDateTime(selected.ProcessedAt)} · {dash(selected.ProcessedByEmail)} — {dash(selected.ProcessedNote)}</span>
                            </>
                        ) : null}
                    </div>

                    {selected.Status === 0 ? (
                        <>
                            <h3 className="card__title" style={{ marginTop: 18 }}>{t('deletionRequests.exportStep.title')}</h3>
                            <p className="stat__hint">{t('deletionRequests.exportStep.hint')}</p>
                            {/* Allowed in read-only mode: it changes nothing anybody sees. Behind
                                the password: it is everything held about a person, in one file. */}
                            <ActionButton
                                look="ghost"
                                label={selected.ExportedAt ? t('deletionRequests.exportStep.again') : t('deletionRequests.exportStep.label')}
                                pendingLabel={t('deletionRequests.exportStep.pending')}
                                allowedInReadOnly
                                reauth
                                confirm={{
                                    title: t('deletionRequests.exportStep.confirmTitle', { id: selected.UserID }),
                                    body: t('deletionRequests.exportStep.confirmBody'),
                                    okLabel: t('common.download'),
                                }}
                                run={(_w, proof) => takeExport(selected, proof)}
                            />

                            <h3 className="card__title" style={{ marginTop: 18 }}>{t('deletionRequests.eraseStep.title')}</h3>
                            {/* busLine's blast-radius notice: the one place a human reads what
                                an irreversible write will do before doing it. Kept in step with
                                the header of AdminUserErase -- change one, change the other. */}
                            <Notice kind="warning">
                                <strong>{t('deletionRequests.eraseStep.warningTitle')}</strong>
                                {' '}{t('deletionRequests.eraseStep.warningDeleted')}
                                {' '}{t('deletionRequests.eraseStep.warningSignedOut')}
                                {' '}{t('deletionRequests.eraseStep.warningKept')}
                            </Notice>
                            {blockers.length > 0
                                ? <Notice kind="warning">{blockers.map((b) => <div key={b}>{t(b)}</div>)}</Notice>
                                : <p className="stat__hint">{t('deletionRequests.eraseStep.typeHint')}</p>}
                            <Field label={t('deletionRequests.eraseStep.emailLabel')} htmlFor="erase-email">
                                <input
                                    id="erase-email"
                                    className="input"
                                    style={{ maxWidth: 420 }}
                                    value={typedEmail}
                                    onChange={(e) => setTypedEmail(e.target.value)}
                                    autoComplete="off"
                                    spellCheck={false}
                                    disabled={blockers.length > 0}
                                    onPaste={(e) => e.preventDefault()}
                                />
                            </Field>
                            <ActionButton
                                look="btn"
                                tone="danger"
                                label={t('deletionRequests.eraseStep.label')}
                                pendingLabel={t('deletionRequests.eraseStep.pending')}
                                disabled={!eraseReady}
                                disabledReason={blockers.length > 0 ? t('deletionRequests.eraseStep.blocked') : t('deletionRequests.eraseStep.typeFirst')}
                                confirm={{
                                    title: t('deletionRequests.eraseStep.confirmTitle', { id: selected.UserID }),
                                    body: t('deletionRequests.eraseStep.confirmBody'),
                                    okLabel: t('deletionRequests.eraseStep.ok'),
                                }}
                                reauth
                                run={(_w, proof) => runErase(selected, proof)}
                            />

                            <h3 className="card__title" style={{ marginTop: 18 }}>{t('deletionRequests.closeStep.title')}</h3>
                            <div className="tablebar">
                                <select
                                    className="input"
                                    style={{ maxWidth: 200 }}
                                    value={closeStatus}
                                    onChange={(e) => setCloseStatus(Number(e.target.value) as 2 | 3)}
                                    aria-label={t('deletionRequests.closeStep.asAria')}
                                >
                                    <option value={2}>{t('deletionRequests.closeStep.refused')}</option>
                                    <option value={3}>{t('deletionRequests.closeStep.closed')}</option>
                                </select>
                                <input
                                    className="input"
                                    style={{ maxWidth: 420 }}
                                    value={closeNote}
                                    maxLength={500}
                                    onChange={(e) => setCloseNote(e.target.value)}
                                    placeholder={t('deletionRequests.closeStep.notePlaceholder')}
                                    aria-label={t('deletionRequests.closeStep.noteAria')}
                                />
                                <ActionButton
                                    look="ghost"
                                    label={t('deletionRequests.closeStep.label')}
                                    pendingLabel={t('deletionRequests.closeStep.pending')}
                                    disabled={closeNote.trim().length === 0}
                                    disabledReason={t('deletionRequests.closeStep.noteRequired')}
                                    run={() => closeRequest(selected)}
                                />
                            </div>
                        </>
                    ) : null}

                </Card>
            ) : null}

            <Card title={t('deletionRequests.file.title')}>
                <p className="stat__hint">{t('deletionRequests.file.hint')}</p>
                <div className="tablebar">
                    <input
                        className="input"
                        style={{ maxWidth: 140 }}
                        value={fileUserID}
                        onChange={(e) => setFileUserID(e.target.value.replace(/\D/g, ''))}
                        placeholder={t('deletionRequests.file.userID')}
                        aria-label={t('deletionRequests.file.userID')}
                    />
                    <select
                        className="input"
                        style={{ maxWidth: 160 }}
                        value={fileSource}
                        onChange={(e) => setFileSource(e.target.value as 'email' | 'console')}
                        aria-label={t('deletionRequests.col.source')}
                    >
                        <option value="email">{t('deletionRequests.file.byEmail')}</option>
                        <option value="console">{t('deletionRequests.file.inConsole')}</option>
                    </select>
                    <input
                        className="input"
                        style={{ maxWidth: 420 }}
                        value={fileReason}
                        maxLength={500}
                        onChange={(e) => setFileReason(e.target.value)}
                        placeholder={t('deletionRequests.file.reasonPlaceholder')}
                        aria-label={t('deletionRequests.panel.reason')}
                    />
                    <ActionButton
                        look="ghost"
                        label={t('deletionRequests.file.label')}
                        pendingLabel={t('deletionRequests.file.pending')}
                        disabled={fileUserID.length === 0}
                        disabledReason={t('deletionRequests.file.typeUserIDFirst')}
                        run={fileRequest}
                    />
                </div>
            </Card>
        </div>
    );
};
