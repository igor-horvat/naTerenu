/**
 * The phone app's one token store (task 36, weAndMe's and eventDrawMe's): utils/tokenStore.ts over
 * the real stores. expo-secure-store on iOS and Android, AsyncStorage on the web build. The login
 * token (providers/AuthProvider) and the device id (utils/deviceInfo.ts) go through it.
 *
 * expo-secure-store is loaded only when its native module is in the binary, as tempoLab's
 * account/tokenStore.ts and weAndMe's copy of this file: an update over the air that reaches a
 * build without it then keeps the login for the run instead of crashing at start.
 * `requireOptionalNativeModule` comes from expo-modules-core, not from `expo` as in the app's own
 * files: Metro resolves the library's imports from library/node_modules, where expo-secure-store
 * already brings expo-modules-core, while `expo` would put a second copy of that whole package in
 * the bundle.
 *
 * Only the phone app (and its web build) imports this. The console (naTerenuSrv) and the site
 * (naTerenuWeb) have their own AuthProvider / StorageProvider / deviceInfo and never load it.
 */
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { createTokenStore, type SecureStoreLike } from './tokenStore';

const web = Platform.OS === 'web';

const SecureStore: SecureStoreLike | null =
    !web && requireOptionalNativeModule('ExpoSecureStore') != null
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        ? (require('expo-secure-store') as typeof import('expo-secure-store'))
        : null;

export const tokenStore = createTokenStore({ web, secure: SecureStore, storage: AsyncStorage });
