import React, { createContext, useContext, useMemo, type ReactNode } from 'react';
import { ErrorHandlerContext } from '@library/providers/ErrorHandlerProvider';
import type { StorageConfig } from '@library/types';

// Web counterpart of @library/providers/StorageProvider, which is AsyncStorage +
// Keychain and therefore React-Native-only. Same context surface (save/get/remove/
// clear/exists/getAllKeys/getSize) and the same `namespace_key` layout, so shared
// code that reads storage through the context does not care which one it got.
//
// The methods stay async even though localStorage is synchronous — the signatures
// have to match the library contract.
//
// There is no `encryption` path here: the browser has no Keychain equivalent, and
// pretending otherwise would be worse than being explicit about it. Nothing more
// sensitive than a short-lived access token is kept here.

interface StorageContextType {
    save: <T = any>(key: string, data: T) => Promise<boolean>;
    get: <T = any>(key: string) => Promise<T | null>;
    remove: (key: string) => Promise<boolean>;
    clear: () => Promise<boolean>;
    exists: (key: string) => Promise<boolean>;
    getAllKeys: () => Promise<string[]>;
    getSize: () => Promise<number>;
}

export const StorageContext = createContext<StorageContextType | undefined>(undefined);

interface StorageProviderProps {
    children: ReactNode;
    config?: StorageConfig;
}

export const StorageProvider: React.FC<StorageProviderProps> = ({ children, config }) => {
    const errorHandlerContext = useContext(ErrorHandlerContext);
    const handleStorageError = errorHandlerContext?.handleStorageError ?? ((error: any) => ({
        success: false,
        error: error?.message || 'Storage error occurred',
    }));

    const namespace = useMemo(() => config?.namespace ?? 'bgsrv', [config?.namespace]);

    const value = useMemo<StorageContextType>(() => {
        const fullKey = (key: string) => `${namespace}_${key}`;

        // Private-mode Safari and a full quota both make setItem throw, so every
        // entry point is guarded rather than assuming localStorage always works.
        const save = async <T,>(key: string, data: T): Promise<boolean> => {
            try {
                window.localStorage.setItem(fullKey(key), JSON.stringify(data));
                return true;
            } catch (error) {
                handleStorageError(error, 'save', { key });
                return false;
            }
        };

        const get = async <T,>(key: string): Promise<T | null> => {
            try {
                const raw = window.localStorage.getItem(fullKey(key));
                return raw ? (JSON.parse(raw) as T) : null;
            } catch (error) {
                // A corrupt entry should not wedge the app — drop it and carry on.
                handleStorageError(error, 'get', { key });
                try {
                    window.localStorage.removeItem(fullKey(key));
                } catch { /* ignore */ }
                return null;
            }
        };

        const remove = async (key: string): Promise<boolean> => {
            try {
                window.localStorage.removeItem(fullKey(key));
                return true;
            } catch (error) {
                handleStorageError(error, 'remove', { key });
                return false;
            }
        };

        const namespacedKeys = (): string[] => {
            const prefix = `${namespace}_`;
            const keys: string[] = [];
            for (let i = 0; i < window.localStorage.length; i += 1) {
                const k = window.localStorage.key(i);
                if (k && k.startsWith(prefix)) keys.push(k);
            }
            return keys;
        };

        // Only clears this app's namespace, never the whole origin — the verifyemail
        // and admin areas share a host with anything else served from it.
        const clear = async (): Promise<boolean> => {
            try {
                namespacedKeys().forEach((k) => window.localStorage.removeItem(k));
                return true;
            } catch (error) {
                handleStorageError(error, 'clear');
                return false;
            }
        };

        const exists = async (key: string): Promise<boolean> => {
            try {
                return window.localStorage.getItem(fullKey(key)) !== null;
            } catch {
                return false;
            }
        };

        const getAllKeys = async (): Promise<string[]> => {
            try {
                const prefix = `${namespace}_`;
                return namespacedKeys().map((k) => k.slice(prefix.length));
            } catch {
                return [];
            }
        };

        const getSize = async (): Promise<number> => {
            try {
                return namespacedKeys().reduce(
                    (sum, k) => sum + k.length + (window.localStorage.getItem(k)?.length ?? 0),
                    0,
                );
            } catch {
                return 0;
            }
        };

        return { save, get, remove, clear, exists, getAllKeys, getSize };
    }, [namespace, handleStorageError]);

    return <StorageContext.Provider value={value}>{children}</StorageContext.Provider>;
};

export const useStorage = (): StorageContextType => {
    const context = useContext(StorageContext);
    if (context === undefined) {
        throw new Error('useStorage must be used within a StorageProvider');
    }
    return context;
};
