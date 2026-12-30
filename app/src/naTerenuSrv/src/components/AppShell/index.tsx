import React, { useCallback, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { EnvBanner } from './EnvBanner';
import { MaintenanceBar } from './MaintenanceBar';
import { IdleWarning } from './IdleWarning';
import { PlanBar } from './PlanBar';
import { isReadOnly, subscribeReadOnly } from '@/utils/readOnly';
import { HeaderToolbarProvider } from './HeaderToolbarContext';
import { useMaintenanceFlag } from '@/hooks/useMaintenanceFlag';
import { useClub } from '@/providers/ClubProvider';

const COLLAPSED_KEY = 'naterenusrv_sidebar_collapsed';

const readCollapsed = (): boolean => {
    try {
        return window.localStorage.getItem(COLLAPSED_KEY) === '1';
    } catch {
        return false;
    }
};

// The authenticated chrome: sidebar on the left, header on top, routed screen in
// the middle. HeaderToolbarProvider has to sit above both Header and Outlet — the
// header reads what the screen inside the outlet publishes.
export const AppShell: React.FC = () => {
    const { t } = useTranslation('srv');
    const [collapsed, setCollapsed] = useState(readCollapsed);
    // Mounted here and nowhere else: one poll for the whole console. `enabled` is null
    // until the first read lands, and null must not draw the bar — "we have not looked
    // yet" is not "the platform is down".
    const { access } = useClub();
    const { enabled: maintenanceOn, message: maintenanceMessage } = useMaintenanceFlag(access.platform);
    const maintBar = maintenanceOn === true;
    const [readOnly, setReadOnlyState] = useState(isReadOnly);
    useEffect(() => subscribeReadOnly(() => setReadOnlyState(isReadOnly())), []);

    const toggle = useCallback(() => {
        setCollapsed((prev) => {
            const next = !prev;
            try {
                window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
            } catch { /* ignore */ }
            return next;
        });
    }, []);

    return (
        <HeaderToolbarProvider>
            <div className={`shell shell--env${maintBar || readOnly ? ' shell--maint' : ''}${collapsed ? ' shell--collapsed' : ''}`}>
                <EnvBanner />
                {/* Both notices share ONE grid row and stack inside it. They are
                    independent — a read-only console during a maintenance window is a
                    perfectly ordinary Tuesday — and two elements claiming the same
                    grid-area would have drawn one on top of the other. */}
                {maintBar || readOnly ? (
                    <div className="topbars">
                        {maintBar ? <MaintenanceBar message={maintenanceMessage} /> : null}
                        {readOnly ? (
                            <div className="robar" role="status">
                                {t('shell.readOnlyBar')}
                            </div>
                        ) : null}
                    </div>
                ) : null}
                <IdleWarning />
                <Sidebar collapsed={collapsed} />
                <Header collapsed={collapsed} onToggleSidebar={toggle} />
                <main className="main">
                    <PlanBar />
                    <Outlet />
                </main>
            </div>
        </HeaderToolbarProvider>
    );
};

export { useHeaderTools, useHeaderToolbar } from './HeaderToolbarContext';
export type { HeaderTool } from './HeaderToolbarContext';
