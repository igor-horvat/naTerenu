import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/providers/AuthProvider';
import { useClub } from '@/providers/ClubProvider';
import { MENU_SECTION_KEY, menuLabelKey, visibleMenu, type MenuAudience, type MenuEntry } from '@/navigation/menu';
import { IS_KLUB } from '@/environment/console';
import { useTheme, THEME_SYSTEM, THEME_DARK, THEME_LIGHT } from '@/theme/ThemeProvider';
import { isReadOnly, setReadOnly, subscribeReadOnly } from '@/utils/readOnly';

// Left navigation. Collapses to an icon rail, either because the user asked
// (the toggle in the header) or because the viewport is too narrow — see the
// max-width rule in theme/global.css.

const THEME_CYCLE = [THEME_SYSTEM, THEME_DARK, THEME_LIGHT] as const;
const THEME_LABEL_KEY: Record<number, string> = {
    [THEME_SYSTEM]: 'shell.theme.system',
    [THEME_DARK]: 'shell.theme.dark',
    [THEME_LIGHT]: 'shell.theme.light',
};

/** The sidebar's sections, in order: the club (the board; klub), our admin, the platform (admin). A build shows its own only. */
const SECTIONS: Array<{ id: MenuAudience; audiences: MenuAudience[] }> = [
    { id: 'club', audiences: ['club'] },
    { id: 'ourAdmin', audiences: ['ourAdmin'] },
    { id: 'platform', audiences: ['platform'] },
];
const THEME_ICON: Record<number, string> = {
    [THEME_SYSTEM]: '◐',
    [THEME_DARK]: '☾',
    [THEME_LIGHT]: '☀',
};

export const Sidebar: React.FC<{ collapsed: boolean }> = ({ collapsed }) => {
    const { t } = useTranslation('srv');
    const { user, logout } = useAuth();
    const { access, club } = useClub();
    const entries = visibleMenu(access);
    const { themeID, setThemeID } = useTheme();
    const [readOnly, setReadOnlyState] = useState(isReadOnly);
    useEffect(() => subscribeReadOnly(() => setReadOnlyState(isReadOnly())), []);

    const displayName = [user?.name, user?.surname].filter(Boolean).join(' ') || user?.email || '—';

    const nextTheme = () => {
        const i = THEME_CYCLE.indexOf(themeID as typeof THEME_CYCLE[number]);
        setThemeID(THEME_CYCLE[(i + 1) % THEME_CYCLE.length]);
    };

    return (
        <nav className="sidebar" aria-label={t('shell.mainNav')}>
            {/* The brand line says which console this is (task 75): "Na Terenu za klubove" / "Na Terenu · administracija". */}
            <div className="sidebar__brand">
                <span className="sidebar__mark" aria-hidden="true">NT</span>
                <span className="sidebar__title" data-testid="brand-line">{t(IS_KLUB ? 'klubBrand.title' : 'staffBrand.title')}</span>
            </div>

            <div className="sidebar__nav">
                {SECTIONS.map((section) => {
                    const list = entries.filter((e) => section.audiences.includes(e.audience));
                    if (list.length === 0) return null;
                    const heading = section.id === 'club' && club ? club.ShortName : t(MENU_SECTION_KEY[section.id]);
                    return (
                        <div key={section.id} className="sidebar__section">
                            {collapsed ? null : <div className="sidebar__sectiontitle" title={heading}>{heading}</div>}
                            {list.map((entry: MenuEntry) => {
                                const label = t(menuLabelKey(entry));
                                return (
                                    <NavLink
                                        key={entry.key}
                                        to={entry.path}
                                        data-testid={`nav-${entry.key}`}
                                        title={collapsed ? label : entry.task ? t('menu.comesWithTask', { task: entry.task }) : undefined}
                                        className={({ isActive }) => `navitem${isActive ? ' navitem--active' : ''}${entry.task ? ' navitem--later' : ''}`}
                                    >
                                        <span className="navitem__icon" aria-hidden="true">{entry.icon}</span>
                                        <span className="navitem__label">{label}</span>
                                    </NavLink>
                                );
                            })}
                        </div>
                    );
                })}
            </div>

            <div className="sidebar__footer">
                <div className="sidebar__user">
                    <div className="sidebar__username" title={displayName}>{displayName}</div>
                    <div className="sidebar__useremail" title={user?.email}>{user?.email}</div>
                </div>

                <button
                    type="button"
                    className={`navitem${readOnly ? ' navitem--readonly' : ''}`}
                    onClick={() => setReadOnly(!readOnly)}
                    title={readOnly ? t('shell.readOnlyOnHint') : t('shell.readOnlyOffHint')}
                >
                    <span className="navitem__icon" aria-hidden="true">{readOnly ? '🔒' : '🔓'}</span>
                    <span className="navitem__label">{readOnly ? t('shell.readOnlyOn') : t('shell.readOnlyOff')}</span>
                </button>

                <button
                    type="button"
                    className="navitem"
                    onClick={nextTheme}
                    title={t('shell.themeHint', { theme: t(THEME_LABEL_KEY[themeID]) })}
                >
                    <span className="navitem__icon" aria-hidden="true">{THEME_ICON[themeID]}</span>
                    <span className="navitem__label">{t('shell.themeLabel', { theme: t(THEME_LABEL_KEY[themeID]) })}</span>
                </button>

                <button
                    type="button"
                    className="navitem"
                    onClick={logout}
                    title={collapsed ? t('shell.signOut') : undefined}
                >
                    <span className="navitem__icon" aria-hidden="true">⏻</span>
                    <span className="navitem__label">{t('shell.signOut')}</span>
                </button>
            </div>
        </nav>
    );
};
