import React from 'react';
import { createRoot } from 'react-dom/client';

// i18n first: the shared ApiClientProvider translates numeric API error codes through
// i18n.exists('errorcode.NNNNNN'), so it has to be initialised before any request can fail.
import { detectLanguage, loadLanguage } from '@/i18n';

import '@/theme/global.css';
import { applyInitialTheme } from '@/theme/ThemeProvider';
import { App } from '@/App';

// Set the CSS custom properties before the first paint: the provider does it from an
// effect, which is one frame too late.
applyInitialTheme();

const initialLang = detectLanguage();
document.documentElement.lang = initialLang;

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

const mount = () => {
    createRoot(container).render(
        <React.StrictMode>
            <App />
        </React.StrictMode>,
    );
};

// Croatian is bundled. An English visitor gets the English chunk before the first render
// rather than a flash of Croatian; a failed fetch still mounts (in Croatian).
if (initialLang === 'hr') {
    mount();
} else {
    void loadLanguage(initialLang, false).catch(() => undefined).then(mount);
}
