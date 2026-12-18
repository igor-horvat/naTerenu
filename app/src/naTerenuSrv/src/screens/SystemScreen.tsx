import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAdminService, type AdminActionRow, type AdminBook, type AdminFlags, type AdminListQuery } from '@/services/adminService';
import { useAdminList } from '@/hooks/useAdminList';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { AuditTable } from '@/components/AuditTable';
import { JobsPanel } from '@/components/JobsPanel';
import { announceFlagsChange } from '@/hooks/useMaintenanceFlag';
import { Badge, Card, Field, Notice } from '@/components/ui';

// The System page (ported from weAndMe's DB 23): the switch an operator flips without a
// deploy -- for Na Terenu that is maintenance only (GET / PUT /admin/flags) -- the jobs
// worker (JobsPanel: every daily step and minute job, "run now"), and the latest of what
// our admin did (the whole trail is /audit).
// Every change here is itself audited (flags.set, jobs.run) and the switch reaches every
// API instance within 10 seconds.
//
// The books (task 23): "Knjigovođa je potvrdio stupce" per book -- the version of the columns the club's accountant confirmed;
// until then every page of the book carries "NACRT" (PUT /admin/books/:book, behind the password, audited as books.confirm).
//
// Maintenance answers 503 with the message below to everything but sign-in, the version
// check and this console — so turning it OFF again always works from here.

export const SystemScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { flags, setFlags, actions, books: booksGet, bookConfirm } = useAdminService();

    const [current, setCurrent] = useState<AdminFlags | null>(null);
    const [message, setMessage] = useState('');
    const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const [jobsToken, setJobsToken] = useState(0);
    const [books, setBooks] = useState<AdminBook[] | null>(null);

    const load = useCallback(async () => {
        const f = await flags();
        if (f.success && f.data) {
            setCurrent(f.data);
            setMessage(f.data.maintenance.message);
        } else {
            setNotice({ kind: 'error', text: f.error ?? t('system.loadError') });
        }
        const b = await booksGet();
        if (b.success && b.data) setBooks(b.data.books);
        // One-shot loader plus an explicit Refresh (the service hook is a fresh object each render).
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    const fetcher = useCallback(
        (query: AdminListQuery) => actions(query),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
    );
    // The latest few; the whole trail, filtered and exportable, is /audit.
    const log = useAdminList<AdminActionRow>(fetcher, 10);

    useHeaderTools(
        t('system.title'),
        [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); log.refresh(); setJobsToken((n) => n + 1); } }],
        [load, log.refresh, t],
        t('system.subtitle'),
    );

    /**
     * The `run` of every button here. Errors are shown by ActionButton next to the
     * button that failed; success also lands as a notice at the top.
     */
    const save = (patch: Parameters<typeof setFlags>[0], done: string) => async (_typed: string, proof: string) => {
        setNotice(null);
        const res = await setFlags(patch, proof);
        if (res.success && res.data) {
            setCurrent(res.data);
            setNotice({ kind: 'success', text: done });
            log.refresh();
            // The maintenance bar in the chrome reads the flags on its own poll.
            announceFlagsChange();
        }
        return res;
    };

    const maintenanceOn = current?.maintenance.enabled === true;

    return (
        <div className="page">
            {notice ? <Notice kind={notice.kind}>{notice.text}</Notice> : null}

            <Card title={t('system.maintenanceTitle')}>
                <p>
                    {maintenanceOn
                        ? <Badge tone="danger">{t('system.maintenanceOnBadge')}</Badge>
                        : <Badge tone="success">{t('system.maintenanceOffBadge')}</Badge>}
                </p>
                <Field label={t('system.messageLabel')} htmlFor="maint-msg">
                    <input id="maint-msg" className="input" value={message} maxLength={255}
                        onChange={(e) => setMessage(e.target.value)} placeholder={t('system.messagePlaceholder')} />
                </Field>
                <div className="actionrow">
                    {/* Turning it ON asks for the password (the API's @RequireReauth);
                        turning it OFF never does -- reopening the platform must always be
                        one click from here. */}
                    <ActionButton
                        look="btn"
                        tone={maintenanceOn ? 'default' : 'danger'}
                        label={maintenanceOn ? t('system.turnOff') : t('system.turnOn')}
                        pendingLabel={t('system.saving')}
                        disabled={!current}
                        confirm={maintenanceOn ? undefined : {
                            title: t('system.turnOnConfirmTitle'),
                            body: t('system.turnOnConfirmBody'),
                            okLabel: t('system.turnOn'),
                        }}
                        reauth={!maintenanceOn}
                        run={save({ MaintenanceEnabled: maintenanceOn ? 0 : 1, MaintenanceMessage: message }, maintenanceOn ? t('system.turnedOff') : t('system.turnedOn'))}
                    />
                    <ActionButton
                        look="ghost"
                        label={t('system.saveMessage')}
                        pendingLabel={t('system.saving')}
                        disabled={!current || message === (current?.maintenance.message ?? '')}
                        disabledReason={t('system.messageUnchanged')}
                        run={save({ MaintenanceMessage: message }, t('system.messageSaved'))}
                    />
                </div>
            </Card>

            <Card title={t('system.books.title')}>
                <p className="table__muted">{t('system.books.hint')}</p>
                {!books ? null : (
                    <table className="table" data-testid="system-books">
                        <thead><tr><th>{t('system.books.book')}</th><th>{t('system.books.columns')}</th><th>{t('system.books.state')}</th><th /></tr></thead>
                        <tbody>
                            {books.map((b) => (
                                <tr key={b.Book} data-testid={`system-books-${b.Book}`}>
                                    <td><strong>{b.TitleHr}</strong><div className="table__muted">{b.Version}</div></td>
                                    <td>{b.Columns.map((c) => c.Hr).join(' · ')}<div className="table__muted">{b.BasisHr}</div></td>
                                    <td>{b.Confirmed ? <Badge tone="success">{t('system.books.confirmed')}</Badge> : <Badge tone="warning">{t('system.books.draft')}</Badge>}</td>
                                    <td>
                                        <ActionButton look="btn" testid={`system-books-${b.Book}-toggle`}
                                            label={b.Confirmed ? t('system.books.unconfirm') : t('system.books.confirm')}
                                            confirm={b.Confirmed ? undefined : { title: t('system.books.confirm'), body: t('system.books.confirmBody', { book: b.TitleHr, version: b.Version }), okLabel: t('system.books.confirm') }}
                                            reauth={!b.Confirmed}
                                            run={async (_typed: string, proof: string) => {
                                                const r = await bookConfirm(b.Book, !b.Confirmed, proof);
                                                if (r.success) { setNotice({ kind: 'success', text: b.Confirmed ? t('system.books.unconfirmed') : t('system.books.confirmedDone') }); void load(); log.refresh(); }
                                                return r;
                                            }} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Card>

            <JobsPanel refreshToken={jobsToken} onRan={log.refresh} />

            <Card title={t('system.latestTitle')}>
                <AuditTable
                    compact
                    rows={log.rows}
                    loading={log.loading}
                    error={log.error}
                    emptyMessage={t('system.latestEmpty')}
                />
                <p className="table__muted" style={{ marginTop: 10 }}>
                    <Link to="/audit">{t('system.wholeTrail')}</Link> — {t('system.wholeTrailNote', { count: log.total })}
                </p>
            </Card>
        </div>
    );
};
