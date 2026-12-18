import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMembersService, type MemberRow } from '@library/services/membersService';
import { useHeaderTools } from '@/components/AppShell';
import { EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { FeeStateBadge, FeesNav, money } from './feesUi';
import { fullName } from './membersUi';

/**
 * Članarine → Kartice članova (/club/fees/members; PLAN §4.3 step 7; task 12): the members as the treasurer sees them
 * -- the number, the name, the groups, whether they owe and the balance -- each opening THE MEMBER CARD, where a
 * discount, an exemption, an opening balance and a charge by hand are entered. The list is the API's members list:
 * the treasurer's rows carry the fee state and the balance; the president's (who also reads the whole record) only
 * "owes", so the balance column shows what arrived.
 */
type Only = 'all' | 'owes';

export const FeeCardsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useMembersService();
    const clubID = club?.ClubID ?? 0;

    const [search, setSearch] = useState('');
    const [applied, setApplied] = useState('');
    const [only, setOnly] = useState<Only>('all');
    const [rows, setRows] = useState<MemberRow[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.list(clubID, { Search: applied, Status: 'all' });
        setLoading(false);
        if (r.success && r.data) { setRows(r.data.members); setError(null); } else { setRows(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, applied]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => {
        const id = window.setTimeout(() => setApplied(search.trim()), 350);
        return () => window.clearTimeout(id);
    }, [search]);

    useHeaderTools(t('fees.cards.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const owes = (m: MemberRow): boolean => (m.FeeState !== undefined ? m.FeeState !== 'ok' : Number(m.Owes) === 1);
    const shown = (rows ?? []).filter((m) => only === 'all' || owes(m));

    return (
        <div className="page" data-testid="fees-cards-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('fees.cards.title')} count={rows ? shown.length : undefined} hint={t('fees.cards.hint')}>
                <div className="formstack">
                    <div className="formrow">
                        <Field label={t('fees.cards.search')} htmlFor="cards-search">
                            <input id="cards-search" className="input" value={search} data-testid="fees-cards-search" onChange={(e) => setSearch(e.target.value)} />
                        </Field>
                        <div className="chips" role="group">
                            <button type="button" className={`chip${only === 'all' ? ' chip--on' : ''}`} aria-pressed={only === 'all'} data-testid="fees-cards-all" onClick={() => setOnly('all')}>{t('fees.cards.all')}</button>
                            <button type="button" className={`chip${only === 'owes' ? ' chip--on' : ''}`} aria-pressed={only === 'owes'} data-testid="fees-cards-owes" onClick={() => setOnly('owes')}>{t('fees.cards.onlyOwes')}</button>
                        </div>
                    </div>
                    {loading && !rows ? <Spinner /> : null}
                    {rows && shown.length === 0 ? <EmptyState>{t('fees.cards.none')}</EmptyState> : null}
                    {rows && shown.length > 0 ? (
                        <table className="table" data-testid="fees-cards-table">
                            <thead><tr><th>{t('fees.col.no')}</th><th>{t('fees.col.member')}</th><th>{t('fees.col.groups')}</th><th>{t('fees.col.state')}</th><th>{t('fees.col.balance')}</th><th /></tr></thead>
                            <tbody>
                                {shown.map((m) => (
                                    <tr key={m.MemberID} data-testid={`fees-card-row-${String(m.MemberID)}`} style={m.LeftDate ? { opacity: 0.6 } : undefined}>
                                        <td>{m.MemberNo}</td>
                                        <td><Link to={`/club/fees/members/${String(m.MemberID)}`}>{fullName({ Name: m.Surname, Surname: m.Name })}</Link>{m.LeftDate ? <> <span className="table__muted">{t('fees.cards.left')}</span></> : null}</td>
                                        <td>{m.Groups || t('common.dash')}</td>
                                        <td><FeeStateBadge state={m.FeeState ?? (owes(m) ? 'warn' : 'ok')} testid={`fees-card-state-${String(m.MemberID)}`} /></td>
                                        <td data-testid={`fees-card-balance-${String(m.MemberID)}`}>{m.BalanceCents !== undefined ? money(m.BalanceCents) : t('common.dash')}</td>
                                        <td><Link className="btn btn--ghost" to={`/club/fees/members/${String(m.MemberID)}`} data-testid={`fees-card-open-${String(m.MemberID)}`}>{t('fees.cards.open')}</Link></td>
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
