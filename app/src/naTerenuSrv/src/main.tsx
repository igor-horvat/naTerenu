import React from 'react';
import { createRoot } from 'react-dom/client';

// i18n first: the shared ApiClientProvider translates numeric API error codes
// through i18n.exists('errorcode.NNNNNN'), so it has to be initialised before any
// request can fail.
import '@/i18n';

import '@/theme/global.css';
import { applyInitialTheme } from '@/theme/ThemeProvider';
import { App } from '@/App';

// Set the CSS custom properties before the first paint — the provider does it from
// an effect, which is one frame too late.
applyInitialTheme();

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);
