import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { config } from '@/environment';

/**
 * ADMIN'S OLD CLUB PATHS (task 75): /club/... and /app-only were the board's on admin(.dev).naterenu.app until the clubs got
 * klub(.dev).naterenu.app. An old link, a bookmark, a mail sent before, and a test phone whose "Otvori konzolu" still opens
 * admin all land here: the same path, query and hash on klub, with `location.replace` (Back does not come back to a page that
 * only sends on). Nothing is read and nobody needs to be signed in: klub asks for its own sign-in (a session is per host).
 * Only our build has this route (router.tsx `staffRoutes`).
 */
export const ToKlub: React.FC = () => {
    const { t } = useTranslation('srv');
    const location = useLocation();
    const target = `${config.consoles.klub}${location.pathname}${location.search}${location.hash}`;

    useEffect(() => {
        window.location.replace(target);
    }, [target]);

    return (
        <div className="solo" data-testid="to-klub">
            <div className="card solo__card">
                <h1 className="solo__title">{t('staffBrand.movedTitle')}</h1>
                <p>{t('staffBrand.movedBody')}</p>
                <p><a href={target} data-testid="to-klub-link">{target}</a></p>
            </div>
        </div>
    );
};
