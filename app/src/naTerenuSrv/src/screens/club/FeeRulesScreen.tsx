import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useFeesService, type ClubFeeRule } from '@library/services/feesService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { FeesNav, fromTo, ruleText } from './feesUi';
import { formatDay, fullName } from './membersUi';

/**
 * Članarine → Popusti i oslobođenja (/club/fees/rules; PLAN §4.3 step 2; task 12), for the treasurer and the
 * president: every member's discount, exemption and "another plan" in one list, with the reason, the plan and from -
 * to, and "Ukinite". A new one is entered on the member's card (Kartice članova). Sibling discounts are set by hand:
 * the app does not find siblings by itself.
 */
export const FeeRulesScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useFeesService();
    const clubID = club?.ClubID ?? 0;
    const [ended, setEnded] = useState(false);
    const [rules, setRules] = useState<ClubFeeRule[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.rules(clubID, ended);
        setLoading(false);
        if (r.success && r.data) { setRules(r.data.rules); setError(null); } else { setRules(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, ended]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('fees.rules.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    return (
        <div className="page" data-testid="fees-rules-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('fees.rules.title')} count={rules?.length} hint={t('fees.rules.hint')}
                actions={(
                    <label className="checkline">
                        <input type="checkbox" checked={ended} data-testid="fees-rules-ended" onChange={(e) => setEnded(e.target.checked)} /> {t('fees.rules.withEnded')}
                    </label>
                )}>
                {loading && !rules ? <Spinner /> : null}
                {rules && rules.length === 0 ? <EmptyState>{t('fees.rules.none')} <Link to="/club/fees/members">{t('fees.nav.cards')}</Link></EmptyState> : null}
                {rules && rules.length > 0 ? (
                    <table className="table" data-testid="fees-rules-table">
                        <thead><tr><th>{t('fees.col.member')}</th><th>{t('fees.rules.col.rule')}</th><th>{t('fees.col.plan')}</th><th>{t('fees.rules.col.when')}</th><th>{t('fees.rules.col.by')}</th><th /></tr></thead>
                        <tbody>
                            {rules.map((r) => (
                                <tr key={r.RuleID} data-testid={`fees-rule-row-${String(r.RuleID)}`} style={r.EndedAt ? { opacity: 0.6 } : undefined}>
                                    <td><Link to={`/club/fees/members/${String(r.MemberID)}`}>{fullName({ Name: r.Surname, Surname: r.Name })}</Link> <span className="table__muted">{r.MemberNo}</span></td>
                                    <td>{ruleText(t, r)}{r.ReasonText ? <div className="table__muted">{r.ReasonText}</div> : null}</td>
                                    <td>{r.PlanName ?? t('fees.rule.everyPlan')}</td>
                                    <td>{fromTo(t, r.FromDate, r.ToDate)}</td>
                                    <td className="table__muted">{r.ByName}, {formatDay(r.CreatedAt)}</td>
                                    <td>
                                        {r.EndedAt ? <Badge tone="neutral">{t('fees.rule.ended', { on: formatDay(r.EndedAt) })}</Badge> : (
                                            <ActionButton label={t('fees.rule.end')} tone="danger" look="ghost" testid={`fees-rule-end-${String(r.RuleID)}`}
                                                confirm={{ title: t('fees.rule.endTitle'), body: t('fees.rule.endBody'), okLabel: t('fees.rule.end') }}
                                                run={() => svc.ruleEnd(r.RuleID)} onDone={() => { void load(); }} />
                                        )}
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
