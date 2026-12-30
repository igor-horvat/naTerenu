import React from 'react';
import { createRoot } from 'react-dom/client';

// i18n first: the shared ApiClientProvider translates numeric API error codes
// through i18n.exists('errorcode.NNNNNN'), so it has to be initialised before any
// request can fail.
import '@/i18n';

import '@/theme/global.css';
import { applyInitialTheme } from '@/theme/ThemeProvider';
import { App } from '@/App';
import { CONSOLE_MARK } from '@/environment/console';

// Set the CSS custom properties before the first paint — the provider does it from
// an effect, which is one frame too late.
applyInitialTheme();

// Which console this is, on the page (task 76): the one place the build's mark is used, so it stays in the bundle for
// bin/checkSrvBundle.sh. Nothing reads it at run time.
document.documentElement.dataset.console = CONSOLE_MARK;

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);
