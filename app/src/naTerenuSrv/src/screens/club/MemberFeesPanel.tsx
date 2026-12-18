import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useFeesService, type ClubMemberFees } from '@library/services/feesService';
import { Badge, Panel } from '@/components/ui';
import { FeeStateBadge, money } from './feesUi';

/**
 * A member's page, the fees line (PLAN §2.1, §4.3 step 8; task 12): WHAT MY ROLE MAY KNOW. The secretary reads only
 * "duguje / ne duguje"; the president (and a treasurer who got here) the balance, with a link to the member card. The
 * API sends each role its own answer: this panel shows what arrived and decides nothing.
 */
export const MemberFeesPanel: React.FC<{ memberID: number }> = ({ memberID }) => {
    const { t } = useTranslation('srv');
    const svc = useFeesService();
    const [data, setData] = useState<ClubMemberFees | null>(null);

    useEffect(() => {
        let live = true;
        void svc.memberFees(memberID).then((r) => { if (live) setData(r.success && r.data ? r.data : null); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);

    if (!data) return null;
    return (
        <Panel title={t('fees.memberPanel.title')}>
            <div data-testid="member-fees-panel">
                {data.View === 'owes' ? (
                    <>
                        <span data-testid="member-fees-owes">{Number(data.state.Owes) === 1 ? <Badge tone="warning">{t('fees.memberPanel.owes')}</Badge> : <Badge tone="success">{t('fees.memberPanel.owesNot')}</Badge>}</span>
                        <p className="panel__hint">{t('fees.memberPanel.secretaryHint')}</p>
                    </>
                ) : null}
                {data.View === 'icon' ? <FeeStateBadge state={data.state.FeeState} testid="member-fees-state" /> : null}
                {data.View === 'card' ? (
                    <>
                        <FeeStateBadge state={data.state.FeeState} testid="member-fees-state" />{' '}
                        <span data-testid="member-fees-balance">{t('fees.memberPanel.balance', { amount: money(data.state.BalanceCents) })}</span>{' '}
                        <Link className="btn btn--ghost" to={`/club/fees/members/${String(memberID)}`} data-testid="member-fees-card">{t('fees.memberPanel.card')}</Link>
                    </>
                ) : null}
            </div>
        </Panel>
    );
};
