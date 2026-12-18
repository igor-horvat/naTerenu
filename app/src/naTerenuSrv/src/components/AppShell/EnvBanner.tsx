import React from 'react';
import { useTranslation } from 'react-i18next';
import { config } from '@/environment';

// Which database am I about to change?
//
// The console reads one API per build (VITE_APP_ENV is inlined at build time), and
// the three builds look identical once they are open. That was survivable while
// every screen was read-only. It stops being survivable the moment a button in
// here erases an account or closes the platform, so the environment is stated
// permanently, above the chrome, where it cannot be collapsed or scrolled away.
//
// The host is spelled out rather than just the profile name: `development` and
// `production` are words, the API host is the thing that actually takes the write.

const TONE: Record<string, string> = {
    production: 'envbar--prod',
    development: 'envbar--dev',
};

/** The profile's name for people: keys under envBanner (an unknown profile shows as it is). */
const LABEL_KEY: Record<string, string> = {
    production: 'envBanner.production',
    development: 'envBanner.development',
    coding: 'envBanner.coding',
};

const apiHost = (() => {
    try {
        return new URL(config.api.baseUrl).host;
    } catch {
        // A relative or malformed baseUrl is still worth showing verbatim.
        return config.api.baseUrl;
    }
})();

export const EnvBanner: React.FC = () => {
    const { t } = useTranslation('srv');
    const labelKey = LABEL_KEY[config.name];
    return (
        <div className={`envbar ${TONE[config.name] ?? ''}`} role="status">
            <span>{labelKey ? t(labelKey) : config.name}</span>
            <span className="envbar__detail">{apiHost}</span>
        </div>
    );
};
