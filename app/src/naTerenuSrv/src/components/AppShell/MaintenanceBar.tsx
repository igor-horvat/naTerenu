import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// The platform is refusing traffic RIGHT NOW (ported from busLineSrv).
//
// This is the one flag whose live state the operator most needs on screen, and it had
// nowhere to show it but the System page: a window left on by accident looks, from
// every other screen in here, exactly like a working platform — because the console is
// on MaintenanceGuard's allowlist and keeps working perfectly while nobody else can
// do anything.
//
// Sits below the environment banner rather than replacing it: which database is still
// the more dangerous question, and stacking them keeps both above the chrome where
// neither can be collapsed or scrolled away.
//
// busLine also announces a PLANNED window here; naTerenu's API has no planned window yet.

export const MaintenanceBar: React.FC<{ message?: string }> = ({ message }) => {
    const { t } = useTranslation('srv');
    return (
        <div className="maintbar" role="alert">
            <span className="maintbar__flag">{t('maintenanceBar.flag')}</span>
            <span className="maintbar__detail">
                {message?.trim()
                    ? t('maintenanceBar.usersSee', { message: message.trim() })
                    : t('maintenanceBar.noMessage')}
            </span>
            <Link className="maintbar__link" to="/system">{t('maintenanceBar.turnOff')}</Link>
        </div>
    );
};
