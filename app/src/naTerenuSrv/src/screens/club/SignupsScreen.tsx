import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSignupService, type ClubSignupRequests, type SignupStatus } from '@library/services/signupService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { formatDay, fullName } from './membersUi';
import { SignupStatusBadge } from './signupUi';

/**
 * Upisi (/club/signups; PLAN §3.3 step 4; task 11), for the president and the secretary: the requests that came
 * through the club's sign-up form. An open one opens its page, where it is approved into a group, asked a question
 * or refused with a reason. The form itself ("Obrazac") and the consents overview ("Privole") are one click away.
 * The list carries no OIB. The API decides every one again.
 */
type Scope = 'open' | 'all';
const SCOPES: readonly Scope[] = ['open', 'all'];
// Spelled out, so the code scan sees every key.
const SCOPE_KEY: Record<Scope, string> = { open: 'signup.list.scope.open', all: 'signup.list.scope.all' };

export const SignupsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useSignupService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;

    const [scope, setScope] = useState<Scope>('open');
    const [data, setData] = useState<ClubSignupRequests | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.requestsList(clubID, scope);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, scope]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('menu.signups'), [
        { id: 'form', label: t('signup.list.toForm'), icon: '✎', onClick: () => navigate('/club/signups/form') },
        { id: 'consents', label: t('signup.list.toConsents'), icon: '☑', onClick: () => navigate('/club/signups/consents') },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const rows = data?.requests ?? [];

    return (
        <div className="page" data-testid="signups-screen">
            {club.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {club.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {club.Status === 'setup' ? <Notice kind="info">{t('signup.setupNote')}</Notice> : null}
            {error ? <Notice kind="error">{error}</Notice> : null}

            <Panel title={t('signup.list.title')} count={data ? rows.length : undefined} hint={t('signup.list.hint')}
                actions={(
                    <>
                        <Link className="btn btn--ghost" to="/club/signups/form" data-testid="signups-to-form">{t('signup.list.toForm')}</Link>
                        <Link className="btn btn--ghost" to="/club/signups/consents" data-testid="signups-to-consents">{t('signup.list.toConsents')}</Link>
                    </>
                )}>
                <div className="formstack">
                    <div className="chips" role="group" aria-label={t('signup.list.title')}>
                        {SCOPES.map((s) => (
                            <button key={s} type="button" className={`chip${scope === s ? ' chip--on' : ''}`} aria-pressed={scope === s}
                                data-testid={`signups-scope-${s}`} onClick={() => setScope(s)}>
                                {t(SCOPE_KEY[s])}{s === 'open' && data?.summary ? ` (${String(data.summary.Open)})` : ''}
                            </button>
                        ))}
                    </div>
                    {loading && !data ? <Spinner /> : null}
                    {data && rows.length === 0 ? <EmptyState>{scope === 'open' ? t('signup.list.noneOpen') : t('signup.list.none')}</EmptyState> : null}
                    {rows.length > 0 ? (
                        <table className="table" data-testid="signups-table">
                            <thead>
                                <tr>
                                    <th>{t('signup.col.who')}</th>
                                    <th>{t('signup.col.born')}</th>
                                    <th>{t('signup.col.group')}</th>
                                    <th>{t('signup.col.by')}</th>
                                    <th>{t('signup.col.sent')}</th>
                                    <th>{t('common.status')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.RequestID} data-testid={`signups-row-${String(r.RequestID)}`} data-status={r.Status}>
                                        <td>
                                            <Link to={`/club/signups/${String(r.RequestID)}`} data-testid={`signups-open-${String(r.RequestID)}`}>{fullName(r) || t('common.dash')}</Link>
                                            {r.Who === 'self' ? <span className="table__muted"> · {t('signup.who.self')}</span> : null}
                                        </td>
                                        <td>{formatDay(r.BirthDate) || t('common.dash')}</td>
                                        <td>{r.GroupName || <span className="table__muted">{t('signup.noGroup')}</span>}</td>
                                        <td>{r.ByName}</td>
                                        <td>{formatDateTime(r.CreatedAt)}</td>
                                        <td>
                                            <SignupStatusBadge status={r.Status as SignupStatus} />
                                            {r.Status === 'open' && r.HasQuestion === 1 ? (
                                                <> <Badge tone={r.HasAnswer === 1 ? 'primary' : 'neutral'}>{r.HasAnswer === 1 ? t('signup.list.answered') : t('signup.list.asked')}</Badge></>
                                            ) : null}
                                            {r.Status !== 'open' && r.DecidedByName ? <div className="table__muted">{r.DecidedByName}</div> : null}
                                        </td>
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
