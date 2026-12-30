import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Notice } from '@/components/ui';
import { planFeatureOf } from '@/navigation/menu';
import { useClub } from '@/providers/ClubProvider';

/**
 * ABOVE A PAGE WHOSE FEATURE TAKES NOTHING NEW NOW (task 84, PLAN §4.29; GET /clubs `readOnly`): everything is seen and exported; a new entry is
 * refused by the API (117401, 117403). One place for every page of klub, by the page's path (navigation/menu.ts planFeatureOf). Paket kluba
 * is linked for whom it opens. Never drawn in our console, which reads no club.
 */
export const PlanBar: React.FC = () => {
    const { t } = useTranslation('srv');
    const { pathname } = useLocation();
    const { readOnly, isPresident, isTreasurer } = useClub();
    const feature = planFeatureOf(pathname);
    if (!feature || !readOnly.includes(feature)) return null;
    return (
        <div data-testid="plan-readonly" style={{ marginBottom: 16 }}>
            <Notice kind="warning">
                {t('clubPlan.readOnlyBar')}{' '}
                {isPresident || isTreasurer ? <Link to="/club/plan">{t('clubPlan.open')}</Link> : t('clubPlan.askBoard')}
            </Notice>
        </div>
    );
};
