import React from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, loadLanguage } from '@/i18n';

// HR | EN, as in the console's header: two languages need no dropdown.
export const LanguageSwitcher: React.FC = () => {
    const { t, i18n } = useTranslation();

    return (
        <div className="langswitch" role="group" aria-label={t('web.nav.language')}>
            {LANGUAGES.map((lang) => (
                <button
                    key={lang.code}
                    type="button"
                    className={`langswitch__btn${i18n.language === lang.code ? ' langswitch__btn--on' : ''}`}
                    aria-pressed={i18n.language === lang.code}
                    lang={lang.code}
                    onClick={() => { void loadLanguage(lang.code); }}
                >
                    {lang.label}
                </button>
            ))}
        </div>
    );
};
