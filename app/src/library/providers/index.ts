/**
 * Global Providers
 * 
 * These providers are shared across all applications (naTerenuApp, naTerenuSrv, etc.)
 * Wrap them at the App.tsx level for global access.
 */

export { AuthProvider, useAuth, reportUnauthorized } from './AuthProvider';
export { ApiClientProvider, useApiClient } from './ApiClientProvider';
export { ErrorHandlerProvider, useErrorHandler } from './ErrorHandlerProvider';
export { StorageProvider, useStorage } from './StorageProvider';
export { RealtimeProvider, useRealtime } from './RealtimeProvider';
export { AllProviders } from './AllProviders';
// Theme is intentionally NOT part of AllProviders: it has no dependency on auth,
// storage or the API client, and it must sit ABOVE them so that AuthScreen and
// DialogScreen are themed too. Apps mount it themselves at the top of the tree.
export { ThemeProvider, useTheme, useThemedStyles } from './ThemeProvider';
export type { ThemeContextValue, ThemeProviderProps } from './ThemeProvider';

