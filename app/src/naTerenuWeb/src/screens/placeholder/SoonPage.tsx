import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/** A page a later task builds: says so plainly, and leads back to the landing. */
export const SoonPage: React.FC<{ icon: string; title: string; body: string; testId: string }> = ({ icon, title, body, testId }) => {
    const { t } = useTranslation();
    return (
        <div className="soon" data-testid={testId}>
            <span className="soon__icon" aria-hidden="true">{icon}</span>
            <h1 className="soon__title">{title}</h1>
            <p className="soon__body">{body}</p>
            <Link className="btn btn--ghost" to="/">{t('web.auth.backToSite')}</Link>
        </div>
    );
};
