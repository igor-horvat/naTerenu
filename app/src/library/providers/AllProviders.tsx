import React, { ReactNode } from 'react';
import { ApiConfig, StorageConfig, ErrorContext } from '../types';
import {
    ErrorHandlerProvider,
    ApiClientProvider,
    StorageProvider,
    AuthProvider,
} from './index';

interface AllProvidersProps {
    children: ReactNode;
    apiConfig: ApiConfig;
    storageConfig?: StorageConfig;
    onError?: (error: Error, context: ErrorContext) => void;
}

export const AllProviders: React.FC<AllProvidersProps> = ({
    children,
    apiConfig,
    storageConfig,
    onError,
}) => {
    return (
        <ErrorHandlerProvider onError={onError}>
            <ApiClientProvider config={apiConfig}>
                <StorageProvider config={storageConfig}>
                    <AuthProvider>
                        {children}
                    </AuthProvider>
                </StorageProvider>
            </ApiClientProvider>
        </ErrorHandlerProvider>
    );
};
