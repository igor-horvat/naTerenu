import React from 'react';
import { useTranslation } from 'react-i18next';
import { STORES } from '@/site';
import { appWebLink, deepLink } from '@/links';

/**
 * "Otvori aplikaciju": the installed app's own URL scheme (naterenu://…, with dev / code in
 * the other profiles). On a phone without the app, or on a computer, it goes nowhere, which is
 * why it always comes with the store buttons and "Otvori u pregledniku". A universal / app link
 * (the https link itself opening the app) needs no button: it works before this page is shown
 * (appLinks.json).
 */
export const OpenAppButton: React.FC<{ path?: string }> = ({ path = '' }) => {
    const { t } = useTranslation();
    return <a className="btn btn--block btn--lg" href={deepLink(path)}>{t('web.apps.open')}</a>;
};

/** The app's web build (PLAN §2.4): the same app in a browser, for anybody without it installed. */
export const OpenInBrowserButton: React.FC<{ path?: string }> = ({ path = '' }) => {
    const { t } = useTranslation();
    return <a className="btn btn--block btn--ghost" href={appWebLink(path)}>{t('web.apps.browser')}</a>;
};

/**
 * The two store buttons. Disabled with "uskoro" until a listing exists (STORES in src/site.ts):
 * shown rather than hidden, because "coming to the stores" is itself what a visitor wants to know.
 */
export const StoreButtons: React.FC = () => {
    const { t } = useTranslation();
    const live = !!(STORES.appStore || STORES.googlePlay);

    const button = (href: string | null, label: string) => (href
        ? <a className="btn btn--ghost" href={href}>{label}</a>
        : <button className="btn btn--ghost" type="button" disabled>{label}</button>);

    return (
        <>
            <div className="stores">
                {button(STORES.appStore, t('web.apps.appStore'))}
                {button(STORES.googlePlay, t('web.apps.googlePlay'))}
            </div>
            {live ? null : <p className="stores__note">{t('web.apps.comingSoon')}</p>}
        </>
    );
};
