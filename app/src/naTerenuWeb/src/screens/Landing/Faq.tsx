import React from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/ui';

// <details>/<summary> rather than a JS accordion: open by keyboard, found by the browser's
// in-page search, no state. The questions a board asks first; no prices (PLAN §2.6).
const QUESTIONS = ['who', 'parents', 'excel', 'data', 'invoices', 'devices'] as const;

export const Faq: React.FC = () => {
    const { t } = useTranslation();

    return (
        <Section
            id="faq"
            eyebrow={t('web.faq.eyebrow')}
            title={t('web.faq.title')}
        >
            <div className="faq">
                {QUESTIONS.map((question) => (
                    <details className="faq__item" key={question}>
                        <summary className="faq__q">{t(`web.faq.${question}.q`)}</summary>
                        <p className="faq__a">{t(`web.faq.${question}.a`)}</p>
                    </details>
                ))}
            </div>
        </Section>
    );
};
