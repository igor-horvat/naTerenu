import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BrandMark } from '@/components/BrandMark';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeToggle } from '@/components/ThemeToggle';
import { klubLink } from '@/links';

// The landing's sections the nav jumps to. Written as `/#id` rather than `#id` so the links
// still work from the legal pages, where the target section is on another route.
const SECTIONS = ['features', 'how', 'faq', 'contact'] as const;

export const SiteHeader: React.FC = () => {
    const { t } = useTranslation();
    const { pathname, hash } = useLocation();
    const [open, setOpen] = useState(false);

    // The mobile nav is an overlay; leaving it open across a navigation would cover the page.
    useEffect(() => { setOpen(false); }, [pathname, hash]);

    return (
        <header className="sitehead">
            <div className="wrap sitehead__inner">
                <BrandMark />

                <button
                    type="button"
                    className="iconbtn navtoggle"
                    aria-expanded={open}
                    aria-controls="sitenav"
                    onClick={() => setOpen((v) => !v)}
                >
                    <span aria-hidden="true">☰</span>
                    <span>{t('web.nav.menu')}</span>
                </button>

                {/* `hidden` is toggled only for the mobile overlay; the desktop rule in
                    global.css ignores it because the element is laid out inline. */}
                <nav id="sitenav" className="sitenav" hidden={!open}>
                    {SECTIONS.map((id) => (
                        <Link key={id} className="sitenav__link" to={`/#${id}`}>
                            {t(`web.nav.${id}`)}
                        </Link>
                    ))}
                    {/* The clubs' console (klub.naterenu.app; dev links to dev: config.klubUrl). Never our admin's. */}
                    <a className="sitenav__link sitenav__link--klub" href={klubLink()} data-testid="site-klub-login">
                        {t('web.nav.klubLogin')}
                    </a>
                </nav>

                <div className="sitehead__tools">
                    <LanguageSwitcher />
                    <ThemeToggle />
                </div>
            </div>
        </header>
    );
};
