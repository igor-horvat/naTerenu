import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useClubAnnouncementsService, type ClubAnnouncementsList } from '@library/services/clubAnnouncementsService';
import { useHeaderTools } from '@/components/AppShell';
import { EmptyState, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { AUDIENCE_KEY, AnnouncementMarks, ROLE_KEY, SCOPE_KEY } from './announcementsUi';

/**
 * Obavijesti (/club/announcements; PLAN §4.10, §2.5; task 19), for the president and the secretary: every announcement of the
 * club (a coach writes theirs in the app), with whom it went to, how many opened it and how many got it by mail; "Nova
 * obavijest" opens the form with the audience picker; a row opens the announcement with its "seen by". The API decides who
 * sees what (ClubAnnouncementsList: the board every one).
 */
export const ClubAnnouncementsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useClubAnnouncementsService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;
    const [q, setQ] = useState('');
    const [data, setData] = useState<ClubAnnouncementsList | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.clubList(clubID, q, 200, 0);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, q]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('menu.announcements_club'), [
        { id: 'new', label: t('clubAnn.list.new'), icon: '✚', onClick: () => navigate('/club/announcements/new'), disabled: data?.access.CanWrite !== 1 },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, data, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const rows = data?.announcements ?? [];
    return (
        <div className="page" data-testid="announcements-screen">
            {club.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {club.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {club.Status === 'setup' ? <Notice kind="info">{t('clubAnn.setupNote')}</Notice> : null}
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('clubAnn.list.title')} count={data ? data.total : undefined} hint={t('clubAnn.list.hint')}
                actions={data?.access.CanWrite === 1 ? <Link className="btn" to="/club/announcements/new" data-testid="announcements-new">{t('clubAnn.list.new')}</Link> : null}>
                <div className="formstack">
                    <input className="input" type="search" value={q} placeholder={t('clubAnn.list.search')} data-testid="announcements-search"
                        onChange={(e) => setQ(e.target.value)} />
                    {loading && !data ? <Spinner /> : null}
                    {data && rows.length === 0 ? <EmptyState>{t('clubAnn.list.none')}</EmptyState> : null}
                    {rows.length > 0 ? (
                        <table className="table" data-testid="announcements-table">
                            <thead>
                                <tr>
                                    <th>{t('clubAnn.col.title')}</th>
                                    <th>{t('clubAnn.col.to')}</th>
                                    <th>{t('clubAnn.col.by')}</th>
                                    <th>{t('clubAnn.col.sent')}</th>
                                    <th>{t('clubAnn.col.seen')}</th>
                                    <th>{t('clubAnn.col.mailed')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((a) => (
                                    <tr key={a.AnnouncementID} data-testid={`announcements-row-${String(a.AnnouncementID)}`}>
                                        <td>
                                            <Link to={`/club/announcements/${String(a.AnnouncementID)}`} data-testid={`announcements-open-${String(a.AnnouncementID)}`}>{a.Title}</Link>
                                            <AnnouncementMarks important={a.IsImportant} corrected={a.CorrectedAt} withdrawn={a.WithdrawnAt} when={formatDateTime} />
                                            {a.Files > 0 ? <span className="table__muted"> · 📎 {String(a.Files)}</span> : null}
                                        </td>
                                        <td>
                                            {a.Targets || t(SCOPE_KEY[a.Scope])}
                                            <div className="table__muted">
                                                {(['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'] as const).filter((k) => a[k] === 1).map((k) => t(AUDIENCE_KEY[k])).join(', ')}
                                            </div>
                                        </td>
                                        <td>{a.AuthorName}<div className="table__muted">{ROLE_KEY[a.AuthorRole] ? t(ROLE_KEY[a.AuthorRole]) : a.AuthorRole}</div></td>
                                        <td>{formatDateTime(a.SentAt)}</td>
                                        <td data-testid={`announcements-seen-${String(a.AnnouncementID)}`}>{`${String(a.Seen)} / ${String(a.Recipients)}`}</td>
                                        <td>{String(a.Mailed)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : null}
                </div>
            </Panel>
        </div>
    );
};
