import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { isAdminRole, useAuth } from '@/providers/AuthProvider';
import { IS_KLUB } from '@/environment/console';
import { useClub } from '@/providers/ClubProvider';
import { MENU, canSee, landingPath, type MenuAudience } from '@/navigation/menu';
import { Spinner } from './ui';

// Route guards. A convenience, not the security boundary: the API's RolesGuard and the
// procs (a role per (user, club), PLAN §2.1) refuse everything these let through by
// mistake. They keep a browser out of screens that would only show refusals, and
// remember where it was headed so signing in continues the journey.

/**
 * Signed in, and allowed in THIS console at all (task 75): on klub a board role in a club, on admin Users.Role <= 1. The
 * sign-in already refused the rest (AuthProvider.login); this holds a STORED session to the same rule -- one from before a
 * role was taken away, or one this host kept from before the split -- and sends it back to /login, which signs it out and
 * says why (the way to the other console included).
 */
export const RequireConsole: React.FC = () => {
    const { t } = useTranslation('srv');
    const { isAuthenticated, isLoading, user } = useAuth();
    const { loading, access, appOnly } = useClub();
    const location = useLocation();

    // Still restoring a stored session, or still reading GET /clubs -- deciding now
    // would bounce a signed-in president to /login on every refresh.
    if (isLoading || (isAuthenticated && loading)) return <Spinner label={t('common.loading')} />;
    if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    if (IS_KLUB && !access.club) {
        // A coach or a team manager: the console is for the board (PLAN §2.2). They get a page that says so.
        if (appOnly) return <Navigate to="/app-only" replace />;
        return <Navigate to="/login" replace state={{ notAllowed: true, goTo: isAdminRole(user?.role) ? 'staff' : undefined }} />;
    }
    if (!IS_KLUB && !access.platform) return <Navigate to="/login" replace state={{ notAllowed: true, goTo: 'klub' }} />;
    return <Outlet />;
};

/** One part of the menu (navigation/menu.ts): a person without it lands on their own first screen. */
export const RequireAudience: React.FC<{ audience: MenuAudience }> = ({ audience }) => {
    const { access } = useClub();
    const location = useLocation();
    // A club entry is per role: the path's own entry decides (a treasurer typing /club/roles lands at home).
    const entry = MENU.find((e) => e.audience === audience && (location.pathname === e.path || location.pathname.startsWith(`${e.path}/`)));
    if (!canSee(entry ?? { audience }, access)) return <Navigate to={landingPath(access)} replace />;
    return <Outlet />;
};

/** The index route: the person's own first screen. */
export const LandingRedirect: React.FC = () => {
    const { access } = useClub();
    return <Navigate to={landingPath(access)} replace />;
};
