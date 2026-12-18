import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useGlasService, type ClubPollRow } from '@library/services/glasService';
import { useHeaderTools } from '@/components/AppShell';
import { EmptyState, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { AUDIENCE_KEY, ROLE_KEY, SCOPE_KEY } from './announcementsUi';
import { GlasNav, PollNotice, PollStateBadge, RESULTS_KEY } from './glasUi';

/**
 * Ankete i odluke › Ankete (/club/polls; PLAN §4.15 "Polls", §2.5; task 24), for the president and the secretary: every poll of the
 * club (a coach asks theirs in the app), whom it asked, how many answered, open or closed; "Nova anketa" opens the form; a row
 * opens the poll with its results. THE ADVISORY NOTICE on top. The API decides who sees what (ClubPollsList).
 */
export const PollsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useGlasService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;
    const [rows, setRows] = useState<ClubPollRow[] | null>(null);
    const [canAsk, setCanAsk] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.clubList(clubID);
        setLoading(false);
        if (r.success && r.data) { setRows(r.data.polls); setCanAsk(r.data.access.CanAsk === 1); setError(null); } else { setRows(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('menu.polls'), [
        { id: 'new', label: t('glas.polls.new'), icon: '✚', onClick: () => navigate('/club/polls/new'), disabled: !canAsk },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, canAsk, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    return (
        <div className="page" data-testid="polls-screen">
            <GlasNav />
            <PollNotice />
            {club.Status === 'setup' ? <Notice kind="info">{t('glas.polls.setupNote')}</Notice> : null}
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('glas.polls.title')} count={rows ? rows.length : undefined} hint={t('glas.polls.hint')}
                actions={canAsk ? <Link className="btn" to="/club/polls/new" data-testid="polls-new">{t('glas.polls.new')}</Link> : null}>
                {loading && !rows ? <Spinner /> : null}
                {rows && rows.length === 0 ? <EmptyState>{t('glas.polls.none')}</EmptyState> : null}
                {rows && rows.length > 0 ? (
                    <table className="table" data-testid="polls-table">
                        <thead>
                            <tr>
                                <th>{t('glas.col.question')}</th>
                                <th>{t('glas.col.to')}</th>
                                <th>{t('glas.col.by')}</th>
                                <th>{t('glas.col.closes')}</th>
                                <th>{t('glas.col.answered')}</th>
                                <th>{t('glas.col.state')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((p) => (
                                <tr key={p.PollID} data-testid={`polls-row-${String(p.PollID)}`}>
                                    <td>
                                        <Link to={`/club/polls/${String(p.PollID)}`} data-testid={`polls-open-${String(p.PollID)}`}>{p.Question}</Link>
                                        <div className="table__muted">
                                            {[p.Anonymous === 1 ? t('glas.mode.anonymous') : t('glas.mode.named'), p.Multiple === 1 ? t('glas.mode.multiple') : t('glas.mode.single'),
                                                t(RESULTS_KEY[p.ResultsWhen])].join(' · ')}
                                        </div>
                                    </td>
                                    <td>
                                        {p.Targets || t(SCOPE_KEY[p.Scope as keyof typeof SCOPE_KEY] ?? 'clubAnn.scope.club')}
                                        <div className="table__muted">
                                            {(['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'] as const).filter((k) => p[k] === 1).map((k) => t(AUDIENCE_KEY[k])).join(', ')}
                                        </div>
                                    </td>
                                    <td>{p.AuthorName}<div className="table__muted">{ROLE_KEY[p.AuthorRole] ? t(ROLE_KEY[p.AuthorRole]) : p.AuthorRole}</div></td>
                                    <td>{formatDateTime(p.ClosedAt ?? p.ClosesAt)}</td>
                                    <td data-testid={`polls-answered-${String(p.PollID)}`}>{`${String(p.Answered)} / ${String(p.Recipients)}`}</td>
                                    <td><PollStateBadge closed={p.IsClosed} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : null}
            </Panel>
        </div>
    );
};
