import React from 'react';
import { useTranslation } from 'react-i18next';
import { useHeaderToolbar } from './HeaderToolbarContext';
import { GlobalSearch } from './GlobalSearch';
import { useClub } from '@/providers/ClubProvider';
import { CONSOLE_LANGS, loadLanguage } from '@/i18n';

// The header bar. It knows nothing about any particular screen: the title and the
// tool buttons come from whatever the active screen published via useHeaderTools.

interface HeaderProps {
    collapsed: boolean;
    onToggleSidebar: () => void;
}

export const Header: React.FC<HeaderProps> = ({ collapsed, onToggleSidebar }) => {
    const { t, i18n } = useTranslation('srv');
    const { title, subtitle, tools } = useHeaderToolbar();
    const { clubs, club, select } = useClub();

    return (
        <header className="header">
            <button
                type="button"
                className="iconbtn"
                onClick={onToggleSidebar}
                aria-expanded={!collapsed}
                aria-label={collapsed ? t('shell.expandMenu') : t('shell.collapseMenu')}
                title={collapsed ? t('shell.expandMenu') : t('shell.collapseMenu')}
            >
                <span className="iconbtn__icon" aria-hidden="true">☰</span>
            </button>

            <div style={{ minWidth: 0 }}>
                <div className="header__title">{title}</div>
                {subtitle ? <div className="header__subtitle">{subtitle}</div> : null}
            </div>

            <div className="header__spacer" />

            {/* The club switcher (PLAN §2.5): the clubs where I hold a board role. */}
            {clubs.length > 0 && club ? (
                <select
                    className="input input--select header__club"
                    value={club.ClubID}
                    onChange={(e) => select(Number(e.target.value))}
                    aria-label={t('shell.clubSwitcher')}
                    title={t('shell.clubSwitcher')}
                    data-testid="club-switcher"
                >
                    {clubs.map((c) => (
                        <option key={c.ClubID} value={c.ClubID}>
                            {c.ShortName}{c.City ? ` · ${c.City}` : ''}{c.Status !== 'active' ? ` (${t(`clubStatus.${c.Status}`)})` : ''}
                        </option>
                    ))}
                </select>
            ) : null}

            <GlobalSearch />

            <div className="header__lang" role="group" aria-label={t('shell.language')}>
                {CONSOLE_LANGS.map((lang) => (
                    <button
                        key={lang}
                        type="button"
                        className={`linkbtn${i18n.language === lang ? ' linkbtn--active' : ''}`}
                        onClick={() => { void loadLanguage(lang); }}
                        aria-pressed={i18n.language === lang}
                        title={t(`shell.lang.${lang}`)}
                    >
                        {lang.toUpperCase()}
                    </button>
                ))}
            </div>

            <div className="header__tools" role="toolbar" aria-label={t('shell.screenActions')}>
                {tools.map((tool) => (
                    <button
                        key={tool.id}
                        type="button"
                        className={`iconbtn${tool.primary ? ' iconbtn--primary' : ''}`}
                        onClick={tool.onClick}
                        disabled={tool.disabled}
                        title={tool.title ?? tool.label}
                    >
                        {tool.icon ? <span className="iconbtn__icon" aria-hidden="true">{tool.icon}</span> : null}
                        <span>{tool.label}</span>
                    </button>
                ))}
            </div>
        </header>
    );
};
