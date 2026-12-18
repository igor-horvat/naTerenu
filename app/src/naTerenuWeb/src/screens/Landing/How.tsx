import React from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/ui';

// How a club starts (PLAN §3.1, shortened for a board): the request, the agreement, the
// setup with the import, then the parents are invited.
const STEPS = ['request', 'agreement', 'setup', 'live'] as const;

export const How: React.FC = () => {
    const { t } = useTranslation();

    return (
        <Section
            id="how"
            tint
            eyebrow={t('web.how.eyebrow')}
            title={t('web.how.title')}
            sub={t('web.how.sub')}
        >
            <ol className="steps">
                {STEPS.map((step) => (
                    <li className="steps__item" key={step}>
                        <h3 className="steps__title">{t(`web.how.${step}.name`)}</h3>
                        <p className="steps__body">{t(`web.how.${step}.body`)}</p>
                    </li>
                ))}
            </ol>
        </Section>
    );
};
