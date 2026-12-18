import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMembersService, type MemberRequestsList } from '@library/services/membersService';
import { useHeaderTools } from '@/components/AppShell';
import { Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { RequestsTable } from './claimsUi';

/**
 * Članovi → Zahtjevi roditelja (/club/members/requests; PLAN §3.2; task 10), for the president and the secretary:
 * what guardians and members asked the club for -- a CORRECTION of a statutory field (name, surname, OIB, date of
 * birth: old → new) or LEAVING the club. Open ones are accepted or refused here; "all" also lists the decided ones
 * with who decided and why. Accepting a correction writes it into the member's record and its log; accepting a
 * "leave" marks the member as left on the day the club sets. The API decides every one again.
 */
type Scope = 'open' | 'all';
const SCOPES: readonly Scope[] = ['open', 'all'];
// Spelled out, so the code scan sees every key.
const SCOPE_KEY: Record<Scope, string> = { open: 'claims.requests.scope.open', all: 'claims.requests.scope.all' };

export const MemberRequestsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useMembersService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;

    const [scope, setScope] = useState<Scope>('open');
    const [data, setData] = useState<MemberRequestsList | null>(null);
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

    useHeaderTools(t('claims.requests.title'), [
        { id: 'back', label: t('members.page.back'), icon: '‹', onClick: () => navigate('/club/members') },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const frozen = club.Status === 'closed' || club.Status === 'paused';
    const rows = data?.requests ?? [];

    return (
        <div className="page" data-testid="requests-screen">
            {club.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {club.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {error ? <Notice kind="error">{error}</Notice> : null}

            <Panel title={t('claims.requests.title')} count={data ? rows.length : undefined} hint={t('claims.requests.hint')}>
                <div className="formstack">
                    <div className="chips" role="group" aria-label={t('claims.requests.title')} data-testid="requests-scope">
                        {SCOPES.map((s) => (
                            <button key={s} type="button" className={`chip${scope === s ? ' chip--on' : ''}`} aria-pressed={scope === s}
                                data-testid={`requests-scope-${s}`} onClick={() => setScope(s)}>
                                {t(SCOPE_KEY[s])}
                                {s === 'open' && data?.summary ? ` (${String(data.summary.Open)})` : ''}
                            </button>
                        ))}
                    </div>
                    {loading && !data ? <Spinner /> : null}
                    {data ? (
                        <RequestsTable
                            rows={rows}
                            showMember
                            canDecide={!frozen}
                            emptyMessage={scope === 'open' ? t('claims.requests.noneOpen') : t('claims.requests.none')}
                            onDone={() => { void load(); }}
                        />
                    ) : null}
                </div>
            </Panel>
        </div>
    );
};
