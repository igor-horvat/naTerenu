import React from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/ui';

// What the app does for a club (task 04, PLAN §4): members and their parents, fees with slips
// and bank statement matching, the team's week, the paperwork every club must do. Only what
// the first version does.
const FEATURES = [
    { id: 'members', icon: '👥' },
    { id: 'parents', icon: '👨‍👩‍👧' },
    { id: 'fees', icon: '🧾' },
    { id: 'bank', icon: '🏦' },
    { id: 'week', icon: '📅' },
    { id: 'paperwork', icon: '📚' },
] as const;

export const Features: React.FC = () => {
    const { t } = useTranslation();

    return (
        <Section
            id="features"
            eyebrow={t('web.features.eyebrow')}
            title={t('web.features.title')}
            sub={t('web.features.sub')}
        >
            <div className="grid grid--3">
                {FEATURES.map((feature) => (
                    <article className="tile" key={feature.id}>
                        <div className="tile__icon" aria-hidden="true">{feature.icon}</div>
                        <h3 className="tile__title">{t(`web.features.${feature.id}.name`)}</h3>
                        <p className="tile__body">{t(`web.features.${feature.id}.body`)}</p>
                    </article>
                ))}
            </div>
        </Section>
    );
};
