import { Platform } from 'react-native';

/**
 * Getting a newer build of this app: is one announced, and where does it come from.
 *
 * Used by the update card on Home (screens/HomeScreen/UpdateAvailableCard) and by
 * the Update required screen in App.tsx. The announced version is
 * `app_version_app`, set on the console's Release & config page and sent back by
 * GET /check/version as `latestVersion` (API 2026-10-14).
 */

/**
 * The version rules (compare, newer, the floor) are utils/versionGate.ts since task 35 (pure, tested);
 * re-exported here for the screens that read them with the store helpers below.
 */
export { compareVersions, isNewerVersion, meetsVersionFloor } from './versionGate';

/**
 * A store update means something only to an installed native build. The web
 * export gets the new version on reload, so it never shows the card.
 */
export const STORE_UPDATES_APPLY = Platform.OS === 'ios' || Platform.OS === 'android';

/**
 * Which store this build is updated from, and opening it: in the library
 * (library/utils/storeLink) so the login form's 4035 alert uses the same helper.
 */
export { updateStoreName, storeUrls, openStorePage } from '@library/utils/storeLink';
