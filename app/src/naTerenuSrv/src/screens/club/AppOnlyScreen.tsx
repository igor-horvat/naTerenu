import React from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Notice, Spinner } from '@/components/ui';
import { landingPath } from '@/navigation/menu';
import { useAuth } from '@/providers/AuthProvider';
import { useClub } from '@/providers/ClubProvider';
import { CONSOLE_LANGS, loadLanguage } from '@/i18n';

/**
 * A coach or a team manager who signs in to the console (PLAN §2.2: "the phone is for the week, the console is for the
 * paperwork"): a plain page that says the console is for the club's board and that their work is in the app. No menu,
 * no club data. Signing out is the only action.
 */
export const AppOnlyScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { isAuthenticated, isLoading, logout, user } = useAuth();
    const { loading, access, appOnly } = useClub();

    if (isLoading || (isAuthenticated && loading)) return <Spinner label={t('common.loading')} />;
    if (!isAuthenticated) return <Navigate to="/login" replace />;
    // Somebody with a board role (or our admin) has no business here.
    if (access.club || access.platform) return <Navigate to={landingPath(access)} replace />;
    if (!appOnly) return <Navigate to="/login" replace state={{ notAllowed: true }} />;

    return (
        <div className="solo" data-testid="app-only">
            <div className="card solo__card">
                <h1 className="solo__title">{t('appOnly.title')}</h1>
                <p>{t('appOnly.body')}</p>
                <Notice kind="info">{t('appOnly.where')}</Notice>
                <p className="table__muted">{t('appOnly.signedInAs', { email: user?.email ?? '' })}</p>
                <div className="actionrow">
                    <button type="button" className="btn" onClick={logout}>{t('shell.signOut')}</button>
                    {CONSOLE_LANGS.filter((l) => l !== i18n.language).map((lang) => (
                        <button key={lang} type="button" className="btn btn--ghost" onClick={() => { void loadLanguage(lang); }}>
                            {t(`shell.lang.${lang}`)}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};
