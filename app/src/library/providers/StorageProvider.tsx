import React, { createContext, useContext, ReactNode, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ErrorHandlerContext } from './ErrorHandlerProvider';
import { StorageConfig } from '../types';

// AsyncStorage under a namespace: the user record, nothing secret. The login and the device
// id are not here but in the token store (utils/tokenStore.ts, task 36: the keychain on a
// phone); its `encryption` path, the second user of react-native-keychain, was never switched
// on (App.tsx passed `encryption: false`) and went with it (as weAndMe's task 36).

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

export const StorageProvider: React.FC<StorageProviderProps> = ({ 
    children, 
    config 
}) => {
    const errorHandlerContext = useContext(ErrorHandlerContext);
    const handleStorageError = errorHandlerContext?.handleStorageError || ((error: any) => ({
        success: false,
        error: error.message || 'Storage error occurred',
    }));

    const storageConfig = useMemo(() => ({
        namespace: 'app',
        ...config,
    }), [config]);

    const getFullKey = (key: string): string => {
        return `${storageConfig.namespace}_${key}`;
    };

    // Save data to storage
    const save = async <T = any>(key: string, data: T): Promise<boolean> => {
        try {
            // Validate data before saving
            if (data === null || data === undefined) {
                // If data is null/undefined, remove the key instead of saving
                return await remove(key);
            }
            
            const fullKey = getFullKey(key);
            const serializedData = JSON.stringify(data);
            
            // Validate that JSON.stringify produced a valid string
            if (!serializedData || serializedData === 'null' || serializedData === 'undefined') {
                throw new Error(`Cannot serialize data for key "${key}": data serialized to ${serializedData}`);
            }

            // Check if AsyncStorage is available
            if (!AsyncStorage || typeof AsyncStorage.setItem !== 'function') {
                throw new Error('AsyncStorage is not available');
            }
            await AsyncStorage.setItem(fullKey, serializedData);

            return true;
        } catch (error) {
            console.error('Storage save error:', error);
            handleStorageError(error, 'save', { key });
            return false;
        }
    };

    // Get data from storage
    const get = async <T = any>(key: string): Promise<T | null> => {
        try {
            const fullKey = getFullKey(key);
            const data = await AsyncStorage.getItem(fullKey);

            return data ? JSON.parse(data) : null;
        } catch (error) {
            handleStorageError(error, 'get', { key });
            return null;
        }
    };

    // Remove data from storage
    const remove = async (key: string): Promise<boolean> => {
        try {
            const fullKey = getFullKey(key);
            await AsyncStorage.removeItem(fullKey);

            return true;
        } catch (error) {
            handleStorageError(error, 'remove', { key });
            return false;
        }
    };

    // Clear all data
    const clear = async (): Promise<boolean> => {
        try {
            const keys = await AsyncStorage.getAllKeys();
            const namespaceKeys = keys.filter(key => key.startsWith(storageConfig.namespace!));
            await AsyncStorage.multiRemove(namespaceKeys);

            return true;
        } catch (error) {
            handleStorageError(error, 'clear');
            return false;
        }
    };

    // Get all keys
    const getAllKeys = async (): Promise<string[]> => {
        try {
            const keys = await AsyncStorage.getAllKeys();
            return keys
                .filter(key => key.startsWith(storageConfig.namespace!))
                .map(key => key.replace(`${storageConfig.namespace}_`, ''));
        } catch (error) {
            handleStorageError(error, 'getAllKeys');
            return [];
        }
    };

    // Check if key exists
    const exists = async (key: string): Promise<boolean> => {
        try {
            const fullKey = getFullKey(key);
            const keys = await AsyncStorage.getAllKeys();
            return keys.includes(fullKey);
        } catch (error) {
            handleStorageError(error, 'exists', { key });
            return false;
        }
    };

    // Get storage size (approximate)
    const getSize = async (): Promise<number> => {
        try {
            const keys = await AsyncStorage.getAllKeys();
            const namespaceKeys = keys.filter(key => key.startsWith(storageConfig.namespace!));
            
            let totalSize = 0;
            for (const key of namespaceKeys) {
                const value = await AsyncStorage.getItem(key);
                if (value) {
                    totalSize += value.length;
                }
            }
            
            return totalSize;
        } catch (error) {
            handleStorageError(error, 'getSize');
            return 0;
        }
    };

    const value: StorageContextType = {
        save,
        get,
        remove,
        clear,
        exists,
        getAllKeys,
        getSize,
    };

    return (
        <StorageContext.Provider value={value}>
            {children}
        </StorageContext.Provider>
    );
};

export const useStorage = (): StorageContextType => {
    const context = useContext(StorageContext);
    if (context === undefined) {
        throw new Error('useStorage must be used within a StorageProvider');
    }
    return context;
};
