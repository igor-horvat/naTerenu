import React from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { Badge, type BadgeTone } from '@/components/ui';
import type { SubscriptionState } from '@/services/subscriptionsAdminService';

/** Pretplate's own small pieces (task 84): the sub-navigation, the state's badge, a day N days on. */
export const SubscriptionsNav: React.FC = () => {
    const { t } = useTranslation('srv');
    const link = (to: string, key: string) => (
        <NavLink end to={to} className={({ isActive }) => (isActive ? 'btn' : 'btn btn--ghost')} data-testid={`subs-nav-${key}`}>{t(`subscriptionsAdmin.nav.${key}`)}</NavLink>
    );
    return (
        <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {link('/admin/subscriptions', 'clubs')}
            {link('/admin/subscriptions/prices', 'prices')}
            {link('/admin/subscriptions/switch', 'switch')}
        </div>
    );
};

const TONE: Record<SubscriptionState, BadgeTone> = { none: 'neutral', free: 'primary', paid: 'success', soon: 'warning', late: 'danger', core: 'neutral' };
export const SubscriptionBadge: React.FC<{ state: SubscriptionState }> = ({ state }) => {
    const { t } = useTranslation('srv');
    return <Badge tone={TONE[state] ?? 'neutral'} title={t(`subscriptionsAdmin.stateHint.${state}`)}>{t(`subscriptionsAdmin.state.${state}`)}</Badge>;
};

/** Today in Zagreb, and days from it ('YYYY-MM-DD'). */
export const zagrebDay = (plus = 0): string => new Date(Date.now() + plus * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Zagreb' });
