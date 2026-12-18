import React from 'react';

import { useTranslation } from 'react-i18next';

import { useAuth } from '@/providers/AuthProvider';

// "You are about to be signed out."
//
// The warning is not a courtesy. Signing somebody out mid-sentence with no notice is
// how a console teaches people to keep a second tab open, or to raise the timeout
// until it protects nothing — so the timeout is short and the warning is loud.
//
// It sits in the chrome rather than in a modal on purpose: a modal would steal focus
// from the form somebody is halfway through, which is the exact work the warning
// exists to protect.
export const IdleWarning: React.FC = () => {
    const { t } = useTranslation('srv');
    const { idleWarning, staySignedIn } = useAuth();

    if (idleWarning == null) return null;

    return (
        <div className="idlebar" role="alert">
            <span className="idlebar__text">
                {t('idleWarning.text', { seconds: idleWarning })}
            </span>
            <button type="button" className="idlebar__btn" onClick={staySignedIn}>
                {t('idleWarning.stay')}
            </button>
        </div>
    );
};
