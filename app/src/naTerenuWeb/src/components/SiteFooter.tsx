import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { APP_VERSION, config } from '@/environment';
import { BrandMark } from '@/components/BrandMark';
import { klubLink } from '@/links';
import { BRAND_NAME, CONTACT_EMAIL } from '@/site';

export const SiteFooter: React.FC = () => {
    const { t } = useTranslation();
    const year = new Date().getFullYear();

    return (
        <footer className="sitefoot">
            <div className="wrap">
                <div className="sitefoot__cols">
                    <div>
                        <BrandMark />
                        <p className="sitefoot__blurb" style={{ marginTop: 10 }}>
                            {t('web.footer.blurb')}
                        </p>
                    </div>

                    <div>
                        <div className="sitefoot__title">{t('web.footer.clubs')}</div>
                        <div className="sitefoot__links">
                            <Link to="/#features">{t('web.nav.features')}</Link>
                            <Link to="/#how">{t('web.nav.how')}</Link>
                            <Link to="/#faq">{t('web.nav.faq')}</Link>
                            <Link to="/#contact">{t('web.nav.contact')}</Link>
                            <a href={klubLink()} data-testid="site-footer-klub-login">{t('web.nav.klubLogin')}</a>
                        </div>
                    </div>

                    <div>
                        <div className="sitefoot__title">{t('web.footer.legal')}</div>
                        <div className="sitefoot__links">
                            <Link to="/terms">{t('web.footer.terms')}</Link>
                            <Link to="/privacy">{t('web.footer.privacy')}</Link>
                            <Link to="/cookies">{t('web.footer.cookies')}</Link>
                            <Link to="/dpa">{t('web.footer.dpa')}</Link>
                            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                        </div>
                    </div>
                </div>

                <div className="sitefoot__bottom">
                    <span>© {year} {BRAND_NAME}</span>
                    {/* Build identity, so a support reply can ask "what does the footer say". */}
                    <span>v{APP_VERSION}{config.name === 'production' ? '' : ` · ${config.name}`}</span>
                </div>
            </div>
        </footer>
    );
};
