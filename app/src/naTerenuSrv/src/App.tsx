import React from 'react';
import { RouterProvider } from 'react-router-dom';
import { AllProviders } from '@/providers/AllProviders';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { router } from '@/router';
import { config } from '@/environment';

// ThemeProvider sits ABOVE the rest, the same way the phone apps mount it: it has
// no dependency on auth, storage or the API client, and everything — including the
// public sign-in and verify-email cards — needs to be themed.
export const App: React.FC = () => (
    <ThemeProvider>
        <AllProviders
            apiConfig={{
                baseUrl: config.api.baseUrl,
                timeout: config.api.timeout,
                headers: config.api.headers,
                // The console is gated by AppConfig.min_required_version_srv, not by the
                // phone app's floor — this is a served build with nothing stale to force.
                appName: 'srv',
            }}
            onError={(error, context) => {
                if (config.debug.enabled) {
                    console.error(`[naTerenuSrv] ${context.module}/${context.action}`, error);
                }
            }}
        >
            <RouterProvider router={router} />
        </AllProviders>
    </ThemeProvider>
);
