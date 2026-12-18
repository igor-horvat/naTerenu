import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Placeholder } from '@/components/ui';
import { clubRequestLink } from '@/links';

// For club boards, not parents: a parent arrives by the club's invitation, never through this
// page. So the call to action is "Prijavite klub" (the club request, PLAN §3.1 step 1; an
// e-mail until task 07 builds it: src/site.ts), not a store button.
export const Hero: React.FC = () => {
    const { t } = useTranslation();

    return (
        <section className="hero">
            <div className="wrap hero__grid">
                <div>
                    <div className="section__eyebrow">{t('web.hero.eyebrow')}</div>
                    <h1 className="hero__title">{t('web.hero.title')}</h1>
                    <p className="hero__sub">{t('web.hero.sub')}</p>

                    <div className="hero__cta">
                        <a className="btn btn--lg" href={clubRequestLink()} data-testid="club-request">{t('web.hero.ctaRequest')}</a>
                        <Link className="btn btn--lg btn--ghost" to="/#features">{t('web.hero.ctaFeatures')}</Link>
                    </div>

                    <p className="hero__note">{t('web.hero.note')}</p>
                </div>

                <Placeholder
                    shape="phone"
                    label={t('web.placeholder.heroShot')}
                    hint={t('web.placeholder.hint')}
                />
            </div>
        </section>
    );
};
