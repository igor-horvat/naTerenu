import React, { type ReactNode } from 'react';
import { ErrorHandlerProvider } from '@library/providers/ErrorHandlerProvider';
import { ApiClientProvider } from '@library/providers/ApiClientProvider';
import type { ApiConfig, ErrorContext } from '@library/types';
import { StorageProvider } from './StorageProvider';
import { AuthProvider } from './AuthProvider';
import { ClubProvider } from './ClubProvider';

// Same nesting order as @library/providers/AllProviders — each layer depends on
// the one above it being mounted:
//   ErrorHandler  → ApiClient reads it to turn thrown errors into ApiResponse
//   ApiClient     → Auth uses it to post the login and to carry the Bearer token
//   Storage       → available to screens; Auth keeps its own token keys directly
//   Auth          → the console's gate (our admin, and anybody with a club role)
//   Club          → my clubs and the one picked in the header (the board)
//
// The two inner providers are the local web implementations, not the library's
// React Native ones. ErrorHandlerProvider and ApiClientProvider are imported from
// the library unchanged: both are plain React + fetch.
//
// Deep-import each library provider by path. The `@library/providers` barrel
// re-exports the React Native AuthProvider/StorageProvider/RealtimeProvider and
// would drag react-native into the bundle.

interface AllProvidersProps {
    children: ReactNode;
    apiConfig: ApiConfig;
    onError?: (error: Error, context: ErrorContext) => void;
}

export const AllProviders: React.FC<AllProvidersProps> = ({ children, apiConfig, onError }) => (
    <ErrorHandlerProvider onError={onError}>
        <ApiClientProvider config={apiConfig}>
            <StorageProvider config={{ namespace: 'naterenusrv' }}>
                <AuthProvider>
                    <ClubProvider>
                        {children}
                    </ClubProvider>
                </AuthProvider>
            </StorageProvider>
        </ApiClientProvider>
    </ErrorHandlerProvider>
);
